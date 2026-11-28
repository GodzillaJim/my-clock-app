import React from 'react';
import { Box, MenuItem, Select, ToggleButton, ToggleButtonGroup } from '@mui/material';
import type { AppSettings } from '@/features/timer/types';
import type { SettingsSectionProps } from './types';
import { SettingGroup, SettingRow } from '../SettingRow';

const THEMES: { value: AppSettings['theme']; label: string }[] = [
  { value: 'system', label: 'Match Windows' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const LAYOUTS: { value: AppSettings['layout']; label: string }[] = [
  { value: 'zen', label: 'Zen: just the timer' },
  { value: 'dashboard', label: 'Dashboard: timer, tools and today' },
  { value: 'commandCenter', label: 'Command Center: timer, plan and today' },
];

/** Theme and layout. */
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
            inputProps={{ 'aria-labelledby': labelId }}
          >
            {LAYOUTS.map(({ value, label }) => (
              <MenuItem key={value} value={value}>
                {label}
              </MenuItem>
            ))}
          </Select>
        )}
      </SettingRow>
    </SettingGroup>
  </Box>
);
