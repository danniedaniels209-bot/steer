import { Mutex } from '../lib/mutex';
import { type Authority, type Certificate, type Content, type Delivery, type Identity, NearbyCrypto,
  MAX_FRAME, pairingCode, text, verifyCertificate } from './crypto';
import { BLE_LIMIT } from './ble';
import { NearbyStore } from './store';
import type { NearbyLink } from './transport';

export interface NearbyReconciler {
  reconcile(delivery: Required<Delivery>): Promise<{ id: string; conversation_id: string | null; share_id: string | null; duplicate: boolean }>;
}
export interface NearbyEvent { content: Content; medium: 'wifi' | 'ble' }

/** Untrusted radio discovery never pairs a device. Pairing requires a verified QR plus explicit code confirmation. */
export class NearbyService {
  private links = new Map<string, NearbyLink>();
  private listeners = new Set<(event: NearbyEvent) => void>();
  private closedListeners = new Set<(device: string) => void>();
  private readers = new Map<NearbyLink, () => void>();
  private inbox = new Mutex();
  private volatileIds = new Set<string>();
  private peerCache = new Map<string, { certificate: Certificate; identity: Identity }>();
  constructor(readonly crypto: NearbyCrypto, private authority: Authority, readonly store: NearbyStore,
    private active: () => boolean = () => true) {}

