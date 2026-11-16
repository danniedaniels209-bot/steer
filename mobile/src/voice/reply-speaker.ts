import { SessionChanged } from '../api/client';
import type { AIPreferences } from '../api/types';
import type { Speaker } from './session';

export interface ReplyVoiceApi {
  readonly scope: string | null;
  aiPreferences(signal?: AbortSignal, expectedScope?: string): Promise<AIPreferences>;
  voiceSpeak(text: string, signal?: AbortSignal, expectedScope?: string): Promise<Uint8Array>;
}
export interface AudioPlayback {
  play(bytes: Uint8Array, signal: AbortSignal): Promise<void>;
  stop(): Promise<void>;
}

/** Stop settles even if a mock/native/network operation ignores cancellation. */
function cancellable<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(new Error('Speech cancelled'));
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

/** Per-turn preferences; never cache a former account's opt-in or replay agent work. */
export class ReplySpeaker implements Speaker {
  private active: AbortController | null = null;
  constructor(private api: ReplyVoiceApi, private playback: AudioPlayback, private phone: Speaker) {}

  async speak(text: string, signal: AbortSignal, language: string): Promise<void> {
    if (signal.aborted) return;
    await this.stop();
    if (signal.aborted) return;
    const scope = this.api.scope;
    if (!scope) return;
    const operation = new AbortController();
    this.active = operation;
    const abort = () => { operation.abort(); };
    signal.addEventListener('abort', abort, { once: true });
    const check = () => {
      if (this.api.scope !== scope) throw new SessionChanged();
      if (operation.signal.aborted) throw new Error('Speech cancelled');
    };
    try {
      try {
        const prefs = await cancellable(this.api.aiPreferences(operation.signal, scope), operation.signal);
        check();
        if (prefs.natural_voice) {
          const bytes = await cancellable(this.api.voiceSpeak(text, operation.signal, scope), operation.signal);
          check();
          await cancellable(this.playback.play(bytes, operation.signal), operation.signal);
          check();
          return;
        }
      } catch (error) {
        // Any unavailable provider, bad audio or playback error uses the phone;
        // cancellation/account changes never start a new utterance.
        check();
        if (error instanceof SessionChanged) throw error;
      }
      check();
      await cancellable(this.phone.speak(text, operation.signal, language), operation.signal);
    } catch (error) {
      if (!operation.signal.aborted) throw error;
    } finally {
      signal.removeEventListener('abort', abort);
      if (this.active === operation) this.active = null;
    }
  }

  async stop(): Promise<void> {
    this.active?.abort();
    this.active = null;
    await Promise.allSettled([this.playback.stop(), this.phone.stop()]);
  }
}
