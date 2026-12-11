/**
 * Draws a mountain's outline for a course: the same seed and course always give
 * the same one. Pure geometry, in scene units: x runs across a frame 1000 wide
 * and y is the height above the bottom edge (ClimbScene turns it into SVG).
 */
import type { Course, Place } from './course';

/** x across, y up. */
export type Point = readonly [x: number, y: number];

/** The frame every mountain is composed for. */
export const FRAME = 1000;
/** The scenery carries on this far past the frame on both sides, for wide windows. */
export const BEYOND = 1100;
/** Height of the ground the climb starts from. */
const GROUND = 34;
/** Snow lies above this, on mountains tall enough to hold it. */
const SNOW_LINE = GROUND + 170;

export interface Mountain {
  /** The route, leg by leg; each leg starts where the one before it (or its camp) ends. */
  legs: Point[][];
  /** The near end of each camp's flat ground; null for a leg without a camp. */
  camps: (Point | null)[];
  /** Length of a camp's flat ground. */
  campWidth: number;
  summit: Point;
  body: Point[];
  /** The far side of the summit, in shade. */
  lee: Point[];
  /** Shaded hollows on the near side. */
  hollows: Point[][];
  snow: Point[] | null;
  /** Ranges behind, furthest first. */
  ranges: [Point[], Point[]];
  /** The near hill and the pines on it. */
  hill: Point[];
  pines: { x: number; y: number; height: number }[];
}

const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

