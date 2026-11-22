import { NetworkUnavailable, type ApiClient } from './client';
import type { OfflineContext, FeatureToolResponse } from './money';
import type { OfflineStore } from '../offline/store';
import type { DocFormat, GeneratedFile, JsonObject } from './types';

export interface StudyDeck {
  id: string;
  title: string;
  subject?: string | null;
  exam_date?: string | null;
  created_at?: string;
}

export interface CreateDeckInput {
  id?: string;
  title: string;
  subject?: string;
  exam_date?: string;
}

export interface StudyCard {
  id: string;
  deck_id: string;
  front: string;
  back: string;
  due_at?: string | null;
  interval_days?: number;
  easiness?: number;
}

export interface CreateCardInput {
  id?: string;
  deck_id: string;
  front: string;
  back: string;
}

export interface CardReviewResult {
  id?: string;
  interval_days?: number;
  next_interval_days?: number;
  due_at?: string;
}

export interface StudyPlan {
  id: string;
  exam_name: string;
  exam_date: string;
  daily_minutes?: number;
  sessions?: { date?: string; topic?: string; duration_minutes?: number }[];
}

export interface LearningGoal {
  id: string;
  goal: string;
  title?: string;
  deadline?: string | null;
  days_left?: number;
  course?: string | Record<string, unknown> | null;
  target_daily_minutes?: number | null;
  resources?: { title?: string; url?: string; kind?: string }[];
  plan?: { milestones?: { title?: string; date?: string; status?: string }[] };
  progress?: {
    total_tasks?: number;
    completed_tasks?: number;
    overdue_tasks?: number;
    completion_pct?: number;
    pace?: string;
  };
}

export interface CreateGoalInput {
  goal: string;
  deadline: string;
  course?: string | Record<string, unknown>;
  target_daily_minutes?: number;
}

export interface GoalResourceInput {
  title: string;
  url?: string;
  kind?: string;
}

export interface ClassroomShare {
  id?: string;
  code: string;
  kind?: 'quiz' | 'deck' | 'worksheet' | 'document' | string;
  title: string;
  join_rule?: 'open' | 'code' | 'approved' | 'approval' | string;
  public_url?: string;
  qr_payload?: string;
  payload?: JsonObject;
}

export interface CreateShareInput {
  kind: 'quiz' | 'deck' | 'worksheet' | 'document' | string;
  title: string;
  join_rule?: 'open' | 'code' | 'approved' | 'approval';
  payload?: JsonObject;
}

export interface GradebookEntry {
  id?: string;
  student_id?: string;
  student_name: string;
  assessment: string;
  grade_title?: string;
  score: number;
  max_score?: number;
  class_name?: string;
  falling_behind?: boolean;
}

export interface GradebookResponse {
  grades?: GradebookEntry[];
  entries?: GradebookEntry[];
  students?: { id?: string; student_name: string; class_name?: string; average_grade_pct?: number; falling_behind?: boolean }[];
}

export interface EducationQuizQuestion {
  id?: string;
  type?: string;
  prompt?: string;
  question?: string;
  options?: string[];
  items?: string[];
  left?: string[];
  right?: string[];
  answer?: string;
}

export interface EducationQuiz {
  id: string;
  title?: string;
  subject?: string;
  topic?: string;
  document_id?: string | null;
  questions?: EducationQuizQuestion[];
}

export interface CreateQuizInput {
  title: string;
  subject?: string;
  notes?: string;
  document_id?: string;
  topic?: string;
  num_questions?: number;
}

export interface QuizMarkResult {
  id?: string;
  quiz_id?: string;
  total_score?: number;
  max_score?: number;
  percentage?: number;
  marked_items?: JsonObject[];
  score_pct?: number;
  correct?: number;
  total?: number;
  weak_topics?: string[];
  feedback?: JsonObject[];
}

export type StudentHelperKind =
  | 'essay-coach'
  | 'homework-help'
  | 'stem-solve'
  | 'textbook-tutor'
  | 'language'
  | 'lecture-notes'
  | 'past-paper'
  | 'skill-roadmap'
  | 'course-track'
  | 'timetable'
  | 'group-study';

export interface LessonPlanInput {
  subject: string;
  grade?: string;
  duration?: string;
  topic: string;
}

/** Data layer for Area 3: Learn (15 screens: S34, S36B, S35, S36, S37, S38, S39, S83, N25-N29, S68, S69) with OfflineStore integration for study and study_cards. */
export class LearnApi {
  constructor(
    private readonly api: ApiClient,
    private readonly offline?: OfflineContext,
  ) {}

  private activeOffline(override?: OfflineContext): { store: OfflineStore; scope: string } | null {
    const ctx = override ?? this.offline;
    const scope = ctx?.scope ?? this.api.scope;
    return ctx?.store && scope ? { store: ctx.store, scope } : null;
  }

