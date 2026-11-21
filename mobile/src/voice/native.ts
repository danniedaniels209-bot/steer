import type { ApiClient } from '../api/client';
import { SpeechTypingUnavailable, VoiceSession, type AudioRecorder, type Speaker, type SpeechRecognizer } from './session';
import { ReplySpeaker, type AudioPlayback } from './reply-speaker';

/** Live microphone loudness for the voice screen's orb (0..1). Only read while listening; never stored or sent. */
const levelListeners = new Set<(v: number) => void>();
export const voiceLevel = {
  emit(v: number) { const c = Math.max(0, Math.min(1, v)); levelListeners.forEach((f) => f(c)); },
  subscribe(f: (v: number) => void) { levelListeners.add(f); return () => { levelListeners.delete(f); }; },
};

type RecognitionModule = typeof import('expo-speech-recognition').ExpoSpeechRecognitionModule;
type Audio = typeof import('expo-audio');
type Speech = typeof import('expo-speech');
type Files = typeof import('expo-file-system');
const cancelled = () => new Error('Voice capture cancelled');

export class NativeRecognizer implements SpeechRecognizer {
  private finish: ((error?: Error) => void) | null = null;
  constructor(private module: RecognitionModule | null) {}
  available(): boolean {
    try { return Boolean(this.module?.isRecognitionAvailable() && this.module.supportsOnDeviceRecognition()); }
    catch { return false; }
  }
  async listen(signal: AbortSignal, language: string): Promise<string> {
    const module = this.module;
    if (!module || !this.available()) throw new SpeechTypingUnavailable();
    if (signal.aborted) throw cancelled();
    const permission = await module.requestPermissionsAsync();
    if (signal.aborted) throw cancelled();
    if (!permission.granted) throw new Error('Speech permission is required');
    return new Promise<string>((resolve, reject) => {
      let heard = '';
      let done = false;
      const listeners: { remove(): void }[] = [];
      const finish = (error?: Error) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        signal.removeEventListener('abort', abort);
        listeners.forEach((listener) => listener.remove());
        this.finish = null;
        if (error) reject(error);
        else if (heard.trim()) resolve(heard.trim());
        else reject(new Error('No speech was heard'));
      };
      const abort = () => { module.abort(); finish(cancelled()); };
      const timer = setTimeout(() => { module.abort(); finish(new Error('Speech typing timed out')); }, 60_000);
      this.finish = finish;
      signal.addEventListener('abort', abort, { once: true });
      listeners.push(module.addListener('result', (event) => {
        if (event.isFinal) heard = event.results[0]?.transcript ?? heard;
      }));
      listeners.push(module.addListener('error', (event) => finish(
        ['language-not-supported', 'language-unavailable', 'service-not-allowed'].includes(event.error)
          ? new SpeechTypingUnavailable() : new Error('Speech typing could not finish'))));
      listeners.push(module.addListener('end', () => { voiceLevel.emit(0); finish(); }));
      // the speech engine reports loudness from about -2 (silent) to 10 (loud)
      listeners.push(module.addListener('volumechange', (event) => voiceLevel.emit((event.value + 2) / 12)));
      try { module.start({ lang: language, interimResults: false, continuous: false, requiresOnDeviceRecognition: true, volumeChangeEventOptions: { enabled: true, intervalMillis: 100 } }); }
      catch { finish(new Error('Speech typing could not start')); }
    });
  }
  stop(): void { this.module?.stop(); }
  cancel(): void {
    try { this.module?.abort(); } finally { this.finish?.(cancelled()); }
  }
}

export class NativeSpeaker implements Speaker {
  private finish: (() => void) | null = null;
  constructor(private speech: Speech) {}
  speak(text: string, signal: AbortSignal, language: string): Promise<void> {
    if (signal.aborted) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      let done = false;
      const finish = (error?: Error) => {
        if (done) return;
        done = true;
        signal.removeEventListener('abort', abort);
        this.finish = null;
        if (error) reject(error); else resolve();
      };
      const abort = () => { void this.stop().catch(() => {}); };
      this.finish = finish;
      signal.addEventListener('abort', abort, { once: true });
      try {
        this.speech.speak(text.slice(0, this.speech.maxSpeechInputLength), { language,
          onDone: () => finish(), onStopped: () => finish(), onError: () => finish(new Error('Speech playback failed')) });
      } catch { signal.removeEventListener('abort', abort); this.finish = null; reject(new Error('Speech playback failed')); }
    });
  }
  async stop(): Promise<void> {
    try { await this.speech.stop(); } finally { this.finish?.(); }
  }
}

let playbackFileSequence = 0;

/** Only authenticated MP3 bytes reach the native player; no token-bearing URL. */
export class NativeAudioPlayback implements AudioPlayback {
  private finish: (() => void) | null = null;
  constructor(private audio: Audio, private files: Files) {}

