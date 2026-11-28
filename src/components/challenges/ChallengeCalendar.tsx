import React, { useRef, useState } from 'react';
import { Box, Tooltip, Typography, alpha, useTheme } from '@mui/material';
import { ChallengeDay, ChallengeDayStatus } from '@/features/timer/types';
import { dayStatusLabel } from '@/features/stats/challengeCopy';
import { localDate } from '@/lib/dates';
import dayjs from 'dayjs';

interface ChallengeCalendarProps {
  days: ChallengeDay[];
  /** The day being marked, if any. */
  selectedDate?: string;
  onDayClick?: (day: ChallengeDay) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const CELL = 26;
const GAP = 5;

const longLabel = (date: string) => dayjs(date).format('dddd, MMMM D');

/**
 * Every day of a challenge in week rows. Done days are filled with the accent,
 * missed days are outlined, so colour is never the only signal. Days up to
 * today can be marked; the calendar is one tab stop and arrow keys move a day
 * (left/right) or a week (up/down).
 */
export const ChallengeCalendar: React.FC<ChallengeCalendarProps> = ({
  days,
  selectedDate,
  onDayClick,
}) => {
  const { palette, tokens } = useTheme();
  const today = localDate();
  const ref = useRef<HTMLDivElement>(null);
  const markable = days.filter((d) => d.date <= today);
  const [focusDate, setFocusDate] = useState(
    selectedDate ?? markable[markable.length - 1]?.date ?? days[0]?.date,
  );

  const look = (status: ChallengeDayStatus) => {
    switch (status) {
      case ChallengeDayStatus.COMPLETED:
        return { bg: palette.primary.main, ring: 'none' };
      case ChallengeDayStatus.FAILED:
        return { bg: 'transparent', ring: `inset 0 0 0 1.5px ${tokens.line.strong}` };
      case ChallengeDayStatus.SKIPPED:
        return { bg: alpha(palette.secondary.main, 0.45), ring: 'none' };
      default:
        return { bg: tokens.overlay.track, ring: 'none' };
    }
  };

  // Week rows, padded so each starts on Sunday
  const weeks: (ChallengeDay | null)[][] = [];
  let week: (ChallengeDay | null)[] = Array(days.length ? dayjs(days[0].date).day() : 0).fill(null);
  for (const day of days) {
    week.push(day);
    if (week.length === 7) {
      weeks.push(week);
      week = [];
    }
  }
  if (week.length) weeks.push(week);

  const move = (event: React.KeyboardEvent) => {
    const steps: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    if (!(event.key in steps) || markable.length === 0) return;
    event.preventDefault();
    const index = days.findIndex((d) => d.date === focusDate) + steps[event.key];
    const next = days[Math.max(0, Math.min(index, markable.length - 1))];
    setFocusDate(next.date);
    ref.current?.querySelector<HTMLElement>(`[data-date="${next.date}"]`)?.focus();
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', gap: `${GAP}px`, mb: 0.75 }} aria-hidden="true">
        {WEEKDAYS.map((d) => (
          <Typography
            key={d}
            variant="caption"
            sx={{
              width: CELL,
              textAlign: 'center',
              color: 'text.secondary',
              fontSize: '0.6875rem',
            }}
          >
            {d[0]}
          </Typography>
        ))}
      </Box>

      <Box
        ref={ref}
        role="group"
        aria-label="Challenge days"
        onKeyDown={move}
        sx={{ display: 'flex', flexDirection: 'column', gap: `${GAP}px` }}
      >
        {weeks.map((row, wi) => (
          <Box key={wi} sx={{ display: 'flex', gap: `${GAP}px` }}>
            {row.map((day, di) => {
              if (!day) return <Box key={`pad-${di}`} sx={{ width: CELL, height: CELL }} />;
              const future = day.date > today;
              const { bg, ring } = look(day.status);
              const selected = day.date === selectedDate;
              const label = `${longLabel(day.date)}: ${dayStatusLabel(day.status)}${
                day.note ? `. ${day.note}` : ''
              }`;
              return (
                <Tooltip key={day.date} title={label} disableInteractive enterDelay={300}>
                  <Box
                    component="button"
                    type="button"
                    data-date={day.date}
                    aria-label={label}
                    aria-pressed={selected}
                    disabled={future || !onDayClick}
                    tabIndex={day.date === focusDate ? 0 : -1}
                    onClick={() => {
                      setFocusDate(day.date);
                      onDayClick?.(day);
                    }}
                    sx={{
                      width: CELL,
                      height: CELL,
                      p: 0,
                      border: 0,
                      borderRadius: '6px',
                      backgroundColor: bg,
                      boxShadow: selected
                        ? `0 0 0 2px ${palette.background.paper}, 0 0 0 3.5px ${palette.text.primary}`
                        : day.date === today
                          ? `${ring === 'none' ? '' : `${ring}, `}inset 0 0 0 2px ${palette.text.secondary}`
                          : ring,
                      opacity: future ? 0.45 : 1,
                      cursor: future || !onDayClick ? 'default' : 'pointer',
                    }}
                  />
                </Tooltip>
              );
            })}
          </Box>
        ))}
      </Box>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mt: 2 }} aria-hidden="true">
        {[
          ChallengeDayStatus.COMPLETED,
          ChallengeDayStatus.FAILED,
          ChallengeDayStatus.SKIPPED,
          ChallengeDayStatus.PENDING,
        ].map((status) => {
          const { bg, ring } = look(status);
          return (
            <Box key={status} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
              <Box
                sx={{ width: 12, height: 12, borderRadius: '3px', bgcolor: bg, boxShadow: ring }}
              />
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {dayStatusLabel(status)}
              </Typography>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
};
