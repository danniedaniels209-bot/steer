import { Buffer } from 'buffer';
import type * as Bluetooth from 'munim-bluetooth';
import { Mutex } from '../lib/mutex';
import { FrameReader, frame } from './framing';
import type { NearbyLink, NearbyPeer, NearbyTransport } from './transport';

const SERVICE = '71f271d0-8f4c-4c4d-8a2d-6f3a9497b41d';
const CHARACTERISTIC = '4ad4a6d2-3f4a-477c-9832-5e0d8f7654d8';
export const BLE_LIMIT = 8192;

/** BLE GATT central + peripheral. Small encrypted messages, never media. Foreground only. */
export class BleTransport implements NearbyTransport {
  readonly medium = 'ble' as const;
  private stops: (() => void)[] = [];
  private links = new Map<string, { link: NearbyLink; reader: FrameReader }>();
  private writer = new Mutex();
  private running = false;
  constructor(private bluetooth: typeof Bluetooth, private name: string, private handshakeTimeoutMs = 5_000, private idleTimeoutMs = 120_000) {}
  private make(id: string, central: boolean): NearbyLink {
    const key = `${central ? 'central' : 'peripheral'}:${id}`;
    const prior = this.links.get(key);
    if (prior) return prior.link;
    if (this.links.size >= 4) throw new Error('Too many Bluetooth peers');
    const listeners = new Set<(data: Uint8Array) => void>();
    const closing = new Set<() => void>();
    let closed = false;
    let handshakeTimer: ReturnType<typeof setTimeout> | null = null;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    const clearTimers = () => {
      if (handshakeTimer) { clearTimeout(handshakeTimer); handshakeTimer = null; }
      if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
    };
    const bumpIdle = () => {
      if (idleTimer) clearTimeout(idleTimer);
      if (!closed && this.idleTimeoutMs > 0) idleTimer = setTimeout(() => { void link.close(); }, this.idleTimeoutMs);
    };
    const link: NearbyLink = { id: key, medium: 'ble',
      send: (data) => this.writer.run(async () => {
        bumpIdle();
        const encoded = frame(data, BLE_LIMIT);
        for (let offset = 0; offset < encoded.length; offset += 20) {
          const chunk = Buffer.from(encoded.subarray(offset, offset + 20)).toString('hex');
          if (central) await this.bluetooth.writeCharacteristic(id, SERVICE, CHARACTERISTIC, chunk, 'write');
          else await this.bluetooth.updateCharacteristicValue(SERVICE, CHARACTERISTIC, chunk, true);
        }
      }),
      receive(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
      closed(listener) { closing.add(listener); return () => { closing.delete(listener); }; },
      markAuthenticated() { if (handshakeTimer) { clearTimeout(handshakeTimer); handshakeTimer = null; } bumpIdle(); },
      close: async () => { if (closed) return; closed = true; clearTimers(); if (central) this.bluetooth.disconnect(id);
        for (const listener of closing) listener(); closing.clear(); listeners.clear(); this.links.delete(key); },
    };
    if (!central && this.handshakeTimeoutMs > 0) {
      handshakeTimer = setTimeout(() => { void link.close(); }, this.handshakeTimeoutMs);
    }
    bumpIdle();
    const reader = new FrameReader((data) => { bumpIdle(); for (const listener of listeners) listener(data); }, BLE_LIMIT);
    this.links.set(key, { link, reader });
    return link;
  }
  private feed(key: string, value: string): void {
    const item = this.links.get(key);
    if (!item || !/^(?:[0-9a-f]{2}){1,256}$/i.test(value)) return;
    try { item.reader.push(new Uint8Array(Buffer.from(value, 'hex'))); } catch { void item.link.close(); }
  }
  async discover(listener: (peer: NearbyPeer) => void, incoming: (link: NearbyLink) => void): Promise<void> {
    if (this.running) throw new Error('Nearby Bluetooth is already running');
    if (!await this.bluetooth.requestBluetoothPermission(['scan', 'connect', 'advertise'])) throw new Error('Bluetooth permission is required');
    if (!await this.bluetooth.isBluetoothEnabled()) throw new Error('Turn on Bluetooth to use nearby messaging');
    const capabilities = await this.bluetooth.getCapabilities();
    if (!capabilities?.supportsBleCentral || !capabilities.supportsBlePeripheral) throw new Error('This phone cannot use both Bluetooth central and peripheral modes; use Wi-Fi');
    this.running = true;
    this.stops.push(this.bluetooth.addEventListener('deviceFound', (device) => {
      listener({ id: device.id, medium: 'ble', name: device.name ?? 'Nearby STEER' });
    }));
    this.stops.push(this.bluetooth.addEventListener('characteristicValueChanged', (event) => {
      if (event.characteristicUUID.toLowerCase() === CHARACTERISTIC) this.feed(`central:${event.deviceId}`, event.value);
    }));
    this.stops.push(this.bluetooth.addEventListener('peripheralSubscribed', (event) => {
      if (event.characteristicUUID.toLowerCase() === CHARACTERISTIC && this.links.size < 4) incoming(this.make(event.centralId, false));
    }));
    this.stops.push(this.bluetooth.addEventListener('peripheralWriteRequest', (event) => {
      if (event.characteristicUUID.toLowerCase() === CHARACTERISTIC) this.feed(`peripheral:${event.centralId}`, event.value);
    }));
    this.stops.push(this.bluetooth.addEventListener('peripheralUnsubscribed', (event) => {
      if (event.characteristicUUID.toLowerCase() === CHARACTERISTIC) void this.links.get(`peripheral:${event.centralId}`)?.link.close();
    }));
    this.stops.push(this.bluetooth.addEventListener('connectionStateChanged', (event) => {
      if (event.state === 'disconnected') void this.links.get(`central:${event.deviceId}`)?.link.close();
    }));
    this.bluetooth.setServices([{ uuid: SERVICE, characteristics: [{ uuid: CHARACTERISTIC,
      properties: ['write', 'notify'], permissions: ['write'], value: '' }] }]);
    this.bluetooth.startAdvertising({ serviceUUIDs: [SERVICE], localName: this.name });
    this.bluetooth.startScan({ serviceUUIDs: [SERVICE], allowDuplicates: true });
  }
  async connect(peer: NearbyPeer): Promise<NearbyLink> {
    if (peer.medium !== 'ble' || !this.running) throw new Error('Bluetooth discovery must be started first');
    await this.bluetooth.connect(peer.id);
    try {
      await this.bluetooth.discoverServices(peer.id);
      const link = this.make(peer.id, true);
      await this.bluetooth.subscribeToCharacteristic(peer.id, SERVICE, CHARACTERISTIC);
      return link;
    } catch (error) { this.bluetooth.disconnect(peer.id); throw error; }
  }
  async close(): Promise<void> {
    if (this.running) { this.bluetooth.stopScan(); this.bluetooth.stopAdvertising(); }
    this.running = false;
    this.stops.splice(0).forEach((stop) => stop());
    await Promise.allSettled([...this.links.values()].map((entry) => entry.link.close()));
  }
}
