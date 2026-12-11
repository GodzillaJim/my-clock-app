import React from 'react';
import { render } from '@testing-library/react';
import { ThemeProvider } from '@mui/material';
import { describe, expect, it } from 'vitest';
import { CircularTimerRing } from '@/components/timer/CircularTimerRing';
import { buildAppTheme } from '@/theme/buildAppTheme';

const ring = (progress: number) => (
  <ThemeProvider theme={buildAppTheme({ theme: 'light' }, false)}>
    <CircularTimerRing progress={progress} />
  </ThemeProvider>
);

describe('CircularTimerRing', () => {
  it('glides over steps that show, and never animates the ones that do not', () => {
    const { container, rerender } = render(ring(10));
    const transition = () =>
      container.querySelector<SVGCircleElement>('circle[stroke-dasharray]')!.style.transition;
    expect(transition()).not.toContain('stroke-dashoffset');
    rerender(ring(10.017)); // a quarter second of 25 minutes
    expect(transition()).not.toContain('stroke-dashoffset');
    rerender(ring(10.43)); // a quarter second of one minute
    expect(transition()).toContain('stroke-dashoffset');
  });
});
