import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { ApiClient, AuthenticationRequired, SessionChanged } from '../api/client';
import { getInstallId } from '../device/device';
import { type Authority, type Certificate, type Identity, type PrivateIdentity, discoveryBeacon, enrollment, hash, matchesDiscoveryBeacon, newIdentity, NearbyCrypto, pairingCode, verifyCertificate } from './crypto';
import { NearbyService } from './service';
import type { NearbyStore } from './store';
import type { NearbyPeer, NearbyTransport } from './transport';
import { WifiTransport } from './wifi';
import { BleTransport } from './ble';
import { NativeShareFiles } from './share-files';

interface Saved { keys: PrivateIdentity; authority?: Authority; certificate?: Certificate }
const secretOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

/** Initial enrollment is online; later offline use reads only cached keys, certificates and session. */
export async function prepareNearby(api: ApiClient, store: NearbyStore, offline = false) {
  await api.restore();
  await api.requireActivated();
  const scope = api.scope;
  if (!scope) throw new AuthenticationRequired();
  if (scope !== store.scope) throw new SessionChanged();
  await store.initialize();
  if (!await SecureStore.isAvailableAsync()) throw new Error('Nearby private keys require native secure storage');
  const key = `steer.nearby.v1.${hash(scope).slice(0, 32)}`;
  const raw = await SecureStore.getItemAsync(key, secretOptions);
  let saved: Saved;
  if (raw) saved = JSON.parse(raw) as Saved;
  else {
    if (offline) throw new Error('Register this nearby identity online before going offline');
    saved = { keys: newIdentity(Crypto.getRandomBytes) };
    await SecureStore.setItemAsync(key, JSON.stringify(saved), secretOptions);
  }
  const active = () => api.scope === scope && api.featuresActive;
  if (!offline) {
    const installId = await getInstallId({
      get: (name) => SecureStore.getItemAsync(name),
      set: (name, value) => SecureStore.setItemAsync(name, value),
    }, () => Crypto.randomUUID());
    if (!active()) throw new SessionChanged();
    const response = await api.request<{ authority: Authority; certificate: Certificate }>('/v1/people/nearby/devices',
      { method: 'POST', body: { ...enrollment(saved.keys), install_id: installId }, expectedScope: scope });
    if (saved.authority && saved.authority.public_key !== response.authority.public_key) {
      throw new Error('The server nearby signing key changed. Re-enroll and pair again explicitly.');
    }
    saved = { ...saved, ...response };
    if (!active()) throw new SessionChanged();
    await SecureStore.setItemAsync(key, JSON.stringify(saved), secretOptions);
    const blocks = await api.request<{ user_id: string }[]>('/v1/people/blocks', { expectedScope: scope });
    await store.replaceBlocks(blocks.map((row) => row.user_id));
  }
  if (!saved.authority || !saved.certificate) throw new Error('Nearby identity has not been enrolled');
  const authority = saved.authority;
  const identity = verifyCertificate(saved.certificate, authority);
  if (identity.user_id !== api.currentSession?.user.id) throw new SessionChanged();
  const service = new NearbyService(new NearbyCrypto(identity, saved.keys, Crypto.getRandomBytes), authority, store, active);
  const fileSystem = await import('expo-file-system');
  const shareDirectory = new fileSystem.Directory(fileSystem.Paths.document, 'nearby', hash(scope).slice(0, 32));
  shareDirectory.create({ intermediates: true, idempotent: true });
  const shares = store.shares(service, new NativeShareFiles(fileSystem, Crypto, shareDirectory.uri), () => Crypto.randomUUID().replace(/-/g, ''), active);
  await shares.initialize();
  async function checkRegistrations() {
    const peerCerts = await store.peers();
    const peerIds = peerCerts.map((certificate) => (JSON.parse(certificate.body) as Identity).device_id);
    const registrations = await api.request<Record<string, boolean>>('/v1/people/nearby/devices/check',
      { method: 'POST', body: { devices: [identity.device_id, ...peerIds], certificates: peerCerts }, expectedScope: scope! });
    if (!registrations[identity.device_id]) throw new Error('Nearby identity was revoked; explicitly reset and enroll again');
    for (const device of peerIds) if (!registrations[device]) await service.unpair(device);
  }
  if (!offline) await checkRegistrations();
  const transports = new Set<NearbyTransport>();
  let discoveryStarted = false;
  let discoveryGeneration = 0;
  const foreground = (await import('react-native')).AppState.addEventListener('change', (state) => {
    if (state !== 'active') void stop();
  });
  const unsubscribe = api.subscribe(() => { if (!active()) void stop(); });
  const unsubscribeActivation = api.subscribeFeatureAccess(() => { if (!active()) void stop(); });
  async function stop() {
    discoveryGeneration += 1; discoveryStarted = false;
    shares.pause();
    await service.close();
    await Promise.allSettled([...transports].map((transport) => transport.close()));
    transports.clear();
  }
  return {
    service, shares, certificate: saved.certificate,
    pairingQr: JSON.stringify({ v: 1, certificate: saved.certificate }),
    inspectPairing(qr: string) {
      if (!active()) throw new Error('Activate this installation before pairing');
      if (qr.length > 4000) throw new Error('Nearby pairing QR is too large');
      const value = JSON.parse(qr) as { v: number; certificate: Certificate };
      if (value.v !== 1) throw new Error('Unsupported pairing QR');
      const peer = verifyCertificate(value.certificate, authority);
      return { certificate: value.certificate, identity: peer, code: pairingCode(identity, peer) };
    },
    async wifi(): Promise<NearbyTransport> {
      const [tcp, discovery] = await Promise.all([import('react-native-tcp-socket'), import('react-native-zeroconf')]);
      const transport = new WifiTransport(tcp.default, new discovery.default(), `steer-${Crypto.randomUUID().slice(0, 8)}`, discoveryBeacon(identity));
      transports.add(transport); return transport;
    },
    async bluetooth(): Promise<NearbyTransport> {
      const transport = new BleTransport(await import('munim-bluetooth'), `STEER-${discoveryBeacon(identity).slice(0, 12)}`);
      transports.add(transport); return transport;
    },
    /** Enable discovery explicitly. Only QR-paired devices are connected automatically. */
    async start(options: { wifi?: boolean; bluetooth?: boolean; onPeer?: (peer: NearbyPeer) => void } = { wifi: true, bluetooth: true }) {
      if (discoveryStarted) throw new Error('Nearby discovery is already enabled');
      discoveryStarted = true;
      const generation = discoveryGeneration;
      const connecting = new Set<string>();
      const attempted = new Map<string, number>();
      const enabled: NearbyTransport[] = [], errors: string[] = [];
      // Re-read paired phones on each sighting: people often pair while discovery is already on.
      const verified = new Map<string, Identity | null>();
      const known = async () => (await store.peers()).map((certificate) => {
        if (!verified.has(certificate.signature)) {
          try { verified.set(certificate.signature, verifyCertificate(certificate, authority)); } catch { verified.set(certificate.signature, null); }
        }
        return verified.get(certificate.signature) ?? null;
      }).filter((value): value is Identity => Boolean(value));
      const discovered = (transport: NearbyTransport, peer: NearbyPeer) => {
        options.onPeer?.(peer);
        void (async () => {
          if (!active() || generation !== discoveryGeneration) return;
          const tag = peer.beacon ?? peer.device ?? peer.name;
          const matches = (await known()).filter((candidate) => matchesDiscoveryBeacon(candidate, tag));
          if (matches.length !== 1) return;
          const device = matches[0]!;
          if (await store.blocked(device.user_id) || service.medium(device.device_id) === 'wifi'
            || (transport.medium === 'ble' && service.medium(device.device_id) === 'ble') || connecting.has(device.device_id)
            || Date.now() - (attempted.get(peer.id) ?? 0) < 30_000) return;
          connecting.add(device.device_id); attempted.set(peer.id, Date.now());
          try {
            const link = await transport.connect(peer);
            if (!active() || generation !== discoveryGeneration) { await link.close(); return; }
            await service.attachPeer(device.device_id, link); await shares.resume();
          }
          finally { connecting.delete(device.device_id); }
        })().catch(() => {});
      };
      for (const medium of ['wifi', 'bluetooth'] as const) if (options[medium]) {
        let transport: NearbyTransport | undefined;
        try {
          if (medium === 'wifi') {
            const [tcp, discovery] = await Promise.all([import('react-native-tcp-socket'), import('react-native-zeroconf')]);
            transport = new WifiTransport(tcp.default, new discovery.default(), `steer-${Crypto.randomUUID().slice(0, 8)}`, discoveryBeacon(identity));
          } else transport = new BleTransport(await import('munim-bluetooth'), `STEER-${discoveryBeacon(identity).slice(0, 12)}`);
          transports.add(transport);
          const currentTransport = transport;
          await transport.discover((peer) => discovered(currentTransport, peer), (link) => {
            if (generation === discoveryGeneration) service.attachIncoming(link); else void link.close();
          });
          enabled.push(transport);
        } catch {
          errors.push(`${medium} unavailable on this build/device or network`);
          if (transport) { await transport.close().catch(() => {}); transports.delete(transport); }
        }
      }
      if (enabled.length && generation === discoveryGeneration) await shares.resume();
      else discoveryStarted = false;
      return { enabled: enabled.map((transport) => transport.medium), errors };
    },
    async sync() {
      if (!active()) throw new SessionChanged();
      await checkRegistrations();
      for (const user of await store.pendingBlocks()) {
        await api.request('/v1/people/blocks', { method: 'POST', body: { user_id: user }, expectedScope: scope });
        await store.blockSynced(user);
      }
      const blocks = await api.request<{ user_id: string }[]>('/v1/people/blocks', { expectedScope: scope });
      await store.replaceBlocks(blocks.map((row) => row.user_id));
      for (const blocked of blocks) await service.block(blocked.user_id, false);
      await service.synchronize({ reconcile: (delivery) => api.request('/v1/people/nearby/reconcile',
        { method: 'POST', body: delivery, expectedScope: scope, timeoutMs: 60_000 }) });
      await shares.synchronize({
        begin: (delivery) => api.request('/v1/share/import', { method: 'POST', body: delivery, expectedScope: scope }),
        chunk: (transfer, file, index, data) => api.request(`/v1/share/import/${transfer}/files/${file}/chunks/${index}`,
          { method: 'PUT', body: { data }, expectedScope: scope }),
        finish: (transfer) => api.request(`/v1/share/import/${transfer}/finish`, { method: 'POST', expectedScope: scope }),
      });
    },
    async fetchHistory(conversation: string, before?: number) {
      const page = await api.request<{ messages: Record<string, unknown>[]; has_more: boolean; next_before: number }>(
        `/v1/people/conversations/${encodeURIComponent(conversation)}/messages?limit=100${before ? `&before=${before}` : ''}`, { expectedScope: scope });
      if (!active()) throw new SessionChanged();
      await store.cacheHistory(conversation, page.messages);
      return page;
    },
    history(peerUser: string, conversation?: string) { return store.history(identity.user_id, peerUser, conversation); },
    stop,
    async dispose() { foreground.remove(); unsubscribe(); unsubscribeActivation(); shares.dispose(); await stop(); },
  };
}

/** Explicit key rotation after revocation or an operator authority change; retained journal files are not erased. */
export async function resetNearbyIdentity(api: ApiClient): Promise<void> {
  await api.restore(); const scope = api.scope;
  if (!scope) throw new AuthenticationRequired();
  await SecureStore.deleteItemAsync(`steer.nearby.v1.${hash(scope).slice(0, 32)}`, secretOptions);
}