  async cachedDecks(override?: OfflineContext): Promise<StudyDeck[]> {
    const off = this.activeOffline(override);
    if (!off) return [];
    const rows = await off.store.rows(off.scope, 'study');
    return rows.map((r) => r.payload as unknown as StudyDeck);
  }

  async listDecks(override?: OfflineContext): Promise<StudyDeck[]> {
    try {
      const res = await this.api.request<{ decks?: StudyDeck[] } | StudyDeck[]>('/v1/study/decks');
      return Array.isArray(res) ? res : (res.decks ?? []);
    } catch (error) {
      if (error instanceof NetworkUnavailable && this.activeOffline(override)) {
        return this.cachedDecks(override);
      }
      throw error;
    }
  }

  async createDeck(input: CreateDeckInput, override?: OfflineContext): Promise<StudyDeck> {
    try {
      return await this.api.request<StudyDeck>('/v1/study/decks', { method: 'POST', body: input });
    } catch (error) {
      const off = this.activeOffline(override);
      if (error instanceof NetworkUnavailable && off && input.id) {
        const queued = await off.store.queue(off.scope, {
          table: 'study',
          rowId: input.id,
          op: 'upsert',
          payload: { ...input, id: input.id },
        });
        return queued.payload as unknown as StudyDeck;
      }
      throw error;
    }
  }

  async cachedCards(deckId?: string, override?: OfflineContext): Promise<StudyCard[]> {
    const off = this.activeOffline(override);
    if (!off) return [];
    const rows = await off.store.rows(off.scope, 'study_cards');
    const cards = rows.map((r) => r.payload as unknown as StudyCard);
    return deckId ? cards.filter((c) => c.deck_id === deckId) : cards;
  }

  async listCards(deckId?: string, override?: OfflineContext): Promise<StudyCard[]> {
    try {
      const path = deckId ? `/v1/study/cards?deck_id=${encodeURIComponent(deckId)}` : '/v1/study/cards';
      const res = await this.api.request<{ cards?: StudyCard[] } | StudyCard[]>(path);
      const cards = Array.isArray(res) ? res : (res.cards ?? []);
      return deckId ? cards.filter((c) => !c.deck_id || c.deck_id === deckId) : cards;
    } catch (error) {
      if (error instanceof NetworkUnavailable && this.activeOffline(override)) {
        return this.cachedCards(deckId, override);
      }
      throw error;
    }
  }

  async createCard(input: CreateCardInput, override?: OfflineContext): Promise<StudyCard> {
    try {
      return await this.api.request<StudyCard>('/v1/study/cards', { method: 'POST', body: input });
    } catch (error) {
      const off = this.activeOffline(override);
      if (error instanceof NetworkUnavailable && off && input.id) {
        const queued = await off.store.queue(off.scope, {
          table: 'study_cards',
          rowId: input.id,
          op: 'upsert',
          payload: { ...input, id: input.id },
        });
        return queued.payload as unknown as StudyCard;
      }
      throw error;
    }
  }

  reviewCard(cardId: string, quality: number): Promise<CardReviewResult> {
    return this.api.request(`/v1/study/cards/${encodeURIComponent(cardId)}/review`, {
      method: 'POST',
      body: { quality },
    });
  }

  async listStudyPlans(): Promise<StudyPlan[]> {
    const res = await this.api.request<{ plans?: StudyPlan[] } | StudyPlan[]>('/v1/study/plans');
    return Array.isArray(res) ? res : (res.plans ?? []);
  }

  createStudyPlan(input: { exam_name: string; exam_date: string; daily_minutes?: number }): Promise<StudyPlan> {
    return this.api.request('/v1/study/plans', { method: 'POST', body: input });
  }

  async listGoals(): Promise<LearningGoal[]> {
    const res = await this.api.request<{ goals?: LearningGoal[] } | LearningGoal[]>('/v1/education/goals');
    return Array.isArray(res) ? res : (res.goals ?? []);
  }

  createGoal(input: CreateGoalInput): Promise<LearningGoal> {
    const course =
      typeof input.course === 'string'
        ? input.course.trim()
          ? { title: input.course.trim() }
          : undefined
        : input.course;
    return this.api.request('/v1/education/goals', {
      method: 'POST',
      body: {
        goal: input.goal,
        deadline: input.deadline,
        ...(course ? { course } : {}),
        ...(input.target_daily_minutes != null && Number.isFinite(input.target_daily_minutes)
          ? { target_daily_minutes: input.target_daily_minutes }
          : {}),
      },
    });
  }

  addGoalResource(goalId: string, input: GoalResourceInput): Promise<JsonObject> {
    return this.api.request(`/v1/education/goals/${encodeURIComponent(goalId)}/resources`, {
      method: 'POST',
      body: input,
    });
  }

