import React, { useEffect } from 'react';
import {
  Box,
  Typography,
  Button,
  IconButton,
  Tooltip,
  ToggleButton,
  ToggleButtonGroup,
} from '@mui/material';
import {
  PlayArrow,
  Pause,
  Stop,
  SkipNext,
  CheckCircleOutlined,
  FastForward,
} from '@mui/icons-material';
import { CircularTimerRing } from './CircularTimerRing';
import { AppSettings, formatTime } from '@/features/timer/types';
import { useFocusTimerContext } from '@/features/timer/FocusTimerContext';
import { focusSummary, formatClock } from '@/features/timer/engine/format';
import { motion, typography } from '@/theme/tokens';
import { ControlRow, revealStyles } from './ControlRow';

interface ZenFocusTimerProps {
  settings: AppSettings;
  onRunningStateChange?: (isRunning: boolean) => void;
}

/** View for the focus timer; the timer itself is the app-wide `FocusTimerProvider`. */
export const ZenFocusTimer: React.FC<ZenFocusTimerProps> = ({ settings, onRunningStateChange }) => {
  const timer = useFocusTimerContext();
  const { plannedMinutes, setPlannedMinutes } = timer;
  const { isRunning, isPaused, isWaiting, isComplete, isStopped, isBreak, hasSession, actions } =
    timer;

  useEffect(() => {
    onRunningStateChange?.(isRunning);
  }, [isRunning, onRunningStateChange]);

  const at = (ms: number) => formatTime(new Date(ms), settings.timeFormat);

  if (isComplete || isStopped) {
    return (
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          py: 8,
          textAlign: 'center',
          animation: motion.enter,
        }}
      >
        {isComplete && <CheckCircleOutlined sx={{ fontSize: 48, color: 'success.main', mb: 2 }} />}
        <Typography variant="h4" component="h2" sx={{ mb: 1 }}>
          {isStopped ? 'Done for now.' : timer.isBreakOnly ? 'Break’s over.' : 'Done.'}
        </Typography>
        <Typography variant="body1" sx={{ color: 'text.secondary', mb: 4 }}>
          {timer.isBreakOnly
            ? 'Start focus when you’re ready.'
            : focusSummary(timer.focusSecondsDone)}
        </Typography>
        {timer.isBreakOnly ? (
          <Button variant="contained" size="large" onClick={() => timer.startOrResume(settings)}>
            Start focus
          </Button>
        ) : (
          <Button variant="contained" size="large" onClick={actions.reset}>
            Start another session
          </Button>
        )}
      </Box>
    );
  }

  // Waiting: the last block ended and the next one starts when the user says so
  const status = isWaiting
    ? isBreak
      ? 'Break next'
      : 'Focus next'
    : isPaused
      ? 'Paused'
      : isRunning
        ? isBreak
          ? 'Break'
          : 'Focus'
        : 'Ready';
  const showEnd = settings.showSessionEndTime && !isWaiting;
  const skipLabel = isWaiting && isBreak ? 'Skip the break' : 'Skip to next';
  const accent = isBreak ? 'secondary.main' : 'primary.main';
  const multiSegment = hasSession && timer.segmentCount > 1;
  const presets = settings.quickPresets?.length ? settings.quickPresets : [15, 25, 30, 45, 60];

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        py: 4,
        ...revealStyles(isRunning),
      }}
    >
      {/* Read out by the app's timer announcement instead (FocusTimerContext) */}
      <Typography
        component="p"
        sx={{
          ...typography.label,
          mb: 4,
          display: 'flex',
          gap: 1,
          color: 'text.secondary',
        }}
      >
        <Box
          component="span"
          key={status}
          data-testid="timer-status"
          sx={{
            animation: motion.swap,
            color: isRunning ? accent : 'text.secondary',
            transition: `color ${motion.base} ${motion.easeOut}`,
          }}
        >
          {status}
        </Box>
        {multiSegment && (
          <>
            <span aria-hidden="true">·</span>
            <span>
              {timer.segmentIndex + 1} of {timer.segmentCount}
            </span>
          </>
        )}
      </Typography>

      <CircularTimerRing progress={timer.progress} size={300} strokeWidth={6} isBreak={isBreak}>
        <Typography
          variant="h1"
          component="p"
          role="timer"
          sx={{
            ...typography.timer,
            fontSize: '4.5rem',
            color: isRunning ? 'text.primary' : 'text.secondary',
            transition: `color ${motion.base} ${motion.easeOut}`,
          }}
        >
          {formatClock(hasSession ? timer.remainingSeconds : plannedMinutes * 60)}
        </Typography>
        {/* Nothing ends while waiting for Start, so there's no end time to give */}
        {showEnd && (
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1.5 }}>
            {multiSegment ? 'This part ends ' : 'Ends '}
            {at(hasSession ? timer.segmentEndsAt : Date.now() + plannedMinutes * 60_000)}
          </Typography>
        )}
        {showEnd && multiSegment && (
          <Typography variant="caption" sx={{ color: 'text.secondary', mt: 0.25 }}>
            Whole session ends {at(timer.planEndsAt)}
          </Typography>
        )}
      </CircularTimerRing>

      <ControlRow
        primary={
          hasSession ? (
            isPaused ? (
              <Button
                variant="contained"
                size="large"
                startIcon={<PlayArrow />}
                onClick={actions.resume}
              >
                {isWaiting ? (isBreak ? 'Start break' : 'Start focus') : 'Resume'}
              </Button>
            ) : (
              <Tooltip title="Pause (Space)">
                <IconButton
                  aria-label="Pause"
                  onClick={actions.pause}
                  sx={{
                    width: 56,
                    height: 56,
                    borderRadius: '50%',
                    // The track's see-through ink, so the outline holds on any sky behind it
                    border: (t) => `1px solid ${t.tokens.overlay.track}`,
                    color: 'text.primary',
                  }}
                >
                  <Pause />
                </IconButton>
              </Tooltip>
            )
          ) : (
            <Button
              variant="contained"
              size="large"
              startIcon={<PlayArrow />}
              onClick={() => actions.start(plannedMinutes, settings)}
            >
              Start focus
            </Button>
          )
        }
        secondary={
          hasSession && (
            <>
              {(isRunning || isWaiting) && (
                <Tooltip title={skipLabel}>
                  <IconButton
                    aria-label={skipLabel}
                    onClick={actions.skip}
                    sx={{ color: 'text.secondary' }}
                  >
                    <SkipNext />
                  </IconButton>
                </Tooltip>
              )}
              <Tooltip title="Stop session">
                <IconButton
                  aria-label="Stop session"
                  onClick={actions.stop}
                  sx={{ color: 'text.secondary' }}
                >
                  <Stop />
                </IconButton>
              </Tooltip>
              {import.meta.env.DEV && isRunning && (
                <Tooltip title="Fast forward 30 s (development)">
                  <IconButton
                    aria-label="Fast forward"
                    onClick={() => actions.fastForward()}
                    sx={{ color: 'warning.main' }}
                  >
                    <FastForward />
                  </IconButton>
                </Tooltip>
              )}
            </>
          )
        }
      />

      {/* Kept in the layout during a session so the timer does not jump */}
      <Box sx={{ mt: 3, visibility: hasSession ? 'hidden' : 'visible' }} aria-hidden={hasSession}>
        <ToggleButtonGroup
          exclusive
          size="small"
          aria-label="Session length"
          value={plannedMinutes}
          onChange={(_, minutes: number | null) => minutes && setPlannedMinutes(minutes)}
        >
          {presets.map((preset) => (
            <ToggleButton key={preset} value={preset} sx={{ px: 1.75 }}>
              {preset} min
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Box>
    </Box>
  );
};
