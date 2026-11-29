import React from 'react';
import { fullHeight } from '@/theme/tokens';
import { Box, IconButton, Tooltip } from '@mui/material';
import {
  Timer as TimerIcon,
  AccessAlarm,
  DateRange,
  Settings,
  History,
  BugReportOutlined,
  KeyboardOutlined,
  EmojiEvents,
} from '@mui/icons-material';
import { TOOLS, ariaShortcut } from '@/features/timer/tools';

interface SidebarProps {
  currentTool: number;
  onToolChange: (tool: number) => void;
  onOpenSettings: () => void;
  onOpenHistory: () => void;
  onReportProblem: () => void;
  onShowShortcuts: () => void;
}

const ICONS = [
  <DateRange key="0" />,
  <TimerIcon key="1" />,
  <AccessAlarm key="2" />,
  <EmojiEvents key="3" />,
];

/** The Dashboard's tool rail: tools at the top, History, Settings and help at the bottom. */
export const Sidebar: React.FC<SidebarProps> = ({
  currentTool,
  onToolChange,
  onOpenSettings,
  onOpenHistory,
  onReportProblem,
  onShowShortcuts,
}) => {
  const actions = [
    { icon: <History />, label: 'History', shortcut: 'Ctrl+H', onClick: onOpenHistory },
    { icon: <Settings />, label: 'Settings', shortcut: 'Ctrl+S', onClick: onOpenSettings },
    {
      icon: <KeyboardOutlined />,
      label: 'Keyboard shortcuts',
      shortcut: '?',
      onClick: onShowShortcuts,
    },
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
        minHeight: fullHeight,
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
                aria-keyshortcuts={ariaShortcut(tool.shortcut)}
                aria-current={active ? 'page' : undefined}
                onClick={() => onToolChange(index)}
                sx={{
                  ...item,
                  ...(active && {
                    color: 'primary.main',
                    backgroundColor: (t) => t.tokens.surface.card,
                    boxShadow: (t) => `0 0 0 1px ${t.tokens.line.default}`,
                    // Contrast themes drop the fill and shadow: a border marks the tool instead
                    '@media (forced-colors: active)': { border: '2px solid' },
                    '&:hover': { backgroundColor: (t) => t.tokens.surface.card },
                  }),
                }}
              >
                {ICONS[index]}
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
            <IconButton
              aria-label={action.label}
              aria-keyshortcuts={action.shortcut && ariaShortcut(action.shortcut)}
              onClick={action.onClick}
              sx={item}
            >
              {action.icon}
            </IconButton>
          </Tooltip>
        ))}
      </Box>
    </Box>
  );
};
