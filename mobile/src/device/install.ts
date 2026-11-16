import { INSTALL_KEY, getInstallId } from './device';
import type { ActivationStorage } from './activation';

export interface InstallMarker { read(): Promise<string | null>; write(value: string): Promise<void> }

/** App files disappear on uninstall; iOS Keychain may survive. Never reuse those leftover credentials as activation. */
export async function ensureInstallMarker(storage: ActivationStorage, marker: InstallMarker, randomId: () => string): Promise<void> {
  const [saved, local] = await Promise.all([storage.get(INSTALL_KEY), marker.read()]);
  if (saved && /^[A-Za-z0-9_-]{8,64}$/.test(saved) && saved === local) return;
  await storage.remove('steer.session.v1');
  await storage.remove(INSTALL_KEY);
  const install = await getInstallId(storage, randomId);
  await marker.write(install);
}
