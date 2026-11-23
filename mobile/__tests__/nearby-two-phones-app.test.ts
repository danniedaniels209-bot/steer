/* Two phones through the real app wiring, prepareNearby(): enrollment with the server, QR pairing, discovery and
   auto-connect, messages, file sharing with the native file code, and sync. Mocked: Expo native modules (in memory),
   the Wi-Fi/Bluetooth radios (simulated air) and the STEER API (a fake server that checks signatures). */
import nacl from 'tweetnacl';
import type { ApiClient } from '../src/api/client';
import { discoveryBeacon } from '../src/nearby/crypto';
import { prepareNearby } from '../src/nearby/native';
import { NearbyStore } from '../src/nearby/store';
import { NodeSqlite } from './helpers';
import { disk, secureStore } from './nearby-sim-expo';
import { Air, ether, FakeServer, random, settle, sha256, until } from './nearby-sim';

// Static imports of native.ts (CommonJS mocks):
jest.mock('expo-secure-store', () => require('./nearby-sim-expo').secureStore);
jest.mock('expo-crypto', () => require('./nearby-sim-expo').expoCrypto);
jest.mock('../src/nearby/wifi', () => ({ ...jest.requireActual('../src/nearby/wifi'),
  WifiTransport: function SimWifi(_tcp: unknown, _zeroconf: unknown, name: string, device: string) { return require('./nearby-sim').ether.wifi(name, device); } }));
jest.mock('../src/nearby/ble', () => ({ ...jest.requireActual('../src/nearby/ble'),
  BleTransport: function SimBle(_module: unknown, name: string) { return require('./nearby-sim').ether.ble(name); } }));
// native.ts loads these with `await import()`, which this Jest setup only runs with Node's VM modules
// (NODE_OPTIONS=--experimental-vm-modules); jest.mock does not reach dynamic imports, so mock them as ESM.
const vmModules = typeof (require('node:vm') as { SyntheticModule?: unknown }).SyntheticModule === 'function';
const esm = jest as unknown as { unstable_mockModule(name: string, factory: () => unknown): void };
if (vmModules) {
  const expo = require('./nearby-sim-expo') as typeof import('./nearby-sim-expo');
  esm.unstable_mockModule('expo-file-system', () => ({ ...expo.fileSystem, default: expo.fileSystem }));
  esm.unstable_mockModule('react-native', () => ({ ...expo.appState, default: expo.appState }));
  esm.unstable_mockModule('react-native-tcp-socket', () => ({ default: {} }));
  esm.unstable_mockModule('react-native-zeroconf', () => ({ default: class {} }));
  esm.unstable_mockModule('munim-bluetooth', () => ({ default: {} }));
}
const appTest = vmModules ? test : test.skip;
if (!vmModules) console.warn('nearby-two-phones-app: run with NODE_OPTIONS=--experimental-vm-modules (prepareNearby uses dynamic import)');

jest.setTimeout(120_000);

let server: FakeServer;
const booted: { close(): Promise<void> }[] = [];
beforeEach(() => { server = new FakeServer(); ether.air = new Air(); ether.labels.clear(); secureStore.secrets.clear(); });
afterEach(async () => { for (const p of booted.splice(0).reverse()) await p.close().catch(() => {}); });

async function boot(user: string, db = new NodeSqlite(), offline = false) {
  const api = server.api(user);
  const store = new NearbyStore(db, api.scope);
  const app = await prepareNearby(api as unknown as ApiClient, store, offline);
  const device = app.service.crypto.identity.device_id;
  ether.labels.set(device, user);
  ether.labels.set(discoveryBeacon(app.service.crypto.identity), user);
  const phone = { user, db, store, app, device, async close() { await app.dispose(); }, async shutdown() { await app.dispose(); await db.closeAsync(); } };
  booted.push({ close: phone.shutdown }); return phone;
}
type App = Awaited<ReturnType<typeof boot>>;
async function pairByQr(a: App, b: App) {
  const seenByA = a.app.inspectPairing(b.app.pairingQr), seenByB = b.app.inspectPairing(a.app.pairingQr);
  expect(seenByA.code).toBe(seenByB.code); // both screens show the same comparison code
  await a.app.service.pair(seenByA.certificate, seenByA.code);
  await b.app.service.pair(seenByB.certificate, seenByB.code);
}
const linked = (a: App, b: App) => a.app.service.medium(b.device) === 'wifi' && b.app.service.medium(a.device) === 'wifi';
const delivered = async (p: App, id: string) => Boolean((await p.store.get(id))?.receipt);

