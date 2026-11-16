import type { Content } from './crypto';
import type { NearbyEvent, NearbyService } from './service';
import type { NearbyStore } from './store';

/** Offline received bundles become separate receiver-owned local copies, never edits of the sender's source. */
export async function classroomCopies(store: NearbyStore, userId: string) {
  return (await store.list()).filter((row) => row.kind === 'bundle' && !row.outgoing).map((row) => {
    const content = JSON.parse(row.body) as Content;
    const bundle = content.payload.bundle as { kind: string; title: string; payload: Record<string, unknown> };
    return { id: row.id, owner_id: userId, kind: bundle.kind, title: bundle.title, payload: bundle.payload, version: 1 };
  });
}

export interface QuizQuestion { id: string; prompt: string; choices: string[] }
export interface QuizAnswer { device: string; question_id: string; choice: number }

/** A small foreground Wi-Fi quiz: paired teacher, explicit membership, one response per question. No exam/gradebook claim. */
export class NearbyClassroom {
  private question: QuizQuestion | null = null;
  private answers = new Map<string, QuizAnswer>();
  private members = new Set<string>();
  private listeners = new Set<() => void>();
  private answered = new Set<string>();
  private stop: () => void;
  constructor(private nearby: NearbyService, readonly sessionId: string,
    readonly teacherDevice: string, readonly ownDevice: string) {
    if (!/^[0-9a-f]{32}$/.test(sessionId)) throw new Error('Invalid classroom session ID');
    this.stop = nearby.onContent((event) => this.receive(event));
  }
  get currentQuestion(): QuizQuestion | null { return this.question; }
  get responses(): QuizAnswer[] { return [...this.answers.values()]; }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; }
  addStudent(device: string): void {
    if (this.ownDevice !== this.teacherDevice || this.members.size >= 8) throw new Error('Only the teacher can add up to8 paired students');
    this.members.add(device);
  }
  async ask(question: QuizQuestion): Promise<void> {
    if (this.ownDevice !== this.teacherDevice || !validQuestion(question)) throw new Error('Invalid classroom question');
    this.question = question; this.answers.clear();
    await Promise.all([...this.members].map((device) => this.nearby.send(device, 'live',
      { session_id: this.sessionId, type: 'question', question })));
  }
  async answer(choice: number): Promise<void> {
    const question = this.question;
    if (this.ownDevice === this.teacherDevice || !question || this.answered.has(question.id)
      || !Number.isInteger(choice) || choice < 0 || choice >= question.choices.length) throw new Error('Choose one answer for the current question');
    await this.nearby.send(this.teacherDevice, 'live', { session_id: this.sessionId, type: 'answer', question_id: question.id, choice });
    this.answered.add(question.id);
  }
  private receive(event: NearbyEvent): void {
    if (event.medium !== 'wifi' || event.content.kind !== 'live' || event.content.payload.session_id !== this.sessionId) return;
    const data = event.content.payload;
    const question = this.question;
    if (this.ownDevice !== this.teacherDevice && event.content.from_device === this.teacherDevice
      && data.type === 'question' && validQuestion(data.question)) this.question = data.question;
    else if (this.ownDevice === this.teacherDevice && this.members.has(event.content.from_device) && data.type === 'answer'
      && question && data.question_id === question.id && typeof data.choice === 'number' && Number.isInteger(data.choice)
      && data.choice >= 0 && data.choice < question.choices.length && !this.answers.has(event.content.from_device)) {
      this.answers.set(event.content.from_device, { device: event.content.from_device, question_id: question.id, choice: data.choice });
    } else return;
    for (const listener of this.listeners) listener();
  }
  dispose(): void { this.stop(); this.members.clear(); this.answers.clear(); this.listeners.clear(); }
}
function validQuestion(value: unknown): value is QuizQuestion {
  const question = value as QuizQuestion | undefined;
  return Boolean(question && typeof question.id === 'string' && question.id.length <= 64 && question.id
    && typeof question.prompt === 'string' && question.prompt.length <= 2000 && question.prompt
    && Array.isArray(question.choices) && question.choices.length >= 2 && question.choices.length <= 8
    && question.choices.every((choice) => typeof choice === 'string' && choice.length <= 500));
}
