import React from 'react';
import { Tab, Tabs, Tooltip } from '@mui/material';
import { TOOLS, ZEN_TOOL_COUNT, ariaShortcut } from '@/features/timer/tools';

export const toolTabId = (tool: number) => `tool-tab-${tool}`;
export const toolPanelId = (tool: number) => `tool-panel-${tool}`;

interface ToolSwitcherProps {
  value: number;
  onChange: (tool: number) => void;
}

/**
 * Zen's quiet switch between Focus, Timer and Stopwatch. Each tab names its
 * shortcut in a tooltip and to assistive technology; the arrow keys move along.
 */
export const ToolSwitcher: React.FC<ToolSwitcherProps> = ({ value, onChange }) => (
  <Tabs
    value={value}
    onChange={(_, tool: number) => onChange(tool)}
    aria-label="Tools"
    sx={{
      minHeight: 36,
      '& .MuiTabs-indicator': { height: 2, borderRadius: 1 },
    }}
  >
    {TOOLS.slice(0, ZEN_TOOL_COUNT).map((tool, index) => (
      // Tabs gives each child its index as value and passes its props on; Tooltip hands them to the Tab
      <Tooltip key={tool.label} title={tool.shortcut} describeChild>
        <Tab
          id={toolTabId(index)}
          aria-controls={toolPanelId(index)}
          aria-keyshortcuts={ariaShortcut(tool.shortcut)}
          label={tool.label}
          sx={{
            minHeight: 36,
            minWidth: 0,
            px: 1.5,
            py: 0.5,
            fontSize: '0.8125rem',
            color: 'text.secondary',
          }}
        />
      </Tooltip>
    ))}
  </Tabs>
);