appTest('enroll, pair by QR, discover and auto-connect, message, share a file and sync — on two phones', async () => {
  const amara = await boot('amara'), bayo = await boot('bayo');
  expect([...server.devices.values()].map((d) => d.user).sort()).toEqual(['amara', 'bayo']); // proofs verified, certificates issued
  expect(JSON.stringify([...server.log])).not.toContain('secret');
  await pairByQr(amara, bayo);

  expect(await amara.app.start({ wifi: true, bluetooth: true })).toEqual({ enabled: ['wifi', 'ble'], errors: [] });
  expect(await bayo.app.start({ wifi: true, bluetooth: true })).toEqual({ enabled: ['wifi', 'ble'], errors: [] });
  const amaraBeacon = discoveryBeacon(amara.app.service.crypto.identity);
  expect(amaraBeacon).not.toBe(amara.device);
  expect(amaraBeacon.slice(0, 12)).not.toBe(amara.device.slice(0, 12));
  await until(() => linked(amara, bayo), 'auto-connected over Wi-Fi');

  const hello = await amara.app.service.send(bayo.device, 'text', { text: 'Found you nearby!' });
  await new Promise((resolve) => setTimeout(resolve, 5));
  const reply = await bayo.app.service.send(amara.device, 'text', { text: 'Same Wi-Fi, no Internet needed' });
  await until(async () => await delivered(amara, hello) && await delivered(bayo, reply), 'messages delivered');

  // A real file through NativeShareFiles (app-private storage, chunked reads/writes at offsets).
  const pdf = random(120_000);
  disk.set('file:///storage/emulated/0/Download/plan.pdf', Buffer.from(pdf));
  const shareId = await amara.app.shares.send(bayo.device, 'Plan', [{ kind: 'document', title: 'Plan', data: {}, fileIndexes: [0] }],
    [{ uri: 'file:///storage/emulated/0/Download/plan.pdf', name: 'plan.pdf', mime: 'application/pdf' }]);
  await until(async () => (await bayo.app.shares.pendingOffers()).some((t) => t.id === shareId), 'offer received');
  await bayo.app.shares.accept(shareId);
  await until(async () => (await bayo.app.shares.copies()).some((copy) => copy.id === shareId), 'file received');
  const copy = (await bayo.app.shares.copies()).find((c) => c.id === shareId)!;
  const savedAt = Object.values(copy.files)[0]!;
  expect(savedAt.startsWith('file:///data/user/0/app.steer/files/nearby/')).toBe(true); // never a peer-chosen path
  expect(sha256(disk.get(savedAt)!)).toBe(sha256(pdf));

  await amara.app.sync(); await bayo.app.sync();
  const room = server.rooms.get('direct-amara-bayo')!;
  expect(room.map((m) => m.text)).toEqual(['Found you nearby!', 'Same Wi-Fi, no Internet needed']);
  expect(server.shares.get(shareId)?.status).toBe('ready');
  expect(sha256(server.file(shareId, copy.manifest.files[0]!.id))).toBe(sha256(pdf));
  const page = await amara.app.fetchHistory('direct-amara-bayo');
  expect(page.messages).toHaveLength(2);
  expect((await amara.app.history('bayo', 'direct-amara-bayo')).map((m) => m.text)).toEqual(['Found you nearby!', 'Same Wi-Fi, no Internet needed']);
});

