import React, { useState } from 'react';
import { Box } from '@mui/material';
import { Sidebar } from './Sidebar';
import { TodayPanel } from './TodayPanel';
import { ZenFocusTimer } from '../timer/ZenFocusTimer';
import { ZenCountdownTimer } from '../timer/ZenCountdownTimer';
import { ZenStopwatch } from '../timer/ZenStopwatch';
import { ChallengesView } from '../challenges';
import { AppSettings } from '@/features/timer/types';

interface DashboardLayoutProps {
  settings: AppSettings;
  onOpenSettings: () => void;
  onOpenHistory: () => void;
  onReportProblem: () => void;
  initialTool?: number;
  onToolChange?: (tool: number) => void;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  settings,
  onOpenSettings,
  onOpenHistory,
  onReportProblem,
  initialTool = 0,
  onToolChange,
}) => {
  const [currentTool, setCurrentTool] = useState(initialTool);

  const handleToolChange = (tool: number) => {
    setCurrentTool(tool);
    onToolChange?.(tool);
  };

  return (
    <Box
      sx={{
        display: 'flex',
        minHeight: '100vh',
        backgroundColor: 'background.default',
      }}
    >
      {/* Left Sidebar */}
      <Sidebar
        currentTool={currentTool}
        onToolChange={handleToolChange}
        onOpenSettings={onOpenSettings}
        onOpenHistory={onOpenHistory}
        onReportProblem={onReportProblem}
      />

      {/* Main Content Area */}
      <Box
        sx={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
        }}
      >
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
          {currentTool === 0 && (
            <Box sx={{ width: '100%', maxWidth: 500 }}>
              <ZenFocusTimer
                onOpenSettings={onOpenSettings}
                onOpenHistory={onOpenHistory}
                settings={settings}
                hideTopControls
              />
            </Box>
          )}
          {currentTool === 1 && (
            <Box sx={{ width: '100%', maxWidth: 500 }}>
              <ZenCountdownTimer
                timeFormat={settings.timeFormat}
                showEndTime={settings.showSessionEndTime}
              />
            </Box>
          )}
          {currentTool === 2 && (
            <Box sx={{ width: '100%', maxWidth: 500 }}>
              <ZenStopwatch />
            </Box>
          )}
          {currentTool === 3 && (
            // A list reads from the top, unlike the timers, which sit in the middle
            <Box sx={{ width: '100%', maxWidth: 600, alignSelf: 'flex-start', pt: 2 }}>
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
          minHeight: '100vh',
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
