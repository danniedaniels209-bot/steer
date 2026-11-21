import { rearmTodayReminders } from '../src/dayplan/sync';
import { getDeliveryCapability, schedulePlan } from '../src/dayplan/notifications';
import { loadPlan } from '../src/dayplan/repository';
import { createBlock, todayKey, type DayPlan } from '../src/dayplan/model';

jest.mock('../src/dayplan/notifications', () => ({
  getDeliveryCapability: jest.fn(),
  schedulePlan: jest.fn(),
}));

jest.mock('../src/dayplan/repository', () => ({
  loadPlan: jest.fn(),
}));

const capability = (granted: boolean) => ({
  notifications: granted ? ('granted' as const) : ('denied' as const),
  exactAlarm: granted,
  alarmSupported: true,
  canAlarm: granted,
});

function planForToday(blocks = 1): DayPlan {
  return {
    date: todayKey(),
    goal: 'Test day',
    updatedAt: 'now',
    blocks: Array.from({ length: blocks }, (_, index) => ({
      ...createBlock(
        {
          title: `Block ${index}`,
          startMinute: 9 * 60 + index * 60,
          durationMinutes: 30,
          leadTimes: [10],
        },
        `b${index}`,
      ),
    })),
  };
}

describe('re-arm on app open', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('does nothing when reminders are not allowed', async () => {
    (getDeliveryCapability as jest.Mock).mockResolvedValue(capability(false));
    await expect(rearmTodayReminders()).resolves.toBe('no-permission');
    expect(loadPlan).not.toHaveBeenCalled();
    expect(schedulePlan).not.toHaveBeenCalled();
  });

  it('does nothing when today has no plan', async () => {
    (getDeliveryCapability as jest.Mock).mockResolvedValue(capability(true));
    (loadPlan as jest.Mock).mockResolvedValue(null);
    await expect(rearmTodayReminders()).resolves.toBe('no-plan');
    expect(schedulePlan).not.toHaveBeenCalled();
  });

  it('does nothing when the plan holds no blocks', async () => {
    (getDeliveryCapability as jest.Mock).mockResolvedValue(capability(true));
    (loadPlan as jest.Mock).mockResolvedValue(planForToday(0));
    await expect(rearmTodayReminders()).resolves.toBe('no-plan');
    expect(schedulePlan).not.toHaveBeenCalled();
  });

  it('re-registers a saved plan through the same idempotent schedule call', async () => {
    const plan = planForToday(2);
    (getDeliveryCapability as jest.Mock).mockResolvedValue(capability(true));
    (loadPlan as jest.Mock).mockResolvedValue(plan);
    (schedulePlan as jest.Mock).mockResolvedValue({ scheduled: 2 });

    await expect(rearmTodayReminders()).resolves.toBe('scheduled');
    expect(schedulePlan).toHaveBeenCalledTimes(1);
    const [scheduledPlan, reminderPlan] = (schedulePlan as jest.Mock).mock.calls[0];
    expect(scheduledPlan.date).toBe(plan.date);
    expect(reminderPlan.entries).toHaveLength(2);
  });

  it('reports a failure instead of throwing into the layout', async () => {
    (getDeliveryCapability as jest.Mock).mockRejectedValue(new Error('native missing'));
    await expect(rearmTodayReminders()).resolves.toBe('failed');
  });
});
