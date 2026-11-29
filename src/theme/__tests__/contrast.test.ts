import { describe, expect, it } from 'vitest';
import { colorScheme, type ColorScheme } from '../tokens';

/** WCAG 2.1 contrast ratio between two #RRGGBB colours. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Every pairing the app draws, with the minimum WCAG 2.1 AA asks of it. */
function pairs(s: ColorScheme): [string, string, string, number][] {
  const surfaces = Object.entries(s.surface);
  const onSurfaces = (name: string, fg: string, min: number) =>
    surfaces.map(
      ([sn, bg]) => [`${name} on ${sn}`, fg, bg, min] as [string, string, string, number],
    );
  return [
    // Text: 4.5:1 (1.4.3)
    ...onSurfaces('text.primary', s.text.primary, 4.5),
    ...onSurfaces('text.secondary', s.text.secondary, 4.5),
    ['primary.contrastText on primary.main', s.primary.contrastText, s.primary.main, 4.5],
    ['secondary.contrastText on secondary.main', s.secondary.contrastText, s.secondary.main, 4.5],
    ...onSurfaces('primary.main (text buttons, links)', s.primary.main, 4.5),
    ...onSurfaces('error', s.error, 4.5),
    // Controls and meaningful graphics: 3:1 (1.4.11)
    ...onSurfaces('line.strong (input outlines)', s.line.strong, 3),
    ...onSurfaces('focusRing', s.focusRing, 3),
    ...onSurfaces('secondary.main (breaks)', s.secondary.main, 3),
  ];
}

describe('colour contrast (WCAG 2.1 AA)', () => {
  for (const dark of [false, true]) {
    it(`meets AA in the ${dark ? 'dark' : 'light'} scheme`, () => {
      const failing = pairs(colorScheme(dark))
        .map(([name, fg, bg, min]) => ({ name, ratio: contrast(fg, bg), min }))
        .filter((p) => p.ratio < p.min)
        .map((p) => `${p.name}: ${p.ratio.toFixed(2)} < ${p.min}`);
      expect(failing).toEqual([]);
    });
  }

  it('measures as WCAG does', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21);
    expect(contrast('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
  });
});
