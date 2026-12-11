import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import {
  currentSegment,
  focusSecondsDone,
  initialFocusState,
  isBreakSegment,
  isStopped,
  planEndsAt,
  progressPercent,
  remainingSeconds,
  transition,
  type FocusEffect,
  type FocusEvent,
  type FocusState,
} from '@/features/timer/engine/focusMachine';
import type { PlanSettings } from '@/features/timer/engine/plan';
import { SessionType, type SessionPlan } from '@/features/timer/types';
import { services } from '@/services/domain';
import { notificationService } from '@/services/notificationService';
import { persistenceService } from '@/services/persistenceService';
import { createLogger } from '@/services/logger';
import { useTickSound } from './useTickSound';

const log = createLogger('useFocusTimer');

/** How often the clock is sampled while running. */
const TICK_MS = 250;

/** Carries out one side effect requested by the timer machine. */
export function runFocusEffect(effect: FocusEffect): void {
  switch (effect.type) {
    case 'savePlan':
      services.plans.save(effect.plan).catch((err) => log.error('Failed to save plan:', err));
      break;
    case 'savePlanSnapshot':
      persistenceService.savePlanSnapshot(effect.plan);
      break;
    case 'clearPlanSnapshot':
      persistenceService.clearPlanSnapshot();
      break;
    case 'recordSession':
      services.sessions
        .add(effect.record)
        .catch((err) => log.error('Failed to save session record:', err));
      break;
    case 'notify':
      notificationService.showNotification({ ...effect.notification, timestamp: new Date() });
      break;
    case 'recalculateStats':
      services.stats.recalculate().catch((err) => log.error('Failed to recalculate stats:', err));
      break;
  }
}

/**
 * React binding for the focus timer machine: holds its state, samples the
 * clock while running, and runs the side effects each transition returns.
 * Components only read the derived values and call the actions.
 */
export function useFocusTimer() {
  const [state, setState] = useState<FocusState>(initialFocusState);
  const stateRef = useRef(state);
  const [now, setNow] = useState(() => Date.now());
  // The setting, read when a block ends; App keeps it current
  const pauseBetweenBlocks = useRef(false);

  const dispatch = useCallback((event: FocusEvent) => {
    const { state: next, effects } = transition(stateRef.current, event, {
      newId: uuidv4,
      pauseBetweenBlocks: pauseBetweenBlocks.current,
    });
    if (next !== stateRef.current) {
      stateRef.current = next;
      setState(next);
    }
    setNow('now' in event ? event.now : Date.now());
    effects.forEach(runFocusEffect);
  }, []);

  // Leaving the page (reload, quit, crash recovery): keep the latest progress
  useEffect(() => {
    const flush = () => dispatch({ type: 'SNAPSHOT', now: Date.now() });
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [dispatch]);

  // The system going to sleep pauses a running session at that moment
  useEffect(
    () => window.electronAPI?.onSystemSuspend((at) => dispatch({ type: 'SUSPEND', at })),
    [dispatch],
  );

  const running = state.phase === 'running';
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => dispatch({ type: 'TICK', now: Date.now() }), TICK_MS);
    return () => clearInterval(id);
  }, [running, dispatch]);

  const actions = useMemo(
    () => ({
      start: (totalMinutes: number, settings: PlanSettings) =>
        dispatch({ type: 'START', now: Date.now(), totalMinutes, settings }),
      /** A short break on its own (from the tray or the jump list). */
      startBreak: (settings: PlanSettings) =>
        dispatch({ type: 'START_BREAK', now: Date.now(), settings }),
      resumePlan: (plan: SessionPlan) => dispatch({ type: 'RESUME_PLAN', now: Date.now(), plan }),
      pause: () => dispatch({ type: 'PAUSE', now: Date.now() }),
      resume: () => dispatch({ type: 'RESUME', now: Date.now() }),
      skip: () => dispatch({ type: 'SKIP', now: Date.now() }),
      /** "5 more minutes" of the segment that just ended. */
      extend: () => dispatch({ type: 'EXTEND', now: Date.now() }),
      stop: () => dispatch({ type: 'STOP', now: Date.now() }),
      reset: () => dispatch({ type: 'RESET' }),
      /** Save the crash-recovery snapshot immediately. */
      flushSnapshot: () => dispatch({ type: 'SNAPSHOT', now: Date.now() }),
      fastForward: (seconds = 30) => dispatch({ type: 'FAST_FORWARD', now: Date.now(), seconds }),
      /** Whether a block that ends waits for Start before the next one begins. */
      setPauseBetweenBlocks: (on: boolean) => {
        pauseBetweenBlocks.current = on;
      },
    }),
    [dispatch],
  );

  const segment = currentSegment(state);
  const remaining = remainingSeconds(state, now);
  useTickSound(remaining, running);

  return {
    phase: state.phase,
    isRunning: running,
    isPaused: state.phase === 'paused',
    /** Paused before a block that hasn't started: the last one ended and waits for Start. */
    isWaiting: state.phase === 'paused' && state.waiting,
    isComplete: state.phase === 'complete',
    /** Idle after stopping early: `plan` is the abandoned one, until the next start or reset. */
    isStopped: isStopped(state),
    /** A plan is in progress (running or paused). */
    hasSession: state.phase === 'running' || state.phase === 'paused',
    isBreak: isBreakSegment(segment),
    /** The plan is a break on its own, with no focus in it. */
    isBreakOnly: !!state.plan && state.plan.segments.every((s) => s.type !== SessionType.FOCUS),
    /** The plan in progress, or the one that just finished or was stopped early; else null. */
    plan: state.plan,
    segmentIndex: state.index,
    segmentCount: state.plan?.segments.length ?? 0,
    /** Segments of the plan in progress (empty when idle or complete). */
    segments: (running || state.phase === 'paused') && state.plan ? state.plan.segments : [],
    remainingSeconds: remaining,
    progress: progressPercent(state, now),
    segmentEndsAt: now + remaining * 1000,
    planEndsAt: planEndsAt(state, now),
    /** Seconds of focus in the finished segments; the whole plan's once complete or stopped. */
    focusSecondsDone: focusSecondsDone(state),
    actions,
  };
}
