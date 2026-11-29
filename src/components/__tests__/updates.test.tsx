import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from '@mui/material';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UpdateState, UpdateStatus } from '../../../electron/ipc/contract';
import { buildAppTheme } from '@/theme/buildAppTheme';
import { DEFAULT_SETTINGS } from '@/features/timer/types';
import { updateStatusLine } from '@/features/updates/useUpdateStatus';
import { UpdateNotice } from '../UpdateNotice';
import { UpdatesGroup } from '../settings/sections/UpdatesGroup';

const mocks = vi.hoisted(() => ({ hasSession: false }));
vi.mock('@/features/timer/FocusTimerContext', () => ({
  useFocusTimerContext: () => ({ hasSession: mocks.hasSession }),
}));

const theme = buildAppTheme(DEFAULT_SETTINGS, false);
const withTheme = (ui: React.ReactElement) =>
  render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);
const ready: UpdateStatus = {
  currentVersion: '0.1.0',
  state: { status: 'ready', version: '0.2.0' },
};

let pushStatus: (status: UpdateStatus) => void = () => {};
const api = {
  getStatus: vi.fn<() => Promise<UpdateStatus>>(),
  check: vi.fn(() => Promise.resolve()),
  install: vi.fn(() => Promise.resolve(true)),
  onStatus: vi.fn((callback: (status: UpdateStatus) => void) => {
    pushStatus = callback;
    return () => {};
  }),
};

beforeEach(() => {
  mocks.hasSession = false;
  vi.clearAllMocks();
  window.electronAPI = { updates: api } as unknown as NonNullable<Window['electronAPI']>;
});
afterEach(() => {
  delete window.electronAPI;
});

describe('updateStatusLine', () => {
  it.each<[UpdateState, string]>([
    [
      { status: 'unsupported', reason: 'portable' },
      'The portable copy doesn’t update itself. New versions are on GitHub.',
    ],
    [{ status: 'unsupported', reason: 'development' }, 'Updates are checked in the installed app.'],
    [{ status: 'up-to-date', checkedAt: 0 }, 'You have the latest version.'],
    [{ status: 'downloading', version: '0.2.0', percent: 40 }, 'Downloading 0.2.0: 40%'],
    [{ status: 'ready', version: '0.2.0' }, '0.2.0 is ready. It installs the next time you quit.'],
    [{ status: 'error', message: 'offline' }, 'Couldn’t check for updates: offline'],
  ])('%j', (state, line) => {
    expect(updateStatusLine(state)).toBe(line);
  });
});

describe('UpdateNotice', () => {
  it('offers a downloaded update between sessions', async () => {
    withTheme(<UpdateNotice status={ready} inSession={false} />);
    expect(
      screen.getByRole('heading', { name: 'Focus Sessions 0.2.0 is ready' }),
    ).toBeInTheDocument();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Restart now' })));
    expect(api.install).toHaveBeenCalled();
  });

  it('says nothing during a session, or before an update is ready', () => {
    const { rerender } = withTheme(<UpdateNotice status={ready} inSession />);
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    rerender(
      <ThemeProvider theme={theme}>
        <UpdateNotice status={{ ...ready, state: { status: 'idle' } }} inSession={false} />
      </ThemeProvider>,
    );
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });

  it('goes away with Later', () => {
    withTheme(<UpdateNotice status={ready} inSession={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Later' }));
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });

  it('stays if the app declines to restart', async () => {
    api.install.mockResolvedValueOnce(false);
    withTheme(<UpdateNotice status={ready} inSession={false} />);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Restart now' })));
    expect(screen.getByRole('button', { name: 'Restart now' })).toBeEnabled();
  });
});

describe('UpdatesGroup', () => {
  const renderGroup = async (status: UpdateStatus) => {
    api.getStatus.mockResolvedValue(status);
    withTheme(<UpdatesGroup />);
    await screen.findByText(`Version ${status.currentVersion}`);
  };

  it('checks on request and follows the status', async () => {
    await renderGroup({ currentVersion: '0.1.0', state: { status: 'idle' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
    expect(api.check).toHaveBeenCalled();

    act(() =>
      pushStatus({
        currentVersion: '0.1.0',
        state: { status: 'downloading', version: '0.2.0', percent: 5 },
      }),
    );
    expect(screen.getByRole('status')).toHaveTextContent('Downloading 0.2.0: 5%');
    expect(screen.getByRole('button', { name: 'Check for updates' })).toBeDisabled();
  });

  it('restarts into a ready update between sessions', async () => {
    await renderGroup(ready);
    fireEvent.click(screen.getByRole('button', { name: 'Restart now' }));
    expect(api.install).toHaveBeenCalled();
  });

  it('restarts into a ready update, but not during a session', async () => {
    mocks.hasSession = true;
    await renderGroup(ready);
    expect(screen.getByRole('button', { name: 'Restart now' })).toBeDisabled();
    expect(screen.getByText('After this session')).toBeInTheDocument();
  });

  it('points the portable copy at GitHub Releases', async () => {
    await renderGroup({
      currentVersion: '0.1.0',
      state: { status: 'unsupported', reason: 'portable' },
    });
    expect(screen.getByRole('link', { name: 'Open GitHub Releases' })).toHaveAttribute(
      'href',
      'https://github.com/GodzillaJim/my-clock-app/releases',
    );
    expect(screen.queryByRole('button', { name: 'Check for updates' })).not.toBeInTheDocument();
  });
});
