/* react-native-webrtc factory for internet calls, plus audio routing. Loaded lazily so web and tests never touch it. */
import { createElement, type ComponentType } from 'react';
import type { Candidate, IceServer, MediaPeer, PeerFactory } from './internet';

export type VideoViewProps = { streamURL: string; style?: object; objectFit?: 'contain' | 'cover'; mirror?: boolean; zOrder?: number };
let videoView: ComponentType<VideoViewProps> | null = null;
/** True once the WebRTC module (and its RTCView) has loaded. */
export function callVideoReady(): boolean { return videoView !== null; }
/** Renders a WebRTC stream URL; nothing until the WebRTC module has loaded. */
export function CallVideo(props: VideoViewProps) { return videoView ? createElement(videoView, props) : null; }

export async function nativePeerFactory(): Promise<PeerFactory> {
  const rtc = await import('react-native-webrtc');
  videoView = rtc.RTCView as unknown as ComponentType<VideoViewProps>;
  return { async create(video: boolean, iceServers: IceServer[], events, options) {
    const { Platform, PermissionsAndroid } = await import('react-native');
    if (Platform.OS === 'android') {
      const needed = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, ...(video ? [PermissionsAndroid.PERMISSIONS.CAMERA] : [])];
      const granted = await PermissionsAndroid.requestMultiple(needed);
      if (needed.some((p) => granted[p] !== PermissionsAndroid.RESULTS.GRANTED)) throw new Error(video ? 'Allow the microphone and camera for STEER to join the call' : 'Allow the microphone for STEER to join the call');
    }
    const stream = await rtc.mediaDevices.getUserMedia({ audio: true, video: video ? { facingMode: 'user' } : false });
    const pc = new rtc.RTCPeerConnection({ iceServers, ...(options?.iceTransportPolicy ? { iceTransportPolicy: options.iceTransportPolicy } : {}) });
    let closed = false;
    const close = () => {
      if (closed) return; closed = true;
      stream.getTracks().forEach((t) => t.stop());
      pc.close();
    };
    try { stream.getTracks().forEach((t) => pc.addTrack(t, stream)); } catch (error) { close(); throw error; }
    pc.addEventListener('icecandidate', (event) => { if (!closed && event.candidate) events.ice(event.candidate.toJSON() as Candidate); });
    pc.addEventListener('track', (event) => { if (!closed && event.streams[0]) events.remote(event.streams[0]); });
    pc.addEventListener('connectionstatechange', () => { if (!closed) events.state(pc.connectionState); });
    const peer: MediaPeer = {
      localStream: stream,
      async offer() { const d = await pc.createOffer({}); await pc.setLocalDescription(d); return { type: 'offer', sdp: d.sdp as string }; },
      async answer(offer) {
        await pc.setRemoteDescription(new rtc.RTCSessionDescription(offer));
        const d = await pc.createAnswer(); await pc.setLocalDescription(d); return { type: 'answer', sdp: d.sdp as string };
      },
      async accept(answer) { await pc.setRemoteDescription(new rtc.RTCSessionDescription(answer)); },
      async candidate(c) { await pc.addIceCandidate(new rtc.RTCIceCandidate(c)); },
      setMuted(muted) { stream.getAudioTracks().forEach((t) => { t.enabled = !muted; }); },
      setCamera(on) { stream.getVideoTracks().forEach((t) => { t.enabled = on; }); },
      close,
    };
    return peer;
  } };
}

/** Android only: earpiece (in-communication mode) or loudspeaker. Returns false where routing isn't supported. */
export async function routeCallAudio(speaker: boolean): Promise<boolean> {
  const { Platform } = await import('react-native');
  if (Platform.OS !== 'android') return false;
  const audio = await import('expo-audio');
  await audio.setAudioModeAsync({ shouldRouteThroughEarpiece: !speaker, playsInSilentMode: true });
  return true;
}

/** Back to normal media playback after a call. */
export async function resetCallAudio(): Promise<void> {
  const { Platform } = await import('react-native');
  if (Platform.OS !== 'android') return;
  const audio = await import('expo-audio');
  await audio.setAudioModeAsync({ shouldRouteThroughEarpiece: false });
}
