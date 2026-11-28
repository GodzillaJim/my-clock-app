import type { SessionRecord } from '@/features/timer/types';
import { localDate } from '@/lib/dates';
import type { FocusDb } from '../db';
import type { HistoryService } from './history';

/** Finished focus and break sessions. */
export function createSessionService(db: FocusDb, history: HistoryService) {
  return {
    /** Stores a session and refreshes the summary of the day it started on. */
    async add(session: SessionRecord): Promise<void> {
      await db.sessions.save(session);
      await history.updateDay(localDate(new Date(session.startTime)));
    },
  };
}
