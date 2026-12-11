import { describe, expect, it } from 'vitest';
import { getContrastRatio } from '@mui/material';
import { splitIntoSegments } from '@/features/timer/engine/plan';
import { SessionType, type SessionPlanSegment } from '@/features/timer/types';
import { colorScheme } from '@/theme/tokens';
import { campsReached, chartCourse, describeClimb, placeOn } from '../course';
import { buildMountain, locate, routeHeight, seedOf, type Point } from '../mountain';
import { mixHex, skyAt } from '../sky';

type Segment = Pick<SessionPlanSegment, 'type' | 'plannedDuration' | 'actualDuration' | 'status'>;

const { FOCUS, SHORT_BREAK } = SessionType;
const segment = (type: SessionType, minutes: number, rest: Partial<Segment> = {}): Segment => ({
  type,
  plannedDuration: minutes * 60,
  actualDuration: null,
  status: 'pending',
  ...rest,
});
const done = (type: SessionType, minutes: number) =>
  segment(type, minutes, { status: 'completed', actualDuration: minutes * 60 });

/** A plan as the app splits it: 25 minutes of focus, 5 of break. */
const planOf = (minutes: number, focusDuration = 25, shortBreakDuration = 5) =>
  splitIntoSegments(minutes, { focusDuration, shortBreakDuration }).map((s) =>
    segment(s.type, s.duration / 60),
  );

const heightAt = (segments: Segment[], index: number, progress = 0) =>
  placeOn(chartCourse(segments), segments, index, progress, false).height;

describe('chartCourse', () => {
  it('climbs during focus, camps at breaks, and tops out with the last focus block', () => {
    const plan = planOf(60); // focus, break, focus, break
    const course = chartCourse(plan);
    expect(course.minutes).toBe(60);
    expect(course.legs).toEqual([
      { from: 0, to: 0.5, camp: true },
      { from: 0.5, to: 1, camp: false }, // the closing break is spent at the summit
    ]);
    expect(heightAt(plan, 0, 0.5)).toBe(0.25);
    expect(heightAt(plan, 1, 0.9)).toBe(0.5);
    expect(placeOn(course, plan, 3, 0.2, false)).toMatchObject({ height: 1, resting: true });
  });

  it('keeps the climber in place when a block is skipped', () => {
    const before = planOf(60);
    const after = [...before];
    after[0] = { ...before[0], status: 'skipped', actualDuration: 10 * 60 };
    const reached = heightAt(before, 0, 10 / 25);
    expect(heightAt(after, 1)).toBeCloseTo(reached);
    expect(heightAt(after, 2)).toBeCloseTo(reached);
    expect(heightAt(after, 2, 1)).toBe(1);
  });

  it('does not slip back when 5 more minutes are added', () => {
    const plan = [done(FOCUS, 25), segment(SHORT_BREAK, 5), ...planOf(60)];
    const before = heightAt(plan, 1);
    const extended = [done(FOCUS, 25), segment(FOCUS, 5), ...plan.slice(1)];
    expect(heightAt(extended, 1)).toBeCloseTo(before);
    expect(heightAt(extended, 1, 1)).toBeGreaterThan(before);
    // The mountain itself stays the same size
    expect(chartCourse(extended).minutes).toBe(chartCourse(plan).minutes);

    // More rest joins the same camp
    const rested = [done(FOCUS, 25), done(SHORT_BREAK, 5), segment(SHORT_BREAK, 5), ...planOf(60)];
    expect(heightAt(rested, 2)).toBeCloseTo(before);
    expect(chartCourse(rested).legs).toEqual(chartCourse(plan).legs);
  });

  it('waits at the foot when a resumed plan opens with a break', () => {
    const plan = [segment(SHORT_BREAK, 3), segment(FOCUS, 25)];
    const place = placeOn(chartCourse(plan), plan, 0, 0.5, false);
    expect(place).toMatchObject({ leg: -1, height: 0, resting: true });
    const mountain = buildMountain(chartCourse(plan), 1);
    expect(locate(mountain, place).point).toEqual(mountain.legs[0][0]);
  });

  it('says where the climber is in words', () => {
    const plan = planOf(240);
    const course = chartCourse(plan);
    const at = (index: number, progress: number, complete = false) =>
      placeOn(course, plan, index, progress, complete);
    expect(describeClimb(course, at(0, 0))).toBe(
      'The climb: 0% of the way up, 0 of 7 camps reached.',
    );
    expect(campsReached(course, at(5, 0.1))).toEqual({ reached: 3, total: 7 });
    expect(describeClimb(course, at(15, 1, true))).toBe(
      'The climb: at the summit, with the flag planted.',
    );
    const short = planOf(25);
    expect(
      describeClimb(chartCourse(short), placeOn(chartCourse(short), short, 0, 0.5, false)),
    ).toBe('The climb: 50% of the way up.');
  });
});

