/* Search STEER: every place in the app, in plain everyday words, so people can find a tool by typing what they
   mean ("sell", "who owes me", "password"). Pure data + matching (no UI imports), so it is easy to test.
   Feature switches and admin-only places are filtered by the caller. */
import type { IconName } from '@/ui/Icon';

export type Section = 'Today' | 'STEER' | 'Plan' | 'Money' | 'Shop' | 'Learn' | 'Make' | 'People' | 'Care' | 'Settings';

export interface Place {
  path: string;
  title: string;
  sub: string;
  icon: IconName;
  section: Section;
  /** Other words people use for this place (lower case). */
  words: string[];
  adminOnly?: boolean;
}

export const SECTIONS: { section: Section; icon: IconName; path: string }[] = [
  { section: 'Plan', icon: 'cal', path: '/dayplan' },
  { section: 'Money', icon: 'wallet', path: '/money' },
  { section: 'Shop', icon: 'bag', path: '/shop' },
  { section: 'Learn', icon: 'book', path: '/learn' },
  { section: 'Make', icon: 'pen', path: '/make' },
  { section: 'People', icon: 'chat', path: '/chat' },
  { section: 'Care', icon: 'help', path: '/care' },
  { section: 'Settings', icon: 'me', path: '/me' },
];

export const PLACES: Place[] = [
  // Today and STEER
  { path: '/', title: 'Today', sub: 'Your day at a glance', icon: 'today', section: 'Today', words: ['home', 'dashboard', 'start'] },
  { path: '/briefing', title: 'Briefing', sub: 'What matters before you move', icon: 'spark', section: 'Today', words: ['summary', 'morning', 'news', 'update'] },
  { path: '/alerts', title: 'Alerts', sub: 'Everything STEER told you', icon: 'bell', section: 'Today', words: ['notifications', 'reminders', 'messages from steer'] },
  { path: '/activity', title: 'Activity', sub: 'Everything STEER did', icon: 'check', section: 'Today', words: ['history', 'log', 'what happened'] },
  { path: '/steer', title: 'Ask STEER', sub: 'Ask for anything', icon: 'wheel', section: 'STEER', words: ['ai', 'assistant', 'help me', 'chat with steer', 'question'] },
  { path: '/steer/voice', title: 'Talk to STEER', sub: 'Speak instead of typing', icon: 'mic', section: 'STEER', words: ['voice', 'speak', 'microphone', 'talk'] },
  { path: '/approvals', title: 'Decisions', sub: 'Things waiting for your OK', icon: 'shield', section: 'STEER', words: ['approve', 'approval', 'waiting', 'pending', 'ok', 'confirm'] },
  { path: '/questions', title: 'Questions', sub: 'What STEER needs from you', icon: 'help', section: 'STEER', words: ['answer', 'needs input'] },
  { path: '/steer/history', title: 'Past chats and jobs', sub: 'Pick up where you left off', icon: 'history', section: 'STEER', words: ['history', 'old chats', 'jobs', 'previous'] },
  { path: '/autonomy', title: 'What STEER may do alone', sub: 'Off, suggest, draft, ask first', icon: 'shield', section: 'STEER', words: ['autonomy', 'permissions', 'limits', 'allow'] },
  { path: '/tools', title: 'All tools', sub: 'Every tool in one place', icon: 'grid', section: 'STEER', words: ['tools', 'apps', 'everything', 'features'] },
  // Plan
  { path: '/dayplan', title: 'Day plan', sub: 'Plan today hour by hour', icon: 'cal', section: 'Plan', words: ['schedule', 'plan my day', 'agenda', 'timetable'] },
  { path: '/tasks', title: 'Tasks', sub: 'Your to-do list', icon: 'tasks', section: 'Plan', words: ['todo', 'to do', 'to-do', 'list', 'jobs to do', 'checklist'] },
  { path: '/plan/calendar', title: 'Calendar', sub: 'Events and meetings', icon: 'cal', section: 'Plan', words: ['events', 'meeting', 'appointment', 'date'] },
  { path: '/plan/reminders', title: 'Reminders', sub: 'Things to remember', icon: 'bell', section: 'Plan', words: ['remind me', 'alarm', 'remember'] },
  { path: '/plan/habits', title: 'Habits', sub: 'Daily routines and streaks', icon: 'check', section: 'Plan', words: ['routine', 'streak', 'daily', 'habit'] },
  { path: '/plan/trips', title: 'Trips', sub: 'Travel plans', icon: 'cal', section: 'Plan', words: ['travel', 'journey', 'flight', 'trip'] },
  // Money
  { path: '/money', title: 'Money', sub: "This month's money", icon: 'wallet', section: 'Money', words: ['budget', 'spending', 'income', 'finance', 'balance', 'naira'] },
  { path: '/money/expense', title: 'Add expense or income', sub: 'Record money in or out', icon: 'coins', section: 'Money', words: ['expense', 'spent', 'paid', 'income', 'received', 'record money', 'transaction'] },
  { path: '/calculators', title: 'Calculators', sub: 'Loans, splits, profit', icon: 'grid', section: 'Money', words: ['calculate', 'loan', 'interest', 'split bill', 'profit', 'percentage'] },
  // Shop
  { path: '/shop', title: 'Shop', sub: 'Your shop at a glance', icon: 'bag', section: 'Shop', words: ['business', 'store', 'shop home'] },
  { path: '/shop/sale', title: 'New sale', sub: 'Sell at the counter', icon: 'bag', section: 'Shop', words: ['sell', 'sale', 'checkout', 'pos', 'customer buying', 'receipt'] },
  { path: '/shop/stock', title: 'Stock', sub: 'Products and how many you have', icon: 'grid', section: 'Shop', words: ['inventory', 'products', 'goods', 'items', 'add product', 'price'] },
  { path: '/shop/debtors', title: 'Who owes me', sub: 'Customers on credit', icon: 'wallet', section: 'Shop', words: ['debt', 'debtors', 'credit', 'owe', 'owes', 'unpaid', 'customer owes'] },
  { path: '/shop/sales', title: 'Sales history', sub: 'Every sale and receipt', icon: 'doc', section: 'Shop', words: ['sales', 'receipts', 'history', 'sold'] },
  { path: '/shop/reports', title: 'Shop reports', sub: 'Sales, costs and profit', icon: 'coins', section: 'Shop', words: ['report', 'profit', 'loss', 'how much i made', 'summary'] },
  { path: '/shop/suppliers', title: 'Suppliers', sub: 'Who you buy from', icon: 'me', section: 'Shop', words: ['supplier', 'vendor', 'buy goods', 'restock'] },
  { path: '/shop/stocktake', title: 'Count my stock', sub: 'Check what is really on the shelf', icon: 'check', section: 'Shop', words: ['stocktake', 'count', 'audit'] },
  { path: '/shop/returns', title: 'Returns', sub: 'Goods brought back', icon: 'undo', section: 'Shop', words: ['return', 'refund', 'brought back'] },
  { path: '/shop/orders', title: 'Orders', sub: 'Customer and supplier orders', icon: 'doc', section: 'Shop', words: ['order', 'delivery'] },
  { path: '/shop/tools', title: 'Shop tools', sub: 'Everything else for the shop', icon: 'grid', section: 'Shop', words: ['more shop'] },
  // Learn
  { path: '/learn', title: 'Learn', sub: 'Study, quizzes, teaching and sharing in one place', icon: 'book', section: 'Learn', words: ['study', 'school', 'exam', 'class', 'lesson', 'quiz', 'flashcards', 'homework', 'teacher', 'gradebook', 'revision'] },
  { path: '/learn/review', title: 'Review cards', sub: "Today's flashcards", icon: 'book', section: 'Learn', words: ['flashcards', 'revise', 'revision', 'memorise'] },
  { path: '/learn/exam-plan', title: 'Exam plan', sub: 'Plan your revision', icon: 'cal', section: 'Learn', words: ['exam', 'test', 'waec', 'jamb', 'study plan'] },
  // Make
  { path: '/make', title: 'Make', sub: 'Posts, images and templates', icon: 'pen', section: 'Make', words: ['create', 'post', 'social media', 'design', 'flyer', 'content'] },
  { path: '/docs', title: 'Documents', sub: 'Your files', icon: 'doc', section: 'Make', words: ['files', 'pdf', 'document', 'letter', 'cv'] },
  { path: '/scans', title: 'Scans and voice notes', sub: 'Receipts, pages and voice notes', icon: 'camera', section: 'Make', words: ['scan', 'captures', 'camera', 'photo', 'receipt photo', 'voice note'] },
  { path: '/find', title: 'Web search', sub: 'Look things up online', icon: 'search', section: 'Make', words: ['google', 'internet', 'search web', 'look up'] },
  { path: '/code', title: 'Code studio', sub: 'Games and tools STEER builds', icon: 'code', section: 'Make', words: ['code', 'app', 'game', 'website'] },
  // People
  { path: '/chat', title: 'Chats', sub: 'Messages with people', icon: 'chat', section: 'People', words: ['message', 'chat', 'inbox', 'dm', 'text'] },
  { path: '/contacts', title: 'Contacts', sub: 'People you know', icon: 'me', section: 'People', words: ['people', 'phone numbers', 'friends', 'customers list'] },
  { path: '/connections', title: 'Connections', sub: 'People on STEER', icon: 'me', section: 'People', words: ['friends', 'network', 'add friend'] },
  { path: '/calls', title: 'Calls', sub: 'Voice and video calls', icon: 'phone', section: 'People', words: ['call', 'phone', 'video', 'ring'] },
  { path: '/email', title: 'Email', sub: 'Your inbox', icon: 'mail', section: 'People', words: ['mail', 'gmail', 'inbox', 'send email'] },
  { path: '/compose', title: 'New message', sub: 'Email or Telegram', icon: 'send', section: 'People', words: ['write', 'send', 'compose', 'new email'] },
  { path: '/spaces', title: 'Spaces', sub: 'Shared places for groups', icon: 'grid', section: 'People', words: ['group', 'team', 'family', 'shared'] },
  { path: '/nearby', title: 'Nearby sharing', sub: 'Share with people close by', icon: 'send', section: 'People', words: ['share', 'nearby', 'send file', 'bluetooth'] },
  { path: '/steer-id', title: 'My STEER ID', sub: 'Your @name for people', icon: 'me', section: 'People', words: ['username', 'handle', 'id', 'profile name'] },
  // Care
  { path: '/care', title: 'Customer care', sub: 'Your business inbox', icon: 'help', section: 'Care', words: ['support', 'customers', 'complaints', 'tickets', 'whatsapp', 'telegram'] },
  { path: '/care/channels', title: 'Care channels', sub: 'WhatsApp and Telegram for customers', icon: 'chat', section: 'Care', words: ['whatsapp', 'telegram', 'connect channel'] },
  // Settings
  { path: '/me', title: 'Me and settings', sub: 'Profile and settings', icon: 'me', section: 'Settings', words: ['settings', 'profile', 'account', 'preferences'] },
  { path: '/me/ai', title: 'AI', sub: 'Pick your AI and add AI keys', icon: 'spark', section: 'Settings', words: ['api key', 'keys', 'groq', 'openrouter', 'model', 'ai settings'] },
  { path: '/me/notifications', title: 'Notifications', sub: 'What reaches you, and when', icon: 'bell', section: 'Settings', words: ['alerts', 'quiet hours', 'sound', 'do not disturb'] },
  { path: '/me/security', title: 'Security', sub: 'Password, lock and devices', icon: 'shield', section: 'Settings', words: ['password', 'change password', 'lock', 'pin', 'sign out', 'logout'] },
  { path: '/me/devices', title: 'Signed-in phones', sub: 'Phones using your account', icon: 'me', section: 'Settings', words: ['devices', 'phones', 'sign out phone'] },
  { path: '/me/appearance', title: 'Appearance', sub: 'Text size and motion', icon: 'me', section: 'Settings', words: ['text size', 'font', 'bigger text', 'accessibility', 'motion'] },
  { path: '/me/memory', title: 'What STEER knows', sub: 'Saved memories', icon: 'book', section: 'Settings', words: ['memory', 'memories', 'privacy', 'forget'] },
  { path: '/me/sync', title: 'Offline and sync', sub: 'Connection and saving', icon: 'undo', section: 'Settings', words: ['offline', 'sync', 'internet', 'backup'] },
  { path: '/me/services', title: 'Connected services', sub: 'Accounts and integrations', icon: 'grid', section: 'Settings', words: ['connect', 'google', 'telegram', 'integrations'] },
  { path: '/me/night', title: 'Overnight tasks', sub: 'Work STEER prepares overnight', icon: 'moon', section: 'Settings', words: ['night work', 'overnight', 'nightshift', 'schedule'] },
  { path: '/guide', title: 'Learn STEER', sub: 'Short guided tours of every part', icon: 'book', section: 'Settings', words: ['guide', 'tour', 'tutorial', 'help', 'how to use', 'walkthrough'] },
  { path: '/me/admin', title: 'Admin', sub: 'Accounts, phones, features and updates', icon: 'shield', section: 'Settings', words: ['admin', 'users', 'manage', 'release', 'update app'], adminOnly: true },
];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Best matches first. Title hits beat everyday-word hits, which beat description hits. */
export function searchPlaces(query: string, places: Place[]): Place[] {
  const q = norm(query);
  if (!q) return [];
  const terms = q.split(' ');
  const scored: { p: Place; score: number }[] = [];
  for (const p of places) {
    const title = norm(p.title), sub = norm(p.sub), words = p.words.map(norm), section = norm(p.section);
    let score = 0;
    if (title === q) score += 100;
    else if (title.startsWith(q)) score += 60;
    else if (title.includes(q)) score += 40;
    if (words.some((w) => w === q)) score += 50;
    else if (words.some((w) => w.startsWith(q) || q.startsWith(w))) score += 30;
    else if (words.some((w) => w.includes(q))) score += 15;
    // every typed word should appear somewhere; partial matches still count a little
    const hay = [title, sub, section, ...words].join(' ');
    const found = terms.filter((t) => hay.includes(t)).length;
    if (found === terms.length) score += 10 * found; else score += 2 * found;
    if (sub.includes(q)) score += 8;
    if (score >= 10) scored.push({ p, score });
  }
  return scored.sort((a, b) => b.score - a.score || a.p.title.localeCompare(b.p.title)).map((x) => x.p);
}
