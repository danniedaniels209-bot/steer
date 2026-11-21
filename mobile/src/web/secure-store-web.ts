/* Web stand-in for expo-secure-store, used ONLY by the web build (see metro.config.js).
   Phones keep the real encrypted Keychain/Keystore storage. In a browser, values live in this site's
   localStorage, which other scripts on the same page could read: fine for testing STEER on your own PC,
   not for a public website. Keys are namespaced so they never clash with other localStorage use. */
const PREFIX = 'steer.secure.';
const area = (): Storage | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

export const AFTER_FIRST_UNLOCK = 0;
export const AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY = 1;
export const ALWAYS = 2;
export const WHEN_PASSCODE_SET_THIS_DEVICE_ONLY = 3;
export const ALWAYS_THIS_DEVICE_ONLY = 4;
export const WHEN_UNLOCKED = 5;
export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 6;

export async function isAvailableAsync(): Promise<boolean> { return area() !== null; }
export async function getItemAsync(key: string): Promise<string | null> { return area()?.getItem(PREFIX + key) ?? null; }
export async function setItemAsync(key: string, value: string): Promise<void> { area()?.setItem(PREFIX + key, value); }
export async function deleteItemAsync(key: string): Promise<void> { area()?.removeItem(PREFIX + key); }
export function getItem(key: string): string | null { return area()?.getItem(PREFIX + key) ?? null; }
export function setItem(key: string, value: string): void { area()?.setItem(PREFIX + key, value); }
export function canUseBiometricAuthentication(): boolean { return false; }
