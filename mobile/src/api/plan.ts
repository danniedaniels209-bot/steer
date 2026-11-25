import { NetworkUnavailable, type ApiClient } from './client';
import type { OfflineContext } from './money';
import type { OfflineStore } from '../offline/store';
import type { Briefing, JsonObject, Task } from './types';

export {
  createBlock,
  emptyPlan,
  formatDateHeading,
  formatDateShort,
  formatDuration,
  formatLeadTimes,
  formatMinute,
  formatTimeRange,
  sortBlocks,
  todayKey,
  validateBlock,
  validatePlan,
  type BlockDraft,
  type BlockSource,
  type DayBlock,
  type DayPlan,
  type PlanIssue,
} from '../dayplan/model';

export interface CreateTaskInput {
  id?: string;
  title: string;
  notes?: string;
  priority?: 'low' | 'medium' | 'high' | 'urgent' | number;
  due_at?: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  all_day?: boolean;
  location?: string | null;
  notes?: string | null;
}

export interface CalendarEventInput {
  id?: string;
  title: string;
  starts_at: string;
  ends_at: string;
  all_day?: boolean;
  location?: string;
  notes?: string;
  /** minutes before the start to send a 'Leave now' reminder (0 = off) */
  leave_now_minutes?: number;
}

export interface Habit {
  id: string;
  title: string;
  cadence?: 'daily' | 'weekly' | string;
  current_streak?: number;
  best_streak?: number;
}

export interface HabitStats {
  completed_this_period?: number;
  best_current_streak?: number;
}

export interface TravelTrip {
  id: string;
  title: string;
  destination: string;
  start_date: string;
  end_date?: string | null;
  packing_list?: JsonObject[];
}

export interface CreateTripInput {
  title: string;
  destination: string;
  start_date: string;
  end_date?: string;
}

export interface ScheduledReminder {
  id: string;
  title?: string;
  name?: string;
  cron?: string;
  next_run_at?: string;
  enabled?: boolean;
}

export interface OpportunityItem {
  id: string;
  title: string;
  organization?: string | null;
  source?: string | null;
  score?: number | null;
  deadline?: string | null;
  url?: string | null;
  status?: 'saved' | 'applying' | 'applied' | 'dismissed' | string;
  fit_score?: number | null;
}

export interface OpportunityWatch {
  id?: string;
  query: string;
  kind?: string;
}

/** Data layer for Area 4: Plan & Tasks (10 screens: N39, O-PLAN, S42, S15, S44, S45, N04, N05, N06, S47) with OfflineStore integration for tasks, calendar, habits, habit_logs, briefings. */
/** The engine stores task priority as 1 (high/urgent), 2 (normal), 3 (low), the same as the AI's tasks_add tool;
    words used by screens are mapped here. */
export function taskPriority(p: CreateTaskInput['priority']): number | undefined {
  if (p == null) return undefined;
  if (typeof p === 'number') return Math.min(3, Math.max(1, Math.round(p)));
  return p === 'low' ? 3 : p === 'medium' ? 2 : 1;
}

/** 1 -> 'high', 2 -> 'medium', 3 -> 'low' (for showing a saved task's priority). */
export function priorityWord(n?: number | null): 'high' | 'medium' | 'low' | '' {
  return n === 1 ? 'high' : n === 2 ? 'medium' : n === 3 ? 'low' : '';
}

export class PlanApi {
  constructor(
    private readonly api: ApiClient,
    private readonly offline?: OfflineContext,
  ) {}

  private activeOffline(override?: OfflineContext): { store: OfflineStore; scope: string } | null {
    const ctx = override ?? this.offline;
    const scope = ctx?.scope ?? this.api.scope;
    return ctx?.store && scope ? { store: ctx.store, scope } : null;
  }

  async cachedTasks(override?: OfflineContext): Promise<Task[]> {
    const off = this.activeOffline(override);
    if (!off) return [];
    const rows = await off.store.rows(off.scope, 'tasks');
    return rows.map((r) => r.payload as unknown as Task);
  }

  async listTasks(override?: OfflineContext): Promise<Task[]> {
    try {
      const res = await this.api.request<{ tasks?: Task[] } | Task[]>('/v1/tasks');
      return Array.isArray(res) ? res : (res.tasks ?? []);
    } catch (error) {
      if (error instanceof NetworkUnavailable && this.activeOffline(override)) {
        return this.cachedTasks(override);
      }
      throw error;
    }
  }

  async getTask(taskId: string, override?: OfflineContext): Promise<Task | null> {
    const list = await this.listTasks(override);
    return list.find((t) => String(t.id) === String(taskId)) ?? null;
  }