  async play(bytes: Uint8Array, signal: AbortSignal): Promise<void> {
    if (signal.aborted) return;
    const file = new this.files.File(this.files.Paths.cache, `steer-reply-${Date.now()}-${++playbackFileSequence}.mp3`);
    let player: ReturnType<Audio['createAudioPlayer']> | undefined;
    let listener: { remove(): void } | undefined;
    let loadTimer: ReturnType<typeof setTimeout> | undefined;
    let endTimer: ReturnType<typeof setTimeout> | undefined;
    let abort: (() => void) | undefined;
    let finish: (() => void) | undefined;
    try {
      file.create();
      await file.write(bytes);
      if (signal.aborted) return;
      await this.audio.setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (signal.aborted) return;
      player = this.audio.createAudioPlayer({ uri: file.uri });
      const currentPlayer = player;
      await new Promise<void>((resolve, reject) => {
        let done = false;
        const settle = (error?: Error) => {
          if (done) return;
          done = true;
          if (error) reject(error); else resolve();
        };
        finish = () => settle();
        this.finish = finish;
        abort = finish;
        signal.addEventListener('abort', abort, { once: true });
        loadTimer = setTimeout(() => settle(new Error('Speech audio did not load')), 10_000);
        endTimer = setTimeout(() => settle(new Error('Speech audio timed out')), 180_000);
        listener = currentPlayer.addListener('playbackStatusUpdate', (status) => {
          if (status.isLoaded) clearTimeout(loadTimer);
          if (status.error) settle(new Error('Speech audio playback failed'));
          else if (status.didJustFinish) settle();
        });
        if (signal.aborted) settle();
        else {
          try { currentPlayer.play(); }
          catch { settle(new Error('Speech audio could not start')); }
        }
      });
    } finally {
      clearTimeout(loadTimer);
      clearTimeout(endTimer);
      if (abort) signal.removeEventListener('abort', abort);
      if (this.finish === finish) this.finish = null;
      try { listener?.remove(); } catch { /* Native disposal is best effort. */ }
      try { player?.remove(); } catch { /* Always continue to remove private audio. */ }
      try { if (file.exists) await file.delete(); } catch { /* OS cache eviction remains available. */ }
    }
  }

  async stop(): Promise<void> { this.finish?.(); }
}

export class NativeRecorder implements AudioRecorder {
  private finish: ((cancel: boolean) => Promise<void>) | null = null;
  private stopping = false;
  constructor(private audio: Audio, private files: Files) {}
  async record(signal: AbortSignal): Promise<string> {
    this.stopping = false;
    if (signal.aborted) throw cancelled();
    const permission = await this.audio.AudioModule.requestRecordingPermissionsAsync();
    if (signal.aborted) throw cancelled();
    if (!permission.granted) throw new Error('Microphone permission is required');
    await this.audio.setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    const recorder = new this.audio.AudioModule.AudioRecorder({ ...this.audio.RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true });
    // recorder loudness is in decibels: about -60 (quiet room) to 0 (loud)
    const meter = setInterval(() => {
      try { const db = recorder.getStatus().metering; if (typeof db === 'number') voiceLevel.emit((db + 60) / 60); } catch { /* not recording yet */ }
    }, 100);
    let keepRecording = false;
    try {
      await recorder.prepareToRecordAsync();
      if (signal.aborted) throw cancelled();
      const uri = await new Promise<string>((resolve, reject) => {
        let done = false;
        const finish = async (cancel: boolean) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          signal.removeEventListener('abort', abort);
          this.finish = null;
          try {
            await recorder.stop();
            const uri = recorder.uri;
            if (cancel || signal.aborted || !uri) { if (uri) await this.discard(uri); reject(cancelled()); }
            else if (new this.files.File(uri).size > 25 * 1024 * 1024) {
              await this.discard(uri); reject(new Error('Recording exceeds 25 MB'));
            } else resolve(uri);
          } catch { reject(new Error('Recording could not finish')); }
        };
        const abort = () => { void finish(true); };
        const timer = setTimeout(() => { void finish(false); }, 60_000);
        this.finish = finish;
        signal.addEventListener('abort', abort, { once: true });
        try { recorder.record(); if (this.stopping) void finish(false); }
        catch { void finish(true); }
      });
      keepRecording = true;
      return uri;
    } finally {
      clearInterval(meter);
      voiceLevel.emit(0);
      const uri = recorder.uri;
      recorder.release();
      await this.audio.setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      if ((!keepRecording || signal.aborted) && uri) await this.discard(uri).catch(() => {});
    }
  }
  async stop(): Promise<void> { this.stopping = true; await this.finish?.(false); }
  async cancel(): Promise<void> { this.stopping = true; await this.finish?.(true); }
  async discard(uri: string): Promise<void> {
    const file = new this.files.File(uri);
    if (file.exists) await file.delete();
  }
}

/** Lazy native imports keep boot/UI untouched and permit a missing recognizer in Expo Go. */
export async function createNativeVoiceSession(api: ApiClient, language = 'en-US') {
  await api.requireActivated();
  const [audio, speech, files, reactNative] = await Promise.all([
    import('expo-audio'), import('expo-speech'), import('expo-file-system'), import('react-native'),
  ]);
  const recognition = await import('expo-speech-recognition').catch(() => null);
  const session = new VoiceSession(api, new NativeRecognizer(recognition?.ExpoSpeechRecognitionModule ?? null),
    new NativeRecorder(audio, files), new ReplySpeaker(api, new NativeAudioPlayback(audio, files), new NativeSpeaker(speech)), language);
  let scope = api.scope;
  const unsubscribe = api.subscribe(() => {
    if (scope !== api.scope) { scope = api.scope; void session.reset(); }
  });
  const unsubscribeActivation = api.subscribeFeatureAccess(() => { if (!api.featuresActive) void session.reset(); });
  const foreground = reactNative.AppState.addEventListener('change', (state) => {
    if (state !== 'active') void session.cancel();
  });
  return { session, dispose: async () => { unsubscribe(); unsubscribeActivation(); foreground.remove(); await session.dispose(); } };
}
