import React from 'react';
import { Box, IconButton, Tooltip } from '@mui/material';
import { History, Settings } from '@mui/icons-material';
import { AppSettings } from '@/features/timer/types';
import { ZenFocusTimer } from '../timer/ZenFocusTimer';
import { PlanBar } from './PlanBar';
import { TodayPanel } from './TodayPanel';

interface CommandCenterLayoutProps {
  settings: AppSettings;
  onOpenSettings: () => void;
  onOpenHistory: () => void;
}

/**
 * The timer beside the plan and today's sessions. The timer is the same view
 * as Zen; the session itself is the app-wide `FocusTimerProvider`.
 */
export const CommandCenterLayout: React.FC<CommandCenterLayoutProps> = ({
  settings,
  onOpenSettings,
  onOpenHistory,
}) => (
  <Box
    sx={{
      minHeight: '100vh',
      display: 'grid',
      gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) 380px' },
    }}
  >
    <Box
      component="main"
      sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', p: 4 }}
    >
      <ZenFocusTimer
        settings={settings}
        onOpenSettings={onOpenSettings}
        onOpenHistory={onOpenHistory}
        hideTopControls
      />
    </Box>

    <Box
      component="aside"
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: 5,
        px: 4,
        py: 3,
        borderLeft: { md: (t) => `1px solid ${t.tokens.line.default}` },
        backgroundColor: (t) => t.tokens.surface.panel,
      }}
    >
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.5, mb: -3 }}>
        <Tooltip title="History (Ctrl+H)">
          <IconButton aria-label="History" onClick={onOpenHistory} sx={{ color: 'text.secondary' }}>
            <History fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title="Settings (Ctrl+S)">
          <IconButton
            aria-label="Settings"
            onClick={onOpenSettings}
            sx={{ color: 'text.secondary' }}
          >
            <Settings fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>
      <PlanBar settings={settings} />
      <TodayPanel settings={settings} showSessions />
    </Box>
  </Box>
);
