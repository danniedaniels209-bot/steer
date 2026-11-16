import { Buffer } from 'buffer';
import { MAX_FRAME } from './crypto';

export function frame(data: Uint8Array, limit = MAX_FRAME): Uint8Array {
  if (!data.length || data.length > limit) throw new Error('Invalid nearby frame size');
  const value = Buffer.alloc(data.length + 4);
  value.writeUInt32BE(data.length); value.set(data, 4);
  return value;
}
export class FrameReader {
  private pending = Buffer.alloc(0);
  constructor(private receive: (data: Uint8Array) => void, private limit = MAX_FRAME) {}
  push(data: Uint8Array): void {
    if (this.pending.length + data.length > this.limit * 2 + 8) throw new Error('Nearby stream exceeds buffer limit');
    this.pending = Buffer.concat([this.pending, data]);
    while (this.pending.length >= 4) {
      const length = this.pending.readUInt32BE(0);
      if (!length || length > this.limit) throw new Error('Invalid nearby frame length');
      if (this.pending.length < length + 4) return;
      const message = this.pending.subarray(4, length + 4);
      this.pending = this.pending.subarray(length + 4);
      this.receive(new Uint8Array(message));
    }
  }
}
