/**
 * Files every day under the user's local calendar date instead of the UTC date
 * (#118). Before this, `created_date` and the `daily_history` keys came from
 * `toISOString()`, so an evening session west of UTC landed on tomorrow and an
 * early-morning session east of UTC on yesterday. Plans were already looked up
 * by local day.
 *
 * Sessions are re-keyed from their start time, and the daily summaries are
 * rebuilt under the new keys from the sessions and plans of each local day.
 * It runs in the main process, so "local" is the machine's timezone.
 *
 * Self-contained on purpose (raw SQL and a frozen copy of the day summary), so
 * later changes to the repositories or to the stats code can't change what an
 * old database is upgraded into.
 */
import type Database from 'better-sqlite3';
import { localDate } from '../../../../src/lib/dates';

interface SessionRow {
  id: string;
  type: string;
  actual_duration: number;
  start_time: string;
  end_time: string | null;
  completion_status: string;
  created_date: string;
}

interface PlanRow {
  id: string;
  created_at: number;
  total_planned_duration: number;
  total_elapsed: number;
}

interface HistoryRow {
  date: string;
  created_at: string;
  day_start_time: number | null;
  session_plan_ids: string;
  [column: string]: unknown;
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

const planIdsOf = (row: HistoryRow): string[] => {
  try {
    const ids: unknown = JSON.parse(row.session_plan_ids);
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
};

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    groups.set(k, [...(groups.get(k) ?? []), item]);
  }
  return groups;
}

