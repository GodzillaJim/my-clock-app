import { useEffect, useState } from 'react';
import type { UpdateState, UpdateStatus } from '../../../electron/ipc/contract';
import { createLogger } from '@/services/logger';

const log = createLogger('updates');

/** Where updating stands, kept current; null until known (or outside the desktop app). */
export function useUpdateStatus(): UpdateStatus | null {
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  useEffect(() => {
    const updates = window.electronAPI?.updates;
    if (!updates) return;
    let live = true;
    updates
      .getStatus()
      .then((s) => live && setStatus(s))
      .catch((error: unknown) => log.warn('Failed to read the update status:', error));
    const unsubscribe = updates.onStatus(setStatus);
    return () => {
      live = false;
      unsubscribe();
    };
  }, []);
  return status;
}

/** One sentence on where updating stands, for Settings. */
export function updateStatusLine(state: UpdateState): string {
  switch (state.status) {
    case 'unsupported':
      return state.reason === 'portable'
        ? 'The portable copy doesn’t update itself. New versions are on GitHub.'
        : 'Updates are checked in the installed app.';
    case 'idle':
      return 'Checked automatically every few hours.';
    case 'checking':
      return 'Checking for updates…';
    case 'up-to-date':
      return 'You have the latest version.';
    case 'downloading':
      return `Downloading ${state.version}: ${state.percent}%`;
    case 'ready':
      return `${state.version} is ready. It installs the next time you quit.`;
    case 'error':
      return `Couldn’t check for updates: ${state.message}`;
  }
}
