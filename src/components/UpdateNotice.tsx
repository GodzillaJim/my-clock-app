import React, { useState } from 'react';
import { Box, Button, Typography } from '@mui/material';
import type { UpdateStatus } from '../../electron/ipc/contract';
import { motion, radius } from '@/theme/tokens';
import { createLogger } from '@/services/logger';

const log = createLogger('UpdateNotice');

interface UpdateNoticeProps {
  status: UpdateStatus | null;
  /** A session is running or paused: say nothing until it's over. */
  inSession: boolean;
}

/**
 * A downloaded update, offered once per launch and only between sessions. It
 * installs on quit anyway, so "Later" loses nothing.
 */
export const UpdateNotice: React.FC<UpdateNoticeProps> = ({ status, inSession }) => {
  const [dismissed, setDismissed] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const state = status?.state;
  if (state?.status !== 'ready' || dismissed || inSession) return null;

  const restart = async () => {
    setRestarting(true);
    try {
      // The app quits from here; false means it declined (a session started meanwhile)
      if (!(await window.electronAPI?.updates.install())) setRestarting(false);
    } catch (error) {
      log.error('Failed to restart into the update:', error);
      setRestarting(false);
    }
  };

  return (
    <Box
      component="section"
      aria-labelledby="update-heading"
      sx={{
        position: 'fixed',
        zIndex: (t) => t.zIndex.appBar,
        left: 16,
        bottom: 16,
        maxWidth: 360,
        px: 2.5,
        py: 2,
        borderRadius: `${radius.lg}px`,
        border: (t) => `1px solid ${t.tokens.line.default}`,
        backgroundColor: (t) => t.tokens.surface.raised,
        boxShadow: (t) => t.tokens.shadow.card,
        animation: motion.enter,
      }}
    >
      <Typography id="update-heading" variant="subtitle2" component="h2" sx={{ fontWeight: 600 }}>
        Focus Sessions {state.version} is ready
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.25 }}>
        It installs the next time you quit.
      </Typography>
      <Box sx={{ display: 'flex', gap: 1, mt: 1.5 }}>
        <Button variant="contained" size="small" onClick={restart} disabled={restarting}>
          {restarting ? 'Restarting…' : 'Restart now'}
        </Button>
        <Button size="small" onClick={() => setDismissed(true)} sx={{ color: 'text.secondary' }}>
          Later
        </Button>
      </Box>
    </Box>
  );
};
