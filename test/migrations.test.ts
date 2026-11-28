// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  BACKUPS_TO_KEEP,
  LATEST_VERSION,
  MIGRATIONS,
  backupDatabase,
  migrate,
  schemaVersion,
  type Migration,
} from '../electron/main/database/migrationRunner';
import * as sessionRepo from '../electron/main/database/repositories/sessionRepo';
import * as planRepo from '../electron/main/database/repositories/planRepo';
import * as dailyHistoryRepo from '../electron/main/database/repositories/dailyHistoryRepo';
import * as challengeRepo from '../electron/main/database/repositories/challengeRepo';
import * as kvRepo from '../electron/main/database/repositories/kvRepo';
import { refileByLocalDate } from '../electron/main/database/migrations/002_local_day_keys';
import { summarizeDay } from '../src/features/stats/stats';
import { useTimezone } from '../src/__tests__/timezone';

const DAY = '2026-03-10';
// Midday UTC: the same calendar date in every timezone from UTC-11 to UTC+11
const T = Date.parse(`${DAY}T12:00:00Z`);

/**
 * Data as each released schema version stored it, written with raw SQL so the
 * fixtures don't change when the repositories do. Every released version needs
 * one: adding migration N means adding FIXTURES[N].
 */
const FIXTURES: Record<number, (db: Database.Database) => void> = {
  1: (db) => {
    db.prepare(
      `INSERT INTO sessions (id, type, session_number, planned_duration, actual_duration, start_time,
        end_time, paused_time, completion_status, remaining_time, plan_id, created_date)
       VALUES ('s1', 'focus', 1, 1500, 1500, ?, ?, 0, 'completed', 0, NULL, ?)`,
    ).run(new Date(T).toISOString(), new Date(T + 1_500_000).toISOString(), DAY);
    db.prepare(
      `INSERT INTO session_plans (id, created_at, status, current_segment_index, settings,
        expected_end_time, actual_end_time, interrupted_at, total_planned_duration, total_elapsed, last_updated)
       VALUES ('p1', ?, 'completed', 0, '{"focusDuration":25,"shortBreakDuration":5}', ?, ?, NULL, 1500, 1500, ?)`,
    ).run(T, T + 1_500_000, T + 1_500_000, T + 1_500_000);
    db.prepare(
      `INSERT INTO plan_segments (id, plan_id, idx, type, planned_duration, actual_duration,
        expected_start_time, expected_end_time, actual_start_time, actual_end_time, status, paused_time, elapsed_at_last_update)
       VALUES ('seg1', 'p1', 0, 'focus', 1500, 1500, ?, ?, ?, ?, 'completed', 0, 1500)`,
    ).run(T, T + 1_500_000, T, T + 1_500_000);
    db.prepare(
      `INSERT INTO daily_history (date, total_focus_time, total_break_time, completed_sessions,
        interrupted_sessions, skipped_sessions, average_session_length, longest_streak, created_at,
        updated_at, day_start_time, day_end_time, session_plan_ids, total_planned_time, total_actual_time, completion_rate)
       VALUES (?, 1500, 0, 1, 0, 0, 1500, 1, ?, ?, ?, ?, '["p1"]', 1500, 1500, 1)`,
    ).run(DAY, new Date(T).toISOString(), new Date(T).toISOString(), T, T + 1_500_000);
    db.prepare(
      `INSERT INTO challenges (id, name, description, start_date, end_date, duration_days, status,
        created_at, updated_at, completed_days, failed_days, current_streak, longest_streak)
       VALUES ('c1', '7 days', NULL, '2026-03-08', '2026-03-14', 7, 'active', ?, ?, 1, 0, 1, 1)`,
    ).run(new Date(T).toISOString(), new Date(T).toISOString());
    db.prepare(
      `INSERT INTO challenge_days (challenge_id, date, status, note, marked_at)
       VALUES ('c1', '2026-03-08', 'completed', 'done', ?)`,
    ).run(new Date(T).toISOString());
    db.prepare('INSERT INTO kv_store (key, value, updated_at) VALUES (?, ?, ?)').run(
      'app_state',
      JSON.stringify({ settings: { focusDuration: 40 } }),
      T,
    );
  },
  // v2 changed what the day keys mean (local dates, not UTC), not the columns.
  // At midday UTC the two agree, so v1's rows are also valid v2 rows.
  2: (db) => FIXTURES[1](db),
};

