import type { NearbyEvent, NearbyService } from './service';
import { localAddress } from './wifi';

export interface Description { type: 'offer' | 'answer'; sdp: string }
export interface Candidate { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null }
export interface LocalRtcPeer {
  offer(): Promise<Description>;
  answer(offer: Description): Promise<Description>;
  accept(answer: Description): Promise<void>;
  candidate(candidate: Candidate): Promise<void>;
  close(): void;
}
export interface RtcFactory {
  create(video: boolean, ice: (candidate: Candidate) => void, remote: (stream: unknown) => void, ended: () => void): Promise<LocalRtcPeer>;
}
export function localCandidate(candidate: Candidate): boolean {
  const parts = candidate.candidate.trim().split(/\s+/);
  const host = parts[4] ?? '';
  return parts[6] === 'typ' && parts[7] === 'host' && Number(parts[5]) > 0 && Number(parts[5]) <= 65535
    && (localAddress(host) || /^[a-z0-9-]+\.local$/i.test(host));
}
export interface LocalCallState {
  status: 'idle' | 'ringing' | 'connecting' | 'active' | 'ended';
  id?: string; peer?: string; video?: boolean; incoming?: boolean; remoteStream?: unknown;
}

/** Nearby signalling only; no public ICE servers. A remote invite never opens the microphone. */
export class NearbyCalls {
  private current: LocalCallState = { status: 'idle' };
  private peer: LocalRtcPeer | null = null;
  private pendingIce: Candidate[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<(state: LocalCallState) => void>();
  private stopContent: () => void;
  private stopClosed: () => void;
  private handling = Promise.resolve();
  private generation = 0;
  constructor(private nearby: NearbyService, private rtc: RtcFactory, private newId: () => string) {
    this.stopContent = nearby.onContent((event) => {
      // hangup (not finish) so the other phone is told and does not wait 45 s with its media open.
      if (event.content.kind === 'signal') this.handling = this.handling.then(() => this.receive(event)).catch(() => this.hangup());
    });
    this.stopClosed = nearby.onPeerClosed((device) => { if (this.current.peer === device) this.finish(); });
  }
  get state(): LocalCallState { return this.current; }
  subscribe(listener: (state: LocalCallState) => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  private publish(state: LocalCallState): void { this.current = state; for (const listener of this.listeners) listener(state); }
  private arm(): void { if (this.timer) clearTimeout(this.timer); this.timer = setTimeout(() => { void this.hangup(); }, 45_000); }
  private async signal(type: string, extra: Record<string, unknown> = {}): Promise<void> {
    if (!this.current.peer || !this.current.id) throw new Error('No nearby call');
    await this.nearby.send(this.current.peer, 'signal', { call_id: this.current.id, type, ...extra });
  }
  async start(device: string, video = false): Promise<void> {
    this.nearby.assertActive();
    if (!['idle', 'ended'].includes(this.current.status)) throw new Error('A nearby call is already running');
    this.publish({ status: 'ringing', id: this.newId(), peer: device, video, incoming: false });
    try { await this.signal('invite', { video }); this.arm(); } catch (error) { this.finish(); throw error; }
  }
  private async createPeer(): Promise<LocalRtcPeer> {
    this.nearby.assertActive();
    const generation = this.generation;
    const peer = await this.rtc.create(Boolean(this.current.video),
      (candidate) => { if (generation === this.generation && localCandidate(candidate)) void this.signal('ice', { candidate }).catch(() => this.finish()); },
      (stream) => { if (generation === this.generation) {
        if (this.timer) clearTimeout(this.timer); this.timer = null;
        this.publish({ ...this.current, status: 'active', remoteStream: stream });
      } }, () => { if (generation === this.generation) this.finish(); });
    if (generation !== this.generation) { peer.close(); throw new Error('Nearby call was cancelled'); }
    this.peer = peer;
    return peer;
  }
  async accept(): Promise<void> {
    if (!this.current.incoming || this.current.status !== 'ringing') throw new Error('No incoming nearby call');
    this.publish({ ...this.current, status: 'connecting' });
    try { await this.createPeer(); await this.signal('accept'); this.arm(); }
    catch (error) { await this.hangup(); throw error; }
  }
  private async receive(event: NearbyEvent): Promise<void> {
    const { content, medium } = event;
    const data = content.payload;
    if (medium !== 'wifi' || typeof data.call_id !== 'string' || !/^[0-9a-f]{32}$/.test(data.call_id)) return;
    if (data.type === 'invite') {
      if (!['idle', 'ended'].includes(this.current.status) || typeof data.video !== 'boolean') return;
      this.publish({ status: 'ringing', id: data.call_id, peer: content.from_device, video: data.video, incoming: true });
      this.arm(); return;
    }
    if (this.current.id !== data.call_id || this.current.peer !== content.from_device || ['idle', 'ended'].includes(this.current.status)) return;
    if (data.type === 'hangup') { this.finish(); return; }
    if (data.type === 'accept' && !this.current.incoming && this.current.status === 'ringing') {
      this.publish({ ...this.current, status: 'connecting' });
      const peer = await this.createPeer(); await this.signal('offer', { description: await peer.offer() }); return;
    }
    if (data.type === 'ice') {
      const candidate = data.candidate as Candidate | undefined;
      if (!candidate || typeof candidate.candidate !== 'string' || candidate.candidate.length > 4096 || !localCandidate(candidate) || this.pendingIce.length >= 64) return;
      if (this.peer) await this.peer.candidate(candidate); else this.pendingIce.push(candidate);
    } else if ((data.type === 'offer' && this.current.incoming) || (data.type === 'answer' && !this.current.incoming)) {
      const description = data.description as Description | undefined;
      if (!description || description.type !== data.type || typeof description.sdp !== 'string' || description.sdp.length > 60_000 || !this.peer) return;
      if (data.type === 'offer') await this.signal('answer', { description: await this.peer.answer(description) });
      else await this.peer.accept(description);
      for (const candidate of this.pendingIce.splice(0)) await this.peer.candidate(candidate);
    }
  }
  private finish(): void {
    if (this.current.status === 'ended') return;
    this.generation += 1;
    if (this.timer) clearTimeout(this.timer); this.timer = null;
    const peer = this.peer; this.peer = null; peer?.close(); this.pendingIce = [];
    this.publish({ status: 'ended' });
  }
  async hangup(): Promise<void> {
    try { if (this.current.id) await this.signal('hangup'); } catch { /* Peer may already be out of range. */ }
    finally { this.finish(); }
  }
  async dispose(): Promise<void> { await this.hangup(); this.stopContent(); this.stopClosed(); this.listeners.clear(); }
}

export async function nativeRtcFactory(): Promise<RtcFactory> {
  const rtc = await import('react-native-webrtc');
  return { async create(video, ice, remote, ended) {
    const { Platform, PermissionsAndroid } = await import('react-native');
    if (Platform.OS === 'android') {
      const needed = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, ...(video ? [PermissionsAndroid.PERMISSIONS.CAMERA] : [])];
      const granted = await PermissionsAndroid.requestMultiple(needed);
      if (needed.some((permission) => granted[permission] !== PermissionsAndroid.RESULTS.GRANTED)) throw new Error('Call microphone/camera permission was denied');
    }
    const stream = await rtc.mediaDevices.getUserMedia({ audio: true, video });
    const pc = new rtc.RTCPeerConnection({ iceServers: [], iceCandidatePoolSize: 0, iceTransportPolicy: 'all' });
    const pending: Candidate[] = [];
    let remoteReady = false;
    let closed = false;
    const close = () => { if (closed) return; closed = true; stream.getTracks().forEach((track) => track.stop()); pc.close(); };
    try { stream.getTracks().forEach((track) => pc.addTrack(track, stream)); } catch (error) { close(); throw error; }
    pc.addEventListener('icecandidate', (event) => { if (event.candidate && localCandidate(event.candidate.toJSON())) ice(event.candidate.toJSON()); });
    pc.addEventListener('track', (event) => { if (event.streams[0]) remote(event.streams[0]); });
    pc.addEventListener('connectionstatechange', () => { if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) ended(); });
    const setRemote = async (description: Description) => {
      for (const line of description.sdp.split(/\r?\n/)) {
        if (line.startsWith('a=candidate:') && !localCandidate({ candidate: line.slice(2) })) throw new Error('Nearby calls accept only local host ICE candidates');
        if (line.startsWith('c=IN IP') && !['0.0.0.0', '::'].includes(line.split(' ')[2] ?? '') && !localAddress(line.split(' ')[2] ?? '')) throw new Error('Nearby call SDP has a nonlocal address');
      }
      await pc.setRemoteDescription(new rtc.RTCSessionDescription(description)); remoteReady = true;
      for (const candidate of pending.splice(0)) await pc.addIceCandidate(new rtc.RTCIceCandidate(candidate));
    };
    return {
      async offer() { const description = await pc.createOffer(); await pc.setLocalDescription(description); return { type: 'offer', sdp: description.sdp! }; },
      async answer(offer) { await setRemote(offer); const description = await pc.createAnswer(); await pc.setLocalDescription(description); return { type: 'answer', sdp: description.sdp! }; },
      accept: setRemote,
      async candidate(candidate) { if (!localCandidate(candidate)) throw new Error('Nonlocal ICE candidate'); if (remoteReady) await pc.addIceCandidate(new rtc.RTCIceCandidate(candidate)); else if (pending.length < 64) pending.push(candidate); },
      close,
    };
  } };
}
