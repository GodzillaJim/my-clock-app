import React, { useId, useMemo } from 'react';
import { Box, useTheme } from '@mui/material';
import type { SessionPlan } from '@/features/timer/types';
import {
  chartCourse,
  describeClimb,
  isCampReached,
  placeOn,
  type Course,
  type Place,
} from '@/features/climb/course';
import {
  BEYOND,
  FRAME,
  buildMountain,
  locate,
  routeHeight,
  seedOf,
  seededRandom,
  type Mountain,
  type Point,
} from '@/features/climb/mountain';
import { skyAt } from '@/features/climb/sky';
import { motion, type ColorScheme } from '@/theme/tokens';

/**
 * The frame's height. With its width of 1000 it decides how far the mountain
 * scales with the window: low enough that the ridge passes under the timer's
 * controls at every window size (see the geometry tests), and whole even in a
 * narrow window. Scenery runs past the frame on all sides.
 */
const FRAME_HEIGHT = 820;

const n = (v: number) => v.toFixed(1);
const points = (p: readonly Point[]) => p.map(([x, y]) => `${n(x)},${n(-y)}`).join(' ');

interface ClimbSceneProps {
  plan: SessionPlan;
  /** Index of the current segment in the plan, and how far into it (0–100). */
  segmentIndex: number;
  progress: number;
  isRunning: boolean;
  isComplete: boolean;
  /** The session was stopped early: the climber makes camp, and the way ahead goes. */
  isStopped: boolean;
  /** Another tool is in view. The scene stays mounted so it doesn't fade in again. */
  hidden?: boolean;
}

/**
 * The session as a climb, behind the focus timer: focus climbs, breaks are
 * camps, and the light turns from day to sunset (or the moon goes down) on the
 * way to the summit. Nothing in it loops; the climber moves as slowly as the
 * session does, which is the point (PRODUCT.md: stay out of the way).
 */
export const ClimbScene: React.FC<ClimbSceneProps> = ({
  plan,
  segmentIndex,
  progress,
  isRunning,
  isComplete,
  isStopped,
  hidden = false,
}) => {
  // The plan object is replaced every few seconds; the course only changes with these
  const { id, segments } = plan;
  const shape = segments
    .map((s) => `${s.type}:${s.plannedDuration}:${s.status === 'skipped' ? s.actualDuration : ''}`)
    .join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const course = useMemo(() => chartCourse(segments), [id, shape]);
  const mountain = useMemo(() => buildMountain(course, seedOf(id)), [course, id]);

  // The timer updates four times a second; the picture only when something would move
  const steps = 1000;
  const place = placeOn(
    course,
    segments,
    segmentIndex,
    Math.round((progress / 100) * steps) / steps,
    isComplete,
  );

  return (
    <Scene
      course={course}
      mountain={mountain}
      seed={seedOf(id)}
      leg={place.leg}
      along={place.along}
      height={place.height}
      resting={place.resting}
      summit={place.summit}
      still={!isRunning}
      stopped={isStopped}
      hidden={hidden}
    />
  );
};

interface SceneProps extends Place {
  course: Course;
  mountain: Mountain;
  seed: number;
  still: boolean;
  stopped: boolean;
  hidden: boolean;
}

