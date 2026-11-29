import React from 'react';
import { Box, Button, Typography, alpha, useTheme } from '@mui/material';
import { PlayArrow } from '@mui/icons-material';
import { RecoveryInfo } from '@/features/timer/hooks/useRecovery';
import { SessionType } from '@/features/timer/types';
import { formatSpan } from '@/features/stats/historyCopy';
import { belowTitleBar, radius } from '@/theme/tokens';

interface RecoveryBannerProps {
  recovery: RecoveryInfo;
  onDismiss: () => void;
  onResume: () => void;
}

/** "It stopped at 3:12 PM after 4 min of focus, with 21 min still to go." */
function recoverySentence(recovery: RecoveryInfo): string {
  const done = recovery.completedFocusTime;
  const after = done >= 60 ? ` after ${formatSpan(done)} of focus` : '';
  const left =
    recovery.remainingSegments > 0 && recovery.remainingFocusTime > 0
      ? `, with ${formatSpan(recovery.remainingFocusTime)} of focus still to go`
      : '';
  return `It stopped at ${recovery.interruptedAtFormatted}${after}${left}.`;
}

/**
 * Shown on launch when the last session ended without being stopped (a crash,
 * a shutdown). It is a shorter session, not a failure: pick it up, or let it go.
 */
export const RecoveryBanner: React.FC<RecoveryBannerProps> = ({
  recovery,
  onDismiss,
  onResume,
}) => {
  const { palette, tokens } = useTheme();
  const segments = recovery.plan.segments;

  return (
    <Box
      component="section"
      aria-labelledby="recovery-heading"
      sx={{
        // Floats over the layout instead of pushing it down; below dialogs and toasts
        position: 'fixed',
        zIndex: (t) => t.zIndex.appBar,
        top: belowTitleBar(16),
        left: '50%',
        transform: 'translateX(-50%)',
        width: 'calc(100% - 32px)',
        maxWidth: 720,
        px: 2.5,
        py: 2,
        display: 'flex',
        alignItems: 'center',
        gap: 3,
        borderRadius: `${radius.lg}px`,
        border: `1px solid ${tokens.line.default}`,
        backgroundColor: tokens.surface.raised,
        boxShadow: tokens.shadow.card,
      }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography
          id="recovery-heading"
          variant="subtitle1"
          component="h2"
          sx={{ fontWeight: 600 }}
        >
          Your last session ended early
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.25 }}>
          {recoverySentence(recovery)}
        </Typography>
        <Box
          aria-hidden="true"
          sx={{ display: 'flex', gap: '3px', height: 6, mt: 1.5, maxWidth: 360 }}
        >
          {segments.map((s) => {
            const color =
              s.type === SessionType.FOCUS ? palette.primary.main : palette.secondary.main;
            return (
              <Box
                key={s.id}
                sx={{
                  flex: s.plannedDuration,
                  minWidth: 4,
                  borderRadius: '3px',
                  backgroundColor: s.status === 'completed' ? color : alpha(color, 0.25),
                }}
              />
            );
          })}
        </Box>
      </Box>
      <Box sx={{ display: 'flex', gap: 1, flexShrink: 0 }}>
        <Button onClick={onDismiss} sx={{ color: 'text.secondary' }}>
          Not now
        </Button>
        {recovery.remainingSegments > 0 && (
          <Button variant="contained" startIcon={<PlayArrow />} onClick={onResume}>
            Resume
          </Button>
        )}
      </Box>
    </Box>
  );
};
