import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { ThemeProvider } from '@mui/material';
import { describe, expect, it, vi } from 'vitest';
import { buildAppTheme } from '@/theme/buildAppTheme';
import { DEFAULT_SETTINGS, type AppSettings } from '@/features/timer/types';
import { NotificationSection } from '../NotificationSection';

const mocks = vi.hoisted(() => ({ previewSound: vi.fn(() => Promise.resolve()) }));
vi.mock('@/services/notificationService', () => ({
  notificationService: { previewSound: mocks.previewSound },
}));

function renderSection(
  over: Partial<AppSettings> = {},
  permission: NotificationPermission = 'granted',
) {
  const onChange = vi.fn();
  const onRequestPermission = vi.fn();
  render(
    <ThemeProvider theme={buildAppTheme(DEFAULT_SETTINGS, false)}>
      <NotificationSection
        settings={{ ...DEFAULT_SETTINGS, ...over }}
        onChange={onChange}
        permission={permission}
        onRequestPermission={onRequestPermission}
      />
    </ThemeProvider>,
  );
  return { onChange, onRequestPermission };
}

describe('NotificationSection', () => {
  it('turns each kind of notice on and off', () => {
    const { onChange } = renderSection();
    fireEvent.click(screen.getByRole('switch', { name: 'Windows notification' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Message in the app' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Play a sound' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Tick in the last 10 seconds' }));
    expect(onChange.mock.calls).toEqual([
      ['enableSystemNotifications', false],
      ['enableVisualNotifications', false],
      ['enableAudioNotifications', false],
      ['enableTickSound', true],
    ]);
  });

  it('plays a sound as it is chosen', () => {
    const { onChange } = renderSection();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Focus block finished' }));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Chime' }));
    expect(onChange).toHaveBeenCalledWith('sessionCompleteSound', 'chime');
    expect(mocks.previewSound).toHaveBeenCalledWith('chime');

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Break finished' }));
    fireEvent.click(
      within(screen.getByRole('listbox')).getByRole('option', { name: 'Soft Chime' }),
    );
    expect(onChange).toHaveBeenCalledWith('breakCompleteSound', 'soft');
  });

  it('changes the volume', () => {
    const { onChange } = renderSection();
    fireEvent.change(screen.getByRole('slider', { name: 'Volume' }), { target: { value: 40 } });
    expect(onChange).toHaveBeenCalledWith('notificationVolume', 40);
  });

  it('disables the sound settings while sounds are off', () => {
    renderSection({ enableAudioNotifications: false });
    expect(screen.getByRole('slider', { name: 'Volume' })).toBeDisabled();
    expect(screen.getByRole('switch', { name: 'Tick in the last 10 seconds' })).toBeDisabled();
  });

  it('asks for Windows permission, or says where to turn it on', () => {
    const { onRequestPermission } = renderSection({}, 'default');
    expect(screen.getByRole('switch', { name: 'Windows notification' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Allow' }));
    expect(onRequestPermission).toHaveBeenCalled();
  });

  it('explains a refusal without offering to ask again', () => {
    renderSection({}, 'denied');
    expect(screen.getByText(/turned off for this app/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Allow' })).not.toBeInTheDocument();
  });
});
