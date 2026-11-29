import React from 'react';
import { act, render, renderHook, screen } from '@testing-library/react';
import { ThemeProvider } from '@mui/material';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildAppTheme } from '@/theme/buildAppTheme';
import { colorScheme } from '@/theme/tokens';
import { DEFAULT_SETTINGS } from '@/features/timer/types';
import { TitleBar, rgbToHex, useWindowControlsOverlay } from '../TitleBar';

afterEach(() => {
  delete window.electronAPI;
});

describe('rgbToHex', () => {
  it('turns computed colours into #RRGGBB', () => {
    expect(rgbToHex('rgb(250, 246, 241)')).toBe('#FAF6F1');
    expect(rgbToHex('rgba(0, 0, 0, 0.5)')).toBe('#000000');
    expect(rgbToHex('canvas')).toBeNull();
  });
});

describe('TitleBar', () => {
  it('names the app and gives the window buttons its colours and the theme', () => {
    const setWindowChrome = vi.fn(() => Promise.resolve());
    window.electronAPI = { setWindowChrome } as unknown as NonNullable<Window['electronAPI']>;
    render(
      <ThemeProvider theme={buildAppTheme({ theme: 'dark' }, true)}>
        <TitleBar theme="dark" />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('title-bar')).toHaveTextContent('Focus Sessions');
    expect(screen.getByTestId('title-bar')).toHaveAttribute('aria-hidden', 'true');
    expect(setWindowChrome).toHaveBeenCalledWith({
      theme: 'dark',
      color: colorScheme(true).surface.page.toUpperCase(),
      symbolColor: colorScheme(true).text.primary.toUpperCase(),
    });
  });

  it('draws without the desktop bridge', () => {
    render(
      <ThemeProvider theme={buildAppTheme(DEFAULT_SETTINGS, false)}>
        <TitleBar theme="system" />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('title-bar')).toBeInTheDocument();
  });
});

describe('useWindowControlsOverlay', () => {
  it('is off in a browser, and follows the overlay in the desktop app', () => {
    expect(renderHook(() => useWindowControlsOverlay()).result.current).toBe(false);

    const wco = Object.assign(new EventTarget(), { visible: true });
    Object.defineProperty(navigator, 'windowControlsOverlay', { value: wco, configurable: true });
    try {
      const { result } = renderHook(() => useWindowControlsOverlay());
      expect(result.current).toBe(true);
      // Full screen hides Windows' buttons, and the strip with them
      wco.visible = false;
      act(() => {
        wco.dispatchEvent(new Event('geometrychange'));
      });
      expect(result.current).toBe(false);
    } finally {
      delete (navigator as Navigator & { windowControlsOverlay?: unknown }).windowControlsOverlay;
    }
  });
});
