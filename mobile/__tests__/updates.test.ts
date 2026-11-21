import type { Requester } from '@/device/device';
import { checkNativeVersion, updateNoticeKind, UpdateController, type UpdateAdapter } from '@/device/updates';

function makeAdapter(overrides: Partial<UpdateAdapter> = {}): UpdateAdapter {
  return {
    enabled: true,
    installId: jest.fn(async () => 'install-phone-1234'),
    setExtraParam: jest.fn(async () => {}),
    version: jest.fn(async () => ({ status: 'ok' })),
    available: jest.fn(async () => false),
    download: jest.fn(async () => false),
    reload: jest.fn(async () => {}),
    ...overrides,
  };
}

describe('UpdateController and native version checks', () => {
  test('sets install_id extra param and downloads signed OTA update when available', async () => {
    const adapter = makeAdapter({
      available: jest.fn(async () => true),
      download: jest.fn(async () => true),
    });
    const ctrl = new UpdateController(adapter);
    await ctrl.check();

    expect(adapter.setExtraParam).toHaveBeenCalledWith('install_id', 'install-phone-1234');
    expect(ctrl.getSnapshot().phase).toBe('ready');
    expect(ctrl.getSnapshot().version?.status).toBe('ok');

    await ctrl.restart();
    expect(adapter.reload).toHaveBeenCalledTimes(1);
  });

  test('reports update_required honestly and skips OTA download', async () => {
    const adapter = makeAdapter({
      version: jest.fn(async () => ({
        status: 'update_required',
        min_supported_version: '1.2.0',
        latest_version: '1.4.0',
        store_url: 'https://play.example/steer',
        message: 'Please update STEER',
      })),
    });
    const ctrl = new UpdateController(adapter);
    await ctrl.check();

    expect(ctrl.getSnapshot().version?.status).toBe('update_required');
    expect(ctrl.getSnapshot().version?.store_url).toBe('https://play.example/steer');
    expect(adapter.available).not.toHaveBeenCalled();
    expect(adapter.download).not.toHaveBeenCalled();
  });

  test('retains mandatory native update status if a subsequent check fails', async () => {
    let fail = false;
    const adapter = makeAdapter({
      version: jest.fn(async () => {
        if (fail) throw new Error('offline');
        return { status: 'update_required', min_supported_version: '2.0.0' };
      }),
    });
    const ctrl = new UpdateController(adapter);
    await ctrl.check();
    expect(ctrl.getSnapshot().version?.status).toBe('update_required');

    fail = true;
    await ctrl.check();
    expect(ctrl.getSnapshot().phase).toBe('error');
    expect(ctrl.getSnapshot().version?.status).toBe('update_required');
  });

  test('a downloaded OTA does not hide a newly required native version', async () => {
    let required = false;
    const adapter = makeAdapter({
      version: jest.fn(async () => required ? { status: 'update_required', min_supported_version: '2.0.0' } : { status: 'ok' }),
      available: jest.fn(async () => true),
      download: jest.fn(async () => true),
    });
    const ctrl = new UpdateController(adapter);
    await ctrl.check();
    expect(ctrl.getSnapshot().phase).toBe('ready');
    required = true;
    await ctrl.check();
    expect(ctrl.getSnapshot().version?.status).toBe('update_required');
    expect(updateNoticeKind(ctrl.getSnapshot(), null)).toBe('required');
    expect(adapter.download).toHaveBeenCalledTimes(1);
  });

  test('optional native update is dismissible but a mandatory update is always shown', () => {
    const version = { status: 'update_available' as const, latest_version: '1.3.0', store_url: 'https://steer.example/app.apk' };
    const snapshot = { phase: 'current' as const, version };
    expect(updateNoticeKind(snapshot, null)).toBe('available');
    expect(updateNoticeKind(snapshot, '1.3.0:https://steer.example/app.apk')).toBe('none');
    expect(updateNoticeKind({ ...snapshot, phase: 'ready' }, null)).toBe('available');
    expect(updateNoticeKind({ ...snapshot, phase: 'ready' }, '1.3.0:https://steer.example/app.apk')).toBe('ready');
    expect(updateNoticeKind({ ...snapshot, version: { ...version, status: 'update_required' } },
      '1.3.0:https://steer.example/app.apk')).toBe('required');
  });

  test('reports unavailable when expo-updates is disabled in dev builds while still checking version policy', async () => {
    const adapter = makeAdapter({
      enabled: false,
      version: jest.fn(async () => ({
        status: 'update_available',
        latest_version: '1.3.0',
        store_url: 'https://play.example/steer',
      })),
    });
    const ctrl = new UpdateController(adapter);
    await ctrl.check();

    expect(ctrl.getSnapshot().phase).toBe('unavailable');
    expect(ctrl.getSnapshot().version?.status).toBe('update_available');
    expect(adapter.setExtraParam).not.toHaveBeenCalled();
  });

  test('checkNativeVersion calls /v1/app/version-check and strips non-HTTPS store URLs', async () => {
    const req = jest.fn(async () => ({
      status: 'update_available',
      latest_version: '1.5.0',
      store_url: 'http://insecure.example/apk',
    }));
    const res = await checkNativeVersion(
      { request: req as unknown as Requester['request'] },
      { platform: 'android', appVersion: '1.0.0' },
    );
    expect(req).toHaveBeenCalledWith('/v1/app/version-check?platform=android&version=1.0.0&channel=production');
    expect(res.status).toBe('update_available');
    expect(res.store_url).toBeUndefined();
  });

  test('app.config.js disables OTA updates for local http/unset URLs and enables for public HTTPS', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const configFn = require('../app.config.js') as (arg: { config: { updates: Record<string, unknown> } }) => {
      updates: { enabled: boolean; url?: string };
    };
    const prevApi = process.env.EXPO_PUBLIC_API_URL;
    const prevUpd = process.env.STEER_UPDATES_URL;
    const prevRel = process.env.STEER_RELEASE_BUILD;
    try {
      delete process.env.EXPO_PUBLIC_API_URL;
      delete process.env.STEER_UPDATES_URL;
      delete process.env.STEER_RELEASE_BUILD;
      expect(configFn({ config: { updates: { enabled: false } } }).updates.enabled).toBe(false);

      process.env.EXPO_PUBLIC_API_URL = 'http://127.0.0.1:8000';
      expect(configFn({ config: { updates: { enabled: false } } }).updates.enabled).toBe(false);

      process.env.EXPO_PUBLIC_API_URL = 'https://steer-engine.onrender.com';
      const prod = configFn({ config: { updates: { enabled: false } } });
      expect(prod.updates.enabled).toBe(true);
      expect(prod.updates.url).toBe('https://steer-engine.onrender.com/v1/updates/manifest');
    } finally {
      if (prevApi === undefined) delete process.env.EXPO_PUBLIC_API_URL;
      else process.env.EXPO_PUBLIC_API_URL = prevApi;
      if (prevUpd === undefined) delete process.env.STEER_UPDATES_URL;
      else process.env.STEER_UPDATES_URL = prevUpd;
      if (prevRel === undefined) delete process.env.STEER_RELEASE_BUILD;
      else process.env.STEER_RELEASE_BUILD = prevRel;
    }
  });
});

