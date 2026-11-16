import { ApiError, SessionChanged } from '../src/api/client';
import type { AIPreferences } from '../src/api/types';
import { ReplySpeaker } from '../src/voice/reply-speaker';
import { deferred, eventually } from './helpers';

const prefs: AIPreferences = { smart: null, fast: null, embed: null, own_keys_only: false, natural_voice: false };
const mp3 = new Uint8Array([73, 68, 51, 4]);

function setup(natural = false) {
  const api = { scope: 'account-one', aiPreferences: jest.fn(async () => ({ ...prefs, natural_voice: natural })),
    voiceSpeak: jest.fn(async () => mp3) };
  const playback = { play: jest.fn(async (_bytes: Uint8Array, _signal: AbortSignal) => {}), stop: jest.fn(async () => {}) };
  const phone = { speak: jest.fn(async (_text: string, _signal: AbortSignal, _language: string) => {}), stop: jest.fn(async () => {}) };
  return { api, playback, phone, speaker: new ReplySpeaker(api, playback, phone) };
}

test('natural voice is opt-in; disabled preference uses phone voice without a speech POST', async () => {
  const { api, speaker, phone, playback } = setup();
  await speaker.speak('Hello', new AbortController().signal, 'en-US');
  expect(phone.speak).toHaveBeenCalledWith('Hello', expect.any(AbortSignal), 'en-US');
  expect(api.voiceSpeak).not.toHaveBeenCalled();
  expect(playback.play).not.toHaveBeenCalled();
});

test('enabled natural voice fetches preferences and MP3 for this account and waits for playback', async () => {
  const { api, speaker, phone, playback } = setup(true);
  const ended = deferred<void>();
  playback.play.mockReturnValue(ended.promise);
  let finished = false;
  const work = speaker.speak('Hello', new AbortController().signal, 'en-GB').then(() => { finished = true; });
  await eventually(() => playback.play.mock.calls.length === 1);
  expect(finished).toBe(false);
  expect(api.aiPreferences).toHaveBeenCalledWith(expect.any(AbortSignal), 'account-one');
  expect(api.voiceSpeak).toHaveBeenCalledWith('Hello', expect.any(AbortSignal), 'account-one');
  expect(playback.play).toHaveBeenCalledWith(mp3, expect.any(AbortSignal));
  ended.resolve();
  await work;
  expect(phone.speak).not.toHaveBeenCalled();
});

test.each(['use_phone_voice', 'server_error', 'network_error', 'bad_audio'])('speech failure %s falls back once to phone voice', async (code) => {
  const { api, speaker, phone } = setup(true);
  api.voiceSpeak.mockRejectedValue(new ApiError(503, { code }));
  await speaker.speak('Fallback', new AbortController().signal, 'fr-FR');
  expect(phone.speak).toHaveBeenCalledTimes(1);
  expect(phone.speak).toHaveBeenCalledWith('Fallback', expect.any(AbortSignal), 'fr-FR');
  expect(api.voiceSpeak).toHaveBeenCalledTimes(1);
});

test('unreadable preferences and native playback failure both use phone voice', async () => {
  const first = setup(true);
  first.api.aiPreferences.mockRejectedValue(new Error('offline'));
  await first.speaker.speak('Hello', new AbortController().signal, 'en-US');
  expect(first.phone.speak).toHaveBeenCalledTimes(1);
  expect(first.api.voiceSpeak).not.toHaveBeenCalled();
  const second = setup(true);
  second.playback.play.mockRejectedValue(new Error('decoder error'));
  await second.speaker.speak('Hello', new AbortController().signal, 'en-US');
  expect(second.phone.speak).toHaveBeenCalledTimes(1);
});

test('preference changes are read each turn rather than cached across turns', async () => {
  const { api, speaker, playback, phone } = setup(true);
  await speaker.speak('First', new AbortController().signal, 'en-US');
  api.aiPreferences.mockResolvedValue(prefs);
  await speaker.speak('Second', new AbortController().signal, 'en-US');
  expect(api.aiPreferences).toHaveBeenCalledTimes(2);
  expect(playback.play).toHaveBeenCalledTimes(1);
  expect(phone.speak).toHaveBeenCalledTimes(1);
});

test.each(['preferences', 'synthesis', 'playback'])('stop while awaiting %s settles promptly and prevents fallback/late playback', async (phase) => {
  const { api, speaker, playback, phone } = setup(true);
  const waiting = deferred<never>();
  if (phase === 'preferences') api.aiPreferences.mockReturnValue(waiting.promise);
  else if (phase === 'synthesis') api.voiceSpeak.mockReturnValue(waiting.promise);
  else playback.play.mockReturnValue(waiting.promise);
  const work = speaker.speak('Private reply', new AbortController().signal, 'en-US');
  await eventually(() => phase === 'preferences' ? api.aiPreferences.mock.calls.length === 1
    : phase === 'synthesis' ? api.voiceSpeak.mock.calls.length === 1 : playback.play.mock.calls.length === 1);
  await speaker.stop();
  await work;
  waiting.reject(new Error('late network completion'));
  expect(phone.speak).not.toHaveBeenCalled();
  if (phase !== 'playback') expect(playback.play).not.toHaveBeenCalled();
});

test('external abort prevents fallback and an account change rejects stale audio', async () => {
  const first = setup(true);
  const pending = deferred<typeof mp3>();
  first.api.voiceSpeak.mockReturnValue(pending.promise);
  const controller = new AbortController();
  const work = first.speaker.speak('Private reply', controller.signal, 'en-US');
  await eventually(() => first.api.voiceSpeak.mock.calls.length === 1);
  controller.abort();
  await work;
  pending.resolve(mp3);
  expect(first.playback.play).not.toHaveBeenCalled();
  expect(first.phone.speak).not.toHaveBeenCalled();
  const second = setup(true);
  const other = deferred<typeof mp3>();
  second.api.voiceSpeak.mockReturnValue(other.promise);
  const stale = second.speaker.speak('Account one reply', new AbortController().signal, 'en-US');
  await eventually(() => second.api.voiceSpeak.mock.calls.length === 1);
  second.api.scope = 'account-two';
  other.resolve(mp3);
  await expect(stale).rejects.toBeInstanceOf(SessionChanged);
  expect(second.playback.play).not.toHaveBeenCalled();
  expect(second.phone.speak).not.toHaveBeenCalled();
});
