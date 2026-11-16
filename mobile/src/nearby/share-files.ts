import type * as FileSystem from 'expo-file-system';
import type * as Crypto from 'expo-crypto';
import { Buffer } from 'buffer';

export interface ShareFiles {
  size(uri: string): Promise<number>;
  stage(uri: string, id: string): Promise<{ uri: string; size: number; sha256: string }>;
  allocate(transfer: string, file: string): Promise<string>;
  read(uri: string, offset: number, length: number): Promise<Uint8Array>;
  write(uri: string, offset: number, data: Uint8Array): Promise<void>;
  digest(uri: string): Promise<string>;
  remove(uri: string): Promise<void>;
}

/** App-private persistent files, never filenames supplied by a peer. No background/native build started. */
export class NativeShareFiles implements ShareFiles {
  constructor(private fs: typeof FileSystem, private crypto: typeof Crypto, private root: string) {}
  private path(transfer: string, file: string): string {
    if (!/^[a-f0-9]{32}$/.test(transfer) || !/^[a-f0-9]{32}$/.test(file)) throw new Error('Invalid share file ID');
    const directory = new this.fs.Directory(this.root, transfer);
    directory.create({ intermediates: true, idempotent: true });
    return new this.fs.File(directory, file).uri;
  }
  async size(uri: string): Promise<number> {
    if (!uri.startsWith('file://') && !uri.startsWith('content://')) throw new Error('Select a local file');
    const file = new this.fs.File(uri);
    if (!file.exists || file.size > 25 * 1024 * 1024) throw new Error('Shared files are limited to25MiB each');
    return file.size;
  }
  async stage(uri: string, id: string) {
    if (!uri.startsWith('file://') && !uri.startsWith('content://')) throw new Error('Select a local file');
    const source = new this.fs.File(uri);
    if (!source.exists || source.size > 25 * 1024 * 1024) throw new Error('Shared files are limited to25MiB each');
    const destination = new this.fs.File(this.path('0'.repeat(32), id));
    await source.copy(destination);
    return { uri: destination.uri, size: destination.size, sha256: await this.digest(destination.uri) };
  }
  async allocate(transfer: string, file: string): Promise<string> {
    const target = new this.fs.File(this.path(transfer, file));
    if (!target.exists) target.create();
    return target.uri;
  }
  async read(uri: string, offset: number, length: number): Promise<Uint8Array> {
    const handle = new this.fs.File(uri).open(this.fs.FileMode.ReadOnly);
    try { handle.offset = offset; return await handle.readBytes(length); } finally { handle.close(); }
  }
  async write(uri: string, offset: number, data: Uint8Array): Promise<void> {
    const handle = new this.fs.File(uri).open(this.fs.FileMode.ReadWrite);
    try { handle.offset = offset; await handle.writeBytes(data); } finally { handle.close(); }
  }
  async digest(uri: string): Promise<string> {
    const file = new this.fs.File(uri);
    if (file.size > 25 * 1024 * 1024) throw new Error('Shared file exceeds25MiB');
    return Buffer.from(await this.crypto.digest(this.crypto.CryptoDigestAlgorithm.SHA256, await file.bytes())).toString('hex');
  }
  async remove(uri: string): Promise<void> {
    if (!uri.startsWith(this.root.replace(/\/$/, '') + '/')) throw new Error('Refusing to remove a file outside nearby private storage');
    const file = new this.fs.File(uri); if (file.exists) await file.delete();
  }
}
