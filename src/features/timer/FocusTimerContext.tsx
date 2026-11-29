import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useFocusTimer } from './hooks/useFocusTimer';
import type { PlanSettings } from './engine/plan';
import { timerAnnouncement } from './announce';
import { sameStatus, timerStatusOf, type TimerCommand, type TimerStatus } from './commands';
import { createLogger } from '@/services/logger';

const log = createLogger('FocusTimerContext');

/** Off screen but read out: the timer's live region (see `timerAnnouncement`). */
const offScreen: React.CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  margin: -1,
  padding: 0,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

type FocusTimer = ReturnType<typeof useFocusTimer>;

export interface FocusTimerContextValue extends FocusTimer {
  /** Length of the next session, as chosen with the presets (minutes). */
  plannedMinutes: number;
  setPlannedMinutes: (minutes: number) => void;
  /**
   * Start the planned session, or continue a paused one. A finished session
   * is cleared first. Does nothing while running. Stable across renders.
   */
  startOrResume: (settings: PlanSettings) => void;
  /** Space-bar behaviour: pause when running, otherwise `startOrResume`. Stable. */
  toggle: (settings: PlanSettings) => void;
  /** Carries out a command from the tray, taskbar, jump list or a notification. Stable. */
  runCommand: (command: TimerCommand, settings: PlanSettings) => void;
}

type CommandTarget = Pick<
  FocusTimer,
  'phase' | 'hasSession' | 'isBreak' | 'isPaused' | 'segmentIndex' | 'segmentCount' | 'actions'
>;

/**
 * What a command means for the timer as it is now. The two start commands
 * always lead to that kind of segment running: "Start focus" in a break ends
 * the break, and "Start a break" in a focus block moves on to the break (or,
 * in the last block, ends the session and takes a break on its own).
 */
export function runTimerCommand(
  command: TimerCommand,
  t: CommandTarget,
  settings: PlanSettings,
  plannedMinutes: number,
): void {
  const { actions } = t;
  const isLast = t.segmentIndex >= t.segmentCount - 1;
  switch (command) {
    case 'start-focus':
      if (!t.hasSession) {
        if (t.phase === 'complete') actions.reset();
        actions.start(plannedMinutes, settings);
      } else if (!t.isBreak) {
        if (t.isPaused) actions.resume();
      } else if (!isLast) {
        actions.skip();
      } else {
        actions.stop();
        actions.start(plannedMinutes, settings);
      }
      break;
    case 'start-break':
      if (!t.hasSession) {
        if (t.phase === 'complete') actions.reset();
        actions.startBreak(settings);
      } else if (t.isBreak) {
        if (t.isPaused) actions.resume();
      } else if (!isLast) {
        actions.skip();
      } else {
        actions.stop();
        actions.startBreak(settings);
      }
      break;
    case 'pause':
      actions.pause();
      break;
    case 'resume':
      actions.resume();
      break;
    case 'skip':
      actions.skip();
      break;
    case 'stop':
      actions.stop();
      break;
    case 'extend':
      actions.extend();
      break;
  }
}

const FocusTimerContext = createContext<FocusTimerContextValue | null>(null);

/**
 * Owns the one focus timer of the app, above every layout, so tray actions,
 * shortcuts and keyboard can drive it and switching views never drops a
 * running session.
 */
export const FocusTimerProvider: React.FC<{
  children: React.ReactNode;
  /** Starting value for `plannedMinutes`; App then keeps it in step with the setting. */
  initialMinutes?: number;
}> = ({ children, initialMinutes = 25 }) => {
  const timer = useFocusTimer();
  const [plannedMinutes, setPlannedMinutes] = useState(initialMinutes);

  // Latest values for the stable callbacks below
  const latest = useRef({ timer, plannedMinutes });
  latest.current = { timer, plannedMinutes };

  const startOrResume = useCallback((settings: PlanSettings) => {
    const { timer: t, plannedMinutes: minutes } = latest.current;
    if (t.phase === 'paused') return t.actions.resume();
    if (t.phase === 'complete') t.actions.reset();
    if (t.phase !== 'running') t.actions.start(minutes, settings);
  }, []);

  const toggle = useCallback(
    (settings: PlanSettings) => {
      const { timer: t } = latest.current;
      if (t.phase === 'running') t.actions.pause();
      else startOrResume(settings);
    },
    [startOrResume],
  );

  const runCommand = useCallback((command: TimerCommand, settings: PlanSettings) => {
    const { timer: t, plannedMinutes: minutes } = latest.current;
    runTimerCommand(command, t, settings, minutes);
  }, []);

  // The taskbar, tray and window title show the timer too; tell the main process when it changes
  const status = timerStatusOf(timer);
  const sent = useRef<TimerStatus | null>(null);
  useEffect(() => {
    if (sent.current && sameStatus(sent.current, status)) return;
    sent.current = status;
    window.electronAPI
      ?.timerStatus?.(status)
      .catch((error: unknown) => log.warn('Failed to report the timer status:', error));
  });

  const value = useMemo(
    () => ({ ...timer, plannedMinutes, setPlannedMinutes, startOrResume, toggle, runCommand }),
    [timer, plannedMinutes, startOrResume, toggle, runCommand],
  );

  // One live region for the whole app, so a change is announced whichever view is showing,
  // even when the view itself changes (a finished session replaces the timer)
  return (
    <FocusTimerContext.Provider value={value}>
      {children}
      <div role="status" aria-live="polite" style={offScreen} data-testid="timer-announcement">
        {timerAnnouncement(timer)}
      </div>
    </FocusTimerContext.Provider>
  );
};

export function useFocusTimerContext(): FocusTimerContextValue {
  const value = useContext(FocusTimerContext);
  if (!value) throw new Error('useFocusTimerContext must be used inside <FocusTimerProvider>');
  return value;
}
