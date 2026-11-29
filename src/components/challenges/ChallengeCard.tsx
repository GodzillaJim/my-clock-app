import React from 'react';
import { Box, ButtonBase, IconButton, LinearProgress, Tooltip, Typography } from '@mui/material';
import { MoreHoriz } from '@mui/icons-material';
import { Challenge, ChallengeStatus } from '@/features/timer/types';
import { challengeProgressLine, challengeStatusLabel } from '@/features/stats/challengeCopy';
import { localDate } from '@/lib/dates';
import { motion } from '@/theme/tokens';

interface ChallengeCardProps {
  challenge: Challenge;
  onClick: () => void;
  onMenuClick?: (event: React.MouseEvent<HTMLElement>) => void;
}

/** One challenge in the list: its name, a thin progress line and a sentence. Opens on click. */
export const ChallengeCard: React.FC<ChallengeCardProps> = ({
  challenge,
  onClick,
  onMenuClick,
}) => {
  const total = challenge.days.length;
  const progress = total > 0 ? (challenge.completedDays / total) * 100 : 0;
  const active = challenge.status === ChallengeStatus.ACTIVE;

  return (
    <Box
      component="li"
      sx={{
        position: 'relative',
        listStyle: 'none',
        borderTop: (t) => `1px solid ${t.tokens.line.subtle}`,
      }}
    >
      {/* Named by what it shows (name, description, progress), so the spoken name matches the screen */}
      <ButtonBase
        onClick={onClick}
        sx={{
          display: 'block',
          width: '100%',
          textAlign: 'left',
          py: 2,
          pl: 1.5,
          pr: 6,
          borderRadius: 2,
          transition: `background-color ${motion.fast} ${motion.easeOut}`,
          '&:hover': { backgroundColor: (t) => t.tokens.overlay.hover },
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1.5 }}>
          <Typography variant="subtitle1" component="span" sx={{ fontWeight: 600 }}>
            {challenge.name}
          </Typography>
          {!active && (
            <Typography variant="caption" component="span" sx={{ color: 'text.secondary' }}>
              {challengeStatusLabel(challenge.status)}
            </Typography>
          )}
        </Box>
        {challenge.description && (
          <Typography
            variant="body2"
            component="span"
            sx={{
              display: '-webkit-box',
              color: 'text.secondary',
              mt: 0.25,
              overflow: 'hidden',
              WebkitLineClamp: 1,
              WebkitBoxOrient: 'vertical',
            }}
          >
            {challenge.description}
          </Typography>
        )}
        <LinearProgress
          variant="determinate"
          value={progress}
          aria-hidden="true"
          sx={{ height: 4, my: 1.25, maxWidth: 360 }}
        />
        <Typography variant="caption" component="span" sx={{ color: 'text.secondary' }}>
          {challengeProgressLine(challenge, localDate())}
        </Typography>
      </ButtonBase>

      {onMenuClick && (
        <Tooltip title="More">
          <IconButton
            size="small"
            aria-label={`More for ${challenge.name}`}
            onClick={onMenuClick}
            sx={{ position: 'absolute', top: 14, right: 4, color: 'text.secondary' }}
          >
            <MoreHoriz fontSize="small" />
          </IconButton>
        </Tooltip>
      )}
    </Box>
  );
};