const Scene = React.memo<SceneProps>(
  ({ course, mountain, seed, still, stopped, hidden, leg, along, height, resting, summit }) => {
    const { tokens } = useTheme();
    const { scenery, surface, line, primary } = tokens;
    const place: Place = { leg, along, height, resting, summit };
    const sky = skyAt(scenery, height);
    const { point, slope, behind, ahead } = locate(mountain, place);
    // Smaller tents when there are many camps, so they never overlap
    const tentSize = Math.min(1, (FRAME * 0.7) / (mountain.camps.length + 1) / 24);
    const atCamp = resting && !summit && mountain.camps[leg] != null;

    return (
      <Box
        role="img"
        aria-label={describeClimb(course, place, stopped)}
        data-testid="climb-scene"
        hidden={hidden}
        sx={{
          position: 'absolute',
          inset: 0,
          zIndex: -1,
          overflow: 'hidden',
          pointerEvents: 'none',
          animation: motion.scene,
          transition: 'none',
          '& *': { transition: 'none' },
        }}
        // Inline, not sx: it changes all session long, and sx would add a CSS rule each time
        style={{
          background: `linear-gradient(to bottom, ${surface.page} 12%, ${sky.upper} 60%, ${sky.horizon})`,
        }}
      >
        <svg
          width="100%"
          height="100%"
          viewBox={`0 ${-FRAME_HEIGHT} ${FRAME} ${FRAME_HEIGHT}`}
          preserveAspectRatio="xMidYMax meet"
          overflow="visible"
          aria-hidden="true"
          style={{ display: 'block' }}
        >
          {tokens.mode === 'dark' && <Stars seed={seed} color={tokens.text.primary} />}
          <circle
            cx={n(805 + 100 * height)}
            cy={n(-630 + 455 * height ** 1.15)}
            r={scenery.sun.radius}
            fill={sky.sun}
          />
          <Scenery mountain={mountain} colors={scenery} />
          {!stopped && ahead.length > 1 && (
            <polyline
              points={points(ahead)}
              fill="none"
              stroke={line.strong}
              strokeWidth={2}
              strokeDasharray=".1 5.5"
              strokeLinecap="round"
            />
          )}
          {behind.length > 1 && (
            <polyline
              points={points(behind)}
              fill="none"
              stroke={primary.main}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {mountain.camps.map(
            (camp, i) =>
              camp &&
              (!stopped || isCampReached(i, place)) && (
                <Tent
                  key={i}
                  at={[camp[0] + mountain.campWidth * 0.62, camp[1]]}
                  reached={isCampReached(i, place)}
                  size={atCamp && i === leg ? 1.5 : tentSize}
                  tokens={tokens}
                />
              ),
          )}
          {stopped && !atCamp && !summit && (
            <Tent
              at={[point[0] - 17, routeHeight(behind, point[0] - 17)]}
              reached
              size={1.5}
              tokens={tokens}
            />
          )}
          <g
            transform={`translate(${n(point[0] - (atCamp ? 5 : 0))} ${n(-point[1] - 1)}) scale(1.2)`}
          >
            <Climber
              pose={summit ? 'summit' : resting || still ? 'sitting' : 'climbing'}
              stride={point[0] * 0.55}
              slope={slope}
              tokens={tokens}
            />
          </g>
        </svg>
      </Box>
    );
  },
);
Scene.displayName = 'Scene';

/** A clear night, on wide windows too, but not behind the timer's text. */
const Stars = React.memo<{ seed: number; color: string }>(({ seed, color }) => {
  const random = seededRandom(seed);
  const stars = Array.from({ length: 130 }, () => ({
    x: -BEYOND + random() * (FRAME + 2 * BEYOND),
    y: random() * 600 - FRAME_HEIGHT,
    radius: 0.6 + random() * 0.8,
    opacity: 0.15 + random() * 0.45,
  })).filter(({ x }) => Math.abs(x - FRAME / 2) > 180);
  return (
    <g fill={color}>
      {stars.map(({ x, y, radius, opacity }) => (
        <circle key={x} cx={n(x)} cy={n(y)} r={n(radius)} opacity={n(opacity)} />
      ))}
    </g>
  );
});
Stars.displayName = 'Stars';

/** Everything that stays put for the whole session, so it is drawn once. */
const Scenery = React.memo<{ mountain: Mountain; colors: ColorScheme['scenery'] }>(
  ({ mountain: m, colors: c }) => {
    const id = useId();
    const fade = (name: string, [from, to]: readonly [string, string], top: number) => (
      <linearGradient
        id={`${id}${name}`}
        gradientUnits="userSpaceOnUse"
        x1="0"
        x2="0"
        y1={n(-top)}
        y2="0"
      >
        <stop stopColor={from} />
        <stop offset="1" stopColor={to} />
      </linearGradient>
    );
    const url = (name: string) => `url(#${id}${name})`;
    return (
      <>
        <defs>
          {fade('far', c.far, 155)}
          {fade('near', c.near, 110)}
          {fade('mountain', c.mountain, m.summit[1])}
          {fade('hill', c.hill, 30)}
          <clipPath id={`${id}body`}>
            <polygon points={points(m.body)} />
          </clipPath>
          <clipPath id={`${id}lee`}>
            <polygon points={points(m.lee)} />
          </clipPath>
        </defs>
        <polygon points={points(m.ranges[0])} fill={url('far')} />
        <polygon points={points(m.ranges[1])} fill={url('near')} />
        <polygon points={points(m.body)} fill={url('mountain')} />
        <g clipPath={url('body')}>
          {m.snow && (
            <>
              <polygon points={points(m.snow)} fill={c.snow} />
              <polygon points={points(m.snow)} fill={c.snowShade} clipPath={url('lee')} />
            </>
          )}
          <g fill={c.shade} opacity={c.shadeOpacity}>
            {m.hollows.map((hollow, i) => (
              <polygon key={i} points={points(hollow)} opacity={0.55} />
            ))}
            <polygon points={points(m.lee)} />
          </g>
        </g>
        <polygon points={points(m.hill)} fill={url('hill')} />
        <path
          fill={c.pine}
          d={m.pines
            .map(
              ({ x, y, height: h }) =>
                `M${n(x - h * 0.27)} ${n(-y)}L${n(x)} ${n(-y - h)}L${n(x + h * 0.27)} ${n(-y)}Z`,
            )
            .join('')}
        />
      </>
    );
  },
);
Scenery.displayName = 'Scenery';

/** A camp: an outline while it is ahead, filled in the break colour once reached. */
const Tent: React.FC<{ at: Point; reached: boolean; size: number; tokens: ColorScheme }> = ({
  at,
  reached,
  size,
  tokens,
}) => (
  <g transform={`translate(${n(at[0])} ${n(1 - at[1])}) scale(${size.toFixed(2)})`}>
    <path
      d="M-7.5 0L0-10.5L7.5 0Z"
      fill={reached ? tokens.secondary.main : tokens.surface.page}
      stroke={reached ? 'none' : tokens.line.strong}
      strokeWidth={1.2}
      strokeLinejoin="round"
    />
    {reached && <path d="M-2.2 0L0-6.5L2.2 0Z" fill={tokens.surface.page} />}
  </g>
);

interface ClimberProps {
  pose: 'climbing' | 'sitting' | 'summit';
  /** Where in a stride the legs are: it follows the distance walked. */
  stride: number;
  slope: number;
  tokens: ColorScheme;
}

/** The climber, feet at 0,0 and about 24 units tall. */
const Climber: React.FC<ClimberProps> = ({ pose, stride, slope, tokens }) => {
  const ink = tokens.text.primary;
  const pack = tokens.primary.main;
  const limbs = {
    fill: 'none',
    stroke: ink,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  } as const;
  const [leg, torso, arm] = [2.6, 4.4, 1.8];

  if (pose === 'sitting') {
    return (
      <g {...limbs}>
        <path d="M0-3L-.8-11" strokeWidth={torso} />
        <path d="M0-2.6L5.6-6.4L8-.8" strokeWidth={leg} />
        <path d="M0-10L5-6.6" strokeWidth={arm} />
        <circle cx=".2" cy="-15.8" r="3.1" fill={ink} stroke="none" />
        <rect x="-10" y="-8" width="5.6" height="8" rx="2" fill={pack} stroke="none" />
      </g>
    );
  }

  if (pose === 'summit') {
    return (
      <g {...limbs}>
        <path d="M0-10L-2.8 0M0-10L2.8 0" strokeWidth={leg} />
        <path d="M0-10V-18.4" strokeWidth={torso} />
        <path d="M0-17.4L4.6-19.5L8.2-21.5" strokeWidth={arm} />
        <circle cy="-23.2" r="3.1" fill={ink} stroke="none" />
        {/* The one moment that moves: the flag going up */}
        <Box component="g" data-testid="climb-flag" sx={{ animation: motion.plant }}>
          <path d="M8.6 0V-43" strokeWidth={1.7} />
          <path
            d="M9.2-43C14-46 18-40 25-42.5L22.5-37.5L25-31.5C18-29 14-35 9.2-32Z"
            fill={pack}
            stroke="none"
          />
        </Box>
      </g>
    );
  }

  const s = Math.sin(stride) * 3;
  const step = Math.min(5, slope * 4);
  return (
    <g {...limbs}>
      <path d={`M0-10L${n(-2.2 - s * 0.3)} -5L${n(-4.4 - s * 0.6)} 0`} strokeWidth={leg} />
      <path
        d={`M0-10L${n(4.2 + s * 0.2)} ${n(-6.6 - step * 0.5)}L${n(4.6 + s * 0.6)} ${n(-step)}`}
        strokeWidth={leg}
      />
      <path d="M0-10L2.6-18" strokeWidth={torso} />
      <rect
        x="-5.4"
        y="-19.5"
        width="5.6"
        height="9.4"
        rx="2"
        transform="rotate(17 -2 -15)"
        fill={pack}
        stroke="none"
      />
      <path
        d={`M2.6-17L7-13.5M7.4-15.5L${n(9.6 + s * 0.5)} ${n(-Math.min(7, slope * 8))}`}
        strokeWidth={arm}
      />
      <circle cx="4.2" cy="-22.6" r="3.1" fill={ink} stroke="none" />
    </g>
  );
};
