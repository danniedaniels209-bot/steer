/* In-memory stand-ins for the phone's native Expo modules (secure storage, crypto, app-private files).
   Kept free of src/nearby imports so jest.mock factories can require it without import cycles. */
import { createHash, randomBytes, randomUUID } from 'node:crypto';

const secrets = new Map<string, string>();
export const secureStore = {
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
  secrets,
  isAvailableAsync: async () => true,
  getItemAsync: async (key: string) => secrets.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => { secrets.set(key, value); },
  deleteItemAsync: async (key: string) => { secrets.delete(key); },
};

export const expoCrypto = {
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  getRandomBytes: (size: number) => new Uint8Array(randomBytes(size)),
  randomUUID: () => randomUUID(),
  digest: async (_algorithm: string, data: Uint8Array) => {
    const value = createHash('sha256').update(data).digest();
    return value.buffer.slice(value.byteOffset, value.byteOffset + value.length);
  },
};

/** Phone storage: uri -> bytes. Writing past the end zero-fills, like a POSIX file. */
export const disk = new Map<string, Buffer>();
const folders = new Set<string>();
type Part = string | { uri: string };
function joined(parts: Part[], folder: boolean): string {
  let uri = '';
  for (const part of parts) {
    const value = typeof part === 'string' ? part : part.uri;
    uri = !uri ? value : uri.replace(/\/?$/, '/') + value.replace(/^\//, '');
  }
  return folder ? uri.replace(/\/?$/, '/') : uri.replace(/\/$/, '');
}
class Directory {
  readonly uri: string;
  constructor(...parts: Part[]) { this.uri = joined(parts, true); }
  get exists() { return folders.has(this.uri); }
  create() { folders.add(this.uri); }
}
class Handle {
  offset: number | null = 0;
  private open = true;
  constructor(private uri: string, private mode: string) {}
  private check() { if (!this.open) throw new Error('File handle is closed'); if (!disk.has(this.uri)) throw new Error('File missing'); }
  async readBytes(length: number): Promise<Uint8Array> {
    this.check();
    const data = disk.get(this.uri)!; const start = this.offset ?? 0;
    const out = new Uint8Array(data.subarray(start, start + length)); this.offset = start + out.length; return out;
  }
  async writeBytes(bytes: Uint8Array): Promise<void> {
    this.check(); if (this.mode === 'r') throw new Error('File opened read-only');
    const start = this.offset ?? 0; let data = disk.get(this.uri)!;
    if (data.length < start + bytes.length) data = Buffer.concat([data, Buffer.alloc(start + bytes.length - data.length)]);
    data.set(bytes, start); disk.set(this.uri, data); this.offset = start + bytes.length;
  }
  close() { this.open = false; }
}
class File {
  readonly uri: string;
  constructor(...parts: Part[]) { this.uri = joined(parts, false); }
  get exists() { return disk.has(this.uri); }
  get size() { return disk.get(this.uri)?.length ?? 0; }
  create() { if (disk.has(this.uri)) throw new Error('File exists'); disk.set(this.uri, Buffer.alloc(0)); }
  async copy(destination: { uri: string }) {
    if (!disk.has(this.uri)) throw new Error('Source missing');
    disk.set(destination.uri, Buffer.from(disk.get(this.uri)!));
  }
  open(mode: string) { if (!disk.has(this.uri)) throw new Error('File missing'); return new Handle(this.uri, mode); }
  async bytes() { return new Uint8Array(disk.get(this.uri)!); }
  async delete() { disk.delete(this.uri); }
}
export const fileSystem = {
  Directory, File, FileMode: { ReadWrite: 'rw', ReadOnly: 'r' },
  Paths: { document: new Directory('file:///data/user/0/app.steer/files/') },
};
export const appState = { AppState: { addEventListener: () => ({ remove() {} }) } };