/** After upgrading, every fixture row reads back through the current repositories. */
function expectFixtureData(db: Database.Database) {
  expect(sessionRepo.getByDate(db, DAY)).toEqual([
    expect.objectContaining({ id: 's1', type: 'focus', completionStatus: 'completed' }),
  ]);
  expect(planRepo.get(db, 'p1')).toMatchObject({
    status: 'completed',
    segments: [expect.objectContaining({ id: 'seg1', status: 'completed', actualDuration: 1500 })],
  });
  expect(dailyHistoryRepo.getByDate(db, DAY)).toMatchObject({
    completedSessions: 1,
    sessionPlanIds: ['p1'],
  });
  expect(challengeRepo.getById(db, 'c1')).toMatchObject({
    name: '7 days',
    days: [expect.objectContaining({ date: '2026-03-08', status: 'completed', note: 'done' })],
  });
  expect(kvRepo.get(db, 'app_state')).toEqual({ settings: { focusDuration: 40 } });
}

let dir: string;
let backups: string;
const open = (name = 'focus-sessions.db') => new Database(path.join(dir, name));

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'focus-migrations-'));
  backups = path.join(dir, 'backups');
});

afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('schema migrations', () => {
  it('has a fixture for every released schema version', () => {
    for (const m of MIGRATIONS) expect(FIXTURES[m.version], `fixture v${m.version}`).toBeDefined();
  });

  it('creates the latest schema in a new database, without a backup', () => {
    const db = open();
    const result = migrate(db, backups);
    expect(result).toMatchObject({ from: 0, to: LATEST_VERSION, backup: null });
    expect(schemaVersion(db)).toBe(LATEST_VERSION);
    expect(fs.existsSync(backups)).toBe(false);
    db.close();
  });

  // Every version a user might still have, upgraded to the latest
  for (const from of MIGRATIONS.map((m) => m.version)) {
    it(`upgrades a v${from} database with data to v${LATEST_VERSION}, keeping the data`, () => {
      const db = open();
      migrate(
        db,
        backups,
        T,
        MIGRATIONS.filter((m) => m.version <= from),
      );
      FIXTURES[from](db);

      const result = migrate(db, backups, T);
      expect(result.to).toBe(LATEST_VERSION);
      expect(schemaVersion(db)).toBe(LATEST_VERSION);
      expectFixtureData(db);
      db.close();
    });
  }

  it('does nothing when the database is up to date', () => {
    const db = open();
    migrate(db, backups);
    expect(migrate(db, backups)).toMatchObject({ applied: [], backup: null, newerThanApp: false });
    db.close();
  });

  it('flags a database written by a newer app version and leaves it alone', () => {
    const db = open();
    migrate(db, backups);
    db.prepare('INSERT INTO schema_version (version, description) VALUES (99, ?)').run('future');
    expect(migrate(db, backups)).toMatchObject({
      from: 99,
      to: 99,
      applied: [],
      newerThanApp: true,
    });
    db.close();
  });
});

