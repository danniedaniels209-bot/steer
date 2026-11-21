import type { Requester } from '@/device/device';
import { checkNativeVersion, UpdateController, type UpdateAdapter } from '@/device/updates';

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
