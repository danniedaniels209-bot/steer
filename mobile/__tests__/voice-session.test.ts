import { VoiceUnavailable } from '../src/api/client';
import type { VoiceChatResult } from '../src/api/types';
import { SpeechTypingUnavailable, VoiceSession } from '../src/voice/session';
import { deferred, eventually } from './helpers';

const result: VoiceChatResult = { heard: 'Send the note', reply: 'The draft is ready.', full_reply: 'The draft is ready.',
  run_id: 'run', status: 'done', needs_input: false, approvals: ['approval'], audio: null, speak_on_device: true };
function setup(available = true) {
  const api = { scope: 'account-one', voiceChat: jest.fn(async () => result) };
  const recognizer = { available: jest.fn(() => available), listen: jest.fn(async () => 'Send the note'), stop: jest.fn(), cancel: jest.fn() };
  const recorder = { record: jest.fn(async () => 'file:///voice.m4a'), stop: jest.fn(async () => {}),
    cancel: jest.fn(async () => {}), discard: jest.fn(async (_uri: string) => {}) };
  const speaker = { speak: jest.fn(async (_text: string, _signal: AbortSignal, _language: string) => {}), stop: jest.fn(async () => {}) };
  const session = new VoiceSession(api, recognizer, recorder, speaker);
  return { api, recognizer, recorder, speaker, session };
}

test('recognizes, sends text once and speaks approval notice without approving it', async () => {
  const { session, api, speaker, recorder } = setup();
  const states: string[] = [];
  session.subscribe((state) => states.push(state.status));
  await session.start();
  expect(states).toEqual(['listening', 'sending', 'speaking', 'idle']);
  expect(api.voiceChat).toHaveBeenCalledTimes(1);
  expect(api.voiceChat).toHaveBeenCalledWith(expect.objectContaining({ text: 'Send the note', speak: false }), expect.any(AbortSignal), 'account-one');
  expect(speaker.speak.mock.calls[0]?.[0]).toContain('waiting for your approval');
  expect(recorder.record).not.toHaveBeenCalled();
});

test('records when local recognition is unavailable and deletes recording after send', async () => {
  const { session, api, recorder } = setup(false);
  await session.start();
  expect(api.voiceChat).toHaveBeenCalledWith(expect.objectContaining({ audioUri: 'file:///voice.m4a' }), expect.any(AbortSignal), 'account-one');
  expect(recorder.discard).toHaveBeenCalledWith('file:///voice.m4a');
});

test('a missing local language model falls back to one audio recording', async () => {
  const { session, recognizer, api, recorder } = setup();
  recognizer.listen.mockRejectedValueOnce(new SpeechTypingUnavailable());
  await session.start();
  expect(recorder.record).toHaveBeenCalledTimes(1);
  expect(api.voiceChat).toHaveBeenCalledTimes(1);
  expect(api.voiceChat).toHaveBeenCalledWith(expect.objectContaining({ audioUri: 'file:///voice.m4a' }), expect.any(AbortSignal), 'account-one');
});

test('server voice_unavailable offers text fallback and never retries the audio', async () => {
  const { session, api, recorder, speaker } = setup(false);
  api.voiceChat.mockRejectedValueOnce(new VoiceUnavailable());
  await session.start();
  expect(session.state.status).toBe('needs_text');
  expect(api.voiceChat).toHaveBeenCalledTimes(1);
  expect(recorder.discard).toHaveBeenCalledTimes(1);
  expect(speaker.speak).not.toHaveBeenCalled();
  await session.submitText('Try typed text');
  expect(api.voiceChat).toHaveBeenLastCalledWith(expect.objectContaining({ text: 'Try typed text' }), expect.any(AbortSignal), 'account-one');
});

test('can use newly available speech typing after explicit transcription-unavailable response', async () => {
  const { session, api, recognizer } = setup(false);
  api.voiceChat.mockImplementationOnce(async () => {
    recognizer.available.mockReturnValue(true);
    throw new VoiceUnavailable();
  });
  await session.start();
  expect(api.voiceChat).toHaveBeenCalledTimes(2);
  expect(recognizer.listen).toHaveBeenCalledTimes(1);
  expect(session.state.status).toBe('idle');
});

test('cancel during recognition cannot submit its late transcript', async () => {
  const { session, api, recognizer } = setup();
  const heard = deferred<string>();
  recognizer.listen.mockReturnValue(heard.promise);
  const turn = session.start();
  await eventually(() => session.state.status === 'listening');
  await session.cancel();
  heard.resolve('Late transcript');
  await turn;
  expect(api.voiceChat).not.toHaveBeenCalled();
  expect(session.state.status).toBe('idle');
});

test('cancel while sending aborts and ignores late reply', async () => {
  const { session, api, speaker } = setup();
  const pending = deferred<VoiceChatResult>();
  api.voiceChat.mockReturnValue(pending.promise);
  const turn = session.start();
  await eventually(() => api.voiceChat.mock.calls.length === 1);
  await session.cancel();
  pending.resolve(result);
  await turn;
  expect(speaker.speak).not.toHaveBeenCalled();
  expect(session.state.status).toBe('idle');
});

test('account switch during capture refuses submission; next account has no prior history', async () => {
  const { session, api, recognizer } = setup();
  await session.submitText('First account');
  const heard = deferred<string>();
  recognizer.listen.mockReturnValueOnce(heard.promise);
  const turn = session.start();
  api.scope = 'account-two';
  heard.resolve('Do not send across accounts');
  await turn;
  expect(api.voiceChat).toHaveBeenCalledTimes(1);
  await session.submitText('Second account');
  expect(api.voiceChat).toHaveBeenLastCalledWith(expect.objectContaining({ history: [] }), expect.any(AbortSignal), 'account-two');
});

test('stopListening finishes capture and overlapping turns are rejected', async () => {
  const { session, recognizer } = setup();
  const heard = deferred<string>();
  recognizer.listen.mockReturnValue(heard.promise);
  const turn = session.start();
  await expect(session.start()).rejects.toThrow('already active');
  await session.stopListening();
  expect(recognizer.stop).toHaveBeenCalledTimes(1);
  heard.resolve('Finished');
  await turn;
});

test('network failure does not replay consequential requests and recording is discarded', async () => {
  const { session, api, recorder } = setup(false);
  api.voiceChat.mockRejectedValue(new Error('offline'));
  await session.start();
  expect(api.voiceChat).toHaveBeenCalledTimes(1);
  expect(session.state.status).toBe('error');
  expect(recorder.discard).toHaveBeenCalledTimes(1);
});