  replanGoal(goalId: string): Promise<JsonObject> {
    return this.api.request(`/v1/education/goals/${encodeURIComponent(goalId)}/replan`, {
      method: 'POST',
      body: {},
    });
  }

  async listShares(): Promise<ClassroomShare[]> {
    const res = await this.api.request<{ shares?: ClassroomShare[] } | ClassroomShare[]>('/v1/shares');
    return Array.isArray(res) ? res : (res.shares ?? []);
  }

  createShare(input: CreateShareInput): Promise<ClassroomShare> {
    const join_rule = input.join_rule === 'approval' ? 'approved' : input.join_rule;
    return this.api.request('/v1/shares', {
      method: 'POST',
      body: { ...input, ...(join_rule ? { join_rule } : {}), payload: input.payload ?? {} },
    });
  }

  joinShare(code: string, displayName?: string): Promise<JsonObject> {
    return this.api.request(`/v1/shares/${encodeURIComponent(code.trim())}/join`, {
      method: 'POST',
      body: displayName ? { display_name: displayName } : {},
    });
  }

  async listQuizzes(): Promise<EducationQuiz[]> {
    const res = await this.api.request<{ quizzes?: EducationQuiz[] } | EducationQuiz[]>('/v1/education/quizzes');
    return Array.isArray(res) ? res : (res.quizzes ?? []);
  }

  getQuiz(quizId: string): Promise<EducationQuiz> {
    return this.api.request(`/v1/education/quizzes/${encodeURIComponent(quizId)}`);
  }

  createQuiz(input: CreateQuizInput): Promise<EducationQuiz> {
    return this.api.request('/v1/education/quizzes', { method: 'POST', body: input });
  }

  markQuiz(quizId: string, answers: Record<string, string> | string[]): Promise<QuizMarkResult> {
    return this.api.request(`/v1/education/quizzes/${encodeURIComponent(quizId)}/mark`, {
      method: 'POST',
      body: { answers },
    });
  }

  getWorksheet(quizId: string): Promise<JsonObject> {
    return this.api.request(`/v1/education/quizzes/${encodeURIComponent(quizId)}/worksheet`, {
      method: 'POST',
      body: {},
    });
  }

  async getGradebook(className?: string): Promise<GradebookEntry[]> {
    const path = className
      ? `/v1/education/gradebook?class_name=${encodeURIComponent(className)}`
      : '/v1/education/gradebook';
    const res = await this.api.request<GradebookResponse | GradebookEntry[]>(path);
    return Array.isArray(res) ? res : (res.grades ?? res.entries ?? []);
  }

  recordGrade(input: GradebookEntry): Promise<JsonObject> {
    return this.api.request('/v1/education/gradebook', {
      method: 'POST',
      body: {
        class_name: input.class_name || 'General',
        student_name: input.student_name,
        grade_title: input.grade_title ?? input.assessment,
        assessment: input.assessment,
        score: input.score,
        ...(input.max_score != null ? { max_score: input.max_score } : {}),
      },
    });
  }

  draftParentMessage(input: { student_id?: string; student_name?: string; subject?: string; note: string }): Promise<FeatureToolResponse> {
    return this.api.request('/v1/education/parent-message', {
      method: 'POST',
      body: {
        student_id: input.student_id ?? input.student_name ?? '',
        note: input.note,
      },
    });
  }

  releaseGrades(input: { marking_draft_id?: string; class_name?: string; assessment?: string }, confirm = false): Promise<FeatureToolResponse> {
    const suffix = confirm ? '?confirm=true' : '';
    const body = input.marking_draft_id ? { marking_draft_id: input.marking_draft_id } : input;
    return this.api.request(`/v1/education/release-grades${suffix}`, { method: 'POST', body });
  }

  runStudentHelper(kind: StudentHelperKind, body: JsonObject): Promise<FeatureToolResponse> {
    return this.api.request(`/v1/education/${encodeURIComponent(kind)}`, { method: 'POST', body });
  }

  generateLessonPlan(input: LessonPlanInput): Promise<FeatureToolResponse> {
    const parsedDur = input.duration ? parseInt(String(input.duration), 10) : NaN;
    return this.api.request('/v1/education/lesson-plan', {
      method: 'POST',
      body: {
        title: input.topic || input.subject,
        subject: input.subject,
        ...(input.grade ? { grade_level: input.grade } : {}),
        ...(Number.isFinite(parsedDur) ? { duration_minutes: Math.min(240, Math.max(20, parsedDur)) } : {}),
      },
    });
  }

  exportLessonDocument(title: string, format: DocFormat, markdown: string): Promise<GeneratedFile> {
    return this.api.createDocument({ title, format, markdown });
  }
}