/** Deterministic random numbers in 0–1 (mulberry32). */
export function seededRandom(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A seed from a plan's id, so each session gets its own mountain and keeps it. */
export function seedOf(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (Math.imul(hash, 31) + id.charCodeAt(i)) | 0;
  return hash;
}

const hillHeight = (x: number, seed: number) =>
  13 + 8 * Math.sin(x / 130 + seed) + 5 * Math.sin(x / 47 + seed * 2);

function distantRange(random: () => number, base: number, rise: number, step: number): Point[] {
  const points: Point[] = [[-BEYOND, -5]];
  let y = base;
  let up = 1;
  for (let x = -BEYOND; x < FRAME + BEYOND; x += step * lerp(0.6, 1.4, random())) {
    points.push([x, y]);
    y = base + up * rise * lerp(0.25, 1, random());
    up = -up;
  }
  points.push([FRAME + BEYOND, base], [FRAME + BEYOND, -5]);
  return points;
}

/** A shaded hollow falling `depth` from `top`, leaning away from the light. */
function hollow(random: () => number, top: Point, depth: number, lean: number): Point[] {
  const steps = Math.max(3, Math.round(depth / 20));
  const width = depth * lerp(0.2, 0.32, random());
  const near: Point[] = [top];
  const far: Point[] = [];
  for (let j = 1; j <= steps; j++) {
    const u = j / steps;
    const middle = top[0] + depth * lean * u + (j < steps ? lerp(-3, 3, random()) : 0);
    const half = width * Math.sin(Math.PI * u ** 0.8) * lerp(0.75, 1.1, random());
    near.push([middle - half * 0.25, top[1] - depth * u]);
    if (j < steps) far.push([middle + half * 0.75, top[1] - depth * (u - 0.04)]);
  }
  return [...near, ...far.reverse()];
}

export function buildMountain(course: Course, seed: number): Mountain {
  /**
   * Each part of the picture draws from its own random sequence, so a change
   * to the route ahead leaves the part already climbed, and the scenery, alone.
   */
  const randomFor = (part: number) => seededRandom(seed + Math.imul(part, 7919));
  // seedOf is any 32-bit number; a phase for the hill's sine waves needs a small one
  const phase = Math.abs(seed % 628) / 100;

  // A longer session is a bigger mountain, up to about four hours
  const size = Math.max(0, Math.min(1.1, (course.minutes - 25) / 215));
  const width = 330 + 350 * size ** 0.7;
  const rise = 70 + 222 * size ** 0.8;
  const foot = lerp(300, 118, size ** 0.6);
  const campCount = course.legs.filter((l) => l.camp).length;
  const campWidth = campCount ? Math.min(25, (width * 0.3) / campCount) : 0;
  const climbWidth = width - campWidth * campCount;
  // Gentle at first, steep towards the top
  const heightAt = (f: number) => GROUND + rise * (0.54 * f + 0.46 * f ** 5);

  // The route, which is also the mountain's near edge
  const legs: Point[][] = [];
  const camps: (Point | null)[] = [];
  const route: Point[] = [[foot, GROUND]];
  let x = foot;
  course.legs.forEach((leg, i) => {
    const random = randomFor(100 + i);
    const run = climbWidth * (leg.to - leg.from);
    const [y0, y1] = [heightAt(leg.from), heightAt(leg.to)];
    const steps = Math.max(4, Math.round(run / 9));
    const bend = lerp(0.75, 1.45, random());
    const points: Point[] = [[x, y0]];
    for (let j = 1; j < steps; j++) {
      const u = j / steps;
      const y = lerp(y0, y1, u ** bend) + (((random() - 0.5) * (y1 - y0)) / steps) * 0.8;
      const px = x + run * (u + ((random() - 0.5) * 0.5) / steps);
      // Always up, never past the leg's end
      points.push([px, Math.min(y1, Math.max(points[j - 1][1], y))]);
    }
    x += run;
    points.push([x, y1]);
    legs.push(points);
    route.push(...points.slice(1));
    camps.push(leg.camp ? [x, y1] : null);
    if (leg.camp) {
      x += campWidth;
      route.push([x, y1]);
    }
  });
  const summit = route[route.length - 1];

  // The far side falls away, steep first
  const down = randomFor(1);
  const descent: Point[] = [[summit[0] + 7, summit[1]]];
  for (let [dx, y] = descent[0]; y > GROUND - 10 && dx < FRAME + BEYOND;) {
    const steep = lerp(0.5, 1.9, down()) * lerp(1.15, 0.75, Math.min(1, (summit[1] - y) / rise));
    const step = lerp(6, 17, down());
    dx += step;
    y -= step * steep;
    descent.push([dx, Math.max(y, GROUND - 10)]);
  }
  const edge = FRAME + BEYOND;
  const ridge: Point[] = [
    [-BEYOND, GROUND - 14],
    [-10, GROUND - 12],
    [foot * 0.3, GROUND - 9],
    [foot * 0.7, GROUND - 4],
    ...route,
    ...descent,
  ];
  const body: Point[] = [[-BEYOND, -5], ...ridge, [edge, GROUND - 10], [edge, -5]];

  const crestRandom = randomFor(2);
  const crest: Point[] = [];
  let crestX = summit[0] + 2;
  for (let j = 1; j <= 9; j++) {
    crestX += (lerp(-11, 21, crestRandom()) * rise) / 290;
    crest.push([crestX, lerp(summit[1], 0, j / 9)]);
  }
  const lee: Point[] = [
    [summit[0] + 3, summit[1]],
    ...descent,
    [edge, GROUND - 10],
    [edge, -5],
    [crestX, -5],
    ...crest.reverse(),
  ];

  const hollows: Point[][] = [];
  camps.forEach((camp, i) => {
    if (!camp || camp[1] <= GROUND + 16) return;
    const random = randomFor(200 + i);
    const top: Point = [camp[0] + campWidth * 0.9, camp[1]];
    const depth = (camp[1] - 8) * lerp(0.55, 0.8, random());
    hollows.push(hollow(random, top, depth, lerp(0.3, 0.6, random())));
  });
  const scatter = randomFor(3);
  for (let j = 2; j < route.length - 2; j += 3 + Math.floor(scatter() * 4)) {
    const [px, y] = route[j];
    if (y <= GROUND + 40) continue;
    const top: Point = [px + 6, y - lerp(8, (y - GROUND) * 0.5, scatter())];
    hollows.push(hollow(scatter, top, lerp(16, 44, scatter()), lerp(0.3, 0.7, scatter())));
  }

  const hill: Point[] = [[-BEYOND, -5]];
  for (let hx = -BEYOND; hx <= edge; hx += 40) hill.push([hx, hillHeight(hx, phase)]);
  hill.push([edge, -5]);

  return {
    legs,
    camps,
    campWidth,
    summit,
    body,
    lee,
    hollows,
    snow: summit[1] > SNOW_LINE + 30 ? snowCap(ridge, randomFor(4)) : null,
    ranges: [distantRange(randomFor(5), 112, 42, 62), distantRange(randomFor(6), 78, 30, 44)],
    hill,
    pines: plantPines(randomFor(7), foot, phase),
  };
}

/** Everything above the snow line, with a ragged lower edge. */
function snowCap(ridge: Point[], random: () => number): Point[] {
  const high = ridge.filter((p) => p[1] > SNOW_LINE);
  const [left, right] = [high[0][0], high[high.length - 1][0]];
  const edge: Point[] = [];
  for (let x = right; x > left + 8;) {
    const u = (x - left) / (right - left);
    const depth = Math.sin(Math.PI * Math.min(0.92, Math.max(0.08, u)));
    edge.push([x, SNOW_LINE + lerp(2, 12, random()) * depth]);
    x -= lerp(5, 12, random());
    edge.push([x, SNOW_LINE - lerp(4, random() < 0.3 ? 44 : 20, random()) * depth]);
    x -= lerp(4, 15, random());
  }
  return [...high, ...edge];
}

/** Pines in the corners, thinning towards the middle, and on past the frame. */
function plantPines(random: () => number, foot: number, phase: number): Mountain['pines'] {
  const pines: Mountain['pines'] = [];
  const plant = (x: number) =>
    pines.push({ x, y: hillHeight(x, phase) - 2, height: lerp(9, 21, random()) });
  for (let i = 0; i < 46; i++) {
    const inset = random() ** 1.5;
    plant(random() < 0.5 ? inset * (foot + 70) : FRAME - inset * 250);
  }
  for (let i = 0; i < 70; i++) {
    const out = random() * BEYOND;
    plant(random() < 0.5 ? -out : FRAME + out);
  }
  return pines.sort((a, b) => b.y - a.y);
}

/** Height of the route at `x`; level with its start before it begins. */
export function routeHeight(route: readonly Point[], x: number): number {
  const i = route.findIndex((p) => p[0] >= x);
  if (i <= 0) return (i === 0 ? route[0] : route[route.length - 1])[1];
  const [a, b] = [route[i - 1], route[i]];
  return b[0] > a[0] ? lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0])) : b[1];
}