  assertActive(): void { if (!this.active()) throw new Error('The nearby account, activation or server changed'); }
  medium(device: string): 'wifi' | 'ble' | null { return this.links.get(device)?.medium ?? null; }
  /** Find this paired user's currently reachable phone, preferring Wi-Fi over Bluetooth. */
  async activeDeviceForUser(user: string): Promise<{ device_id: string; medium: 'wifi' | 'ble' } | null> {
    const found: { device_id: string; medium: 'wifi' | 'ble' }[] = [];
    for (const certificate of await this.store.peers()) {
      let peer: Identity;
      try { peer = verifyCertificate(certificate, this.authority); } catch { continue; }
      const medium = this.medium(peer.device_id);
      if (peer.user_id === user && medium) found.push({ device_id: peer.device_id, medium });
    }
    return found.find((peer) => peer.medium === 'wifi') ?? found[0] ?? null;
  }
  private remember(device: string, link: NearbyLink): void {
    if (this.links.get(device)?.medium !== 'wifi' || link.medium === 'wifi') this.links.set(device, link);
  }
  async pair(certificate: Certificate, confirmedCode: string): Promise<Identity> {
    this.assertActive();
    const peer = verifyCertificate(certificate, this.authority);
    if (peer.user_id === this.crypto.identity.user_id || peer.device_id === this.crypto.identity.device_id) throw new Error('Pair another user');
    if (await this.store.blocked(peer.user_id)) throw new Error('This nearby user is blocked');
    if (confirmedCode !== pairingCode(this.crypto.identity, peer)) throw new Error('Compare the pairing code on both phones');
    await this.store.pair(peer.device_id, peer.user_id, certificate);
    this.peerCache.set(peer.device_id, { certificate, identity: peer });
    return peer;
  }
  private async peer(device: string): Promise<Identity> {
    this.assertActive();
    const certificate = await this.store.peer(device);
    if (!certificate) throw new Error('Nearby device has not been paired');
    const cached = this.peerCache.get(device);
    const peer = cached && cached.certificate.body === certificate.body && cached.certificate.signature === certificate.signature
      && cached.identity.expires_at * 1000 > Date.now() ? cached.identity : verifyCertificate(certificate, this.authority);
    this.peerCache.set(device, { certificate, identity: peer });
    if (await this.store.blocked(peer.user_id)) throw new Error('This nearby user is blocked');
    return peer;
  }
  async isPaired(device: string): Promise<boolean> { try { await this.peer(device); return true; } catch { return false; } }
  async unpair(device: string): Promise<void> {
    const link = this.links.get(device);
    if (link) { this.detach(link); await link.close(); }
    this.peerCache.delete(device); await this.store.unpair(device);
  }
  onContent(listener: (event: NearbyEvent) => void): () => void {
    this.listeners.add(listener); return () => { this.listeners.delete(listener); };
  }
  onPeerClosed(listener: (device: string) => void): () => void {
    this.closedListeners.add(listener); return () => { this.closedListeners.delete(listener); };
  }
  /** The first encrypted frame on an incoming connection must come from an already paired device. */
  attachIncoming(link: NearbyLink): void { this.attach(link); }
  async attachPeer(device: string, link: NearbyLink): Promise<void> {
    const peer = await this.peer(device);
    this.remember(device, link);
    this.attach(link, device);
    await link.send(this.crypto.seal(peer, { kind: 'content', delivery: this.crypto.create(peer, 'hello', {}) }));
    await this.flush(device);
  }
  private attach(link: NearbyLink, expected?: string): void {
    this.readers.get(link)?.();
    const stopData = link.receive((wire) => {
      void this.inbox.run(async () => {
        try {
          this.assertActive();
          if (wire.length > MAX_FRAME) throw new Error('Nearby frame is too large');
          const header = JSON.parse(text(wire)) as { from?: string; to?: string };
          // BLE peripheral notifications are broadcast to subscribers; only the addressed phone opens them.
          if (header.to !== this.crypto.identity.device_id) return;
          if (!header.from || (expected && header.from !== expected)) throw new Error('Unexpected nearby sender');
          const peer = await this.peer(header.from);
          const packet = this.crypto.open(peer, wire);
          link.markAuthenticated?.();
          this.remember(peer.device_id, link);
          if (packet.kind === 'receipt') {
            const prior = await this.store.get(packet.id);
            if (!prior || !prior.outgoing || prior.peer_device !== peer.device_id || !this.crypto.verifyReceipt(prior, packet.signature, peer)) throw new Error('Invalid nearby receipt');
            await this.store.receipt(packet.id, packet.signature);
            if (prior.kind === 'bundle') await this.store.synced(prior.id, 'local:sent-bundle');
            return;
          }
          const delivery = packet.delivery;
          const content = JSON.parse(delivery.body) as Content;
          this.validate(content);
          if (content.kind === 'hello') { await this.flush(peer.device_id); return; }
          if (['signal', 'live', 'share_chunk', 'share_need', 'share_done'].includes(content.kind)) {
            if ((['signal', 'live'].includes(content.kind) && link.medium !== 'wifi') || Math.abs(Date.now() - Date.parse(content.created_at)) > 60_000) throw new Error('Expired or unsupported nearby event');
            if (this.volatileIds.has(content.id)) return;
            this.volatileIds.add(content.id);
            if (this.volatileIds.size > 4096) this.volatileIds.delete(this.volatileIds.values().next().value!);
            for (const listener of this.listeners) listener({ content, medium: link.medium });
            return;
          }
          if (content.kind === 'share') {
            // Shares require explicit receiver acceptance before signing a receipt or downloading files.
            const added = await this.store.put(delivery, peer.device_id, false);
            this.assertActive();
            if (added) for (const listener of this.listeners) listener({ content, medium: link.medium });
            return;
          }
          const receipt = this.crypto.receipt(delivery);
          const added = await this.store.put({ ...delivery, receipt }, peer.device_id, false);
          this.assertActive();
          await link.send(this.crypto.seal(peer, { kind: 'receipt', id: content.id, signature: receipt }));
          if (added) for (const listener of this.listeners) listener({ content, medium: link.medium });
        } catch {
          this.detach(link);
          await link.close().catch(() => {});
        }
      });
    });
    const stopClosed = link.closed?.(() => this.detach(link));
    this.readers.set(link, () => { stopData(); stopClosed?.(); });
  }
  private detach(link: NearbyLink): void {
    this.readers.get(link)?.(); this.readers.delete(link);
    for (const [id, current] of this.links) if (current === link) {
      this.links.delete(id); for (const listener of this.closedListeners) listener(id);
    }
  }
  private validate(content: Content): void {
    if (content.kind === 'text' && (typeof content.payload.text !== 'string' || !content.payload.text.trim() || content.payload.text.length > 10000
      || Object.keys(content.payload).length !== 1)) throw new Error('Invalid nearby text');
    if (content.kind === 'bundle') {
      const bundle = content.payload.bundle as { kind?: string; title?: string; payload?: unknown } | undefined;
      if (!bundle || typeof bundle.title !== 'string' || !bundle.title.trim() || bundle.title.length > 200
        || !['quiz', 'notes', 'deck', 'worksheet', 'study_circle', 'assignment', 'progress_summary'].includes(bundle.kind ?? '')
        || !bundle.payload || typeof bundle.payload !== 'object' || Array.isArray(bundle.payload)) throw new Error('Invalid nearby classroom bundle');
    }
  }
  /** Explicitly sign and send a receipt after the receiver taps Accept on an incoming delivery (e.g. a share). */
  async acceptDelivery(id: string): Promise<string> {
    this.assertActive();
    const stored = await this.store.get(id);
    if (!stored || stored.outgoing) throw new Error('Incoming nearby delivery not found');
    const peer = await this.peer(stored.peer_device);
    const receipt = stored.receipt ?? this.crypto.receipt(stored);
    if (!stored.receipt) await this.store.receipt(id, receipt);
    const link = this.links.get(peer.device_id);
    if (link) {
      try { await link.send(this.crypto.seal(peer, { kind: 'receipt', id, signature: receipt })); }
      catch { /* Peer may be out of range; receipt stays recorded locally. */ }
    }
    return receipt;
  }
  async send(device: string, kind: Content['kind'], payload: Content['payload'], id?: string): Promise<string> {
    const peer = await this.peer(device);
    const delivery = this.crypto.create(peer, kind, payload, id);
    const content = JSON.parse(delivery.body) as Content;
    this.validate(content);
    const ephemeral = ['signal', 'live', 'hello', 'share_chunk', 'share_need', 'share_done'].includes(kind);
    let link = this.links.get(device);
    if (['signal', 'live'].includes(kind) && link?.medium !== 'wifi') throw new Error('Calls and live quizzes require a local Wi-Fi connection');
    if (ephemeral && !link) throw new Error('Nearby peer is out of range');
    if (kind === 'share' && link?.medium === 'ble' && largeShare(payload)) link = undefined;
    const wire = this.crypto.seal(peer, { kind: 'content', delivery });
    if (link?.medium === 'ble' && wire.length > BLE_LIMIT) {
      if (kind === 'share') link = undefined; else throw new Error('Use Wi-Fi for this larger message or classroom bundle');
    }
    if (!ephemeral) await this.store.put(delivery, device, true);
    this.assertActive();
    if (link) {
      try { await link.send(wire); }
      catch (error) { this.detach(link); await link.close().catch(() => {}); if (ephemeral) throw error; }
    }
    return content.id;
  }
  async flush(device: string): Promise<void> {
    const peer = await this.peer(device);
    const link = this.links.get(device);
    if (!link) return;
    for (const delivery of await this.store.pending()) {
      if (delivery.outgoing && !delivery.receipt && delivery.peer_device === device) {
        this.assertActive();
        const wire = this.crypto.seal(peer, { kind: 'content', delivery: { body: delivery.body, signature: delivery.signature } });
        if (link.medium === 'ble' && wire.length > BLE_LIMIT) continue;
        if (link.medium === 'ble' && delivery.kind === 'share' && largeShare((JSON.parse(delivery.body) as Content).payload)) continue;
        await link.send(wire);
      }
    }
  }
  async synchronize(server: NearbyReconciler): Promise<void> {
    for (const delivery of await this.store.pending()) {
      this.assertActive();
      if (delivery.synced || !delivery.receipt || delivery.kind === 'share' || (delivery.kind === 'bundle' && delivery.outgoing)) continue;
      if (!await this.isPaired(delivery.peer_device)) continue;
      const peer = await this.peer(delivery.peer_device);
      const content = JSON.parse(delivery.body) as Content;
      if (peer.user_id !== (delivery.outgoing ? content.to_user : content.from_user)) throw new Error('Nearby journal identity mismatch');
      const result = await server.reconcile({ body: delivery.body, signature: delivery.signature, receipt: delivery.receipt });
      this.assertActive();
      await this.store.synced(delivery.id, result.conversation_id ?? result.share_id ?? result.id);
    }
  }
  async block(user: string, persist = true): Promise<void> {
    if (persist) await this.store.block(user);
    for (const [device, link] of this.links) {
      const cert = await this.store.peer(device);
      if (cert && (JSON.parse(cert.body) as Identity).user_id === user) {
        this.links.delete(device); this.readers.get(link)?.(); this.readers.delete(link); await link.close();
        for (const listener of this.closedListeners) listener(device);
      }
    }
  }
  async close(): Promise<void> {
    for (const device of this.links.keys()) for (const listener of this.closedListeners) listener(device);
    for (const stop of this.readers.values()) stop();
    const links = new Set([...this.links.values(), ...this.readers.keys()]);
    this.readers.clear(); this.links.clear(); this.volatileIds.clear();
    this.peerCache.clear();
    await Promise.allSettled([...links].map((link) => link.close()));
  }
}

function largeShare(payload: Content['payload']): boolean {
  const manifest = payload.manifest as { files?: { size: number }[] } | undefined;
  return (manifest?.files ?? []).reduce((total, file) => total + file.size, 0) > 16 * 1024;
}
