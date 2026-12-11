import React from 'react';
import { Box, MenuItem, Select, Switch, ToggleButton, ToggleButtonGroup } from '@mui/material';
import type { AppSettings } from '@/features/timer/types';
import type { SettingsSectionProps } from './types';
import { SettingGroup, SettingRow } from '../SettingRow';
import { LAYOUTS } from '@/features/layouts';

const THEMES: { value: AppSettings['theme']; label: string }[] = [
  { value: 'system', label: 'Match Windows' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/** Theme, layout, and what closing the window does. */
export const AppearanceSection: React.FC<SettingsSectionProps> = ({ settings, onChange }) => (
  <Box>
    <SettingGroup title="Look">
      <SettingRow label="Theme">
        {({ labelId }) => (
          <ToggleButtonGroup
            exclusive
            size="small"
            aria-labelledby={labelId}
            value={settings.theme}
            onChange={(_, value: AppSettings['theme'] | null) => value && onChange('theme', value)}
          >
            {THEMES.map(({ value, label }) => (
              <ToggleButton key={value} value={value} sx={{ px: 1.5 }}>
                {label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        )}
      </SettingRow>
      <SettingRow label="Layout" description="How the timer and your day are arranged.">
        {({ labelId }) => (
          <Select
            value={settings.layout || 'zen'}
            onChange={(e) => onChange('layout', e.target.value as AppSettings['layout'])}
            size="small"
            sx={{ minWidth: 280 }}
            labelId={labelId}
          >
            {LAYOUTS.map(({ value, name, description }) => (
              <MenuItem key={value} value={value}>
                {`${name}: ${description}`}
              </MenuItem>
            ))}
          </Select>
        )}
      </SettingRow>
      <SettingRow
        label="Show the session as a climb"
        description="In Zen, a climber heads up a mountain behind the timer, with a camp at each break."
      >
        {({ labelId, descriptionId }) => (
          <Switch
            checked={settings.showClimb}
            onChange={(e) => onChange('showClimb', e.target.checked)}
            slotProps={{ input: { 'aria-labelledby': labelId, 'aria-describedby': descriptionId } }}
          />
        )}
      </SettingRow>
    </SettingGroup>

    <SettingGroup title="Window">
      <SettingRow
        label="Closing the window"
        description="Quitting ends a running session; you can resume it next time."
      >
        {({ labelId, descriptionId }) => (
          <ToggleButtonGroup
            exclusive
            size="small"
            aria-labelledby={labelId}
            aria-describedby={descriptionId}
            value={settings.closeAction}
            onChange={(_, value: AppSettings['closeAction'] | null) =>
              value && onChange('closeAction', value)
            }
          >
            <ToggleButton value="tray" sx={{ px: 1.5 }}>
              Keep running in the tray
            </ToggleButton>
            <ToggleButton value="quit" sx={{ px: 1.5 }}>
              Quit
            </ToggleButton>
          </ToggleButtonGroup>
        )}
      </SettingRow>
    </SettingGroup>
  </Box>
);
