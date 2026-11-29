import React from 'react';
import { Box, Button, Typography } from '@mui/material';
import { useFocusTimerContext } from '@/features/timer/FocusTimerContext';
import { updateStatusLine, useUpdateStatus } from '@/features/updates/useUpdateStatus';
import { createLogger } from '@/services/logger';
import { SettingGroup } from '../SettingRow';

const log = createLogger('UpdatesGroup');

const RELEASES_URL = 'https://github.com/GodzillaJim/my-clock-app/releases';

/** The version, where updating stands, and a way to check now or restart into an update. */
export const UpdatesGroup: React.FC = () => {
  const status = useUpdateStatus();
  const { hasSession } = useFocusTimerContext();
  if (!status) return null;
  const { state, currentVersion } = status;

  const busy = state.status === 'checking' || state.status === 'downloading';
  const check = () =>
    window.electronAPI?.updates
      .check()
      .catch((error: unknown) => log.error('Update check failed:', error));
  const install = () =>
    window.electronAPI?.updates
      .install()
      .catch((error: unknown) => log.error('Failed to restart into the update:', error));

  return (
    <SettingGroup title="Updates">
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        Version {currentVersion}
      </Typography>
      <Typography variant="body2" role="status" sx={{ mt: 0.5, mb: 2 }}>
        {updateStatusLine(state)}
      </Typography>
      <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
        {state.status === 'ready' ? (
          <>
            <Button variant="outlined" onClick={install} disabled={hasSession}>
              Restart now
            </Button>
            {hasSession && (
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                After this session
              </Typography>
            )}
          </>
        ) : state.status === 'unsupported' ? (
          state.reason === 'portable' && (
            // Opens in the browser (the window handler sends https links there)
            <Button variant="outlined" href={RELEASES_URL} target="_blank" rel="noreferrer">
              Open GitHub Releases
            </Button>
          )
        ) : (
          <Button variant="outlined" onClick={check} disabled={busy}>
            Check for updates
          </Button>
        )}
      </Box>
    </SettingGroup>
  );
};
