import { randomBytes } from 'node:crypto';
import nacl from 'tweetnacl';
import { b64, type Authority, type Certificate, type Identity, bytes, enrollment, newIdentity, NearbyCrypto, pairingCode } from '../src/nearby/crypto';
import { NearbyService } from '../src/nearby/service';
import { NearbyStore } from '../src/nearby/store';
import { NodeSqlite } from './helpers';

const authorityKey = nacl.sign.keyPair.fromSeed(new Uint8Array(32).fill(90));
export const authority: Authority = { realm: 'f'.repeat(64), public_key: b64(authorityKey.publicKey) };
export function identity(number: number) {
  const keys = newIdentity((size) => new Uint8Array(randomBytes(size)));
  const publicKeys = enrollment(keys);
  const profile: Identity = { v: 1, realm: authority.realm, user_id: `user-${number}`, handle: `user${number}`,
    device_id: keys.device_id, sign_key: publicKeys.sign_key, box_key: publicKeys.box_key,
    issued_at: Math.floor(Date.now() / 1000) - 5, expires_at: Math.floor(Date.now() / 1000) + 3600 };
  const body = JSON.stringify(profile);
  const certificate: Certificate = { body, signature: b64(nacl.sign.detached(bytes(body), authorityKey.secretKey)) };
  return { keys, profile, certificate, crypto: new NearbyCrypto(profile, keys, (size) => new Uint8Array(randomBytes(size))) };
}
export async function pairServices() {
  const a = identity(1), b = identity(2);
  const dbA = new NodeSqlite(), dbB = new NodeSqlite();
  const storeA = new NearbyStore(dbA, 'server:user-1'), storeB = new NearbyStore(dbB, 'server:user-2');
  await storeA.initialize(); await storeB.initialize();
  const left = new NearbyService(a.crypto, authority, storeA);
  const right = new NearbyService(b.crypto, authority, storeB);
  const code = pairingCode(a.profile, b.profile);
  await left.pair(b.certificate, code); await right.pair(a.certificate, code);
  return { a, b, left, right, storeA, storeB, dbA, dbB,
    async close() { await left.close(); await right.close(); await dbA.closeAsync(); await dbB.closeAsync(); } };
}
export async function waitFor(predicate: () => Promise<boolean> | boolean) {
  for (let i = 0; i < 500; i++) {
    if (await predicate()) return;
    await new Promise<void>((resolve) => setTimeout(resolve, 2));
  }
  throw new Error('Nearby condition did not settle');
}
