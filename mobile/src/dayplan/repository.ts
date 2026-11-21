/**
 * Local persistence for day plans.
 *
 * One database of its own (`steer-dayplan-v1.db`) so the timetable can be built
 * and edited before a session/activation exists. Nothing here talks to the API:
 * engine-side delivery is still an open decision (09 §13.1).
 */

import * as Crypto from 'expo-crypto';
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import {
  BLOCK_SOURCES,
  type BlockSource,
  type DayBlock,
  type DayPlan,
} from './model';

const DATABASE_NAME = 'steer-dayplan-v1.db';

const SCHEMA = `
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS day_plans (
  date TEXT PRIMARY KEY NOT NULL,
  goal TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS day_blocks (
  id TEXT PRIMARY KEY NOT NULL,
  date TEXT NOT NULL,
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  source TEXT NOT NULL,
  source_ref TEXT,
  start_minute INTEGER NOT NULL,
  duration_minutes INTEGER NOT NULL,
  fixed INTEGER NOT NULL,
  important INTEGER NOT NULL,
  alarm INTEGER NOT NULL DEFAULT 0,
  wake_me INTEGER NOT NULL,
  lead_times TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  skipped INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS day_blocks_date_position ON day_blocks(date, position);
`;

interface PlanRow {
  date: string;
  goal: string;
  updated_at: string;
}

interface BlockRow {
  id: string;
  title: string;
  source: string;
  source_ref: string | null;
  start_minute: number;
  duration_minutes: number;
  fixed: number;
  important: number;
  alarm: number;
  wake_me: number;
  lead_times: string;
  done: number;
  skipped: number;
  notes: string;
}

let opening: Promise<SQLiteDatabase> | null = null;

async function database(): Promise<SQLiteDatabase> {
  if (!opening) {
    opening = openDatabaseAsync(DATABASE_NAME)
      .then(async (handle) => {
        await handle.execAsync(SCHEMA);
        return handle;
      })
      .catch((error: unknown) => {
        opening = null;
        throw error;
      });
  }
  return opening;
}

export function newBlockId(): string {
  return Crypto.randomUUID().replace(/-/g, '');
}

function asSource(value: string): BlockSource {
  return (BLOCK_SOURCES as readonly string[]).includes(value) ? (value as BlockSource) : 'free';
}

function asLeadTimes(value: string): number[] {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is number => typeof item === 'number' && Number.isFinite(item));
  } catch {
    return [];
  }
}

function toBlock(row: BlockRow): DayBlock {
  return {
    id: row.id,
    title: row.title,
    source: asSource(row.source),
    sourceRef: row.source_ref,
    startMinute: row.start_minute,
    durationMinutes: row.duration_minutes,
    fixed: row.fixed === 1,
    important: row.important === 1,
    alarm: row.alarm === 1,
    wakeMe: row.wake_me === 1,
    leadTimes: asLeadTimes(row.lead_times),
    done: row.done === 1,
    skipped: row.skipped === 1,
    notes: row.notes,
  };
}

export async function loadPlan(date: string): Promise<DayPlan | null> {
  const handle = await database();
  const plan = await handle.getFirstAsync<PlanRow>(
    'SELECT date, goal, updated_at FROM day_plans WHERE date = ?',
    date,
  );
  if (!plan) return null;
  const rows = await handle.getAllAsync<BlockRow>(
    `SELECT id, title, source, source_ref, start_minute, duration_minutes, fixed,
            important, alarm, wake_me, lead_times, done, skipped, notes
       FROM day_blocks
      WHERE date = ?
      ORDER BY position ASC`,
    date,
  );
  return {
    date: plan.date,
    goal: plan.goal,
    updatedAt: plan.updated_at,
    blocks: rows.map(toBlock),
  };
}

export async function savePlan(plan: DayPlan): Promise<void> {
  const handle = await database();
  await handle.withExclusiveTransactionAsync(async (tx) => {
    await tx.runAsync(
      `INSERT INTO day_plans (date, goal, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(date) DO UPDATE SET goal = excluded.goal, updated_at = excluded.updated_at`,
      plan.date,
      plan.goal,
      plan.updatedAt,
    );
    await tx.runAsync('DELETE FROM day_blocks WHERE date = ?', plan.date);
    for (let index = 0; index < plan.blocks.length; index += 1) {
      const block = plan.blocks[index];
      if (!block) continue;
      await tx.runAsync(
        `INSERT INTO day_blocks
           (id, date, position, title, source, source_ref, start_minute, duration_minutes,
            fixed, important, alarm, wake_me, lead_times, done, skipped, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        block.id,
        plan.date,
        index,
        block.title,
        block.source,
        block.sourceRef,
        block.startMinute,
        block.durationMinutes,
        block.fixed ? 1 : 0,
        block.important ? 1 : 0,
        block.alarm ? 1 : 0,
        block.wakeMe ? 1 : 0,
        JSON.stringify(block.leadTimes),
        block.done ? 1 : 0,
        block.skipped ? 1 : 0,
        block.notes,
      );
    }
  });
}

export async function clearPlan(date: string): Promise<void> {
  const handle = await database();
  await handle.withExclusiveTransactionAsync(async (tx) => {
    await tx.runAsync('DELETE FROM day_blocks WHERE date = ?', date);
    await tx.runAsync('DELETE FROM day_plans WHERE date = ?', date);
  });
}

/** Most recent plan strictly before `date`, for "Copy yesterday". */
export async function loadPreviousPlan(date: string): Promise<DayPlan | null> {
  const handle = await database();
  const row = await handle.getFirstAsync<{ date: string }>(
    'SELECT date FROM day_plans WHERE date < ? ORDER BY date DESC LIMIT 1',
    date,
  );
  if (!row) return null;
  return loadPlan(row.date);
}
