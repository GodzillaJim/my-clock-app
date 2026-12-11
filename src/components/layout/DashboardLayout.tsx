import React from 'react';
import { Box } from '@mui/material';
import { Sidebar } from './Sidebar';
import { TodayPanel } from './TodayPanel';
import { ZenFocusTimer } from '../timer/ZenFocusTimer';
import { ZenCountdownTimer } from '../timer/ZenCountdownTimer';
import { ZenStopwatch } from '../timer/ZenStopwatch';
import { SessionClimb } from '../timer/SessionClimb';
import { ChallengesView } from '../challenges';
import { AppSettings } from '@/features/timer/types';
import { motion, fullHeight } from '@/theme/tokens';

/** A tool fades in as it is chosen (an animation restarts when a hidden panel is shown). */
const panel = { animation: motion.swap };

interface DashboardLayoutProps {
  settings: AppSettings;
  onOpenSettings: () => void;
  onOpenHistory: () => void;
  onReportProblem: () => void;
  onShowShortcuts: () => void;
  currentTool: number;
  onToolChange: (tool: number) => void;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  settings,
  onOpenSettings,
  onOpenHistory,
  onReportProblem,
  onShowShortcuts,
  currentTool,
  onToolChange,
}) => {
  return (
    <Box
      sx={{
        display: 'flex',
        minHeight: fullHeight,
        backgroundColor: 'background.default',
      }}
    >
      {/* Left Sidebar */}
      <Sidebar
        currentTool={currentTool}
        onToolChange={onToolChange}
        onOpenSettings={onOpenSettings}
        onOpenHistory={onOpenHistory}
        onReportProblem={onReportProblem}
        onShowShortcuts={onShowShortcuts}
      />

      {/* Main Content Area */}
      <Box
        sx={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
          // The climb sits behind the timer, but above the page
          isolation: 'isolate',
        }}
      >
        <SessionClimb settings={settings} hidden={currentTool !== 0} />
        {/* Timer Content - No full height, centered vertically */}
        <Box
          sx={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            p: 4,
          }}
        >
          {/* The timers stay mounted while hidden, so a running countdown or stopwatch
              keeps going when you look at another tool */}
          <Box hidden={currentTool !== 0} sx={{ ...panel, width: '100%', maxWidth: 500 }}>
            <ZenFocusTimer settings={settings} />
          </Box>
          <Box hidden={currentTool !== 1} sx={{ ...panel, width: '100%', maxWidth: 500 }}>
            <ZenCountdownTimer
              timeFormat={settings.timeFormat}
              showEndTime={settings.showSessionEndTime}
            />
          </Box>
          <Box hidden={currentTool !== 2} sx={{ ...panel, width: '100%', maxWidth: 500 }}>
            <ZenStopwatch />
          </Box>
          {currentTool === 3 && (
            // A list reads from the top, unlike the timers, which sit in the middle
            <Box sx={{ ...panel, width: '100%', maxWidth: 600, alignSelf: 'flex-start', pt: 2 }}>
              <ChallengesView />
            </Box>
          )}
        </Box>
      </Box>

      <Box
        component="aside"
        sx={{
          width: 280,
          flexShrink: 0,
          minHeight: fullHeight,
          px: 3,
          py: 4,
          borderLeft: (t) => `1px solid ${t.tokens.line.default}`,
        }}
      >
        <TodayPanel settings={settings} />
      </Box>
    </Box>
  );
};
