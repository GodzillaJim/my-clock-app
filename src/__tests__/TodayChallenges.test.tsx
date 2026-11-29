import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ThemeProvider } from '@mui/material';
import { TodayChallenges } from '@/components/layout/TodayChallenges';
import { buildAppTheme } from '@/theme/buildAppTheme';
import { addDays, localDate } from '@/lib/dates';
import {
  ChallengeDayStatus,
  ChallengeStatus,
  createChallengeDays,
  type Challenge,
} from '@/features/timer/types';
import { todaysChallenges } from '@/features/stats/challengeCopy';

const listeners = vi.hoisted(() => new Set<() => void>());
const mocks = vi.hoisted(() => ({ list: vi.fn(), markDay: vi.fn(), onChange: vi.fn() }));
vi.mock('@/services/domain', () => ({ services: { challenges: mocks } }));

const today = localDate();

const challenge = (over: Partial<Challenge> = {}): Challenge => {
  const start = addDays(today, -3);
  const end = addDays(today, 26);
  return {
    id: 'w',
    name: 'Write every morning',
    startDate: start,
    endDate: end,
    durationDays: 30,
    status: ChallengeStatus.ACTIVE,
    days: createChallengeDays(start, end),
    createdAt: new Date(),
    updatedAt: new Date(),
    completedDays: 3,
    failedDays: 0,
    currentStreak: 3,
    longestStreak: 3,
    ...over,
  };
};

/** The challenge with today's day set to `status`. */
const withToday = (status: ChallengeDayStatus) => {
  const c = challenge();
  c.days = c.days.map((d) => (d.date === today ? { ...d, status } : d));
  return c;
};

const renderPanel = () =>
  render(
    <ThemeProvider theme={buildAppTheme({ theme: 'light' }, false)}>
      <TodayChallenges />
    </ThemeProvider>,
  );

describe('TodayChallenges', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listeners.clear();
    mocks.onChange.mockImplementation((listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    });
    mocks.markDay.mockImplementation(async () => listeners.forEach((l) => l()));
  });

  it('marks today done in one click, and unmarks it in another', async () => {
    mocks.list.mockResolvedValue([challenge()]);
    renderPanel();
    const box = await screen.findByRole('checkbox', { name: 'Write every morning' });
    expect(box).not.toBeChecked();
    expect(screen.getByText('3 of 30 days done · 26 days left')).toBeInTheDocument();

    mocks.list.mockResolvedValue([withToday(ChallengeDayStatus.COMPLETED)]);
    fireEvent.click(box);
    expect(mocks.markDay).toHaveBeenCalledWith('w', today, ChallengeDayStatus.COMPLETED);
    await waitFor(() => expect(box).toBeChecked());

    mocks.list.mockResolvedValue([challenge()]);
    fireEvent.click(box);
    expect(mocks.markDay).toHaveBeenLastCalledWith('w', today, ChallengeDayStatus.PENDING);
    await waitFor(() => expect(box).not.toBeChecked());
  });

  it('says when today was marked missed or skipped elsewhere', async () => {
    mocks.list.mockResolvedValue([withToday(ChallengeDayStatus.FAILED)]);
    renderPanel();
    expect(await screen.findByText('Missed today')).toBeInTheDocument();
  });

  it('shows nothing without a running challenge today', async () => {
    mocks.list.mockResolvedValue([challenge({ status: ChallengeStatus.COMPLETED })]);
    const { container } = renderPanel();
    await waitFor(() => expect(mocks.list).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});

describe('todaysChallenges', () => {
  it('keeps running challenges that have a day today', () => {
    const future = challenge({ id: 'f', startDate: addDays(today, 1) });
    future.days = createChallengeDays(addDays(today, 1), addDays(today, 30));
    const rows = todaysChallenges(
      [challenge(), future, challenge({ id: 'x', status: ChallengeStatus.FAILED })],
      today,
    );
    expect(rows.map((r) => r.challenge.id)).toEqual(['w']);
    expect(rows[0].day.date).toBe(today);
  });
});
