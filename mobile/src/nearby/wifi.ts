import { Buffer } from 'buffer';
import type Tcp from 'react-native-tcp-socket';
import type Zeroconf from 'react-native-zeroconf';
import type { Service } from 'react-native-zeroconf';
import { FrameReader, frame } from './framing';
import type { NearbyLink, NearbyPeer, NearbyTransport } from './transport';

type Socket = ReturnType<typeof Tcp.createConnection>;
export function localAddress(host: string): boolean {
  const parts = host.split('.').map(Number);
  if (parts.length === 4 && parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) {
    return parts[0] === 10 || (parts[0] === 172 && parts[1]! >= 16 && parts[1]! <= 31)
      || (parts[0] === 192 && parts[1] === 168) || (parts[0] === 169 && parts[1] === 254);
  }
  return /^(fe80:|f[cd][0-9a-f]{2}:)[0-9a-f:%a-z0-9]+$/i.test(host);
}

/** Same LAN/hotspot, Bonjour/mDNS discovery and bounded TCP frames. No Internet endpoint. */
export class WifiTransport implements NearbyTransport {
  readonly medium = 'wifi' as const;
  private server: ReturnType<typeof Tcp.createServer> | null = null;
  private links = new Set<NearbyLink>();
  private advertised = false;
  private publishedName: string | null = null;
  private nativeListeners = true;
  constructor(private tcp: typeof Tcp, private zeroconf: Zeroconf, private instanceName: string, private deviceId?: string) {}

  private link(socket: Socket): NearbyLink {
    const listeners = new Set<(data: Uint8Array) => void>();
    const closing = new Set<() => void>();
    const link: NearbyLink = { id: `wifi:${socket.remoteAddress ?? ''}:${socket.remotePort ?? ''}`, medium: 'wifi',
      send: (data) => new Promise<void>((resolve, reject) => {
        try { socket.write(Buffer.from(frame(data)), undefined, (error) => error ? reject(error) : resolve()); }
        catch (error) { reject(error); }
      }),
      receive(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
      closed(listener) { closing.add(listener); return () => { closing.delete(listener); }; },
      close: async () => { socket.destroy(); listeners.clear(); this.links.delete(link); },
    };
    const reader = new FrameReader((data) => { for (const listener of listeners) listener(data); });
    socket.on('data', (data) => { try { reader.push(typeof data === 'string' ? Buffer.from(data) : data); } catch { void link.close(); } });
    socket.on('error', () => { void link.close(); });
    socket.on('close', () => { for (const listener of closing) listener(); closing.clear(); listeners.clear(); this.links.delete(link); });
    socket.setTimeout(120_000, () => { void link.close(); });
    this.links.add(link);
    return link;
  }
  async discover(listener: (peer: NearbyPeer) => void, incoming: (link: NearbyLink) => void): Promise<void> {
    if (this.server) throw new Error('Nearby Wi-Fi is already running');
    if (!this.nativeListeners) { this.zeroconf.addDeviceListeners(); this.nativeListeners = true; }
    if (await this.zeroconf.checkLocalNetworkAccess({ type: 'steer-nearby', protocol: 'tcp', request: true }) === 'denied') throw new Error('Local network permission was denied');
    this.server = this.tcp.createServer((socket) => {
      if (this.links.size >= 8 || !localAddress(socket.remoteAddress ?? '')) { socket.destroy(); return; }
      incoming(this.link(socket));
    });
    const server = this.server;
    server.on('error', () => { void this.close(); });
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Nearby Wi-Fi listener timed out')), 10_000);
      server.once('error', (error) => { clearTimeout(timer); reject(error); });
      server.listen({ port: 0, host: '0.0.0.0' }, () => { clearTimeout(timer); resolve(); });
    }).catch(async (error: unknown) => { await this.close(); throw error; });
    const address = server.address();
    if (!address || typeof address === 'string') { await this.close(); throw new Error('Nearby listener has no port'); }
    this.zeroconf.on('resolved', (service: Service) => {
      const host = service.addresses.find(localAddress);
      if (host && service.name !== this.instanceName && (!this.deviceId || service.txt.device !== this.deviceId) && service.port >= 1 && service.port <= 65535) {
        listener({ id: service.fullName, medium: 'wifi', name: service.name, host, port: service.port,
          device: /^[a-f0-9]{32}$/.test(service.txt.device ?? '') ? service.txt.device : undefined });
      }
    });
    this.zeroconf.on('error', () => { /* A failed resolution does not authenticate a peer or send any data. */ });
    const published = await this.zeroconf.publishService({ type: 'steer-nearby', protocol: 'tcp', domain: 'local.', name: this.instanceName, port: address.port, txt: { v: '1', ...(this.deviceId ? { device: this.deviceId } : {}) } });
    this.publishedName = published.name;
    this.advertised = true;
    this.zeroconf.scan({ type: 'steer-nearby', protocol: 'tcp', domain: 'local.' });
  }
  async connect(peer: NearbyPeer): Promise<NearbyLink> {
    if (peer.medium !== 'wifi' || !peer.host || !localAddress(peer.host) || !peer.port || peer.port < 1 || peer.port > 65535 || this.links.size >= 8) {
      throw new Error('Choose a nearby local Wi-Fi address');
    }
    return new Promise<NearbyLink>((resolve, reject) => {
      const socket = this.tcp.createConnection({ host: peer.host!, port: peer.port! }, () => {});
      const timer = setTimeout(() => { socket.destroy(); reject(new Error('Nearby connection timed out')); }, 10_000);
      socket.once('error', (error) => { clearTimeout(timer); socket.destroy(); reject(error); });
      socket.once('connect', () => { clearTimeout(timer); resolve(this.link(socket)); });
    });
  }
  async close(): Promise<void> {
    this.zeroconf.stop();
    if (this.advertised && this.publishedName) await this.zeroconf.unpublishService(this.publishedName).catch(() => null);
    this.advertised = false;
    this.zeroconf.removeAllListeners();
    this.zeroconf.removeDeviceListeners();
    this.nativeListeners = false;
    await Promise.allSettled([...this.links].map((link) => link.close()));
    this.server?.close(); this.server = null;
  }
}
