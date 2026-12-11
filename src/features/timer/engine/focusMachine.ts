/**
 * The focus timer as a pure state machine.
 *
 *   idle ──START / RESUME_PLAN──▶ running ⇄ paused
 *                                   │  TICK (segment ends) / SKIP → next segment
 *                                   │    (with pauseBetweenBlocks: → paused, waiting, until RESUME)
 *                                   ├─ last segment ends ──▶ complete ──RESET──▶ idle
 *                                   └─ STOP ──▶ idle (plan abandoned, but kept in `plan` until the
 *                                        next START or RESET if there was focus worth a closing word)
 *
 *   idle ──START_BREAK──▶ running (a plan of one break, from the tray or jump list)
 *   EXTEND (early in a segment): "5 more minutes" of the segment that just ended,
 *     inserted before the current one, which starts again afterwards
 *
 * Sleep and clock changes (see SUSPEND_GAP_MS):
 * - The computer sleeping pauses the session at the moment it went to sleep,
 *   from either the system's suspend notice (SUSPEND) or, failing that, a gap
 *   between ticks longer than SUSPEND_GAP_MS. Time asleep never counts as
 *   focus, and the user resumes when they are back.
 * - The wall clock jumping backwards (a manual change, a time sync) shifts the
 *   running span by the same amount, so the countdown neither stalls nor
 *   repeats. A small forward jump counts as elapsed time; a large one looks
 *   like sleep and pauses.
 *
 * `transition` never reads the clock or touches storage: every event carries
 * `now`, and side effects (persistence, notifications) are returned as data
 * for the caller to run. Time is tracked as active milliseconds, so pauses
 * never count as focus time.
 */
import {
  CompletionStatus,
  SessionType,
  type SessionNotification,
  type SessionPlan,
  type SessionPlanSegment,
  type SessionRecord,
} from '../types';
import {
  createPlan,
  resumePlan,
  splitIntoSegments,
  totalElapsed,
  type NewId,
  type PlanSettings,
} from './plan';
import { focusSummary } from './format';
import { EXTEND_MINUTES, type NotificationAction } from '../commands';

export type FocusPhase = 'idle' | 'running' | 'paused' | 'complete';

export interface FocusState {
  phase: FocusPhase;
  /** The plan being run; in `complete`, the finished plan; in `idle`, one just stopped early. */
  plan: SessionPlan | null;
  /** Index of the current segment in `plan.segments`. */
  index: number;
  /** Active milliseconds of the current segment before `runningSince`. */
  elapsedMs: number;
  /** Start of the current running span; null while paused or idle. */
  runningSince: number | null;
  /** When the current pause began. */
  pausedAt: number | null;
  /** Milliseconds the current segment has spent paused. */
  pausedMs: number;
  /** When the crash-recovery snapshot was last written. */
  lastSnapshotAt: number;
  /** Clock reading of the previous TICK (or start/resume), to notice sleep and clock jumps. */
  lastTickAt: number;
  /**
   * Paused at the start of a segment that hasn't begun: the previous one ended
   * and `pauseBetweenBlocks` waits for the user. Waiting is not paused time.
   */
  waiting: boolean;
}

export type FocusEvent =
  | { type: 'START'; now: number; totalMinutes: number; settings: PlanSettings }
  /** A short break on its own, outside a session. */
  | { type: 'START_BREAK'; now: number; settings: PlanSettings }
  /** "5 more minutes" of the segment that just ended (see EXTEND_WINDOW_MS). */
  | { type: 'EXTEND'; now: number }
  | { type: 'RESUME_PLAN'; now: number; plan: SessionPlan }
  | { type: 'PAUSE'; now: number }
  | { type: 'RESUME'; now: number }
  | { type: 'TICK'; now: number }
  /** The system is going to sleep; `at` is when (it may arrive after waking). */
  | { type: 'SUSPEND'; at: number }
  | { type: 'SKIP'; now: number }
  | { type: 'STOP'; now: number }
  | { type: 'RESET' }
  /** Write the crash-recovery snapshot now (before unload, after an error). */
  | { type: 'SNAPSHOT'; now: number }
  /** Development aid: jump `seconds` ahead in the current segment. */
  | { type: 'FAST_FORWARD'; now: number; seconds: number };

export type FocusNotification = Pick<
  SessionNotification,
  'type' | 'cue' | 'title' | 'body' | 'actions' | 'sticky'
>;

