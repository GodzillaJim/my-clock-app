import React from 'react';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from '@mui/material';
import { describe, expect, it } from 'vitest';
import { ClimbScene } from '@/components/timer/ClimbScene';
import { createPlan, splitIntoSegments } from '@/features/timer/engine/plan';
import { buildAppTheme } from '@/theme/buildAppTheme';

const settings = { focusDuration: 25, shortBreakDuration: 5 };
let ids = 0;
const plan = createPlan(splitIntoSegments(60, settings), settings, 0, () => `id-${ids++}`);

const scene = (props: Partial<React.ComponentProps<typeof ClimbScene>> = {}, dark = false) => (
  <ThemeProvider theme={buildAppTheme({ theme: dark ? 'dark' : 'light' }, dark)}>
    <ClimbScene
      plan={plan}
      segmentIndex={0}
      progress={0}
      isRunning
      isComplete={false}
      isStopped={false}
      {...props}
    />
  </ThemeProvider>
);

describe('ClimbScene', () => {
  it('describes the climb as the session goes on', () => {
    const { rerender } = render(scene({ progress: 50 }));
    expect(
      screen.getByRole('img', { name: 'The climb: 25% of the way up, 0 of 1 camp reached.' }),
    ).toBeVisible();
    rerender(scene({ segmentIndex: 1, progress: 10 }));
    expect(
      screen.getByRole('img', { name: 'The climb: 50% of the way up, 1 of 1 camp reached.' }),
    ).toBeVisible();
  });

  it('plants the flag only when the whole session is done', () => {
    const { rerender } = render(scene({ segmentIndex: 3, progress: 99 }, true));
    expect(screen.queryByTestId('climb-flag')).not.toBeInTheDocument();
    rerender(scene({ segmentIndex: 3, progress: 0, isRunning: false, isComplete: true }, true));
    expect(screen.getByTestId('climb-flag')).toBeInTheDocument();
  });

  it('makes camp and lets the way ahead go when stopped early', () => {
    const { container, rerender } = render(scene({ progress: 60 }));
    expect(container.querySelector('polyline[stroke-dasharray]')).toBeInTheDocument();
    rerender(scene({ progress: 60, isRunning: false, isStopped: true }));
    expect(
      screen.getByRole('img', {
        name: 'The climb: camped 30% of the way up, 0 of 1 camp reached.',
      }),
    ).toBeVisible();
    expect(container.querySelector('polyline[stroke-dasharray]')).not.toBeInTheDocument();
  });

  it('steps aside for the other tools', () => {
    render(scene({ hidden: true }));
    expect(screen.getByTestId('climb-scene')).not.toBeVisible();
  });
});
