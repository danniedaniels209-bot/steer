import { NativeAudioPlayback, NativeRecognizer, NativeRecorder, NativeSpeaker } from '../src/voice/native';
import { deferred, eventually } from './helpers';

function recognition() {
  const events = new Map<string, (event: unknown) => void>();
  const remove = jest.fn();
  const module = { isRecognitionAvailable: () => true, supportsOnDeviceRecognition: () => true,
    requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
    addListener: jest.fn((name: string, callback: (event: unknown) => void) => { events.set(name, callback); return { remove }; }),
    start: jest.fn(), stop: jest.fn(), abort: jest.fn() };
  const recognizer = new NativeRecognizer(module as unknown as ConstructorParameters<typeof NativeRecognizer>[0]);
  return { module, recognizer, remove, emit: (name: string, value: unknown = {}) => events.get(name)?.(value) };
}

test('native recognizer forces offline mode and cleans listeners after a final transcript', async () => {
  const { module, recognizer, remove, emit } = recognition();
  const work = recognizer.listen(new AbortController().signal, 'en-US');
  await eventually(() => module.start.mock.calls.length === 1);
  expect(module.start).toHaveBeenCalledWith(expect.objectContaining({ requiresOnDeviceRecognition: true, volumeChangeEventOptions: { enabled: true, intervalMillis: 100 } }));
  emit('result', { isFinal: true, results: [{ transcript: 'Hello STEER' }] });
  emit('end');
  await expect(work).resolves.toBe('Hello STEER');
  expect(remove).toHaveBeenCalledTimes(4);
});

test('permission denial never starts native recognition', async () => {
  const { module, recognizer } = recognition();
  module.requestPermissionsAsync.mockResolvedValue({ granted: false });
  await expect(recognizer.listen(new AbortController().signal, 'en-US')).rejects.toThrow('permission');
  expect(module.start).not.toHaveBeenCalled();
});

test('abort during the permission prompt prevents later microphone start', async () => {
  const { module, recognizer } = recognition();
  const permission = deferred<{ granted: boolean }>();
  module.requestPermissionsAsync.mockReturnValue(permission.promise);
  const controller = new AbortController();
  const work = recognizer.listen(controller.signal, 'en-US');
  controller.abort();
  permission.resolve({ granted: true });
  await expect(work).rejects.toThrow('cancelled');
  expect(module.start).not.toHaveBeenCalled();
});

test('cancelling active recognition settles even when native abort emits no event', async () => {
  const { module, recognizer, remove } = recognition();
  const work = recognizer.listen(new AbortController().signal, 'en-US');
  await eventually(() => module.start.mock.calls.length === 1);
  recognizer.cancel();
  await expect(work).rejects.toThrow('cancelled');
  expect(module.abort).toHaveBeenCalled();
  expect(remove).toHaveBeenCalledTimes(4);
});

test('speaker resolves on completion, rejects native error, and stops on abort', async () => {
  let options: { onDone(): void; onError(): void; onStopped(): void } | undefined;
  const speech = { maxSpeechInputLength: 4000, speak: jest.fn((_text: string, value: unknown) => { options = value as typeof options; }),
    stop: jest.fn(async () => {}) };
  const speaker = new NativeSpeaker(speech as unknown as ConstructorParameters<typeof NativeSpeaker>[0]);
  const first = speaker.speak('Hello', new AbortController().signal, 'en-US');
  options?.onDone();
  await first;
  const second = speaker.speak('Hello', new AbortController().signal, 'en-US');
  options?.onError();
  await expect(second).rejects.toThrow('playback failed');
  const controller = new AbortController();
  const third = speaker.speak('Hello', controller.signal, 'en-US');
  controller.abort();
  await third;
  expect(speech.stop).toHaveBeenCalledTimes(1);
});

function recording() {
  const prepare = jest.fn(async () => {});
  const record = jest.fn();
  const stop = jest.fn(async () => {});
  const release = jest.fn();
  const remove = jest.fn(async () => {});
  class Recorder { uri = 'file:///voice.m4a'; prepareToRecordAsync = prepare; record = record; stop = stop; release = release; }
  class File { exists = true; size = 1000; delete = remove; }
  const audio = { AudioModule: { requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })), AudioRecorder: Recorder },
    RecordingPresets: { HIGH_QUALITY: {} }, setAudioModeAsync: jest.fn(async (_options: unknown) => {}) };
  const recorder = new NativeRecorder(audio as unknown as ConstructorParameters<typeof NativeRecorder>[0],
    { File } as unknown as ConstructorParameters<typeof NativeRecorder>[1]);
  return { recorder, record, stop, release, remove, audio };
}