describe('new-version lock (Google Drive link, owner decision 2026-11-21)', () => {
  const { checkNativeVersionCached } = require('@/device/updates') as typeof import('@/device/updates');
  const { blockRequiredUpdateBack } = require('@/device/UpdateNotice') as typeof import('@/device/UpdateNotice');
  const DRIVE = 'https://drive.google.com/file/d/abc123/view?usp=sharing';
  const memoryStore = () => { const m = new Map<string, string>(); return { get: async (k: string) => m.get(k) ?? null, set: async (k: string, v: string) => { m.set(k, v); } }; };
  const policy = { status: 'update_required', latest_version: '1.1.0', min_supported_version: '1.1.0', store_url: DRIVE };
  const online = { request: (async () => policy) as unknown as Requester['request'] };
  const offline = { request: (async () => { throw new Error('offline'); }) as unknown as Requester['request'] };

  test('an older install is locked and keeps the Drive link as-is', async () => {
    const res = await checkNativeVersionCached(online, { platform: 'android', appVersion: '1.0.0' }, 'https://steer.example', memoryStore());
    expect(res.status).toBe('update_required');
    expect(res.store_url).toBe(DRIVE);
  });

  test('offline after learning about the update stays locked', async () => {
    const store = memoryStore();
    await checkNativeVersionCached(online, { platform: 'android', appVersion: '1.0.0' }, 'https://steer.example', store);
    const res = await checkNativeVersionCached(offline, { platform: 'android', appVersion: '1.0.0' }, 'https://steer.example', store);
    expect(res.status).toBe('update_required');
  });

  test('once the new version is installed, the remembered policy no longer locks, even offline', async () => {
    const store = memoryStore();
    await checkNativeVersionCached(online, { platform: 'android', appVersion: '1.0.0' }, 'https://steer.example', store);
    const res = await checkNativeVersionCached(offline, { platform: 'android', appVersion: '1.1.0' }, 'https://steer.example', store);
    expect(res.status).toBe('ok');
  });

  test('server unreachable and nothing remembered: no lock (the check fails instead)', async () => {
    await expect(checkNativeVersionCached(offline, { platform: 'android', appVersion: '1.0.0' }, 'https://steer.example', memoryStore())).rejects.toThrow('offline');
  });

  test('the Android back button is swallowed while locked', () => {
    expect(blockRequiredUpdateBack()).toBe(true);
  });
});