export type FocusEffect =
  | { type: 'savePlan'; plan: SessionPlan }
  | { type: 'savePlanSnapshot'; plan: SessionPlan }
  | { type: 'clearPlanSnapshot' }
  | { type: 'recordSession'; record: SessionRecord }
  | { type: 'notify'; notification: FocusNotification }
  | { type: 'recalculateStats' };

export interface Transition {
  state: FocusState;
  effects: FocusEffect[];
}

export interface FocusDeps {
  newId: NewId;
  /** When a block ends on its own, wait for the user before starting the next. */
  pauseBetweenBlocks?: boolean;
}

/** How often the running plan is snapshotted for crash recovery. */
export const SNAPSHOT_INTERVAL_MS = 5000;

/**
 * Ticks arrive every 250 ms (the window is never throttled). A gap longer than
 * this means the app was frozen (sleep, hibernate, a suspended VM) and is
 * treated as a pause starting at the last tick.
 */
export const SUSPEND_GAP_MS = 30_000;

/**
 * "5 more minutes" only applies this early in a segment (or while it waits to
 * start): later, it would throw away a break taken or work done.
 */
export const EXTEND_WINDOW_MS = 2 * 60_000;

/** A backwards clock jump larger than this is corrected for. */
export const CLOCK_JUMP_TOLERANCE_MS = 2_000;

/** A session stopped with less focus than this was a false start: back to the timer, nothing to say. */
export const CLOSING_SECONDS = 60;

export const initialFocusState: FocusState = {
  phase: 'idle',
  plan: null,
  index: 0,
  elapsedMs: 0,
  runningSince: null,
  pausedAt: null,
  pausedMs: 0,
  lastSnapshotAt: 0,
  lastTickAt: 0,
  waiting: false,
};

// ---------------------------------------------------------------------------
// Selectors
// ---------------------------------------------------------------------------

export function currentSegment(state: FocusState): SessionPlanSegment | null {
  return state.plan?.segments[state.index] ?? null;
}

/** Active (unpaused) milliseconds spent in the current segment. */
export function activeMs(state: FocusState, now: number): number {
  return (
    state.elapsedMs + (state.runningSince === null ? 0 : Math.max(0, now - state.runningSince))
  );
}

export function remainingMs(state: FocusState, now: number): number {
  const segment = currentSegment(state);
  if (!segment || state.phase === 'idle' || state.phase === 'complete') return 0;
  return Math.max(0, segment.plannedDuration * 1000 - activeMs(state, now));
}

/** Whole seconds left in the current segment, rounded up (25:00 at the start). */
export function remainingSeconds(state: FocusState, now: number): number {
  return Math.ceil(remainingMs(state, now) / 1000);
}

/** Share of the current segment already done, 0–100. */
export function progressPercent(state: FocusState, now: number): number {
  const segment = currentSegment(state);
  if (!segment || segment.plannedDuration <= 0) return 0;
  const done = activeMs(state, now) / (segment.plannedDuration * 1000);
  return Math.max(0, Math.min(100, done * 100));
}

/** When the whole plan ends if it keeps running from `now`. */
export function planEndsAt(state: FocusState, now: number): number {
  const segments = state.plan?.segments ?? [];
  const later = segments.slice(state.index + 1).reduce((sum, s) => sum + s.plannedDuration, 0);
  return now + remainingMs(state, now) + later * 1000;
}

export function isBreakSegment(segment: SessionPlanSegment | null): boolean {
  return !!segment && segment.type !== SessionType.FOCUS;
}

/** Stopped early, with the abandoned plan still at hand for a closing word. */
export function isStopped(state: FocusState): boolean {
  return state.phase === 'idle' && state.plan !== null;
}

/** Seconds of focus recorded on the plan's finished focus segments (breaks excluded). */
export function focusSecondsDone(state: FocusState): number {
  return (state.plan?.segments ?? [])
    .filter((s) => s.type === SessionType.FOCUS)
    .reduce((sum, s) => sum + (s.actualDuration ?? 0), 0);
}

// ---------------------------------------------------------------------------
// Transition
// ---------------------------------------------------------------------------

const unchanged = (state: FocusState): Transition => ({ state, effects: [] });

function freshSegmentState(plan: SessionPlan, index: number, now: number): FocusState {
  return {
    phase: 'running',
    plan,
    index,
    elapsedMs: 0,
    runningSince: now,
    pausedAt: null,
    pausedMs: 0,
    lastSnapshotAt: now,
    lastTickAt: now,
    waiting: false,
  };
}