test('fallback recorder stops, releases native handle, resets audio mode and discards its file', async () => {
  const { recorder, record, stop, release, remove, audio } = recording();
  const work = recorder.record(new AbortController().signal);
  await eventually(() => record.mock.calls.length === 1);
  await recorder.stop();
  await expect(work).resolves.toBe('file:///voice.m4a');
  expect(stop).toHaveBeenCalledTimes(1);
  expect(release).toHaveBeenCalledTimes(1);
  expect(audio.setAudioModeAsync).toHaveBeenLastCalledWith({ allowsRecording: false });
  await recorder.discard('file:///voice.m4a');
  expect(remove).toHaveBeenCalledTimes(1);
});

test('cancelling a recording stops it and removes audio without returning it for upload', async () => {
  const { recorder, record, stop, remove } = recording();
  const controller = new AbortController();
  const work = recorder.record(controller.signal);
  const rejected = expect(work).rejects.toThrow('cancelled');
  await eventually(() => record.mock.calls.length === 1);
  controller.abort();
  await rejected;
  expect(stop).toHaveBeenCalledTimes(1);
  expect(remove).toHaveBeenCalled();
});

function playback() {
  const write = jest.fn(async (_bytes: Uint8Array) => {});
  const removeFile = jest.fn(async () => {});
  const removeListener = jest.fn();
  const removePlayer = jest.fn();
  const play = jest.fn();
  let status: ((value: { isLoaded?: boolean; didJustFinish?: boolean; error?: string }) => void) | undefined;
  class File {
    uri = 'file:///cache/private-reply.mp3';
    exists = false;
    create() { this.exists = true; }
    write = write;
    delete = removeFile;
  }
  const audio = { setAudioModeAsync: jest.fn(async (_options: unknown) => {}),
    createAudioPlayer: jest.fn((_source: unknown) => ({ play, remove: removePlayer,
      addListener: (_event: string, callback: typeof status) => { status = callback; return { remove: removeListener }; } })) };
  const player = new NativeAudioPlayback(audio as unknown as ConstructorParameters<typeof NativeAudioPlayback>[0],
    { File, Paths: { cache: 'file:///cache/' } } as unknown as ConstructorParameters<typeof NativeAudioPlayback>[1]);
  return { player, audio, play, write, removeFile, removeListener, removePlayer, emit: (value: Parameters<NonNullable<typeof status>>[0]) => status?.(value) };
}

test('MP3 playback uses private cache bytes and releases listener, player and file after completion', async () => {
  const p = playback();
  const bytes = new Uint8Array([73, 68, 51]);
  const work = p.player.play(bytes, new AbortController().signal);
  await eventually(() => p.play.mock.calls.length === 1);
  expect(p.write).toHaveBeenCalledWith(bytes);
  expect(p.audio.createAudioPlayer).toHaveBeenCalledWith({ uri: 'file:///cache/private-reply.mp3' });
  p.emit({ isLoaded: true, didJustFinish: true });
  await work;
  expect(p.removeListener).toHaveBeenCalledTimes(1);
  expect(p.removePlayer).toHaveBeenCalledTimes(1);
  expect(p.removeFile).toHaveBeenCalledTimes(1);
});

test('native audio decoder errors clean resources before fallback can start', async () => {
  const p = playback();
  const work = p.player.play(new Uint8Array([1]), new AbortController().signal);
  const rejected = expect(work).rejects.toThrow('playback failed');
  await eventually(() => p.play.mock.calls.length === 1);
  p.emit({ error: 'private native error' });
  await rejected;
  expect(p.removePlayer).toHaveBeenCalledTimes(1);
  expect(p.removeFile).toHaveBeenCalledTimes(1);
});

test('aborting MP3 playback stops and deletes private audio without waiting for native completion', async () => {
  const p = playback();
  const controller = new AbortController();
  const work = p.player.play(new Uint8Array([1]), controller.signal);
  await eventually(() => p.play.mock.calls.length === 1);
  controller.abort();
  await work;
  expect(p.removePlayer).toHaveBeenCalledTimes(1);
  expect(p.removeFile).toHaveBeenCalledTimes(1);
});

test('cancellation during cache writing never creates a late player and still deletes its file', async () => {
  const p = playback();
  const writing = deferred<void>();
  p.write.mockReturnValue(writing.promise);
  const controller = new AbortController();
  const work = p.player.play(new Uint8Array([1]), controller.signal);
  await eventually(() => p.write.mock.calls.length === 1);
  controller.abort();
  writing.resolve();
  await work;
  expect(p.audio.createAudioPlayer).not.toHaveBeenCalled();
  expect(p.removeFile).toHaveBeenCalledTimes(1);
});

test('a native player that never loads times out and frees its file for phone-voice fallback', async () => {
  jest.useFakeTimers();
  try {
    const p = playback();
    const work = p.player.play(new Uint8Array([1]), new AbortController().signal);
    const rejected = expect(work).rejects.toThrow('did not load');
    await jest.advanceTimersByTimeAsync(10_001);
    await rejected;
    expect(p.removePlayer).toHaveBeenCalledTimes(1);
    expect(p.removeFile).toHaveBeenCalledTimes(1);
  } finally { jest.useRealTimers(); }
});
