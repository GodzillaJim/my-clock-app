import type { ColorScheme } from '@/theme/tokens';

type Scenery = ColorScheme['scenery'];

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** The colour `u` (0–1) of the way from one #rrggbb to another. */
export function mixHex(from: string, to: string, u: number): string {
  const [a, b] = [channels(from), channels(to)];
  return `#${a
    .map((v, i) =>
      Math.round(v + (b[i] - v) * u)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** The sky when the climb is `height` (0–1) of the way up: day at the foot, sunset at the top. */
export function skyAt({ sky, sun }: Scenery, height: number) {
  const i = Math.max(
    1,
    sky.findIndex((stop) => stop.at >= height),
  );
  const [a, b] = [sky[i - 1], sky[i]];
  const u = Math.max(0, Math.min(1, (height - a.at) / (b.at - a.at)));
  return {
    upper: mixHex(a.upper, b.upper, u),
    horizon: mixHex(a.horizon, b.horizon, u),
    sun: mixHex(sun.high, sun.low, height),
  };
}
