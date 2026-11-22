/* "Learn STEER" - the optional way to learn the app.
   Content lives here, on the phone: short tracks, each pointing at a REAL control on a REAL screen and asking the
   person to do the thing. Nothing here sends, publishes or saves anything: steps that could leave STEER stop at a
   clearly-labelled practice sheet that never reaches the engine.
   No emoji, no invented people, no invented money. One sentence per step. */
import { featureVisible, type FeatureFlags } from '@/features/flags';
import { PLACES, searchPlaces, type Place } from '@/features/search/registry';
import type { IconName } from '@/ui';

/* A step finishes in one of two ways:
   - route:    the person arrives at `to` (they tapped the real tab, row or button);
   - practice: they use the practice control (nothing leaves STEER). */
export type StepDone = 'route' | 'practice';

export type Practice =
  | { kind: 'confirm'; title: string; note: string; lines: [string, string][]; confirm: string; done: string }
  | { kind: 'write'; title: string; label: string; placeholder: string; button: string; done: string };

export type GuideStep = {
  id: string;
  /** What to do, one sentence, said plainly. */
  title: string;
  /** Optional second line: why it matters. */
  hint?: string;
  /** Go here first so the control is on screen. */
  route?: string;
  /** The route that proves the person did it (tabs, rows, buttons all navigate). */
  to?: string;
  /** A control already wrapped in <TipTarget tip={{ key }}> on that screen: the tour rings it. */
  tipKey?: string;
  done: StepDone;
  practice?: Practice;
};

export type GuideTrack = {
  id: string;
  title: string;
  sub: string;
  icon: IconName;
  /** Only offered to administrators (GET /v1/admin/me says yes). */
  adminOnly?: boolean;
  steps: GuideStep[];
};

export const TRACKS: GuideTrack[] = [
  {
    id: 'getting-around',
    title: 'Getting around',
    sub: 'The five tabs, the STEER button and Back',
    icon: 'grid',
    steps: [
      { id: 'tab-chat', title: 'Tap the Chat tab in the bar below.', hint: 'Each tab is one part of STEER.', route: '/', to: '/chat', done: 'route' },
      { id: 'tab-shop', title: 'Now tap the Shop tab.', hint: 'Shop keeps selling, stock and customers together.', route: '/chat', to: '/shop', done: 'route' },
      { id: 'open-stock', title: 'Open Stock inside Shop.', hint: 'Tap the Stock tile to see your products.', route: '/shop', to: '/shop/stock', tipKey: 's23-stock', done: 'route' },
      { id: 'go-back', title: 'Tap the round Back button to return.', hint: 'Back is top left on every screen inside a tab.', route: '/shop/stock', to: '/shop', done: 'route' },
      { id: 'tab-steer', title: 'The middle button is STEER.', hint: 'That is where you ask for anything, in your own words.', route: '/shop', to: '/steer', done: 'route' },
    ],
  },
  {
    id: 'ask-steer',
    title: 'Ask STEER',
    sub: 'Chat, voice, and nothing leaving without your OK',
    icon: 'wheel',
    steps: [
      { id: 'steer-ask', title: 'Ask in one sentence, in your own words.', hint: 'There is nothing to learn by heart.', route: '/steer', to: '/steer', tipKey: 'S16:start', done: 'route' },
      { id: 'steer-voice', title: 'Tap the mic to speak instead of typing.', hint: 'Your words appear first, so you can fix them.', route: '/steer', to: '/steer/voice', tipKey: 'S16:mic', done: 'route' },
      { id: 'approvals', title: 'Anything that needs your OK waits in Decisions.', hint: 'Nothing leaves STEER until you approve the exact words.', route: '/steer', to: '/approvals', tipKey: 'S19:tabs', done: 'route' },
      {
        id: 'practice-approve', title: 'Try approving something.', hint: 'This is practice. Nothing is sent.',
        done: 'practice', practice: { kind: 'confirm', title: 'Practice: approve this?', note: 'This is practice. Nothing leaves STEER and nothing is saved.', lines: [['Sending', 'Nothing — this is practice'], ['Where it stays', 'In STEER']], confirm: 'Approve (practice)', done: 'Approved in practice. A real approval sends only after you confirm the exact words.' },
      },
    ],
  },
  {
    id: 'plan-day',
    title: 'Plan your day',
    sub: 'Tasks, the day plan and the calendar',
    icon: 'today',
    steps: [
      { id: 'today-pins', title: 'Today shows what matters now.', hint: 'The pins are the places you use most.', route: '/', to: '/', tipKey: 'S11:pins', done: 'route' },
      {
        id: 'practice-task', title: 'Write a task once, in practice.', hint: 'Nothing is saved in practice.',
        done: 'practice', practice: { kind: 'write', title: 'Practice: add a task', label: 'Task', placeholder: 'e.g. Review the week', button: 'Add (practice)', done: 'Task written in practice. Nothing was saved.' },
      },
      { id: 'dayplan', title: 'Plan today hour by hour.', hint: 'Blocks on the day plan are yours to move.', route: '/tasks', to: '/dayplan', tipKey: 'n39-focus', done: 'route' },
      { id: 'calendar', title: 'Events and reminders live in Calendar.', hint: 'The same events show on Today when they matter.', route: '/dayplan', to: '/plan/calendar', done: 'route' },
    ],
  },
  {
    id: 'money-shop',
    title: 'Money & Shop',
    sub: 'This month, expenses, stock and selling',
    icon: 'coins',
    steps: [
      { id: 'money', title: 'Money shows this month in one place.', hint: 'Naira only, never dollars.', route: '/money', to: '/money', tipKey: 's32-budgets', done: 'route' },
      {
        id: 'practice-expense', title: 'Record an expense in practice.', hint: 'Practice never reaches your records.',
        done: 'practice', practice: { kind: 'confirm', title: 'Practice: record an expense?', note: 'This is practice. Nothing is saved to your money records.', lines: [['Amount', 'Practice only'], ['Where it stays', 'In STEER']], confirm: 'Record (practice)', done: 'Expense recorded in practice. Nothing was saved.' },
      },
      { id: 'shop', title: 'Shop shows the day at a glance.', hint: 'Totals, low stock and what needs you.', route: '/money', to: '/shop', tipKey: 's23-totals', done: 'route' },
      {
        id: 'practice-sale', title: 'Ring up a sale in practice.', hint: 'No product, no money, nothing recorded.',
        done: 'practice', practice: { kind: 'confirm', title: 'Practice: finish a sale?', note: 'This is practice. No sale is recorded and no receipt is made.', lines: [['Sale', 'Practice only'], ['Where it stays', 'In STEER']], confirm: 'Finish sale (practice)', done: 'Sale finished in practice. Nothing was recorded.' },
      },
    ],
  },
  {
    id: 'people-calls',
    title: 'People & calls',
    sub: 'Chats, contacts and internet calls',
    icon: 'phone',
    steps: [
      { id: 'chat', title: 'Chats are messages with people.', hint: 'Groups have their own space.', route: '/shop', to: '/chat', tipKey: 'S50:people', done: 'route' },
      { id: 'contacts', title: 'Contacts are people you already know.', hint: 'Your phone contacts stay on your phone.', route: '/chat', to: '/contacts', done: 'route' },
      { id: 'calls', title: 'Calls work over the internet.', hint: 'Incoming calls ring while STEER is open.', route: '/contacts', to: '/calls', done: 'route' },
      {
        id: 'practice-message', title: 'Send a message in practice.', hint: 'Nothing leaves your phone.',
        done: 'practice', practice: { kind: 'confirm', title: 'Practice: send this message?', note: 'This is practice. No message is sent and nobody is contacted.', lines: [['To', 'Nobody — practice'], ['Where it stays', 'In STEER']], confirm: 'Send (practice)', done: 'Message sent in practice. Nobody was contacted.' },
      },
    ],
  },
  {
    id: 'admin',
    title: 'Admin',
    sub: 'Platform accounts, features, releases and updates',
    icon: 'shield',
    adminOnly: true,
    steps: [
      { id: 'admin-home', title: 'Admin mode starts with the overview.', hint: 'Accounts, phones and releases are one tap away.', route: '/me', to: '/me/admin', done: 'route' },
      { id: 'admin-features', title: 'Switch a feature off for everyone.', hint: 'A switched-off feature disappears from the app.', route: '/me/admin', to: '/me/admin/features', done: 'route' },
      { id: 'admin-updates', title: 'Send an update without a reinstall.', hint: 'Publishing is signed on your PC, never on the server.', route: '/me/admin/system', to: '/me/admin/updates', done: 'route' },
    ],
  },
];

