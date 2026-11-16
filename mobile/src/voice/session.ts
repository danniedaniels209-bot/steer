import { AuthenticationRequired, SessionChanged, VoiceUnavailable } from '../api/client';
import type { ChatMessage, VoiceChatInput, VoiceChatResult } from '../api/types';

export class SpeechTypingUnavailable extends Error {
  constructor() { super('On-device speech typing is unavailable for this language'); this.name = 'SpeechTypingUnavailable'; }
}

export interface SpeechRecognizer {
  available(): boolean;
  listen(signal: AbortSignal, language: string): Promise<string>;
  stop(): void;
  cancel(): void;
}
export interface AudioRecorder {
  record(signal: AbortSignal): Promise<string>;
  stop(): Promise<void>;
  cancel(): Promise<void>;
  discard(uri: string): Promise<void>;
}
export interface Speaker {
  speak(text: string, signal: AbortSignal, language: string): Promise<void>;
  stop(): Promise<void>;
}
export interface VoiceApi {
  readonly scope: string | null;
  requireActivated?(): Promise<void>;
  voiceChat(input: VoiceChatInput, signal?: AbortSignal, expectedScope?: string): Promise<VoiceChatResult>;
}
export interface VoiceState {
  status: 'idle' | 'listening' | 'recording' | 'sending' | 'speaking' | 'needs_text' | 'error';
  result?: VoiceChatResult;
  message?: string;
}

/** One explicit turn at a time. No wake word, background microphone or automatic approvals. */
export class VoiceSession {
  private active: AbortController | null = null;
  private listeners = new Set<(state: VoiceState) => void>();
  private history: ChatMessage[] = [];
  private historyScope: string | null = null;
  private current: VoiceState = { status: 'idle' };

  constructor(private api: VoiceApi, private recognizer: SpeechRecognizer,
    private recorder: AudioRecorder, private speaker: Speaker, private language = 'en-US') {}

  get state(): VoiceState { return this.current; }
  subscribe(listener: (state: VoiceState) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
  private publish(state: VoiceState): void {
    this.current = state;
    for (const listener of this.listeners) listener(state);
  }
  private check(signal: AbortSignal, scope: string): void {
    if (signal.aborted) throw new Error('Voice session cancelled');
    if (this.api.scope !== scope) throw new SessionChanged();
  }

  /** Natural end of speech submits; recording mode submits when stopListening is called. */
  start(): Promise<void> { return this.turn(); }
  submitText(text: string): Promise<void> { return this.turn(text); }
  async stopListening(): Promise<void> {
    if (this.current.status === 'listening') this.recognizer.stop();
    else if (this.current.status === 'recording') await this.recorder.stop();
  }

  private async turn(text?: string): Promise<void> {
    if (this.active) throw new Error('A voice turn is already active');
    const scope = this.api.scope;
    if (!scope) throw new AuthenticationRequired();
    if (this.api.requireActivated) {
      await this.api.requireActivated();
      if (scope !== this.api.scope) throw new SessionChanged();
      if (this.active) throw new Error('A voice turn is already active');
    }
    if (scope !== this.historyScope) { this.history = []; this.historyScope = scope; }
    const operation = new AbortController();
    const signal = operation.signal;
    this.active = operation;
    let audioUri: string | undefined;
    try {
      let input: VoiceChatInput;
      if (text !== undefined) {
        if (!text.trim()) throw new Error('Enter what you want to ask');
        input = { text };
      } else if (this.recognizer.available()) {
        this.publish({ status: 'listening' });
        try { input = { text: await this.recognizer.listen(signal, this.language) }; }
        catch (error) {
          this.check(signal, scope);
          if (!(error instanceof SpeechTypingUnavailable)) throw error;
          this.publish({ status: 'recording', message: 'Recording for server transcription. Stop when finished.' });
          audioUri = await this.recorder.record(signal);
          input = { audioUri };
        }
      } else {
        this.publish({ status: 'recording', message: 'Recording for server transcription. Stop when finished.' });
        audioUri = await this.recorder.record(signal);
        input = { audioUri };
      }
      this.check(signal, scope);
      this.publish({ status: 'sending' });
      let result: VoiceChatResult;
      const send = (value: VoiceChatInput) => this.api.voiceChat({ ...value, history: this.history,
        language: this.language, speak: false }, signal, scope);
      try { result = await send(input); }
      catch (error) {
        this.check(signal, scope);
        if (!(error instanceof VoiceUnavailable) || !audioUri || !this.recognizer.available()) throw error;
        // A transcription-unavailable response occurs before the agent runs.
        // Take fresh speech typing instead of replaying the audio POST.
        this.publish({ status: 'listening', message: 'Use speech typing on this phone.' });
        const heard = await this.recognizer.listen(signal, this.language);
        this.check(signal, scope);
        this.publish({ status: 'sending' });
        result = await send({ text: heard });
      }
      this.check(signal, scope);
      this.history = [...this.history, { role: 'user' as const, content: result.heard },
        { role: 'assistant' as const, content: result.full_reply }].slice(-20);
      let reply = result.reply;
      if (result.approvals.length && !/approv/i.test(reply)) reply += ' It is waiting for your approval in the app.';
      this.publish({ status: 'speaking', result });
      await this.speaker.speak(reply, signal, this.language);
      this.check(signal, scope);
      this.publish({ status: 'idle', result });
    } catch (error) {
      if (signal.aborted) return;
      if (error instanceof VoiceUnavailable) this.publish({ status: 'needs_text', message: error.message });
      else this.publish({ status: 'error', message: error instanceof SessionChanged
        ? 'The account changed. Start a new voice turn.' : 'Voice could not finish. Try again or enter text.' });
    } finally {
      if (audioUri) await this.recorder.discard(audioUri).catch(() => {});
      if (this.active === operation) this.active = null;
    }
  }

  /** Stops local work; a request already accepted by the server may still finish. */
  async cancel(): Promise<void> {
    this.active?.abort();
    try { this.recognizer.cancel(); } catch { /* A missing native service cannot prevent cancellation. */ }
    await Promise.allSettled([this.recorder.cancel(), this.speaker.stop()]);
    this.publish({ status: 'idle' });
  }

  async reset(): Promise<void> {
    await this.cancel();
    this.history = [];
    this.historyScope = null;
  }

  async dispose(): Promise<void> {
    await this.reset();
    this.listeners.clear();
  }
}
