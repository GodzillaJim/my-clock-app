import React, { useEffect, useState } from 'react';
import { Box, Skeleton, Typography } from '@mui/material';
import {
  CompletionStatus,
  SessionType,
  formatTime,
  type AppSettings,
  type LifetimeStats,
  type SessionRecord,
} from '@/features/timer/types';
import { formatSpan, todaySummary } from '@/features/stats/historyCopy';
import { useFocusTimerContext } from '@/features/timer/FocusTimerContext';
import { services } from '@/services/domain';
import { createLogger } from '@/services/logger';
import { TodayChallenges } from './TodayChallenges';

const log = createLogger('TodayPanel');

interface TodayData {
  focusSeconds: number;
  finished: number;
  sessions: SessionRecord[];
  stats: LifetimeStats;
}

interface TodayPanelProps {
  settings: AppSettings;
  /** Also list today's sessions, newest first. */
  showSessions?: boolean;
}

const sessionKind = (s: SessionRecord) =>
  s.type !== SessionType.FOCUS
    ? 'Break'
    : s.completionStatus === CompletionStatus.COMPLETED
      ? 'Focus'
      : 'Shorter session';

/**
 * Today in words: how much focus so far against a usual day, then a couple of
 * quiet facts. It refreshes as sessions finish.
 */
export const TodayPanel: React.FC<TodayPanelProps> = ({ settings, showSessions = false }) => {
  const { phase, segmentIndex } = useFocusTimerContext();
  const [data, setData] = useState<TodayData | null>(null);

  // Each finished segment adds a session, so reload when the segment or phase changes
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [today, stats] = await Promise.all([
          services.history.today(),
          services.stats.recalculate(),
        ]);
        const sessions = today?.sessions ?? [];
        if (cancelled) return;
        setData({
          focusSeconds: today?.totalFocusTime ?? 0,
          finished: sessions.filter(
            (s) =>
              s.type === SessionType.FOCUS && s.completionStatus === CompletionStatus.COMPLETED,
          ).length,
          sessions: [...sessions].reverse(),
          stats,
        });
      } catch (error) {
        log.error('Failed to load today:', error);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [phase, segmentIndex]);

  const facts: [string, string][] = data
    ? [
        ['Focus blocks finished', String(data.finished)],
        [
          'This week, per day',
          data.stats.last7Days.averageDailyFocusTime > 0
            ? formatSpan(data.stats.last7Days.averageDailyFocusTime)
            : 'None yet',
        ],
      ]
    : [];

  return (
    <Box component="section" aria-labelledby="today-heading">
      <Typography id="today-heading" variant="h6" component="h2" sx={{ mb: 1 }}>
        Today
      </Typography>
      {!data ? (
        <Box aria-busy="true">
          <Skeleton variant="text" />
          <Skeleton variant="text" width="70%" />
        </Box>
      ) : (
        <>
          <Typography variant="body2" sx={{ color: 'text.secondary', textWrap: 'pretty' }}>
            {todaySummary(
              data.focusSeconds,
              data.stats.averageDailyFocusTime,
              data.stats.currentDayStreak,
            )}
          </Typography>

          <Box component="dl" sx={{ m: 0, mt: 2 }}>
            {facts.map(([label, value]) => (
              <Box
                key={label}
                sx={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 2,
                  py: 1,
                  borderTop: (t) => `1px solid ${t.tokens.line.subtle}`,
                }}
              >
                <Typography component="dt" variant="body2" sx={{ color: 'text.secondary' }}>
                  {label}
                </Typography>
                <Typography
                  component="dd"
                  variant="body2"
                  sx={{ m: 0, fontVariantNumeric: 'tabular-nums' }}
                >
                  {value}
                </Typography>
              </Box>
            ))}
          </Box>

          <TodayChallenges />

          {showSessions && (
            <Box sx={{ mt: 3 }}>
              <Typography variant="subtitle2" component="h3" sx={{ mb: 0.5 }}>
                Sessions
              </Typography>
              {data.sessions.length === 0 ? (
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  Your sessions today will be listed here.
                </Typography>
              ) : (
                <Box component="ol" sx={{ m: 0, p: 0, listStyle: 'none' }}>
                  {data.sessions.map((s) => (
                    <Box
                      component="li"
                      key={s.id}
                      sx={{
                        display: 'grid',
                        gridTemplateColumns: '5.5rem 1fr auto',
                        gap: 1.5,
                        py: 0.75,
                        borderTop: (t) => `1px solid ${t.tokens.line.subtle}`,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                        {formatTime(new Date(s.startTime), settings.timeFormat)}
                      </Typography>
                      <Typography variant="body2">{sessionKind(s)}</Typography>
                      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                        {formatSpan(s.actualDuration)}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              )}
            </Box>
          )}
        </>
      )}
    </Box>
  );
};