export function getTrack(id: string | undefined): GuideTrack | null {
  return TRACKS.find((t) => t.id === id) ?? null;
}

export function visibleTracks(admin: boolean, flags?: FeatureFlags): GuideTrack[] {
  return TRACKS.filter((t) => {
    if (t.adminOnly && !admin) return false;
    if (!flags) return true;
    return t.steps.every((st) => (!st.to || featureVisible(st.to, flags)) && (!st.route || featureVisible(st.route, flags)));
  });
}

/* One place, one step: used by the "Where is…?" search. */
export type GuideHit = {
  kind: 'place' | 'step';
  title: string;
  sub: string;
  route: string;
  tipKey?: string;
  trackId?: string;
  stepIndex?: number;
};

/* Search the places registry (via searchPlaces) and the guided tracks. */
export function searchGuide(query: string, places: Place[] = PLACES, admin = false, flags?: FeatureFlags): GuideHit[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const allowed = places.filter((p) => (!p.adminOnly || admin) && (!flags || featureVisible(p.path, flags)));
  const out: GuideHit[] = searchPlaces(q, allowed).map((p) => ({
    kind: 'place',
    title: p.title,
    sub: p.sub,
    route: p.path,
  }));
  const words = q.split(/\s+/);
  const hit = (haystack: string) => words.every((w) => haystack.toLowerCase().includes(w));
  for (const track of visibleTracks(admin, flags)) {
    track.steps.forEach((step, i) => {
      if (!step.to) return;
      if (flags && !featureVisible(step.to, flags)) return;
      if (hit(`${step.title} ${step.hint ?? ''} ${track.title}`)) {
        out.push({ kind: 'step', title: step.title, sub: `${track.title} · ${i + 1} of ${track.steps.length}`, route: step.to, tipKey: step.tipKey, trackId: track.id, stepIndex: i });
      }
    });
    if (hit(`${track.title} ${track.sub}`)) out.push({ kind: 'place', title: track.title, sub: track.sub, route: `/guide/${track.id}` });
  }
  /* One row per destination; attach tipKey if a step matched the same destination so tour.peek rings the control. */
  const byRoute = new Map<string, GuideHit>();
  for (const h of out) {
    const prev = byRoute.get(h.route);
    if (!prev) {
      byRoute.set(h.route, h);
    } else if (!prev.tipKey && h.tipKey) {
      byRoute.set(h.route, { ...prev, tipKey: h.tipKey });
    }
  }
  return Array.from(byRoute.values()).slice(0, 8);
}