/** Pauses a running segment as of `at` and snapshots it. */
function pauseAt(state: FocusState, at: number, effects: FocusEffect[] = []): Transition {
  const paused: FocusState = {
    ...state,
    phase: 'paused',
    elapsedMs: activeMs(state, at),
    runningSince: null,
    pausedAt: at,
  };
  const plan = withProgress(paused, at);
  return {
    state: { ...paused, plan, lastSnapshotAt: at },
    effects: [{ type: 'savePlanSnapshot', plan }, ...effects],
  };
}

// ---------------------------------------------------------------------------
// Notification copy: short, kind and specific (PRODUCT.md). Shown in Windows
// and in the app, often while the user is in another window.
// ---------------------------------------------------------------------------

const minutes = (seconds: number) => {
  const m = Math.max(1, Math.round(seconds / 60));
  return `${m} ${m === 1 ? 'minute' : 'minutes'}`;
};

/** "25-minute", as an adjective. */
const minuteLong = (seconds: number) => `${Math.max(1, Math.round(seconds / 60))}-minute`;

const sleptNotice: FocusEffect = {
  type: 'notify',
  notification: {
    type: 'break_reminder',
    cue: 'reminder',
    title: 'Session paused',
    body: "Your computer went to sleep, so the session paused. Resume when you're back.",
    actions: [{ command: 'resume', label: 'Resume' }],
    sticky: true,
  },
};

const skipBreak: NotificationAction = { command: 'skip', label: 'Skip the break' };
const moreFocus: NotificationAction = {
  command: 'extend',
  label: `Focus ${EXTEND_MINUTES} more minutes`,
};
const moreRest: NotificationAction = {
  command: 'extend',
  label: `Rest ${EXTEND_MINUTES} more minutes`,
};

/** Paused time of the current segment, including an ongoing pause (but not waiting to start). */
function pausedMsAt(state: FocusState, now: number): number {
  if (state.waiting || state.pausedAt === null) return state.pausedMs;
  return state.pausedMs + Math.max(0, now - state.pausedAt);
}

function sessionRecord(
  state: FocusState,
  segment: SessionPlanSegment,
  now: number,
  status: CompletionStatus,
  actualSeconds: number,
): SessionRecord {
  // Set by createPlan / finishSegment whenever a segment becomes current
  const startedAt = segment.actualStartTime!;
  return {
    id: `${startedAt}-${state.index}`,
    type: segment.type,
    sessionNumber: state.index + 1,
    plannedDuration: segment.plannedDuration,
    actualDuration: actualSeconds,
    startTime: new Date(startedAt),
    endTime: new Date(now),
    pausedTime: pausedMsAt(state, now),
    completionStatus: status,
    remainingTime: Math.max(0, segment.plannedDuration - actualSeconds),
  };
}

function withSegments(
  plan: SessionPlan,
  segments: SessionPlanSegment[],
  now: number,
  extra: Partial<SessionPlan> = {},
): SessionPlan {
  return { ...plan, segments, totalElapsed: totalElapsed(segments), lastUpdated: now, ...extra };
}

/**
 * When the next part of a plan begins: a break after focus, or focus after a
 * break. `canSkip`: another segment follows it.
 */
const segmentNotification = (segment: SessionPlanSegment, canSkip: boolean): FocusNotification =>
  segment.type === SessionType.FOCUS
    ? {
        type: 'session_start',
        cue: 'break-end',
        title: 'Back to focus',
        body: `Next block: ${minutes(segment.plannedDuration)}.`,
        actions: [moreRest],
      }
    : {
        type: 'break_complete',
        cue: 'focus-end',
        title: 'Time for a break',
        body: `That block is done. Rest for ${minutes(segment.plannedDuration)}.`,
        actions: canSkip ? [skipBreak, moreFocus] : [moreFocus],
      };

/** The same, when the next part waits for the user to start it. */
const waitingNotification = (segment: SessionPlanSegment, canSkip: boolean): FocusNotification =>
  segment.type === SessionType.FOCUS
    ? {
        type: 'session_start',
        cue: 'break-end',
        title: 'Break’s over',
        body: `Start the next ${minuteLong(segment.plannedDuration)} block when you’re ready.`,
        actions: [{ command: 'resume', label: 'Start focus' }, moreRest],
        sticky: true,
      }
    : {
        type: 'break_complete',
        cue: 'focus-end',
        title: 'Time for a break',
        body: `That block is done. Start the ${minuteLong(segment.plannedDuration)} break when you’re ready.`,
        actions: [
          { command: 'resume', label: 'Start break' },
          ...(canSkip ? [skipBreak] : []),
          moreFocus,
        ],
        sticky: true,
      };

