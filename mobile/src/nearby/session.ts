/* One shared nearby session for the Nearby screens (S97 pairing, S98 share): prepares this phone's nearby identity
   once (prepareNearby), keeps it while the app runs, and lists paired phones and transfers. Nothing is sent to a
   nearby phone until the person confirms on screen. */
import { getMobileRuntime } from '@/runtime';
import type { Identity } from './crypto';
import { prepareNearby } from './native';

export type Nearby = Awaited<ReturnType<typeof prepareNearby>>;
let current: { scope: string; nearby: Promise<Nearby> } | null = null;

export async function getNearby(): Promise<Nearby> {
  const rt = await getMobileRuntime();
  await rt.api.restore();
  const scope = rt.api.scope;
  if (!scope) throw new Error('Sign in to STEER to use nearby.');
  if (!current || current.scope !== scope) {
    try { await rt.api.request('/v1/people/me'); }
    catch (e) { if (/409/.test(String((e as Error).message))) throw new Error('Choose your STEER ID first. Nearby uses it to pair phones.'); }
    const nearby = rt.store.nearby(scope).then((store) => prepareNearby(rt.api, store)).catch((e: unknown) => {
      const m = e instanceof Error ? e.message : '';
      throw new Error(/not a function|undefined|native|secure storage/i.test(m) ? 'Nearby works in the STEER phone app, not in a browser preview.' : m || 'Nearby could not start. Try again.');
    });
    current = { scope, nearby };
    nearby.catch(() => { if (current?.nearby === nearby) current = null; });
  }
  return current.nearby;
}

/* Paired phones with a valid certificate. */
export async function pairedPeers(): Promise<Identity[]> {
  const rt = await getMobileRuntime();
  const scope = rt.api.scope;
  if (!scope) return [];
  const store = await rt.store.nearby(scope);
  const nb = await getNearby();
  const out: Identity[] = [];
  for (const cert of await store.peers()) {
    try { out.push(nb.inspectPairing(JSON.stringify({ v: 1, certificate: cert })).identity); } catch { /* expired or invalid */ }
  }
  return out;
}

/* Stop discovery and close this phone's nearby links. The next getNearby() starts fresh. */
export async function stopNearby(): Promise<void> {
  const was = current;
  current = null;
  if (was) await (await was.nearby).dispose().catch(() => {});
}