export interface Position {
  point: Point;
  /** Steepness of the ground underfoot (rise over run). */
  slope: number;
  /** The route behind the climber, and the route ahead. */
  behind: Point[];
  ahead: Point[];
}

/** Where a place on the course is on this mountain. */
export function locate(mountain: Mountain, place: Place): Position {
  const { legs, camps, summit } = mountain;
  const route = legs.flat();
  if (place.summit || legs.length === 0) {
    return { point: summit, slope: 0, behind: route, ahead: [] };
  }
  if (place.leg < 0) return { point: legs[0][0], slope: 0, behind: [], ahead: route };

  const leg = legs[place.leg];
  const before = legs.slice(0, place.leg).flat();
  const after = legs.slice(place.leg + 1).flat();
  const camp = camps[place.leg];
  if (place.along >= 1) {
    const end = leg[leg.length - 1];
    // At a camp the climber rests a step in from the edge
    const point: Point = place.resting && camp ? [camp[0] + 2, camp[1]] : end;
    return { point, slope: 0, behind: [...before, ...leg, point], ahead: after };
  }

  const x = lerp(leg[0][0], leg[leg.length - 1][0], place.along);
  const next = Math.max(
    1,
    leg.findIndex((p) => p[0] > x),
  );
  const [a, b] = [leg[next - 1], leg[next]];
  const run = b[0] - a[0];
  const u = run > 0 ? (x - a[0]) / run : 0;
  const point: Point = [x, lerp(a[1], b[1], u)];
  return {
    point,
    slope: run > 0 ? (b[1] - a[1]) / run : 0,
    behind: [...before, ...leg.slice(0, next), point],
    ahead: [point, ...leg.slice(next), ...after],
  };
}
