import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ThemeProvider } from '@mui/material';
import { ChallengesView } from '@/components/challenges';
import { buildAppTheme } from '@/theme/buildAppTheme';
import { addDays, localDate } from '@/lib/dates';
import {
  ChallengeDayStatus,
  ChallengeStatus,
  createChallengeDays,
  type Challenge,
} from '@/features/timer/types';

const listeners = vi.hoisted(() => new Set<() => void>());
const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  byId: vi.fn(),
  create: vi.fn(),
  remove: vi.fn(),
  markDay: vi.fn(),
  onChange: vi.fn(),
}));

vi.mock('@/services/domain', () => ({ services: { challenges: mocks } }));

const today = localDate();
const start = addDays(today, -9);
const end = addDays(today, 20);

const writing: Challenge = {
  id: 'w',
  name: 'Write every morning',
  description: 'Five hundred words before email',
  startDate: start,
  endDate: end,
  durationDays: 30,
  status: ChallengeStatus.ACTIVE,
  days: createChallengeDays(start, end),
  createdAt: new Date(),
  updatedAt: new Date(),
  completedDays: 6,
  failedDays: 1,
  currentStreak: 3,
  longestStreak: 4,
};

const renderView = () =>
  render(
    <ThemeProvider theme={buildAppTheme({ theme: 'light' }, false)}>
      <ChallengesView />
    </ThemeProvider>,
  );

describe('ChallengesView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.list.mockResolvedValue([writing]);
    mocks.byId.mockResolvedValue(writing);
    // Like the real service: changes notify whoever is listening
    listeners.clear();
    mocks.onChange.mockImplementation((listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    });
    const notify = async () => listeners.forEach((l) => l());
    mocks.create.mockImplementation(notify);
    mocks.remove.mockImplementation(notify);
    mocks.markDay.mockImplementation(notify);
  });

  it('lists challenges with their progress in words', async () => {
    renderView();
    expect(await screen.findByText('Write every morning')).toBeInTheDocument();
    expect(screen.getByText('6 of 30 days done · 20 days left')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Active (1)' })).toBeInTheDocument();
  });

  it('explains challenges when there are none', async () => {
    mocks.list.mockResolvedValue([]);
    renderView();
    expect(await screen.findByText('No challenge running.')).toBeInTheDocument();
  });

  it('opens a challenge and marks a day as missed', async () => {
    renderView();
    fireEvent.click(await screen.findByRole('button', { name: /^Write every morning/ }));

    expect(
      screen.getByText(
        "6 of 30 days done, 1 missed. You're 3 days in a row; your longest run was 4.",
      ),
    ).toBeInTheDocument();
    const days = screen.getByRole('group', { name: 'Challenge days' });
    const todayCell = days.querySelector<HTMLElement>(`[data-date="${today}"]`)!;
    expect(todayCell).toHaveAccessibleName(/: Not marked yet$/);
    // Days after today can't be marked yet
    expect(days.querySelector(`[data-date="${addDays(today, 1)}"]`)).toBeDisabled();

    fireEvent.click(todayCell);
    const form = screen.getByRole('region', { name: /, / });
    fireEvent.click(within(form).getByRole('button', { name: 'Missed' }));
    fireEvent.change(within(form).getByLabelText('Note (optional)'), {
      target: { value: 'Slept in' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(mocks.markDay).toHaveBeenCalledWith('w', today, ChallengeDayStatus.FAILED, 'Slept in'),
    );
  });

  it('asks before deleting, and keeps the challenge if you change your mind', async () => {
    renderView();
    fireEvent.click(await screen.findByRole('button', { name: 'More for Write every morning' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete…' }));

    const dialog = screen.getByRole('dialog', { name: /Delete “Write every morning”\?/ });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep it' }));
    expect(mocks.remove).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'More for Write every morning' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete…' }));
    fireEvent.click(
      within(screen.getByRole('dialog', { name: /Delete/ })).getByRole('button', {
        name: 'Delete',
      }),
    );
    await waitFor(() => expect(mocks.remove).toHaveBeenCalledWith('w'));
  });
});
