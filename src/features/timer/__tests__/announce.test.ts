import { describe, expect, it } from 'vitest';
import { timerAnnouncement, type AnnounceInput } from '../announce';

const t = (over: Partial<AnnounceInput>): AnnounceInput => ({
  phase: 'running',
  isWaiting: false,
  isBreak: false,
  segmentIndex: 0,
  segmentCount: 1,
  focusSecondsDone: 0,
  ...over,
});

describe('timerAnnouncement', () => {
  it('names what is running, and the part of a longer session', () => {
    expect(timerAnnouncement(t({}))).toBe('Focus.');
    expect(timerAnnouncement(t({ isBreak: true, segmentIndex: 1, segmentCount: 3 }))).toBe(
      'Break, part 2 of 3.',
    );
  });

  it('tells a pause from waiting for the next block', () => {
    expect(timerAnnouncement(t({ phase: 'paused' }))).toBe('Paused.');
    expect(timerAnnouncement(t({ phase: 'paused', isWaiting: true, isBreak: true }))).toBe(
      'Block done. Start the break when you’re ready.',
    );
    expect(timerAnnouncement(t({ phase: 'paused', isWaiting: true }))).toBe(
      'Break over. Start the next block when you’re ready.',
    );
  });

  it('sums up a finished session, and says nothing when idle', () => {
    expect(timerAnnouncement(t({ phase: 'complete', focusSecondsDone: 1500 }))).toBe(
      'Session done. 25 minutes of focus.',
    );
    expect(timerAnnouncement(t({ phase: 'idle' }))).toBe('');
  });

  it('sums up a session stopped early', () => {
    expect(timerAnnouncement(t({ phase: 'idle', isStopped: true, focusSecondsDone: 2400 }))).toBe(
      'Done for now. 40 minutes of focus.',
    );
  });
});
