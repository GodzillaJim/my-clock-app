import React from 'react';
import { Box, Typography, alpha, useTheme } from '@mui/material';
import { SessionType, type AppSettings } from '@/features/timer/types';
import { splitIntoSegments } from '@/features/timer/engine/plan';
import { useFocusTimerContext } from '@/features/timer/FocusTimerContext';
import { formatSpan } from '@/features/stats/historyCopy';
import { motion } from '@/theme/tokens';

interface Part {
  key: string;
  isFocus: boolean;
  seconds: number;
}

/** "3 focus blocks and 2 breaks". */
const partsSummary = (parts: Part[]) => {
  const focus = parts.filter((p) => p.isFocus).length;
  const breaks = parts.length - focus;
  const f = `${focus} focus ${focus === 1 ? 'block' : 'blocks'}`;
  return breaks === 0 ? f : `${f} and ${breaks} ${breaks === 1 ? 'break' : 'breaks'}`;
};

/**
 * The session plan as one bar, each part as wide as it is long: focus in the
 * accent, breaks in sage. Before a session it previews the plan for the chosen
 * length; during one, finished parts are solid and the current part fills up.
 */
export const PlanBar: React.FC<{ settings: AppSettings }> = ({ settings }) => {
  const { palette, tokens } = useTheme();
  const timer = useFocusTimerContext();
  const running = timer.hasSession;

  const parts: Part[] = running
    ? timer.segments.map((s) => ({
        key: s.id,
        isFocus: s.type === SessionType.FOCUS,
        seconds: s.plannedDuration,
      }))
    : splitIntoSegments(timer.plannedMinutes, settings).map((s, i) => ({
        key: String(i),
        isFocus: s.type === SessionType.FOCUS,
        seconds: s.duration,
      }));
  const total = parts.reduce((sum, p) => sum + p.seconds, 0);

  const fillFor = (index: number) => {
    if (!running || index > timer.segmentIndex) return 0;
    if (index < timer.segmentIndex) return 100;
    return timer.progress;
  };

  return (
    <Box component="section" aria-labelledby="plan-heading">
      <Typography id="plan-heading" variant="h6" component="h2" sx={{ mb: 0.5 }}>
        {running ? 'This session' : 'Your next session'}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
        {formatSpan(total)}: {partsSummary(parts)}
        {running ? `. Now on part ${timer.segmentIndex + 1} of ${parts.length}.` : '.'}
      </Typography>

      <Box
        role="img"
        aria-label={`Plan: ${parts
          .map((p) => `${formatSpan(p.seconds)} ${p.isFocus ? 'focus' : 'break'}`)
          .join(', ')}`}
        sx={{ display: 'flex', gap: '3px', height: 14 }}
      >
        {parts.map((p, i) => {
          const color = p.isFocus ? palette.primary.main : palette.secondary.main;
          const current = running && i === timer.segmentIndex;
          return (
            <Box
              key={p.key}
              sx={{
                flex: p.seconds,
                minWidth: 6,
                borderRadius: '4px',
                overflow: 'hidden',
                backgroundColor: alpha(color, running ? 0.22 : 0.35),
                boxShadow: current ? `0 0 0 1.5px ${tokens.line.strong}` : 'none',
              }}
            >
              <Box
                sx={{
                  height: '100%',
                  width: `${fillFor(i)}%`,
                  backgroundColor: color,
                  transition: `width ${motion.slow} linear`,
                }}
              />
            </Box>
          );
        })}
      </Box>

      <Box sx={{ display: 'flex', gap: 2, mt: 1.25 }} aria-hidden="true">
        {[
          ['Focus', palette.primary.main],
          ['Break', palette.secondary.main],
        ].map(([label, color]) => (
          <Box key={label} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: '3px', bgcolor: color }} />
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {label}
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
};