/** Longest run of completed focus sessions; breaks don't interrupt a run. */
function longestFocusStreak(sessions: SessionRow[]): number {
  let longest = 0;
  let run = 0;
  for (const s of sessions) {
    if (s.type !== 'focus') continue;
    run = s.completion_status === 'completed' ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  return longest;
}

/**
 * Re-files sessions and rebuilds `daily_history` by local date. Safe to run
 * again: on data already filed by local date it changes nothing but the
 * summaries' `updated_at`.
 */
export function refileByLocalDate(db: Database.Database, now = Date.now()): void {
  const sessions = db
    .prepare(
      `SELECT id, type, actual_duration, start_time, end_time, completion_status, created_date
       FROM sessions ORDER BY start_time ASC`,
    )
    .all() as SessionRow[];
  const plans = db
    .prepare(
      `SELECT id, created_at, total_planned_duration, total_elapsed
       FROM session_plans ORDER BY created_at ASC`,
    )
    .all() as PlanRow[];
  const segmentStatuses = groupBy(
    db.prepare('SELECT plan_id, status FROM plan_segments').all() as {
      plan_id: string;
      status: string;
    }[],
    (s) => s.plan_id,
  );
  const oldHistory = new Map(
    (db.prepare('SELECT * FROM daily_history').all() as HistoryRow[]).map((h) => [h.date, h]),
  );

  // 1. Sessions: the local day they started on
  const startOf = (s: SessionRow) => Date.parse(s.start_time);
  const dayOf = (s: SessionRow) =>
    Number.isNaN(startOf(s)) ? s.created_date : localDate(startOf(s));
  const setDay = db.prepare('UPDATE sessions SET created_date = ? WHERE id = ?');
  for (const s of sessions) {
    const day = dayOf(s);
    if (day !== s.created_date) setDay.run(day, s.id);
  }
  const sessionsByDay = groupBy(sessions, dayOf);
  const plansByDay = groupBy(plans, (p) => localDate(p.created_at));

  // 2. The days to summarize: every day with sessions, and every day whose plans
  //    already had a summary (plan-only days come from crash recovery)
  const summarizedPlans = new Set([...oldHistory.values()].flatMap(planIdsOf));
  const days = new Set(sessionsByDay.keys());
  for (const [day, dayPlans] of plansByDay) {
    if (dayPlans.some((p) => summarizedPlans.has(p.id))) days.add(day);
  }

  // A summary keeps the creation time of the oldest summary it replaces
  const oldKeysByDay = new Map<string, Set<string>>();
  for (const s of sessions) {
    const keys = oldKeysByDay.get(dayOf(s)) ?? new Set<string>();
    keys.add(s.created_date);
    oldKeysByDay.set(dayOf(s), keys);
  }
  const createdAt = (day: string): string => {
    const times = [day, ...(oldKeysByDay.get(day) ?? [])]
      .map((key) => oldHistory.get(key)?.created_at)
      .filter((t): t is string => !!t && !Number.isNaN(Date.parse(t)))
      .sort((a, b) => Date.parse(a) - Date.parse(b));
    return times[0] ?? new Date(now).toISOString();
  };

  // A summary with none of its sessions or plans left (imported from the
  // pre-SQLite JSON files, say) can't be rebuilt; keep it as it is
  const oldSessionKeys = new Set(sessions.map((s) => s.created_date));
  const planIds = new Set(plans.map((p) => p.id));
  const orphans = [...oldHistory.values()].filter(
    (h) => !oldSessionKeys.has(h.date) && !planIdsOf(h).some((id) => planIds.has(id)),
  );

  // 3. Rewrite the summaries
  db.prepare('DELETE FROM daily_history').run();
  const insert = db.prepare(`
    INSERT OR IGNORE INTO daily_history (date, total_focus_time, total_break_time, completed_sessions,
      interrupted_sessions, skipped_sessions, average_session_length, longest_streak,
      created_at, updated_at, day_start_time, day_end_time, session_plan_ids,
      total_planned_time, total_actual_time, completion_rate)
    VALUES (@date, @total_focus_time, @total_break_time, @completed_sessions,
      @interrupted_sessions, @skipped_sessions, @average_session_length, @longest_streak,
      @created_at, @updated_at, @day_start_time, @day_end_time, @session_plan_ids,
      @total_planned_time, @total_actual_time, @completion_rate)
  `);
  for (const day of [...days].sort()) {
    const daySessions = sessionsByDay.get(day) ?? [];
    const dayPlans = plansByDay.get(day) ?? [];
    const focus = daySessions.filter((s) => s.type === 'focus');
    const focusSeconds = sum(focus.map((s) => s.actual_duration));
    const count = (status: string) =>
      daySessions.filter((s) => s.completion_status === status).length;
    const starts = daySessions.map(startOf).filter((t) => !Number.isNaN(t));
    const ends = daySessions
      .map((s) => (s.end_time ? Date.parse(s.end_time) : NaN))
      .filter((t) => !Number.isNaN(t));
    const segments = dayPlans.flatMap((p) => segmentStatuses.get(p.id) ?? []);

    insert.run({
      date: day,
      total_focus_time: focusSeconds,
      total_break_time: sum(
        daySessions.filter((s) => s.type !== 'focus').map((s) => s.actual_duration),
      ),
      completed_sessions: count('completed'),
      interrupted_sessions: count('interrupted'),
      skipped_sessions: count('skipped'),
      average_session_length: daySessions.length > 0 ? focusSeconds / daySessions.length : 0,
      longest_streak: longestFocusStreak(daySessions),
      created_at: createdAt(day),
      updated_at: new Date(now).toISOString(),
      day_start_time: starts.length > 0 ? Math.min(...starts) : null,
      day_end_time: ends.length > 0 ? Math.max(...ends) : null,
      session_plan_ids: JSON.stringify(dayPlans.map((p) => p.id)),
      total_planned_time: sum(dayPlans.map((p) => p.total_planned_duration)),
      total_actual_time: sum(dayPlans.map((p) => p.total_elapsed)),
      completion_rate:
        segments.length > 0
          ? segments.filter((s) => s.status === 'completed').length / segments.length
          : 0,
    });
  }

  // Orphans move to the local day they started on, unless a rebuilt summary has it
  for (const orphan of orphans) {
    const date = orphan.day_start_time ? localDate(orphan.day_start_time) : orphan.date;
    insert.run({ ...orphan, date });
  }
}

export function up(db: Database.Database): void {
  refileByLocalDate(db);
}
