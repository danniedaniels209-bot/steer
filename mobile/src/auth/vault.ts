import * as SecureStore from 'expo-secure-store';
import type { Session } from '../api/types';

export interface SessionVault {
  read(): Promise<Session | null>;
  write(session: Session | null): Promise<void>;
}

export const SESSION_KEY = 'steer.session.v1';
const KEY = SESSION_KEY;
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

export function isSession(value: unknown): value is Session {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<Session>;
  return typeof row.access_token === 'string' && !!row.access_token
    && typeof row.refresh_token === 'string' && !!row.refresh_token
    && typeof row.serverUrl === 'string' && row.token_type === 'bearer'
    && typeof row.user?.id === 'string' && !!row.user.id;
}

/** Native only. Never fall back to AsyncStorage, browser storage, or SQLite for tokens. */
export class SecureSessionVault implements SessionVault {
  async read(): Promise<Session | null> {
    if (!await SecureStore.isAvailableAsync()) throw new Error('Secure credential storage is unavailable');
    const raw = await SecureStore.getItemAsync(KEY, options);
    if (!raw) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isSession(parsed)) return parsed;
    } catch { /* Remove invalid/old-format records without reflecting their contents. */ }
    await SecureStore.deleteItemAsync(KEY, options);
    return null;
  }

  async write(session: Session | null): Promise<void> {
    if (!await SecureStore.isAvailableAsync()) throw new Error('Secure credential storage is unavailable');
    if (session) await SecureStore.setItemAsync(KEY, JSON.stringify(session), options);
    else await SecureStore.deleteItemAsync(KEY, options);
  }
}