  async createTask(input: CreateTaskInput, override?: OfflineContext): Promise<Task> {
    const body = {
      title: input.title.trim(),
      notes: input.notes,
      priority: taskPriority(input.priority),
      due_at: input.due_at,
    };
    try {
      return await this.api.request<Task>('/v1/tasks', { method: 'POST', body });
    } catch (error) {
      const off = this.activeOffline(override);
      if (error instanceof NetworkUnavailable && off && input.id) {
        const queued = await off.store.queue(off.scope, {
          table: 'tasks',
          rowId: input.id,
          op: 'upsert',
          payload: { ...body, id: input.id, status: 'open', source: 'user' },
        });
        return queued.payload as unknown as Task;
      }
      throw error;
    }
  }

  async completeTask(taskId: string, override?: OfflineContext): Promise<JsonObject> {
    try {
      return await this.api.request<JsonObject>(`/v1/tasks/${encodeURIComponent(taskId)}/complete`, {
        method: 'POST',
      });
    } catch (error) {
      const off = this.activeOffline(override);
      if (error instanceof NetworkUnavailable && off) {
        const existing = await off.store.row(off.scope, 'tasks', taskId);
        const queued = await off.store.queue(off.scope, {
          table: 'tasks',
          rowId: taskId,
          op: 'upsert',
          payload: { ...(existing?.payload ?? {}), id: taskId, status: 'done', completed_at: new Date().toISOString() },
        });
        return queued.payload;
      }
      throw error;
    }
  }

  generatePlanBriefing(): Promise<Briefing | JsonObject> {
    return this.api.request('/v1/briefing/generate', { method: 'POST' });
  }

  async cachedEvents(override?: OfflineContext): Promise<CalendarEvent[]> {
    const off = this.activeOffline(override);
    if (!off) return [];
    const rows = await off.store.rows(off.scope, 'calendar');
    return rows.map((r) => r.payload as unknown as CalendarEvent);
  }

  async listEvents(override?: OfflineContext): Promise<CalendarEvent[]> {
    try {
      const res = await this.api.request<{ events?: CalendarEvent[] } | CalendarEvent[]>('/v1/calendar/events');
      return Array.isArray(res) ? res : (res.events ?? []);
    } catch (error) {
      if (error instanceof NetworkUnavailable && this.activeOffline(override)) {
        return this.cachedEvents(override);
      }
      throw error;
    }
  }

  async getEvent(eventId: string, override?: OfflineContext): Promise<CalendarEvent> {
    try {
      return await this.api.request<CalendarEvent>(`/v1/calendar/events/${encodeURIComponent(eventId)}`);
    } catch (error) {
      const off = this.activeOffline(override);
      if (error instanceof NetworkUnavailable && off) {
        const row = await off.store.row(off.scope, 'calendar', eventId);
        if (row && !row.deleted) return row.payload as unknown as CalendarEvent;
      }
      throw error;
    }
  }

  async createEvent(input: CalendarEventInput, override?: OfflineContext): Promise<CalendarEvent> {
    try {
      return await this.api.request<CalendarEvent>('/v1/calendar/events', { method: 'POST', body: input });
    } catch (error) {
      const off = this.activeOffline(override);
      if (error instanceof NetworkUnavailable && off && input.id) {
        const queued = await off.store.queue(off.scope, {
          table: 'calendar',
          rowId: input.id,
          op: 'upsert',
          payload: { ...input, id: input.id },
        });
        return queued.payload as unknown as CalendarEvent;
      }
      throw error;
    }
  }

  updateEvent(eventId: string, input: Partial<CalendarEventInput>): Promise<CalendarEvent> {
    return this.api.request(`/v1/calendar/events/${encodeURIComponent(eventId)}`, {
      method: 'PATCH',
      body: input,
    });
  }

  deleteEvent(eventId: string): Promise<void> {
    return this.api.request(`/v1/calendar/events/${encodeURIComponent(eventId)}`, { method: 'DELETE' });
  }

  /** Open time in the next 24 hours (the engine requires a window; it answers { free_slots: [...] }). */
  findFreeSlots(hours = 24, minMinutes = 30): Promise<{ free_slots?: { starts_at: string; ends_at: string; duration_minutes?: number }[] }> {
    const start = new Date(), end = new Date(start.getTime() + hours * 3_600_000);
    return this.api.request(`/v1/calendar/free?start_at=${encodeURIComponent(start.toISOString())}&end_at=${encodeURIComponent(end.toISOString())}&min_minutes=${minMinutes}`);
  }

