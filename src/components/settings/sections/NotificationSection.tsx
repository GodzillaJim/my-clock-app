import React from 'react';
import { Alert, Box, Button, MenuItem, Select, Slider, Switch } from '@mui/material';
import { notificationService } from '@/services/notificationService';
import { SOUND_OPTIONS, SOUND_SETS, type SoundSet } from '@/services/sounds';
import type { SettingsSectionProps } from './types';
import { SettingGroup, SettingRow } from '../SettingRow';

interface NotificationSectionProps extends SettingsSectionProps {
  permission: NotificationPermission;
  onRequestPermission: () => void;
}

/** Notifications when a session or break ends, and their sounds. */
export const NotificationSection: React.FC<NotificationSectionProps> = ({
  settings,
  onChange,
  permission,
  onRequestPermission,
}) => {
  const soundsOff = !settings.enableAudioNotifications;
  const toggle =
    (
      key:
        | 'enableSystemNotifications'
        | 'enableVisualNotifications'
        | 'enableAudioNotifications'
        | 'enableTickSound',
      disabled = false,
    ) =>
    ({ labelId, descriptionId }: { labelId: string; descriptionId?: string }) => (
      <Switch
        checked={settings[key]}
        disabled={disabled}
        onChange={(e) => onChange(key, e.target.checked)}
        slotProps={{ input: { 'aria-labelledby': labelId, 'aria-describedby': descriptionId } }}
      />
    );

  return (
    <Box>
      {permission !== 'granted' && (
        <Alert
          severity="info"
          sx={{ mb: 3 }}
          action={
            permission !== 'denied' && (
              <Button color="inherit" size="small" onClick={onRequestPermission}>
                Allow
              </Button>
            )
          }
        >
          {permission === 'denied'
            ? 'Windows notifications are turned off for this app. You can turn them on in Windows Settings, under Notifications.'
            : 'Allow Windows notifications to hear from the app when it is in the tray.'}
        </Alert>
      )}

      <SettingGroup title="When a session or break ends">
        <SettingRow
          label="Windows notification"
          description="Shown even when the app is in the tray."
          disabled={permission !== 'granted'}
        >
          {toggle('enableSystemNotifications', permission !== 'granted')}
        </SettingRow>
        <SettingRow
          label="Message in the app"
          description="A short note in the corner of the window."
        >
          {toggle('enableVisualNotifications')}
        </SettingRow>
        <SettingRow label="Play a sound">{toggle('enableAudioNotifications')}</SettingRow>
      </SettingGroup>

      <SettingGroup title="Sounds">
        <SettingRow label="Volume" disabled={soundsOff}>
          {({ labelId }) => (
            <Slider
              value={settings.notificationVolume}
              onChange={(_, value) => onChange('notificationVolume', value as number)}
              min={0}
              max={100}
              step={5}
              valueLabelDisplay="auto"
              valueLabelFormat={(value) => `${value}%`}
              disabled={soundsOff}
              sx={{ width: 200 }}
              slotProps={{ input: { 'aria-labelledby': labelId } }}
            />
          )}
        </SettingRow>
        <SettingRow
          label="Sound set"
          description={
            settings.soundSet === 'bowl'
              ? 'One soft bowl. Notes fall when a block ends and rise when focus starts again.'
              : 'The original sounds, with a choice for two moments.'
          }
          disabled={soundsOff}
        >
          {({ labelId, descriptionId }) => (
            <Select
              value={settings.soundSet}
              onChange={(e) => {
                const soundSet = e.target.value as SoundSet;
                onChange('soundSet', soundSet);
                void notificationService.previewCue('focus-end', soundSet);
              }}
              size="small"
              disabled={soundsOff}
              sx={{ minWidth: 180 }}
              labelId={labelId}
              inputProps={{ 'aria-describedby': descriptionId }}
            >
              {SOUND_SETS.map((o) => (
                <MenuItem key={o.value} value={o.value}>
                  {o.label}
                </MenuItem>
              ))}
            </Select>
          )}
        </SettingRow>
        {settings.soundSet === 'classic' && (
          <>
            <SettingRow label="Session done" disabled={soundsOff}>
              {({ labelId }) => (
                <Select
                  value={settings.sessionCompleteSound}
                  onChange={(e) => {
                    onChange('sessionCompleteSound', e.target.value);
                    void notificationService.previewSound(e.target.value);
                  }}
                  size="small"
                  disabled={soundsOff}
                  sx={{ minWidth: 180 }}
                  labelId={labelId}
                >
                  {SOUND_OPTIONS.sessionComplete.map((o) => (
                    <MenuItem key={o.value} value={o.value}>
                      {o.label}
                    </MenuItem>
                  ))}
                </Select>
              )}
            </SettingRow>
            <SettingRow label="Break begins" disabled={soundsOff}>
              {({ labelId }) => (
                <Select
                  value={settings.breakCompleteSound}
                  onChange={(e) => {
                    onChange('breakCompleteSound', e.target.value);
                    void notificationService.previewSound(e.target.value);
                  }}
                  size="small"
                  disabled={soundsOff}
                  sx={{ minWidth: 180 }}
                  labelId={labelId}
                >
                  {SOUND_OPTIONS.breakComplete.map((o) => (
                    <MenuItem key={o.value} value={o.value}>
                      {o.label}
                    </MenuItem>
                  ))}
                </Select>
              )}
            </SettingRow>
          </>
        )}
        <SettingRow
          label="Tick in the last 10 seconds"
          description="A quiet countdown before each block ends."
          disabled={soundsOff}
        >
          {toggle('enableTickSound', soundsOff)}
        </SettingRow>
      </SettingGroup>
    </Box>
  );
};