describe('buildMountain', () => {
  const seeds = Array.from({ length: 25 }, (_, i) => seedOf(`3f2a-${i * 7919}-session`));
  const plans: [string, Segment[]][] = [
    ['1 minute', planOf(1)],
    ['25 minutes', planOf(25)],
    ['1 hour', planOf(60)],
    ['4 hours', planOf(240)],
    ['10 hours', planOf(600)],
    ['many short blocks', planOf(240, 5, 1)],
    ['an extension at the summit', [done(FOCUS, 25), segment(FOCUS, 5), segment(SHORT_BREAK, 5)]],
  ];

  it.each(plans)('only ever climbs, and stays inside the frame: %s', (_, plan) => {
    const course = chartCourse(plan);
    for (const seed of seeds) {
      const mountain = buildMountain(course, seed);
      let last: Point = [0, 0];
      plan.forEach((_segment, index) => {
        for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
          const { point } = locate(mountain, placeOn(course, plan, index, progress, false));
          expect(Number.isFinite(point[0]) && Number.isFinite(point[1])).toBe(true);
          // A step in from the camp's edge while resting is the only way back
          expect(point[0]).toBeGreaterThanOrEqual(last[0] - 2.01);
          expect(point[1]).toBeGreaterThanOrEqual(last[1] - 0.01);
          last = point;
        }
      });
      expect(mountain.summit[0]).toBeLessThan(850);
      expect(mountain.summit[1]).toBeLessThan(360);
      const outline = [mountain.body, mountain.lee, ...mountain.hollows, mountain.snow ?? []];
      expect(outline.flat().flat().every(Number.isFinite)).toBe(true);
    }
  });

  it('passes under the timer’s controls', () => {
    // In the default window (1000 × 800) the Pause button spans 472–528 across and ends 586
    // down. The frame is 764 px for 820 units there, so the ridge must stay under 229 units.
    for (const seed of seeds) {
      const { legs } = buildMountain(chartCourse(planOf(240)), seed);
      const under = legs.flat().filter(([x]) => x > 460 && x < 540);
      expect(Math.max(...under.map(([, y]) => y))).toBeLessThan(229);
    }
  });

  it('leaves the route already climbed as it was when the plan changes', () => {
    const plan = [done(FOCUS, 25), segment(SHORT_BREAK, 5), ...planOf(60)];
    const extended = [done(FOCUS, 25), segment(FOCUS, 5), ...plan.slice(1)];
    const [a, b] = [plan, extended].map((p) => buildMountain(chartCourse(p), 42));
    expect(b.legs[0]).toEqual(a.legs[0]);
    expect(b.pines).toEqual(a.pines);
  });

  it('reads the height of the route anywhere along it', () => {
    const route: Point[] = [
      [10, 0],
      [20, 10],
      [20, 10],
      [30, 10],
    ];
    expect([0, 10, 15, 20, 25, 40].map((x) => routeHeight(route, x))).toEqual([
      0, 0, 5, 10, 10, 10,
    ]);
  });

  it('is the same mountain for the same session, and another for the next', () => {
    const course = chartCourse(planOf(120));
    expect(buildMountain(course, seedOf('a'))).toEqual(buildMountain(course, seedOf('a')));
    expect(buildMountain(course, seedOf('a'))).not.toEqual(buildMountain(course, seedOf('b')));
  });
});

describe('the sky', () => {
  it('mixes colours', () => {
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(mixHex('#AD512F', '#AD512F', 0.3)).toBe('#ad512f');
  });

  it.each(['light', 'dark'] as const)('keeps the timer readable all the way up, in %s', (mode) => {
    const { scenery, text } = colorScheme(mode === 'dark');
    for (let height = 0; height <= 1; height += 0.02) {
      const { upper, horizon } = skyAt(scenery, height);
      // Text sits above `upper`, where the sky is nearer the page colour; the controls can
      // reach a little way into the horizon colour, and icons need 3:1
      expect(getContrastRatio(text.secondary, upper)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(text.secondary, mixHex(upper, horizon, 0.5))).toBeGreaterThanOrEqual(
        3,
      );
    }
  });
});
