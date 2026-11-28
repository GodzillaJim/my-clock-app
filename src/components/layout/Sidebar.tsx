import React from 'react';
import { Box, IconButton, Tooltip } from '@mui/material';
import {
  Timer as TimerIcon,
  AccessAlarm,
  DateRange,
  Settings,
  History,
  BugReportOutlined,
  EmojiEvents,
} from '@mui/icons-material';

interface SidebarProps {
  currentTool: number;
  onToolChange: (tool: number) => void;
  onOpenSettings: () => void;
  onOpenHistory: () => void;
  onReportProblem: () => void;
}

const TOOLS = [
  { icon: <DateRange />, label: 'Focus', shortcut: 'Ctrl+1' },
  { icon: <TimerIcon />, label: 'Timer', shortcut: 'Ctrl+2' },
  { icon: <AccessAlarm />, label: 'Stopwatch', shortcut: 'Ctrl+3' },
  { icon: <EmojiEvents />, label: 'Challenges', shortcut: 'Ctrl+4' },
];

/** The Dashboard's tool rail: tools at the top, History, Settings and help at the bottom. */
export const Sidebar: React.FC<SidebarProps> = ({
  currentTool,
  onToolChange,
  onOpenSettings,
  onOpenHistory,
  onReportProblem,
}) => {
  const actions = [
    { icon: <History />, label: 'History', shortcut: 'Ctrl+H', onClick: onOpenHistory },
    { icon: <Settings />, label: 'Settings', shortcut: 'Ctrl+S', onClick: onOpenSettings },
    { icon: <BugReportOutlined />, label: 'Report a problem', onClick: onReportProblem },
  ];

  const item = {
    width: 44,
    height: 44,
    borderRadius: 2,
    color: 'text.secondary',
    '&:hover': { color: 'text.primary' },
  } as const;

  return (
    <Box
      component="nav"
      aria-label="Tools"
      sx={{
        width: 68,
        minHeight: '100vh',
        backgroundColor: (t) => t.tokens.surface.panel,
        borderRight: (t) => `1px solid ${t.tokens.line.default}`,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        py: 2,
      }}
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
        {TOOLS.map((tool, index) => {
          const active = currentTool === index;
          return (
            <Tooltip key={tool.label} title={`${tool.label} (${tool.shortcut})`} placement="right">
              <IconButton
                aria-label={tool.label}
                aria-current={active ? 'page' : undefined}
                onClick={() => onToolChange(index)}
                sx={{
                  ...item,
                  ...(active && {
                    color: 'primary.main',
                    backgroundColor: (t) => t.tokens.surface.card,
                    boxShadow: (t) => `0 0 0 1px ${t.tokens.line.default}`,
                    '&:hover': { backgroundColor: (t) => t.tokens.surface.card },
                  }),
                }}
              >
                {tool.icon}
              </IconButton>
            </Tooltip>
          );
        })}
      </Box>

      <Box sx={{ flex: 1 }} />

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
        {actions.map((action) => (
          <Tooltip
            key={action.label}
            title={action.shortcut ? `${action.label} (${action.shortcut})` : action.label}
            placement="right"
          >
            <IconButton aria-label={action.label} onClick={action.onClick} sx={item}>
              {action.icon}
            </IconButton>
          </Tooltip>
        ))}
      </Box>
    </Box>
  );
};
