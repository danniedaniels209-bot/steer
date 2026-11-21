/**
 * Re-arm this phone's reminders at app start.
 *
 * Android drops a force-stopped app's scheduled alarms until the app is opened
 * again (D1, answer a). Saving a plan schedules once, so without this the plan
 * would silently stop reminding after a force-stop or a reboot.
 *
 * Safe to run repeatedly: `schedulePlan` cancels this date's entries before it
 * adds them, so a second run replaces rather than duplicates.
 */

import { todayKey } from './model';
import { buildReminderPlan } from './schedule';
import { loadPlan } from './repository';
import { getDeliveryCapability, schedulePlan } from './notifications';

export type RearmResult = 'no-plan' | 'no-permission' | 'scheduled' | 'failed';

export async function rearmTodayReminders(): Promise<RearmResult> {
  try {
    const capability = await getDeliveryCapability();
    if (capability.notifications !== 'granted') return 'no-permission';

    const plan = await loadPlan(todayKey());
    if (!plan || plan.blocks.length === 0) return 'no-plan';

    await schedulePlan(plan, buildReminderPlan(plan), capability);
    return 'scheduled';
  } catch {
    // A failed re-arm must not block the screen; the plan stays visible either way.
    return 'failed';
  }
}
