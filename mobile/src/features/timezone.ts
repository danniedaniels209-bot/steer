/* Keep the account's time zone the same as the phone's, so STEER's AI and server reminders use local time
   ("remind me at 9" is 9:00 here, not 9:00 UTC). Quiet: does nothing when signed out or offline. */
import type { ApiClient } from '@/api/client';

export function deviceTimeZone(): string | null {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch { return null; }
}

export async function syncTimeZone(api: ApiClient): Promise<void> {
  const tz = deviceTimeZone();
  if (!tz) return;
  try {
    const me = (await api.me()) as { timezone?: string | null };
    if (me && me.timezone !== tz) await api.request('/v1/auth/me', { method: 'PATCH', body: { timezone: tz } });
  } catch { /* signed out, offline or the server refused the zone: try again next start */ }
}
