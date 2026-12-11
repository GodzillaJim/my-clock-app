import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@mui/material';
import { buildAppTheme } from '@/theme/buildAppTheme';
import { DEFAULT_SETTINGS } from '@/features/timer/types';
import { TimerSection } from '@/components/settings/sections/TimerSection';
import { AppearanceSection } from '@/components/settings/sections/AppearanceSection';
import type { SettingsSectionProps } from '@/components/settings/sections/types';

const renderSection = (Section: React.FC<SettingsSectionProps>) => {
  const onChange = vi.fn();
  render(
    <ThemeProvider theme={buildAppTheme({ theme: 'light' }, false)}>
      <Section settings={DEFAULT_SETTINGS} onChange={onChange} />
    </ThemeProvider>,
  );
  return onChange;
};

describe('settings sections', () => {
  it('turns on Pause between blocks', () => {
    const onChange = renderSection(TimerSection);
    const toggle = screen.getByRole('switch', { name: 'Pause between blocks' });
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    expect(onChange).toHaveBeenCalledWith('pauseBetweenBlocks', true);
  });

  it('turns the climb off', () => {
    const onChange = renderSection(AppearanceSection);
    const toggle = screen.getByRole('switch', { name: 'Show the session as a climb' });
    expect(toggle).toBeChecked();
    fireEvent.click(toggle);
    expect(onChange).toHaveBeenCalledWith('showClimb', false);
  });

  it('chooses what closing the window does', () => {
    const onChange = renderSection(AppearanceSection);
    const group = screen.getByRole('group', { name: 'Closing the window' });
    expect(group).toHaveAccessibleDescription(
      'Quitting ends a running session; you can resume it next time.',
    );
    expect(screen.getByRole('button', { name: 'Keep running in the tray' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Quit' }));
    expect(onChange).toHaveBeenCalledWith('closeAction', 'quit');
  });
});
