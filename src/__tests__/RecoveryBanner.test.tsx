import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ThemeProvider } from '@mui/material';
import { RecoveryBanner } from '@/components/timer/RecoveryBanner';
import { buildAppTheme } from '@/theme/buildAppTheme';
import type { RecoveryInfo } from '@/features/timer/hooks/useRecovery';
import { SessionType, type SessionPlan } from '@/features/timer/types';

const plan = {
  id: 'p',
  segments: [
    { id: 'a', type: SessionType.FOCUS, plannedDuration: 1500, status: 'completed' },
    { id: 'b', type: SessionType.SHORT_BREAK, plannedDuration: 300, status: 'pending' },
    { id: 'c', type: SessionType.FOCUS, plannedDuration: 900, status: 'pending' },
  ],
} as unknown as SessionPlan;

const info = (over: Partial<RecoveryInfo> = {}): RecoveryInfo =>
  ({
    plan,
    completedSegments: 1,
    totalSegments: 3,
    completedFocusTime: 25 * 60,
    remainingFocusTime: 15 * 60,
    remainingSegments: 2,
    interruptedAtFormatted: '3:12 PM',
    ...over,
  }) as RecoveryInfo;

const renderBanner = (recovery: RecoveryInfo) => {
  const onResume = vi.fn();
  const onDismiss = vi.fn();
  render(
    <ThemeProvider theme={buildAppTheme({ theme: 'dark' }, false)}>
      <RecoveryBanner recovery={recovery} onResume={onResume} onDismiss={onDismiss} />
    </ThemeProvider>,
  );
  return { onResume, onDismiss };
};

describe('RecoveryBanner', () => {
  it('tells what happened in a sentence and offers to pick it up', () => {
    const { onResume, onDismiss } = renderBanner(info());
    const banner = screen.getByRole('region', { name: 'Your last session ended early' });
    expect(banner).toHaveTextContent(
      'It stopped at 3:12 PM after 25 min of focus, with 15 min of focus still to go.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(onResume).toHaveBeenCalledOnce();
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it('skips the focus done when it was under a minute, and Resume when nothing is left', () => {
    renderBanner(info({ completedFocusTime: 20, remainingSegments: 0, remainingFocusTime: 0 }));
    expect(screen.getByText('It stopped at 3:12 PM.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Resume' })).toBeNull();
  });
});
