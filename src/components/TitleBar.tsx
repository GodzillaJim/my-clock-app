import React, { useEffect, useRef, useState } from 'react';
import { Box, useTheme } from '@mui/material';
import type { AppSettings } from '@/features/timer/types';
import { titleBarHeight } from '@/theme/tokens';
import { createLogger } from '@/services/logger';

const log = createLogger('TitleBar');

interface WindowControlsOverlay extends EventTarget {
  visible: boolean;
}

const overlay = () =>
  (navigator as Navigator & { windowControlsOverlay?: WindowControlsOverlay })
    .windowControlsOverlay;

/** Windows draws its window buttons over the app (Electron's `titleBarOverlay`). */
export function useWindowControlsOverlay(): boolean {
  const [visible, setVisible] = useState(() => !!overlay()?.visible);
  useEffect(() => {
    const wco = overlay();
    if (!wco) return;
    const update = () => setVisible(wco.visible);
    wco.addEventListener('geometrychange', update);
    return () => wco.removeEventListener('geometrychange', update);
  }, []);
  return visible;
}

/** `rgb(250, 246, 241)` (as computed styles give it) → `#FAF6F1`; null if it isn't one. */
export function rgbToHex(rgb: string): string | null {
  const match = rgb.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
  if (!match) return null;
  const hex = match
    .slice(1, 4)
    .map((n) => Math.min(255, Number(n)).toString(16).padStart(2, '0'))
    .join('');
  return `#${hex.toUpperCase()}`;
}

/**
 * The top of the window: the app's own background with its name, which you
 * drag the window by. Windows' minimise, maximise and close sit over its
 * right end, and this tells the main process their colours: the strip's
 * computed ones, so a Windows contrast theme's system colours reach them too.
 */
export const TitleBar: React.FC<{ theme: AppSettings['theme'] }> = ({ theme: themeSetting }) => {
  const ref = useRef<HTMLDivElement>(null);
  const theme = useTheme();

  useEffect(() => {
    const strip = ref.current;
    const api = window.electronAPI;
    if (!strip || !api?.setWindowChrome) return;
    const style = getComputedStyle(strip);
    const color = rgbToHex(style.backgroundColor);
    const symbolColor = rgbToHex(style.color);
    if (!color || !symbolColor) return;
    api
      .setWindowChrome({ theme: themeSetting, color, symbolColor })
      .catch((error: unknown) => log.warn('Failed to colour the window buttons:', error));
  }, [theme, themeSetting]);

  return (
    <Box
      ref={ref}
      // Windows already names the window; the strip only repeats it
      aria-hidden="true"
      data-testid="title-bar"
      sx={{
        position: 'fixed',
        zIndex: (t) => t.zIndex.appBar - 1,
        top: 0,
        // The part of the top edge Windows leaves to the app (left of its buttons)
        left: 'env(titlebar-area-x, 0)',
        width: 'env(titlebar-area-width, 100%)',
        height: `env(titlebar-area-height, ${titleBarHeight}px)`,
        display: 'flex',
        alignItems: 'center',
        px: 2,
        backgroundColor: 'background.default',
        color: 'text.primary',
        WebkitAppRegion: 'drag',
        userSelect: 'none',
      }}
    >
      {/* Windows' own caption size: 12 px, regular to medium */}
      <Box component="span" sx={{ fontSize: '0.75rem', fontWeight: 500, color: 'text.secondary' }}>
        Focus Sessions
      </Box>
    </Box>
  );
};
