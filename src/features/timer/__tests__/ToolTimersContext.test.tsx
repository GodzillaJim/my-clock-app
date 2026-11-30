import React, { useState } from 'react';
import { act, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToolTimersProvider, useCountdownTool, useStopwatchTool } from '../ToolTimersContext';

vi.mock('@/services/notificationService', () => ({
  notificationService: { showNotification: vi.fn(), playTickSound: vi.fn(() => Promise.resolve()) },
}));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-01-01T09:00:00'));
});
afterEach(() => vi.useRealTimers());

/** What a tool view shows; mounted and unmounted as layouts change. */
const CountdownView: React.FC = () => {
  const { remainingSeconds, isRunning, minutes } = useCountdownTool();
  return <p>{`countdown ${remainingSeconds} ${isRunning ? 'running' : 'stopped'} ${minutes}m`}</p>;
};
const StopwatchView: React.FC = () => {
  const { elapsedMs, isRunning } = useStopwatchTool();
  return <p>{`stopwatch ${Math.floor(elapsedMs / 1000)} ${isRunning ? 'running' : 'stopped'}`}</p>;
};

describe('ToolTimersProvider', () => {
  it('keeps both tools running while no view shows them, as when the layout changes', () => {
    let start: () => void = () => {};
    const Controls: React.FC = () => {
      const countdown = useCountdownTool();
      const stopwatch = useStopwatchTool();
      start = () => {
        countdown.setMinutes(10);
        countdown.actions.start(10 * 60);
        stopwatch.actions.toggle();
      };
      return null;
    };
    let setShown: (shown: boolean) => void = () => {};
    const Layout: React.FC = () => {
      const [shown, set] = useState(true);
      setShown = set;
      return shown ? (
        <>
          <CountdownView />
          <StopwatchView />
        </>
      ) : null;
    };
    render(
      <ToolTimersProvider>
        <Controls />
        <Layout />
      </ToolTimersProvider>,
    );

    act(() => start());
    act(() => setShown(false)); // Command Center, or a layout being swapped
    act(() => vi.advanceTimersByTime(30_000));
    act(() => setShown(true));

    expect(screen.getByText('countdown 570 running 10m')).toBeInTheDocument();
    // The stopwatch samples its clock every 31 ms, so it may read a moment behind
    expect(screen.getByText(/^stopwatch (29|30) running$/)).toBeInTheDocument();
  });

  it('must be used inside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useCountdownTool())).toThrow(/ToolTimersProvider/);
    expect(() => renderHook(() => useStopwatchTool())).toThrow(/ToolTimersProvider/);
  });
});
