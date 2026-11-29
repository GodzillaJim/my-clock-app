/**
 * How a challenge is described: in words, without scores or flames. A missed
 * day is just "missed", and a challenge that ended with missed days simply
 * "ended". Pure, so the wording is tested directly.
 */
import { ChallengeDayStatus, ChallengeStatus, type Challenge } from '@/features/timer/types';
import { daysBetween } from '@/lib/dates';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "Active", "Finished", "Ended", "Paused". */
export function challengeStatusLabel(status: ChallengeStatus): string {
  switch (status) {
    case ChallengeStatus.COMPLETED:
      return 'Finished';
    case ChallengeStatus.FAILED:
      return 'Ended';
    case ChallengeStatus.PAUSED:
      return 'Paused';
    default:
      return 'Active';
  }
}

/** "Done", "Missed", "Skipped", "Not marked yet". */
export function dayStatusLabel(status: ChallengeDayStatus): string {
  switch (status) {
    case ChallengeDayStatus.COMPLETED:
      return 'Done';
    case ChallengeDayStatus.FAILED:
      return 'Missed';
    case ChallengeDayStatus.SKIPPED:
      return 'Skipped';
    default:
      return 'Not marked yet';
  }
}

/** Running challenges that have a day to mark today, each with that day. */
export function todaysChallenges(
  challenges: Challenge[],
  today: string,
): { challenge: Challenge; day: Challenge['days'][number] }[] {
  return challenges.flatMap((challenge) => {
    const day = challenge.days.find((d) => d.date === today);
    return challenge.status === ChallengeStatus.ACTIVE && day ? [{ challenge, day }] : [];
  });
}

/** One line for the list: "12 of 30 days done · 18 days left". */
export function challengeProgressLine(challenge: Challenge, today: string): string {
  const total = challenge.days.length;
  const done = `${challenge.completedDays} of ${plural(total, 'day')} done`;
  if (challenge.status !== ChallengeStatus.ACTIVE) return done;
  const left = daysBetween(today, challenge.endDate);
  if (left < 0) {
    const unmarked = challenge.days.filter((d) => d.status === ChallengeDayStatus.PENDING).length;
    return unmarked > 0 ? `${done} · ${plural(unmarked, 'day')} still to mark` : done;
  }
  if (left === 0) return `${done} · last day today`;
  return `${done} · ${plural(left, 'day')} left`;
}

/** The detail view's sentence: progress, the current run and the longest one. */
export function challengeSummary(challenge: Challenge): string {
  const total = challenge.days.length;
  let text = `${challenge.completedDays} of ${plural(total, 'day')} done`;
  if (challenge.failedDays > 0) text += `, ${challenge.failedDays} missed`;
  text += '.';
  if (challenge.currentStreak >= 2) {
    text += ` You're ${challenge.currentStreak} days in a row`;
    text +=
      challenge.longestStreak > challenge.currentStreak
        ? `; your longest run was ${challenge.longestStreak}.`
        : ', your longest run so far.';
  } else if (challenge.longestStreak >= 2) {
    text += ` Your longest run was ${challenge.longestStreak} days.`;
  }
  return text;
}