  checkLeaveNow(body: JsonObject = {}): Promise<JsonObject> {
    return this.api.request('/v1/calendar/leave-now/check', { method: 'POST', body });
  }

  async cachedHabits(override?: OfflineContext): Promise<Habit[]> {
    const off = this.activeOffline(override);
    if (!off) return [];
    const rows = await off.store.rows(off.scope, 'habits');
    return rows.map((r) => r.payload as unknown as Habit);
  }

  async listHabits(override?: OfflineContext): Promise<Habit[]> {
    try {
      const res = await this.api.request<{ habits?: Habit[] } | Habit[]>('/v1/habits');
      return Array.isArray(res) ? res : (res.habits ?? []);
    } catch (error) {
      if (error instanceof NetworkUnavailable && this.activeOffline(override)) {
        return this.cachedHabits(override);
      }
      throw error;
    }
  }

  async createHabit(input: { id?: string; title: string; cadence?: 'daily' | 'weekly' }, override?: OfflineContext): Promise<Habit> {
    try {
      return await this.api.request<Habit>('/v1/habits', { method: 'POST', body: input });
    } catch (error) {
      const off = this.activeOffline(override);
      if (error instanceof NetworkUnavailable && off && input.id) {
        const queued = await off.store.queue(off.scope, {
          table: 'habits',
          rowId: input.id,
          op: 'upsert',
          payload: { ...input, id: input.id, cadence: input.cadence ?? 'daily', current_streak: 0 },
        });
        return queued.payload as unknown as Habit;
      }
      throw error;
    }
  }

  async logHabit(habitId: string, logId?: string, override?: OfflineContext): Promise<JsonObject> {
    try {
      return await this.api.request<JsonObject>(`/v1/habits/${encodeURIComponent(habitId)}/log`, {
        method: 'POST',
        body: {},
      });
    } catch (error) {
      const off = this.activeOffline(override);
      if (error instanceof NetworkUnavailable && off && logId) {
        const queued = await off.store.queue(off.scope, {
          table: 'habit_logs',
          rowId: logId,
          op: 'upsert',
          payload: (() => { const now = new Date().toISOString(); return { id: logId, habit_id: habitId, logged_at: now, completed_at: now, period_key: now.slice(0, 10) }; })(),
        });
        return queued.payload;
      }
      throw error;
    }
  }

  habitStats(): Promise<HabitStats> {
    return this.api.request('/v1/habits/stats');
  }

  async listTrips(): Promise<TravelTrip[]> {
    const res = await this.api.request<{ trips?: TravelTrip[] } | TravelTrip[]>('/v1/travel/trips');
    return Array.isArray(res) ? res : (res.trips ?? []);
  }

  createTrip(input: CreateTripInput): Promise<TravelTrip> {
    return this.api.request('/v1/travel/trips', { method: 'POST', body: input });
  }

  generatePackingList(tripId: string): Promise<JsonObject> {
    return this.api.request(`/v1/travel/trips/${encodeURIComponent(tripId)}/packing/generate`, {
      method: 'POST',
      body: {},
    });
  }

  async listSchedules(): Promise<ScheduledReminder[]> {
    const res = await this.api.request<{ schedules?: ScheduledReminder[] } | ScheduledReminder[]>('/v1/scheduler/schedules');
    return Array.isArray(res) ? res : (res.schedules ?? []);
  }

  async listOpportunities(): Promise<OpportunityItem[]> {
    const res = await this.api.request<{ opportunities?: OpportunityItem[] } | OpportunityItem[]>('/v1/opportunities?status=all&limit=200');
    return Array.isArray(res) ? res : (res.opportunities ?? []);
  }

  updateOpportunityStatus(opportunityId: string, status: string): Promise<JsonObject> {
    return this.api.request(`/v1/opportunities/${encodeURIComponent(opportunityId)}/status`, {
      method: 'POST',
      body: { status },
    });
  }

  async listOpportunityWatches(): Promise<OpportunityWatch[]> {
    const res = await this.api.request<{ watches?: OpportunityWatch[] } | OpportunityWatch[]>('/v1/opportunities/watches');
    return Array.isArray(res) ? res : (res.watches ?? []);
  }

  createOpportunityWatch(input: OpportunityWatch): Promise<OpportunityWatch> {
    return this.api.request('/v1/opportunities/watches', { method: 'POST', body: input });
  }

  checkOpportunityWatches(): Promise<JsonObject> {
    return this.api.request('/v1/opportunities/check', { method: 'POST' });
  }
}
