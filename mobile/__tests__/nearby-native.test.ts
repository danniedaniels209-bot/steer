import { EventEmitter } from 'node:events';
import { BleTransport } from '../src/nearby/ble';
import { WifiTransport } from '../src/nearby/wifi';
import { frame, FrameReader } from '../src/nearby/framing';
import { bytes, text } from '../src/nearby/crypto';
import type { NearbyLink, NearbyPeer } from '../src/nearby/transport';

function bluetooth() {
  const handlers = new Map<string, (data: unknown) => void>();
  const module = { requestBluetoothPermission: jest.fn(async () => true), isBluetoothEnabled: jest.fn(async () => true),
    getCapabilities: jest.fn(async () => ({ supportsBleCentral: true, supportsBlePeripheral: true })),
    addEventListener: jest.fn((name: string, callback: (event: unknown) => void) => { handlers.set(name, callback); return () => { handlers.delete(name); }; }),
    setServices: jest.fn(), startAdvertising: jest.fn(), stopAdvertising: jest.fn(), startScan: jest.fn(), stopScan: jest.fn(),
    connect: jest.fn(async (_id: string) => {}), disconnect: jest.fn(), discoverServices: jest.fn(async () => []),
    subscribeToCharacteristic: jest.fn(async () => {}), writeCharacteristic: jest.fn(async (_id: string, _service: string, _characteristic: string, _value: string, _type: string) => {}),
    updateCharacteristicValue: jest.fn(async (_service: string, _characteristic: string, _value: string, _notify: boolean) => {}) };
  const transport = new BleTransport(module as unknown as ConstructorParameters<typeof BleTransport>[0], 'STEER-test');
  return { module, transport, emit: (event: string, value: unknown) => handlers.get(event)?.(value) };
}

test('BLE requests central/peripheral permissions, fragments into20-byte writes and reports disconnection', async () => {
  const { module, transport, emit } = bluetooth();
  const found: NearbyPeer[] = [];
  await transport.discover((peer) => found.push(peer), () => {});
  expect(module.requestBluetoothPermission).toHaveBeenCalledWith(['scan', 'connect', 'advertise']);
  emit('deviceFound', { id: 'radio-device', name: 'STEER-test' });
  const link = await transport.connect(found[0]!);
  await link.send(bytes('An encrypted frame would be transferred here.'));
  const packets = module.writeCharacteristic.mock.calls.map((call) => Buffer.from(call[3], 'hex'));
  expect(packets.length).toBeGreaterThan(1); expect(packets.every((part) => part.length <= 20)).toBe(true);
  const decoded: string[] = []; const reader = new FrameReader((data) => decoded.push(text(data)));
  packets.forEach((packet) => reader.push(packet));
  expect(decoded).toEqual(['An encrypted frame would be transferred here.']);
  const closed = jest.fn(); link.closed?.(closed);
  emit('connectionStateChanged', { deviceId: 'radio-device', state: 'disconnected' });
  expect(closed).toHaveBeenCalledTimes(1);
  await transport.close(); expect(module.stopAdvertising).toHaveBeenCalled();
});

test('BLE peripheral receives bounded write fragments and notifies subscribed centrals', async () => {
  const { module, transport, emit } = bluetooth();
  let incoming: NearbyLink | undefined;
  await transport.discover(() => {}, (link) => { incoming = link; });
  const characteristic = '4ad4a6d2-3f4a-477c-9832-5e0d8f7654d8';
  emit('peripheralSubscribed', { centralId: 'phone', characteristicUUID: characteristic });
  const received: string[] = []; incoming!.receive((data) => received.push(text(data)));
  const encoded = frame(bytes('incoming frame'));
  for (let offset = 0; offset < encoded.length; offset += 5) emit('peripheralWriteRequest', {
    centralId: 'phone', characteristicUUID: characteristic, value: Buffer.from(encoded.slice(offset, offset + 5)).toString('hex'),
  });
  expect(received).toEqual(['incoming frame']);
  await incoming!.send(bytes('reply'));
  expect(module.updateCharacteristicValue).toHaveBeenCalledWith(expect.any(String), characteristic, expect.any(String), true);
  await transport.close();
});

test('BLE does not claim availability without peripheral capability or permission', async () => {
  const first = bluetooth(); first.module.requestBluetoothPermission.mockResolvedValue(false);
  await expect(first.transport.discover(() => {}, () => {})).rejects.toThrow('permission');
  expect(first.module.startAdvertising).not.toHaveBeenCalled();
  const second = bluetooth(); second.module.getCapabilities.mockResolvedValue({ supportsBleCentral: true, supportsBlePeripheral: false });
  await expect(second.transport.discover(() => {}, () => {})).rejects.toThrow('Wi-Fi');
});

test('Wi-Fi uses a local listener/mDNS, ignores public results and closes sockets/discovery', async () => {
  class Socket extends EventEmitter {
    remoteAddress = '192.168.1.7'; remotePort = 12345;
    setTimeout() { return this; }
    write(_data: unknown, _encoding: unknown, callback: (error?: Error) => void) { callback(); return true; }
    destroy() { this.emit('close'); }
  }
  class Server extends EventEmitter {
    listen(_options: unknown, callback: () => void) { callback(); return this; }
    address() { return { port: 12345 }; }
    close() { this.emit('close'); }
  }
  const server = new Server();
  const tcp = { createServer: jest.fn(() => server), createConnection: jest.fn(() => {
    const socket = new Socket(); queueMicrotask(() => socket.emit('connect')); return socket;
  }) };
  class Discovery extends EventEmitter {
    checkLocalNetworkAccess = jest.fn(async () => 'granted');
    publishService = jest.fn(async () => ({ name: 'test-instance' }));
    unpublishService = jest.fn(async () => null);
    scan = jest.fn(); stop = jest.fn(); removeDeviceListeners = jest.fn(); addDeviceListeners = jest.fn();
  }
  const discovery = new Discovery();
  const transport = new WifiTransport(tcp as unknown as ConstructorParameters<typeof WifiTransport>[0],
    discovery as unknown as ConstructorParameters<typeof WifiTransport>[1], 'test-instance', 'a'.repeat(32));
  const found: NearbyPeer[] = [];
  await transport.discover((peer) => found.push(peer), () => {});
  discovery.emit('resolved', { name: 'other', fullName: 'other.local', port: 2222, addresses: ['8.8.8.8'], txt: {} });
  discovery.emit('resolved', { name: 'other', fullName: 'other.local', port: 2222, addresses: ['192.168.1.7'], txt: { device: 'b'.repeat(32) } });
  expect(found).toHaveLength(1); expect(found[0]?.device).toBe('b'.repeat(32));
  expect(discovery.publishService).toHaveBeenCalledWith(expect.objectContaining({ type: 'steer-nearby', port: 12345 }));
  const link = await transport.connect(found[0]!); await link.send(bytes('encrypted frame'));
  await transport.close();
  expect(discovery.stop).toHaveBeenCalled(); expect(discovery.removeDeviceListeners).toHaveBeenCalled();
});
