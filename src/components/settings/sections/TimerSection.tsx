import React, { useState } from 'react';
import {
  Box,
  Chip,
  IconButton,
  InputAdornment,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
} from '@mui/material';
import { Add } from '@mui/icons-material';
import type { SettingsSectionProps } from './types';
import { SettingGroup, SettingRow } from '../SettingRow';

interface MinutesFieldProps {
  value: number;
  min: number;
  max: number;
  onChange: (minutes: number) => void;
  labelId: string;
  descriptionId?: string;
}

/** A whole number of minutes, kept within [min, max]. */
const MinutesField: React.FC<MinutesFieldProps> = ({
  value,
  min,
  max,
  onChange,
  labelId,
  descriptionId,
}) => (
  <TextField
    size="small"
    type="number"
    value={value}
    onChange={(e) => {
      const n = parseInt(e.target.value, 10);
      if (Number.isFinite(n)) onChange(Math.max(min, Math.min(max, n)));
    }}
    sx={{ width: 112 }}
    slotProps={{
      htmlInput: {
        min,
        max,
        'aria-labelledby': labelId,
        'aria-describedby': descriptionId,
      },
      input: { endAdornment: <InputAdornment position="end">min</InputAdornment> },
    }}
  />
);

/** Session lengths, the timer's presets, and how times are shown. */
export const TimerSection: React.FC<SettingsSectionProps> = ({ settings, onChange }) => {
  const [draftPreset, setDraftPreset] = useState('');
  const presets = settings.quickPresets;
  const candidate = parseInt(draftPreset, 10);
  const canAdd =
    Number.isFinite(candidate) &&
    candidate >= 1 &&
    candidate <= 240 &&
    !presets.includes(candidate);

  const addPreset = () => {
    if (!canAdd) return;
    onChange(
      'quickPresets',
      [...presets, candidate].sort((a, b) => a - b),
    );
    setDraftPreset('');
  };

  return (
    <Box>
      <SettingGroup title="Sessions">
        <SettingRow
          label="Focus block"
          description="Longer sessions are split into blocks of this length, with a break between each."
        >
          {(ids) => (
            <MinutesField
              {...ids}
              value={settings.focusDuration}
              min={1}
              max={240}
              onChange={(m) => onChange('focusDuration', m)}
            />
          )}
        </SettingRow>
        <SettingRow label="Break" description="The rest between focus blocks.">
          {(ids) => (
            <MinutesField
              {...ids}
              value={settings.shortBreakDuration}
              min={1}
              max={30}
              onChange={(m) => onChange('shortBreakDuration', m)}
            />
          )}
        </SettingRow>
        <SettingRow
          label="Pause between blocks"
          description="When a block or break ends, wait for you to start the next one."
        >
          {({ labelId, descriptionId }) => (
            <Switch
              checked={settings.pauseBetweenBlocks}
              onChange={(e) => onChange('pauseBetweenBlocks', e.target.checked)}
              slotProps={{
                input: { 'aria-labelledby': labelId, 'aria-describedby': descriptionId },
              }}
            />
          )}
        </SettingRow>
        <SettingRow
          label="Session lengths"
          description="The choices under the timer. Remove one, or add a length in minutes."
        >
          {({ labelId }) => (
            <Box
              role="group"
              aria-labelledby={labelId}
              sx={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'flex-end',
                alignItems: 'center',
                gap: 0.75,
                maxWidth: 360,
              }}
            >
              {presets.map((preset) => (
                <Chip
                  key={preset}
                  label={`${preset} min`}
                  size="small"
                  variant="outlined"
                  onDelete={
                    presets.length > 1
                      ? () =>
                          onChange(
                            'quickPresets',
                            presets.filter((p) => p !== preset),
                          )
                      : undefined
                  }
                />
              ))}
              <TextField
                size="small"
                type="number"
                placeholder="Add"
                value={draftPreset}
                onChange={(e) => setDraftPreset(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') addPreset();
                }}
                sx={{ width: 120 }}
                slotProps={{
                  htmlInput: { min: 1, max: 240, 'aria-label': 'New session length in minutes' },
                  input: {
                    endAdornment: (
                      <InputAdornment position="end">
                        <Tooltip title="Add">
                          <span>
                            <IconButton
                              size="small"
                              edge="end"
                              aria-label="Add session length"
                              disabled={!canAdd}
                              onClick={addPreset}
                            >
                              <Add fontSize="small" />
                            </IconButton>
                          </span>
                        </Tooltip>
                      </InputAdornment>
                    ),
                  },
                }}
              />
            </Box>
          )}
        </SettingRow>
      </SettingGroup>

      <SettingGroup title="Times">
        <SettingRow label="Clock">
          {({ labelId }) => (
            <ToggleButtonGroup
              exclusive
              size="small"
              aria-labelledby={labelId}
              value={settings.timeFormat}
              onChange={(_, value: '12h' | '24h' | null) => value && onChange('timeFormat', value)}
            >
              <ToggleButton value="12h" sx={{ px: 1.5 }}>
                2:30 PM
              </ToggleButton>
              <ToggleButton value="24h" sx={{ px: 1.5 }}>
                14:30
              </ToggleButton>
            </ToggleButtonGroup>
          )}
        </SettingRow>
        <SettingRow label="Show when a session ends" description="The time under the timer.">
          {({ labelId, descriptionId }) => (
            <Switch
              checked={settings.showSessionEndTime}
              onChange={(e) => onChange('showSessionEndTime', e.target.checked)}
              slotProps={{
                input: { 'aria-labelledby': labelId, 'aria-describedby': descriptionId },
              }}
            />
          )}
        </SettingRow>
      </SettingGroup>
    </Box>
  );
};