/** The end of a plan: the focus done, or the end of a break taken on its own. */
function completeNotification(segments: SessionPlanSegment[]): FocusNotification {
  const focus = segments.filter((s) => s.type === SessionType.FOCUS);
  if (focus.length === 0) {
    return {
      type: 'session_start',
      cue: 'break-end',
      title: 'Break’s over',
      body: 'Start focus when you’re ready.',
      actions: [{ command: 'start-focus', label: 'Start focus' }],
    };
  }
  const seconds = focus.reduce((sum, s) => sum + (s.actualDuration ?? 0), 0);
  return {
    type: 'session_complete',
    cue: 'session-complete',
    title: 'Session done',
    body: `${focusSummary(seconds)} Well done.`,
  };
}

/**
 * Ends the current segment with `status` and moves on: to the next segment
 * when there is one (waiting for the user if `wait`), otherwise to `complete`.
 */
function finishSegment(
  state: FocusState,
  now: number,
  status: 'completed' | 'skipped',
  wait = false,
): Transition {
  const plan = state.plan!;
  const segment = plan.segments[state.index];
  const actualSeconds = Math.min(segment.plannedDuration, Math.round(activeMs(state, now) / 1000));
  const record = sessionRecord(
    state,
    segment,
    now,
    status === 'completed' ? CompletionStatus.COMPLETED : CompletionStatus.SKIPPED,
    actualSeconds,
  );

  const segments = [...plan.segments];
  segments[state.index] = {
    ...segment,
    status,
    actualEndTime: now,
    actualDuration: actualSeconds,
    elapsedAtLastUpdate: actualSeconds,
    pausedTime: pausedMsAt(state, now),
  };

  const nextIndex = state.index + 1;
  if (nextIndex < segments.length) {
    segments[nextIndex] = { ...segments[nextIndex], status: 'in_progress', actualStartTime: now };
    const next = withSegments(plan, segments, now, { currentSegmentIndex: nextIndex });
    const fresh = freshSegmentState(next, nextIndex, now);
    return {
      state: wait
        ? { ...fresh, phase: 'paused', runningSince: null, pausedAt: now, waiting: true }
        : fresh,
      effects: [
        { type: 'recordSession', record },
        { type: 'savePlan', plan: next },
        { type: 'savePlanSnapshot', plan: next },
        {
          type: 'notify',
          notification: (wait ? waitingNotification : segmentNotification)(
            segments[nextIndex],
            nextIndex < segments.length - 1,
          ),
        },
      ],
    };
  }

  const finished = withSegments(plan, segments, now, { status: 'completed', actualEndTime: now });
  return {
    state: { ...initialFocusState, phase: 'complete', plan: finished, index: state.index },
    effects: [
      { type: 'recordSession', record },
      { type: 'savePlan', plan: finished },
      { type: 'clearPlanSnapshot' },
      { type: 'recalculateStats' },
      { type: 'notify', notification: completeNotification(segments) },
    ],
  };
}

/**
 * "5 more minutes": a new segment of the previous one's kind is inserted and
 * runs now; the current segment starts again after it. Only early in the
 * current segment (EXTEND_WINDOW_MS), so a late click on an old notification
 * changes nothing.
 */
function extend(state: FocusState, now: number, newId: NewId): Transition {
  if (state.phase !== 'running' && state.phase !== 'paused') return unchanged(state);
  if (state.index === 0) return unchanged(state);
  if (!state.waiting && activeMs(state, now) > EXTEND_WINDOW_MS) return unchanged(state);

  const plan = state.plan!;
  const seconds = EXTEND_MINUTES * 60;
  const inserted: SessionPlanSegment = {
    id: newId(),
    index: state.index,
    type: plan.segments[state.index - 1].type,
    plannedDuration: seconds,
    actualDuration: null,
    expectedStartTime: now,
    expectedEndTime: now + seconds * 1000,
    actualStartTime: now,
    actualEndTime: null,
    status: 'in_progress',
    pausedTime: 0,
    elapsedAtLastUpdate: 0,
  };
  // Everything after it moves later; the interrupted segment starts from scratch
  let cursor = inserted.expectedEndTime;
  const later = plan.segments.slice(state.index).map((segment, i): SessionPlanSegment => {
    const moved: SessionPlanSegment = {
      ...segment,
      index: state.index + 1 + i,
      expectedStartTime: cursor,
      expectedEndTime: cursor + segment.plannedDuration * 1000,
      ...(i === 0
        ? { status: 'pending', actualStartTime: null, elapsedAtLastUpdate: 0, pausedTime: 0 }
        : {}),
    };
    cursor = moved.expectedEndTime;
    return moved;
  });
  const segments = [...plan.segments.slice(0, state.index), inserted, ...later];
  const next = withSegments(plan, segments, now, {
    totalPlannedDuration: plan.totalPlannedDuration + seconds,
    expectedEndTime: cursor,
  });
  return {
    state: freshSegmentState(next, state.index, now),
    effects: [
      { type: 'savePlan', plan: next },
      { type: 'savePlanSnapshot', plan: next },
    ],
  };
}

