import React, { createContext, useContext, useMemo, useState } from 'react';
import { useCountdown, useStopwatch } from './hooks/useToolTimers';

/**
 * The countdown and the stopwatch, owned above every layout like the focus
 * timer (FocusTimerContext): switching tools or layouts, or using Command
 * Center, which shows neither, never stops or resets them. A countdown left
 * running out of sight still notifies when it ends.
 *
 * Two contexts, so the stopwatch's fast clock doesn't redraw the countdown.
 */

type Countdown = ReturnType<typeof useCountdown> & {
  /** The length chosen for the next countdown (minutes). */
  minutes: number;
  setMinutes: React.Dispatch<React.SetStateAction<number>>;
};
type Stopwatch = ReturnType<typeof useStopwatch>;

const CountdownContext = createContext<Countdown | null>(null);
const StopwatchContext = createContext<Stopwatch | null>(null);

const CountdownProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const countdown = useCountdown();
  const [minutes, setMinutes] = useState(5);
  const value = useMemo(() => ({ ...countdown, minutes, setMinutes }), [countdown, minutes]);
  return <CountdownContext.Provider value={value}>{children}</CountdownContext.Provider>;
};

const StopwatchProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const stopwatch = useStopwatch();
  return <StopwatchContext.Provider value={stopwatch}>{children}</StopwatchContext.Provider>;
};

export const ToolTimersProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <CountdownProvider>
    <StopwatchProvider>{children}</StopwatchProvider>
  </CountdownProvider>
);

export function useCountdownTool(): Countdown {
  const value = useContext(CountdownContext);
  if (!value) throw new Error('useCountdownTool must be used inside <ToolTimersProvider>');
  return value;
}

export function useStopwatchTool(): Stopwatch {
  const value = useContext(StopwatchContext);
  if (!value) throw new Error('useStopwatchTool must be used inside <ToolTimersProvider>');
  return value;
}
