import React, { lazy, Suspense } from 'react';
import type { AppSettings, SessionPlan } from '@/features/timer/types';
import { useFocusTimerContext } from '@/features/timer/FocusTimerContext';

// Out of the startup bundle: it is only needed once a session starts
const ClimbScene = lazy(() => import('./ClimbScene').then((m) => ({ default: m.ClimbScene })));

/**
 * The plan to draw as a climb, if any: a session that is running, paused or
 * just ended. A break on its own has nothing to climb.
 */
export function useClimbPlan(settings: AppSettings): SessionPlan | null {
  const timer = useFocusTimerContext();
  return settings.showClimb && !timer.isBreakOnly ? timer.plan : null;
}

interface SessionClimbProps {
  settings: AppSettings;
  /** Another tool is in view. */
  hidden?: boolean;
}

/**
 * The current session's climb, filling the area around the focus timer in
 * every layout. That area needs `position: relative` and `isolation: isolate`,
 * so the scene sits behind its content but above the page.
 */
export const SessionClimb: React.FC<SessionClimbProps> = ({ settings, hidden }) => {
  const timer = useFocusTimerContext();
  const plan = useClimbPlan(settings);
  if (!plan) return null;
  return (
    <Suspense fallback={null}>
      <ClimbScene
        plan={plan}
        segmentIndex={timer.segmentIndex}
        progress={timer.progress}
        isRunning={timer.isRunning}
        isComplete={timer.isComplete}
        isStopped={timer.isStopped}
        hidden={hidden}
      />
    </Suspense>
  );
};
