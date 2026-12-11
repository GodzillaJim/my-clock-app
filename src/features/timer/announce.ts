import { focusSummary } from './engine/format';

export interface AnnounceInput {
  phase: 'idle' | 'running' | 'paused' | 'complete';
  isWaiting: boolean;
  isBreak: boolean;
  segmentIndex: number;
  segmentCount: number;
  focusSecondsDone: number;
  /** The plan was a break on its own. */
  isBreakOnly?: boolean;
  /** Idle because the session was stopped early. */
  isStopped?: boolean;
}

/**
 * What a screen reader hears when the focus timer changes state, as one short
 * sentence. Empty when idle, unless a session was just stopped.
 */
export function timerAnnouncement(t: AnnounceInput): string {
  const part = t.segmentCount > 1 ? `, part ${t.segmentIndex + 1} of ${t.segmentCount}` : '';
  switch (t.phase) {
    case 'running':
      return `${t.isBreak ? 'Break' : 'Focus'}${part}.`;
    case 'paused':
      if (!t.isWaiting) return 'Paused.';
      return t.isBreak
        ? 'Block done. Start the break when you’re ready.'
        : 'Break over. Start the next block when you’re ready.';
    case 'complete':
      if (t.isBreakOnly) return 'Break over.';
      return `Session done. ${focusSummary(t.focusSecondsDone)}`;
    default:
      return t.isStopped ? `Done for now. ${focusSummary(t.focusSecondsDone)}` : '';
  }
}
