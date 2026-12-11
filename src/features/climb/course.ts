/**
 * Where a session is on its climb. Pure: a plan goes in, fractions of the way
 * up come out (0 at the foot, 1 at the summit). Focus climbs; breaks are camps.
 */
import { SessionType, type SessionPlanSegment } from '@/features/timer/types';

type Segment = Pick<SessionPlanSegment, 'type' | 'plannedDuration' | 'actualDuration' | 'status'>;

/** One focus block: the stretch of the climb it covers. */
export interface Leg {
  from: number;
  to: number;
  /** A break follows before the next leg, so a camp is pitched at its end. */
  camp: boolean;
}

export interface Course {
  /** The session's planned length, which decides how big the mountain is. */
  minutes: number;
  legs: Leg[];
  /** For each segment of the plan, its leg; a break belongs to the leg before it (-1 at the foot). */
  legOf: number[];
}

/** Where the climber is. */
export interface Place {
  /** -1 while resting at the foot before the first leg. */
  leg: number;
  /** How far along that leg, 0–1. */
  along: number;
  /** How far up the whole climb, 0–1. */
  height: number;
  /** In a break, or with nothing left to climb. */
  resting: boolean;
  /** The whole session is done. */
  summit: boolean;
}

const isFocus = (s: Segment) => s.type === SessionType.FOCUS;

/**
 * Lays the plan's focus blocks along the climb.
 *
 * The climber never slips back, whatever happens to the plan on the way:
 * - A block cut short ends where it was left, and the blocks after it share
 *   the rest of the way.
 * - "5 more minutes" was not known about when the blocks before it were
 *   climbed, so it only takes its share of the way still ahead. It is the one
 *   case of two segments of the same type in a row (see `extend` in focusMachine).
 */
export function chartCourse(segments: readonly Segment[]): Course {
  const added = segments.map((s, i) => i > 0 && segments[i - 1].type === s.type);
  const legs: Leg[] = [];
  const legOf: number[] = [];
  const lastFocus = segments.map(isFocus).lastIndexOf(true);
  let height = 0;

  segments.forEach((segment, i) => {
    if (!isFocus(segment)) {
      if (legs.length > 0 && i < lastFocus) legs[legs.length - 1].camp = true;
      legOf.push(legs.length - 1);
      return;
    }
    const ahead = segments.reduce(
      (sum, s, j) =>
        isFocus(s) && (j === i || (j > i && !added[j])) ? sum + s.plannedDuration : sum,
      0,
    );
    const share = (1 - height) * (ahead > 0 ? segment.plannedDuration / ahead : 0);
    const cutShort = segment.status === 'skipped' && i !== lastFocus && segment.plannedDuration > 0;
    const walked = cutShort
      ? Math.min(1, (segment.actualDuration ?? 0) / segment.plannedDuration)
      : 1;
    const to = i === lastFocus ? 1 : Math.min(1, height + share * walked);
    legs.push({ from: height, to, camp: false });
    legOf.push(legs.length - 1);
    height = to;
  });

  const seconds = segments.reduce((sum, s, i) => (added[i] ? sum : sum + s.plannedDuration), 0);
  return { minutes: seconds / 60, legs, legOf };
}

/** The climber's place, `progress` (0–1) into the segment at `index`. */
export function placeOn(
  course: Course,
  segments: readonly Segment[],
  index: number,
  progress: number,
  complete: boolean,
): Place {
  const last = course.legs.length - 1;
  if (complete) return { leg: last, along: 1, height: 1, resting: true, summit: true };
  const leg = course.legOf[index] ?? -1;
  if (leg < 0) return { leg, along: 0, height: 0, resting: true, summit: false };
  const { from, to } = course.legs[leg];
  if (!isFocus(segments[index])) {
    return { leg, along: 1, height: to, resting: true, summit: false };
  }
  const along = Math.max(0, Math.min(1, progress));
  return { leg, along, height: from + (to - from) * along, resting: from >= 1, summit: false };
}

/** Camps at or behind the climber, and how many there are. */
export function campsReached({ legs }: Course, place: Place): { reached: number; total: number } {
  const reached = legs.filter((l, i) => l.camp && isCampReached(i, place)).length;
  return { reached, total: legs.filter((l) => l.camp).length };
}

/** Whether the camp at the end of `leg` is at or behind the climber. */
export const isCampReached = (leg: number, place: Place): boolean =>
  leg < place.leg || (leg === place.leg && place.resting);

/** The picture in words, for screen readers: "The climb: 43% of the way up, 3 of 7 camps reached." */
export function describeClimb(course: Course, place: Place, stopped = false): string {
  if (place.summit) return 'The climb: at the summit, with the flag planted.';
  const { reached, total } = campsReached(course, place);
  const camps =
    total > 0 ? `, ${reached} of ${total} ${total === 1 ? 'camp' : 'camps'} reached` : '';
  const height = `${Math.floor(place.height * 100)}% of the way up`;
  return `The climb: ${stopped ? 'camped ' : ''}${height}${camps}.`;
}