/** The running plan with the current segment's progress recorded, for snapshots. */
function withProgress(state: FocusState, now: number): SessionPlan {
  const plan = state.plan!;
  const segments = [...plan.segments];
  const elapsed = Math.floor(activeMs(state, now) / 1000);
  segments[state.index] = {
    ...segments[state.index],
    elapsedAtLastUpdate: elapsed,
    pausedTime: pausedMsAt(state, now),
  };
  const done = segments.reduce(
    (sum, s, i) => sum + (i === state.index ? elapsed : (s.actualDuration ?? 0)),
    0,
  );
  return { ...plan, segments, totalElapsed: done, lastUpdated: now };
}

export function transition(state: FocusState, event: FocusEvent, deps: FocusDeps): Transition {
  switch (event.type) {
    case 'START': {
      if (state.phase !== 'idle') return unchanged(state);
      const specs = splitIntoSegments(event.totalMinutes, event.settings);
      if (specs.length === 0) return unchanged(state);
      const plan = createPlan(specs, event.settings, event.now, deps.newId);
      return {
        state: freshSegmentState(plan, 0, event.now),
        effects: [
          { type: 'savePlan', plan },
          { type: 'savePlanSnapshot', plan },
          {
            type: 'notify',
            notification: {
              type: 'session_start',
              cue: 'focus-start',
              title: 'Focus started',
              body: `${minutes(event.totalMinutes * 60)}. Settle in.`,
            },
          },
        ],
      };
    }

    case 'START_BREAK': {
      if (state.phase !== 'idle') return unchanged(state);
      const seconds = Math.max(1, Math.round(event.settings.shortBreakDuration * 60));
      const plan = createPlan(
        [{ type: SessionType.SHORT_BREAK, duration: seconds }],
        event.settings,
        event.now,
        deps.newId,
      );
      return {
        state: freshSegmentState(plan, 0, event.now),
        effects: [
          { type: 'savePlan', plan },
          { type: 'savePlanSnapshot', plan },
          {
            type: 'notify',
            notification: {
              type: 'break_complete',
              cue: 'focus-end',
              title: 'Break started',
              body: `${minutes(seconds)}. Step away from the screen.`,
            },
          },
        ],
      };
    }

    case 'EXTEND':
      return extend(state, event.now, deps.newId);

    case 'RESUME_PLAN': {
      if (state.phase !== 'idle') return unchanged(state);
      const resumed = resumePlan(event.plan, event.now, deps.newId);
      if (!resumed) return unchanged(state);
      const { plan, finalizedOld } = resumed;
      return {
        state: freshSegmentState(plan, 0, event.now),
        effects: [
          { type: 'savePlan', plan },
          { type: 'savePlanSnapshot', plan },
          { type: 'savePlan', plan: finalizedOld },
          {
            type: 'notify',
            notification: {
              type: 'session_start',
              cue: 'focus-start',
              title: 'Session resumed',
              body: `Picking up where you left off, with ${minutes(plan.totalPlannedDuration)} to go.`,
            },
          },
        ],
      };
    }

    case 'PAUSE':
      return state.phase === 'running' ? pauseAt(state, event.now) : unchanged(state);

    case 'SUSPEND':
      // Already paused (by the user, or by the tick-gap check after waking): nothing to do
      if (state.phase !== 'running') return unchanged(state);
      return pauseAt(state, Math.max(event.at, state.runningSince!), [sleptNotice]);

    case 'RESUME': {
      if (state.phase !== 'paused') return unchanged(state);
      if (state.waiting) {
        // The waiting segment begins now: its start moves to when the user started it
        const plan = state.plan!;
        const segments = [...plan.segments];
        segments[state.index] = { ...segments[state.index], actualStartTime: event.now };
        const started = withSegments(plan, segments, event.now);
        return {
          state: freshSegmentState(started, state.index, event.now),
          effects: [
            { type: 'savePlan', plan: started },
            { type: 'savePlanSnapshot', plan: started },
          ],
        };
      }
      return {
        state: {
          ...state,
          phase: 'running',
          runningSince: event.now,
          pausedMs: pausedMsAt(state, event.now),
          pausedAt: null,
          lastTickAt: event.now,
        },
        effects: [],
      };
    }

    case 'TICK': {
      if (state.phase !== 'running') return unchanged(state);
      const gap = event.now - state.lastTickAt;
      // Frozen for a long time (sleep, hibernate): pause as of the last tick
      if (gap > SUSPEND_GAP_MS) return pauseAt(state, state.lastTickAt, [sleptNotice]);

      let ticked: FocusState = { ...state, lastTickAt: event.now };
      if (gap < -CLOCK_JUMP_TOLERANCE_MS) {
        // The clock went back: move the running span with it so no time is lost or repeated
        ticked = {
          ...ticked,
          runningSince: state.runningSince! + gap,
          lastSnapshotAt: Math.min(state.lastSnapshotAt, event.now),
        };
      }
      if (remainingMs(ticked, event.now) <= 0) {
        return finishSegment(ticked, event.now, 'completed', deps.pauseBetweenBlocks);
      }
      if (event.now - ticked.lastSnapshotAt < SNAPSHOT_INTERVAL_MS) {
        return { state: ticked, effects: [] };
      }
      const plan = withProgress(ticked, event.now);
      return {
        state: { ...ticked, plan, lastSnapshotAt: event.now },
        effects: [{ type: 'savePlanSnapshot', plan }],
      };
    }

    case 'SKIP': {
      if (state.phase !== 'running' && state.phase !== 'paused') return unchanged(state);
      // The last segment can only be finished or stopped, not skipped
      if (state.index >= state.plan!.segments.length - 1) return unchanged(state);
      return finishSegment(state, event.now, 'skipped');
    }

    case 'STOP': {
      if (state.phase !== 'running' && state.phase !== 'paused') return unchanged(state);
      const plan = state.plan!;
      const segment = plan.segments[state.index];
      const actualSeconds = Math.round(activeMs(state, event.now) / 1000);
      const segments = [...plan.segments];
      segments[state.index] = {
        ...segment,
        status: 'interrupted',
        actualEndTime: event.now,
        actualDuration: actualSeconds,
        elapsedAtLastUpdate: actualSeconds,
        pausedTime: pausedMsAt(state, event.now),
      };
      const abandoned = withSegments(plan, segments, event.now, {
        status: 'abandoned',
        actualEndTime: event.now,
      });
      // A segment still waiting to start was never begun, so there is no session to record
      const record: FocusEffect[] = state.waiting
        ? []
        : [
            {
              type: 'recordSession',
              record: sessionRecord(
                state,
                segment,
                event.now,
                CompletionStatus.INTERRUPTED,
                actualSeconds,
              ),
            },
          ];
      // Idle either way, so anything can start; `index` and `elapsedMs` say where it stopped
      const stopped: FocusState = {
        ...initialFocusState,
        plan: abandoned,
        index: state.index,
        elapsedMs: activeMs(state, event.now),
      };
      return {
        state: focusSecondsDone(stopped) >= CLOSING_SECONDS ? stopped : initialFocusState,
        effects: [
          ...record,
          { type: 'savePlan', plan: abandoned },
          { type: 'clearPlanSnapshot' },
          { type: 'recalculateStats' },
        ],
      };
    }

    case 'SNAPSHOT': {
      if (state.phase !== 'running' && state.phase !== 'paused') return unchanged(state);
      const plan = withProgress(state, event.now);
      return {
        state: { ...state, plan, lastSnapshotAt: event.now },
        effects: [{ type: 'savePlanSnapshot', plan }],
      };
    }

    case 'RESET':
      return state.phase === 'complete' || isStopped(state)
        ? { state: initialFocusState, effects: [] }
        : unchanged(state);

    case 'FAST_FORWARD': {
      if (state.phase !== 'running') return unchanged(state);
      const segment = currentSegment(state)!;
      // Leave at least a second so the jump never skips the segment's end handling
      const target = Math.min(
        segment.plannedDuration * 1000 - 1000,
        activeMs(state, event.now) + event.seconds * 1000,
      );
      return {
        state: {
          ...state,
          elapsedMs: Math.max(0, target),
          runningSince: event.now,
          lastTickAt: event.now,
        },
        effects: [],
      };
    }
  }
}
