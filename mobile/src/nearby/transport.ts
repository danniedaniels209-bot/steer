export type Medium = 'wifi' | 'ble';
export interface NearbyPeer { id: string; medium: Medium; host?: string; port?: number; name: string; device?: string; beacon?: string }
export interface NearbyLink {
  readonly id: string;
  readonly medium: Medium;
  send(data: Uint8Array): Promise<void>;
  receive(listener: (data: Uint8Array) => void): () => void;
  closed?(listener: () => void): () => void;
  /** Called once the first authenticated encrypted frame from a paired peer is verified. */
  markAuthenticated?(): void;
  close(): Promise<void>;
}
export interface NearbyTransport {
  readonly medium: Medium;
  discover(listener: (peer: NearbyPeer) => void, incoming: (link: NearbyLink) => void): Promise<void>;
  connect(peer: NearbyPeer): Promise<NearbyLink>;
  close(): Promise<void>;
}

/** Test transport passes byte copies between real protocol instances; no radio is simulated as working. */
export function mockLinkPair(medium: Medium = 'wifi'): [NearbyLink, NearbyLink] {
  const listeners = [new Set<(data: Uint8Array) => void>(), new Set<(data: Uint8Array) => void>()];
  const closing = [new Set<() => void>(), new Set<() => void>()];
  let closed = false;
  const make = (index: number): NearbyLink => ({ id: `mock-${index}`, medium,
    async send(data) { if (closed) throw new Error('Link closed'); for (const listener of listeners[1 - index]!) listener(data.slice()); },
    receive(listener) { listeners[index]!.add(listener); return () => { listeners[index]!.delete(listener); }; },
    closed(listener) { closing[index]!.add(listener); return () => { closing[index]!.delete(listener); }; },
    async close() { if (closed) return; closed = true; for (const set of closing) for (const listener of set) listener(); listeners.forEach((set) => set.clear()); },
  });
  return [make(0), make(1)];
}