describe('backups and failures', () => {
  const addNotes: Migration = {
    version: LATEST_VERSION + 1,
    description: 'test: add notes',
    up: (db) => db.exec('ALTER TABLE sessions ADD COLUMN notes TEXT'),
  };

  it('backs up an existing database before migrating it', () => {
    const db = open();
    migrate(db, backups, T);
    FIXTURES[LATEST_VERSION](db);

    const result = migrate(db, backups, T + 1000, [...MIGRATIONS, addNotes]);
    expect(result.applied).toEqual([addNotes.version]);
    expect(result.backup).toMatch(new RegExp(`focus-sessions\\.v${LATEST_VERSION}\\..*\\.db$`));

    // The backup is the database as it was before the migration
    const copy = new Database(result.backup!, { readonly: true });
    expect(schemaVersion(copy)).toBe(LATEST_VERSION);
    expectFixtureData(copy);
    const columns = copy.prepare('PRAGMA table_info(sessions)').all() as { name: string }[];
    expect(columns.map((c) => c.name)).not.toContain('notes');
    copy.close();
    db.close();
  });

  it('rolls back a failing migration, leaving the data and version untouched', () => {
    const db = open();
    migrate(db, backups, T);
    FIXTURES[LATEST_VERSION](db);
    const broken: Migration = {
      version: LATEST_VERSION + 1,
      description: 'test: fails halfway',
      up: (d) => {
        d.exec('CREATE TABLE half_done (x INTEGER)');
        d.exec('DELETE FROM sessions');
        throw new Error('migration bug');
      },
    };

    expect(() => migrate(db, backups, T + 1000, [...MIGRATIONS, broken])).toThrow('migration bug');
    expect(schemaVersion(db)).toBe(LATEST_VERSION);
    expectFixtureData(db);
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as {
      name: string;
    }[];
    expect(tables.map((t) => t.name)).not.toContain('half_done');
    // ...and a backup was taken before trying
    expect(fs.readdirSync(backups)).toHaveLength(1);
    db.close();
  });

  it(`keeps only the newest ${BACKUPS_TO_KEEP} backups`, () => {
    const db = open();
    migrate(db, backups);
    const made = Array.from({ length: BACKUPS_TO_KEEP + 2 }, (_, i) =>
      path.basename(backupDatabase(db, backups, 'v1', T + i * 60_000)),
    );
    const kept = fs.readdirSync(backups).sort();
    expect(kept).toHaveLength(BACKUPS_TO_KEEP);
    expect(kept).toEqual(made.slice(-BACKUPS_TO_KEEP).sort());
    db.close();
  });
});

