/* One STEER request at a time, kept outside any screen so it carries on when the chat shrinks to the floating
   circle. Screens subscribe with useLiveRun(); when an action changes something, the page it belongs to is opened
   (if the user lets STEER follow along) and every open screen reloads its data so the change appears live. */
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { fetch as streamingFetch } from 'expo/fetch';
import type { AgentResult } from '@/api/types';
import type { AgentStreamEvent } from '@/api/client';
import { call, humanize } from '@/ui';
import { dataChanged } from '@/ui/dataSignal';
import { chatMemory as memory } from './chatMemory';

export type LiveStep = { label: string; done: boolean; page?: string };
export type LiveState = {
  busy: boolean;
  goal: string | null;
  steps: LiveStep[];
  /** the page STEER is working on right now (for the "watch it happen" move) */
  page: string | null;
  /** the reply's first line once finished, shown next to the circle until the chat is opened */
  finished: string | null;
};

let state: LiveState = { busy: false, goal: null, steps: [], page: null, finished: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<LiveState>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const getLive = () => state;
export function useLiveRun(): LiveState { return useSyncExternalStore(subscribe, getLive, getLive); }
export function clearFinished(): void { if (state.finished) set({ finished: null }); }

/* An action that changes something, and the page where the user can watch it land. Reading and searching stay in
   the chat. Order matters: the first matching rule wins. */
const CHANGES = /(^|_)(add|create|record|log|set|update|complete|delete|remove|save|draft|send|receive|fulfill|cancel|edit|mark|payment|start)(_|$)|_(sale|expense|recurring_bill|budget|card|deck|trip|itinerary|goal|promotion|order)/;
const PAGES: [RegExp, string][] = [
  [/^tasks_/, '/tasks'],
  [/^calendar_/, '/plan/calendar'],
  [/^habits_/, '/plan/habits'],
  [/^travel_/, '/plan/trips'],
  [/^finance_|^money_/, '/money'],
  [/^shop_catalog_order|^shop_po_|^shop_reorder/, '/shop/orders'],
  [/^shop_item|^shop_stock|^shop_product/, '/shop/stock'],
  [/^shop_credit|^shop_debtor/, '/shop/debtors'],
  [/^shop_/, '/shop'],
  [/^contacts_/, '/contacts'],
  [/^people_message|^people_conversation|^people_member/, '/chat'],
  [/^email_/, '/email'],
  [/^study_/, '/learn/review'],
  [/^edu_/, '/learn'],
  [/^files_create|^documents_/, '/docs'],
  [/^spaces_/, '/spaces'],
  [/^content_/, '/make'],
  [/^webcode_/, '/code'],
];
export function pageForTool(tool: string): string | null {
  if (!CHANGES.test(tool)) return null;
  return PAGES.find(([re]) => re.test(tool))?.[1] ?? null;
}

/** Ask STEER. `onPage` is called when an action that changes something starts, with the page to show. */
export async function runSteer(goal: string, onPage?: (page: string) => void): Promise<void> {
  const g = goal.trim();
  if (!g || state.busy) return;
  memory.turns = [...memory.turns, { you: g }];
  set({ busy: true, goal: g, steps: [], page: null, finished: null });
  const byIndex: Record<number, LiveStep> = {};
  const publish = () => set({ steps: Object.keys(byIndex).map(Number).sort((a, b) => a - b).map((k) => byIndex[k]!) });
  const onEvent = (ev: AgentStreamEvent) => {
    if (!ev.call || (ev.type !== 'tool_call.started' && ev.type !== 'tool_call.finished')) return;
    const tool = String(ev.call.tool ?? '');
    const label = ev.call.live ?? ev.call.friendly ?? humanize(String(ev.call.title ?? tool));
    const page = pageForTool(tool) ?? undefined;
    if (ev.type === 'tool_call.started') {
      byIndex[ev.call.i] = { label: `${label}…`, done: false, page };
      if (page && page !== state.page) { set({ page }); onPage?.(page); }
    } else {
      byIndex[ev.call.i] = { label: String(ev.call.friendly ?? label), done: true, page };
      if (page) dataChanged();  // the page on screen reloads, so the new item appears
    }
    publish();
  };
  let turn: (typeof memory.turns)[number];
  try {
    // phones need expo's fetch to read the answer as it streams; browsers stream with their own fetch
    const r = await call((api) => api.runStream(g, memory.history.slice(-20), onEvent,
      Platform.OS === 'web' ? undefined : (streamingFetch as unknown as typeof fetch)) as Promise<AgentResult>);
    const out = (r.output ?? '').trim() || (r.needs_input && r.question ? r.question.question : 'Done.');
    memory.history = [...memory.history, { role: 'user', content: g }, { role: 'assistant', content: out }];
    turn = { you: g, reply: out, approvals: r.approvals.length,
      steps: r.tool_calls.map((c) => ({ name: String(c.friendly ?? humanize(String(c.tool ?? c.name ?? 'step'))), status: String(c.status ?? 'done') })) };
  } catch (e) {
    turn = { you: g, error: (e as Error).message };
  }
  memory.turns = [...memory.turns.slice(0, -1), turn];
  dataChanged();
  const first = (turn.reply ?? turn.error ?? '').split('\n').find((l) => l.trim()) ?? 'Done.';
  set({ busy: false, finished: first.length > 90 ? `${first.slice(0, 88)}…` : first });
}
