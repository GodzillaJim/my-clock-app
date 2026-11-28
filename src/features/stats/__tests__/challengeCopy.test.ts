import { describe, expect, it } from 'vitest';
import {
  ChallengeDayStatus,
  ChallengeStatus,
  createChallengeDays,
  type Challenge,
} from '@/features/timer/types';
import {
  challengeProgressLine,
  challengeStatusLabel,
  challengeSummary,
  dayStatusLabel,
} from '../challengeCopy';

const challenge = (over: Partial<Challenge> = {}): Challenge => ({
  id: 'c',
  name: 'Write every morning',
  startDate: '2026-11-01',
  endDate: '2026-11-30',
  durationDays: 30,
  status: ChallengeStatus.ACTIVE,
  days: createChallengeDays('2026-11-01', '2026-11-30'),
  createdAt: new Date(),
  updatedAt: new Date(),
  completedDays: 12,
  failedDays: 0,
  currentStreak: 0,
  longestStreak: 0,
  ...over,
});

describe('challenge labels', () => {
  it('uses plain words for statuses', () => {
    expect(challengeStatusLabel(ChallengeStatus.FAILED)).toBe('Ended');
    expect(challengeStatusLabel(ChallengeStatus.COMPLETED)).toBe('Finished');
    expect(challengeStatusLabel(ChallengeStatus.ACTIVE)).toBe('Active');
    expect(challengeStatusLabel(ChallengeStatus.PAUSED)).toBe('Paused');
    expect(dayStatusLabel(ChallengeDayStatus.FAILED)).toBe('Missed');
    expect(dayStatusLabel(ChallengeDayStatus.COMPLETED)).toBe('Done');
    expect(dayStatusLabel(ChallengeDayStatus.SKIPPED)).toBe('Skipped');
    expect(dayStatusLabel(ChallengeDayStatus.PENDING)).toBe('Not marked yet');
  });
});

describe('challengeProgressLine', () => {
  it('counts days done and days left', () => {
    expect(challengeProgressLine(challenge(), '2026-11-12')).toBe(
      '12 of 30 days done · 18 days left',
    );
    expect(challengeProgressLine(challenge(), '2026-11-29')).toBe(
      '12 of 30 days done · 1 day left',
    );
    expect(challengeProgressLine(challenge(), '2026-11-30')).toBe(
      '12 of 30 days done · last day today',
    );
  });

  it('after the end, asks for the days still unmarked', () => {
    expect(challengeProgressLine(challenge(), '2026-12-02')).toBe(
      '12 of 30 days done · 30 days still to mark',
    );
    const marked = challenge({
      days: challenge().days.map((d) => ({ ...d, status: ChallengeDayStatus.COMPLETED })),
    });
    expect(challengeProgressLine(marked, '2026-12-02')).toBe('12 of 30 days done');
  });

  it('only counts for finished challenges', () => {
    expect(challengeProgressLine(challenge({ status: ChallengeStatus.FAILED }), '2026-12-02')).toBe(
      '12 of 30 days done',
    );
  });
});

describe('challengeSummary', () => {
  it('tells progress, misses and runs without scoring', () => {
    expect(challengeSummary(challenge())).toBe('12 of 30 days done.');
    expect(challengeSummary(challenge({ failedDays: 2, currentStreak: 3, longestStreak: 5 }))).toBe(
      "12 of 30 days done, 2 missed. You're 3 days in a row; your longest run was 5.",
    );
    expect(challengeSummary(challenge({ currentStreak: 5, longestStreak: 5 }))).toBe(
      "12 of 30 days done. You're 5 days in a row, your longest run so far.",
    );
    expect(challengeSummary(challenge({ currentStreak: 1, longestStreak: 4 }))).toBe(
      '12 of 30 days done. Your longest run was 4 days.',
    );
  });
});