appTest('a phone paired AFTER discovery was switched on is connected the next time it is seen', async () => {
  const amara = await boot('amara'), bayo = await boot('bayo');
  await amara.app.start({ wifi: false, bluetooth: true }); await bayo.app.start({ wifi: false, bluetooth: true });
  await settle(40);
  expect(amara.app.service.medium(bayo.device)).toBeNull(); // strangers are never connected
  await pairByQr(amara, bayo); // people pair while the Nearby screen is already discovering
  ether.air.scan(); // the next Bluetooth advert (scanning runs with duplicates on)
  await until(() => amara.app.service.medium(bayo.device) === 'ble' && bayo.app.service.medium(amara.device) === 'ble', 'connected after pairing', 5_000);
});

appTest('the QR check refuses another server, an expired certificate, a wrong version and an oversized code', async () => {
  const amara = await boot('amara');
  const keys = { device_id: 'd'.repeat(32), sign_secret: Buffer.from(nacl.sign.keyPair().secretKey).toString('base64'), box_secret: Buffer.from(random(32)).toString('base64') };
  const now = Math.floor(Date.now() / 1000);
  const foreign = server.issue('dayo', keys, {}, nacl.sign.keyPair());
  const expired = server.issue('dayo', keys, { issued_at: now - 100 * 86400, expires_at: now - 1 });
  expect(() => amara.app.inspectPairing(JSON.stringify({ v: 1, certificate: foreign }))).toThrow('Untrusted');
  expect(() => amara.app.inspectPairing(JSON.stringify({ v: 1, certificate: expired }))).toThrow('expired');
  expect(() => amara.app.inspectPairing(JSON.stringify({ v: 2, certificate: server.issue('dayo', keys) }))).toThrow('Unsupported');
  expect(() => amara.app.inspectPairing('x'.repeat(4001))).toThrow('too large');
  expect(amara.app.inspectPairing(JSON.stringify({ v: 1, certificate: server.issue('dayo', keys) })).code).toMatch(/^[0-9A-F]{12}$/);
});

appTest('with the Internet gone, both phones still work from cached identities; sync waits for the server', async () => {
  const dbA = new NodeSqlite(), dbB = new NodeSqlite();
  let amara = await boot('amara', dbA), bayo = await boot('bayo', dbB);
  await pairByQr(amara, bayo);
  await amara.close(); await bayo.close(); // app restarts...
  server.offline = true; // ...with no Internet at all
  amara = await boot('amara', dbA, true); bayo = await boot('bayo', dbB, true);
  await amara.app.start({ wifi: true, bluetooth: false }); await bayo.app.start({ wifi: true, bluetooth: false });
  await until(() => linked(amara, bayo), 'connected offline');
  const id = await bayo.app.service.send(amara.device, 'text', { text: 'No signal here' });
  await until(() => delivered(bayo, id), 'delivered offline');
  await expect(bayo.app.sync()).rejects.toThrow('Network');
  server.offline = false;
  await bayo.app.sync();
  expect(server.rooms.get('direct-amara-bayo')!.map((m) => m.text)).toEqual(['No signal here']);
});

appTest('sync unpairs a phone the server revoked and applies server blocks, cutting the link at once', async () => {
  const amara = await boot('amara'), bayo = await boot('bayo'), chidi = await boot('chidi');
  await pairByQr(amara, bayo); await pairByQr(amara, chidi);
  for (const p of [amara, bayo, chidi]) await p.app.start({ wifi: true, bluetooth: false });
  await until(() => linked(amara, bayo) && linked(amara, chidi), 'all connected');

  server.devices.get(bayo.device)!.revoked = true; // e.g. Bayo's phone was reported lost
  server.blocks.set('amara', new Set(['chidi']));
  await amara.app.sync();
  expect(await amara.app.service.isPaired(bayo.device)).toBe(false);
  expect(await amara.store.blocked('chidi')).toBe(true);
  await until(() => amara.app.service.medium(bayo.device) === null && amara.app.service.medium(chidi.device) === null, 'links cut');
  await expect(amara.app.service.send(chidi.device, 'text', { text: 'hi' })).rejects.toThrow('blocked');
});
