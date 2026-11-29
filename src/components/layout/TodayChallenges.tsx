import React, { useEffect, useState } from 'react';
import { Box, Checkbox, Typography } from '@mui/material';
import { ChallengeDayStatus, type Challenge } from '@/features/timer/types';
import {
  challengeProgressLine,
  dayStatusLabel,
  todaysChallenges,
} from '@/features/stats/challengeCopy';
import { localDate } from '@/lib/dates';
import { services } from '@/services/domain';
import { createLogger } from '@/services/logger';

const log = createLogger('TodayChallenges');

/**
 * Today's check-ins: one checkbox per running challenge, so marking the day
 * done takes one click from the main screen. Unticking puts the day back to
 * unmarked. Shows nothing when no challenge has a day today.
 */
export const TodayChallenges: React.FC = () => {
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [today, setToday] = useState(localDate);

  useEffect(() => {
    const load = async () => {
      setToday(localDate());
      setChallenges(await services.challenges.list());
    };
    void load();
    // Again on any change, and when the window comes back (it may be a new day)
    const unsubscribe = services.challenges.onChange(() => void load());
    const onFocus = () => void load();
    window.addEventListener('focus', onFocus);
    return () => {
      unsubscribe();
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  const rows = todaysChallenges(challenges, today);
  if (rows.length === 0) return null;

  const toggle = async (challenge: Challenge, done: boolean) => {
    const status = done ? ChallengeDayStatus.COMPLETED : ChallengeDayStatus.PENDING;
    // Tick at once; the saved challenge (with its new counts) follows from the change event
    setChallenges((list) =>
      list.map((c) =>
        c.id === challenge.id
          ? { ...c, days: c.days.map((d) => (d.date === today ? { ...d, status } : d)) }
          : c,
      ),
    );
    try {
      await services.challenges.markDay(challenge.id, today, status);
    } catch (error) {
      log.error('Failed to mark today:', error);
      setChallenges(await services.challenges.list());
    }
  };

  return (
    <Box component="section" aria-labelledby="today-challenges-heading" sx={{ mt: 3 }}>
      <Typography id="today-challenges-heading" variant="subtitle2" component="h3" sx={{ mb: 0.5 }}>
        Challenges today
      </Typography>
      <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none' }}>
        {rows.map(({ challenge, day }) => {
          const done = day.status === ChallengeDayStatus.COMPLETED;
          const marked = day.status !== ChallengeDayStatus.PENDING && !done;
          const id = `today-challenge-${challenge.id}`;
          return (
            <Box
              component="li"
              key={challenge.id}
              sx={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 1,
                py: 0.75,
                borderTop: (t) => `1px solid ${t.tokens.line.subtle}`,
              }}
            >
              <Checkbox
                checked={done}
                onChange={(e) => void toggle(challenge, e.target.checked)}
                size="small"
                slotProps={{ input: { 'aria-labelledby': id } }}
                sx={{ mt: -0.5, ml: -1 }}
              />
              <Box sx={{ minWidth: 0 }}>
                <Typography id={id} variant="body2">
                  {challenge.name}
                </Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {marked
                    ? `${dayStatusLabel(day.status)} today`
                    : challengeProgressLine(challenge, today)}
                </Typography>
              </Box>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
};