describe('v2: days filed by local date', () => {
  // Raw v1 rows, keyed by UTC date as v1 wrote them
  const insertSession = (
    db: Database.Database,
    id: string,
    startIso: string,
    opts: { type?: string; status?: string; seconds?: number } = {},
  ) => {
    const start = Date.parse(startIso);
    const seconds = opts.seconds ?? 1500;
    db.prepare(
      `INSERT INTO sessions (id, type, session_number, planned_duration, actual_duration, start_time,
        end_time, paused_time, completion_status, remaining_time, plan_id, created_date)
       VALUES (?, ?, 1, ?, ?, ?, ?, 0, ?, 0, NULL, ?)`,
    ).run(
      id,
      opts.type ?? 'focus',
      seconds,
      seconds,
      new Date(start).toISOString(),
      new Date(start + seconds * 1000).toISOString(),
      opts.status ?? 'completed',
      new Date(start).toISOString().slice(0, 10),
    );
  };
  const insertPlan = (
    db: Database.Database,
    id: string,
    createdIso: string,
    statuses: string[],
  ) => {
    const at = Date.parse(createdIso);
    db.prepare(
      `INSERT INTO session_plans (id, created_at, status, current_segment_index, settings,
        expected_end_time, actual_end_time, interrupted_at, total_planned_duration, total_elapsed, last_updated)
       VALUES (?, ?, 'completed', 0, '{}', ?, ?, NULL, ?, ?, ?)`,
    ).run(id, at, at + 3_000_000, at + 3_000_000, statuses.length * 1500, 1800, at);
    statuses.forEach((status, i) =>
      db
        .prepare(
          `INSERT INTO plan_segments (id, plan_id, idx, type, planned_duration, actual_duration,
            expected_start_time, expected_end_time, actual_start_time, actual_end_time, status, paused_time, elapsed_at_last_update)
           VALUES (?, ?, ?, 'focus', 1500, 1500, ?, ?, NULL, NULL, ?, 0, 0)`,
        )
        .run(`${id}-${i}`, id, i, at, at + 1_500_000, status),
    );
  };
  const insertHistory = (
    db: Database.Database,
    date: string,
    createdIso: string,
    opts: { planIds?: string[]; dayStart?: number | null; focus?: number } = {},
  ) =>
    db
      .prepare(
        `INSERT INTO daily_history (date, total_focus_time, total_break_time, completed_sessions,
          interrupted_sessions, skipped_sessions, average_session_length, longest_streak, created_at,
          updated_at, day_start_time, day_end_time, session_plan_ids, total_planned_time, total_actual_time, completion_rate)
         VALUES (?, ?, 0, 9, 0, 0, 0, 9, ?, ?, ?, NULL, ?, 0, 0, 0)`,
      )
      .run(
        date,
        opts.focus ?? 999,
        createdIso,
        createdIso,
        opts.dayStart ?? null,
        JSON.stringify(opts.planIds ?? []),
      );

  /** A v1 database holding `fill`, upgraded to the latest version. */
  const upgraded = (fill: (db: Database.Database) => void) => {
    const db = open();
    migrate(db, backups, T, MIGRATIONS.slice(0, 1));
    fill(db);
    const result = migrate(db, backups, T);
    expect(result.applied).toContain(2);
    return { db, result };
  };

  const filed = (db: Database.Database) =>
    Object.fromEntries(
      (
        db.prepare('SELECT id, created_date FROM sessions ORDER BY id').all() as {
          id: string;
          created_date: string;
        }[]
      ).map((r) => [r.id, r.created_date]),
    );

  describe('in California (UTC-8)', () => {
    useTimezone('America/Los_Angeles');

    // Local times, March 3 and 4 2026 (before daylight saving starts on March 8)
    const v1Data = (db: Database.Database) => {
      insertSession(db, 'morning', '2026-03-03T18:00:00Z'); // 10:00 Mar 3 (UTC Mar 3)
      insertSession(db, 'evening', '2026-03-04T02:00:00Z'); // 18:00 Mar 3 (UTC Mar 4)
      insertSession(db, 'beforeMidnight', '2026-03-04T07:50:00Z'); // 23:50 Mar 3, runs past midnight
      insertSession(db, 'afterMidnight', '2026-03-04T08:10:00Z', {
        type: 'shortBreak',
        seconds: 300,
      }); // 00:10 Mar 4
      insertSession(db, 'nextDay', '2026-03-04T17:00:00Z', {
        status: 'interrupted',
        seconds: 600,
      }); // 09:00 Mar 4
      // Plans were already looked up by local day
      insertPlan(db, 'p-mar3', '2026-03-04T02:00:00Z', ['completed', 'skipped']);
      insertPlan(db, 'p-mar4', '2026-03-04T17:00:00Z', ['interrupted']);
      // v1 summaries: Mar 4 (UTC) wrongly holds three of Mar 3's sessions
      insertHistory(db, '2026-03-03', '2026-03-03T18:30:00.000Z', { planIds: ['p-mar3'] });
      insertHistory(db, '2026-03-04', '2026-03-04T02:30:00.000Z', { planIds: ['p-mar4'] });
      // A summary whose sessions are gone (imported from the old JSON files, say)
      insertHistory(db, '2026-01-15', '2026-01-15T03:00:00.000Z', {
        dayStart: Date.parse('2026-01-15T03:00:00Z'), // 19:00 Jan 14
        focus: 4200,
      });
    };

    it('backs up first, then re-files sessions by the local day they started on', () => {
      const { db, result } = upgraded(v1Data);
      expect(filed(db)).toEqual({
        morning: '2026-03-03',
        evening: '2026-03-03',
        beforeMidnight: '2026-03-03',
        afterMidnight: '2026-03-04',
        nextDay: '2026-03-04',
      });
      expect(sessionRepo.getByDate(db, '2026-03-03').map((s) => s.id)).toEqual([
        'morning',
        'evening',
        'beforeMidnight',
      ]);

      // The backup holds the data as v1 filed it
      expect(result.backup).toMatch(/focus-sessions\.v1\..*\.db$/);
      const copy = new Database(result.backup!, { readonly: true });
      expect(schemaVersion(copy)).toBe(1);
      expect(filed(copy)).toMatchObject({ evening: '2026-03-04', beforeMidnight: '2026-03-04' });
      copy.close();
      db.close();
    });

    it('rebuilds each daily summary from the sessions and plans of that local day', () => {
      const { db } = upgraded(v1Data);
      expect(dailyHistoryRepo.getByDate(db, '2026-03-03')).toMatchObject({
        totalFocusTime: 4500,
        totalBreakTime: 0,
        completedSessions: 3,
        interruptedSessions: 0,
        longestStreak: 3,
        dayStartTime: Date.parse('2026-03-03T18:00:00Z'),
        dayEndTime: Date.parse('2026-03-04T08:15:00Z'),
        sessionPlanIds: ['p-mar3'],
        totalPlannedTime: 3000,
        completionRate: 0.5,
        // The oldest summary it replaces
        createdAt: new Date('2026-03-03T18:30:00.000Z'),
      });
      expect(dailyHistoryRepo.getByDate(db, '2026-03-04')).toMatchObject({
        totalFocusTime: 600,
        totalBreakTime: 300,
        completedSessions: 1,
        interruptedSessions: 1,
        longestStreak: 0,
        sessionPlanIds: ['p-mar4'],
        completionRate: 0,
      });

      // Exactly what the app computes for those days
      for (const date of ['2026-03-03', '2026-03-04']) {
        const { sessions, createdAt, updatedAt, ...fields } = summarizeDay(
          date,
          sessionRepo.getByDate(db, date),
          planRepo.getByDate(db, date),
          T,
        );
        expect(sessions.length).toBeGreaterThan(0);
        expect(createdAt).toBeInstanceOf(Date);
        expect(updatedAt).toBeInstanceOf(Date);
        expect(dailyHistoryRepo.getByDate(db, date)).toMatchObject(fields);
      }
      db.close();
    });

    it('keeps a summary it cannot rebuild, under the local day it started on', () => {
      const { db } = upgraded(v1Data);
      expect(dailyHistoryRepo.getAllDates(db)).toEqual(['2026-03-04', '2026-03-03', '2026-01-14']);
      expect(dailyHistoryRepo.getByDate(db, '2026-01-14')).toMatchObject({
        totalFocusTime: 4200,
        createdAt: new Date('2026-01-15T03:00:00.000Z'),
      });
      db.close();
    });

    it('changes nothing when run again', () => {
      const { db } = upgraded(v1Data);
      const snapshot = () => ({
        sessions: filed(db),
        history: (db.prepare('SELECT * FROM daily_history ORDER BY date').all() as object[]).map(
          (row) => ({ ...row, updated_at: null }),
        ),
      });
      const before = snapshot();
      db.transaction(() => refileByLocalDate(db, T + 1000))();
      expect(snapshot()).toEqual(before);
      db.close();
    });
  });

  describe('in Nairobi (UTC+3)', () => {
    useTimezone('Africa/Nairobi');

    it('moves an after-midnight session from yesterday (UTC) to its own day', () => {
      const { db } = upgraded((d) => {
        insertSession(d, 'lateEvening', '2026-03-03T20:30:00Z'); // 23:30 Mar 3
        insertSession(d, 'afterMidnight', '2026-03-03T22:00:00Z'); // 01:00 Mar 4 (UTC Mar 3)
        insertHistory(d, '2026-03-03', '2026-03-03T20:30:00.000Z');
      });
      expect(filed(db)).toEqual({ lateEvening: '2026-03-03', afterMidnight: '2026-03-04' });
      expect(dailyHistoryRepo.getAllDates(db)).toEqual(['2026-03-04', '2026-03-03']);
      expect(dailyHistoryRepo.getByDate(db, '2026-03-03')?.completedSessions).toBe(1);
      expect(dailyHistoryRepo.getByDate(db, '2026-03-04')).toMatchObject({
        completedSessions: 1,
        createdAt: new Date('2026-03-03T20:30:00.000Z'),
      });
      db.close();
    });
  });
});
