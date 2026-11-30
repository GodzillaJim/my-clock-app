import { describe, expect, it } from 'vitest';
import {
  BOWL_SOUNDS,
  SOUND_OPTIONS,
  renderSound,
  soundFor,
  type SoundCue,
} from '@/services/sounds';

const RATE = 44100;
const peak = (s: Float32Array) => s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const seconds = (s: Float32Array) => s.length / RATE;

/** Energy at one frequency (Goertzel). */
function energyAt(samples: Float32Array, freq: number): number {
  const k = 2 * Math.cos((2 * Math.PI * freq) / RATE);
  let a = 0;
  let b = 0;
  for (const v of samples) [a, b] = [v + k * a - b, a];
  return a * a + b * b - k * a * b;
}

/** Of two notes, the one sounding most in a window (seconds). */
function louder(samples: Float32Array, from: number, to: number, notes: Record<string, number>) {
  const window = samples.slice(Math.floor(from * RATE), Math.floor(to * RATE));
  return Object.entries(notes).sort(
    ([, f], [, g]) => energyAt(window, g) - energyAt(window, f),
  )[0][0];
}

/** RMS of the first 400 ms of sound: the loudness the sets are matched by. */
function loudness(samples: Float32Array): number {
  const window = samples.slice(0, Math.floor(0.4 * RATE)).filter((v) => v !== 0);
  return Math.sqrt(window.reduce((sum, v) => sum + v * v, 0) / window.length);
}

describe('renderSound: Classic', () => {
  const selectable = [...SOUND_OPTIONS.sessionComplete, ...SOUND_OPTIONS.breakComplete].map(
    (o) => o.value,
  );

  it.each([...new Set([...selectable, 'tick'])])(
    'renders "%s" as audible, unclipped audio',
    (name) => {
      const samples = renderSound(name, RATE);
      expect(samples.length).toBeGreaterThan(RATE * 0.02);
      expect(peak(samples)).toBeCloseTo(0.5, 5);
      expect(samples.every(Number.isFinite)).toBe(true);
    },
  );

  it('gives every selectable option a distinct sound', () => {
    const rendered = [...new Set(selectable)].map((n) =>
      Array.from(renderSound(n, RATE).slice(0, 4000)).join(),
    );
    expect(new Set(rendered).size).toBe(rendered.length);
  });

  it('keeps the tick short and the bells long', () => {
    expect(seconds(renderSound('tick', RATE))).toBeLessThan(0.05);
    expect(seconds(renderSound('break', RATE))).toBeGreaterThan(1);
  });

  it('falls back to the default sound for unknown names', () => {
    expect(renderSound('no-such-sound', RATE)).toEqual(renderSound('default', RATE));
  });

  it('starts and ends near silence (no clicks)', () => {
    for (const name of ['default', 'chime', 'tick']) {
      const s = renderSound(name, RATE);
      expect(Math.abs(s[0])).toBeLessThan(0.01);
      expect(Math.abs(s[s.length - 1])).toBeLessThan(0.01);
    }
  });
});

describe('renderSound: Bowl', () => {
  const cues = Object.keys(BOWL_SOUNDS) as SoundCue[];

  it.each(cues)('renders "%s" as audible, unclipped audio that starts and ends quietly', (cue) => {
    const s = renderSound(BOWL_SOUNDS[cue], RATE);
    expect(s.every(Number.isFinite)).toBe(true);
    expect(peak(s)).toBeGreaterThan(0.1);
    expect(peak(s)).toBeLessThan(0.9);
    expect(Math.abs(s[0])).toBeLessThan(0.01);
    expect(Math.abs(s[s.length - 1])).toBeLessThan(0.01);
  });

  it('gives every moment its own sound', () => {
    const rendered = cues.map((c) => Array.from(renderSound(BOWL_SOUNDS[c], RATE)).join());
    expect(new Set(rendered).size).toBe(cues.length);
  });

  it('keeps every sound short, letting only the end of a session ring', () => {
    for (const cue of cues) {
      const length = seconds(renderSound(BOWL_SOUNDS[cue], RATE));
      if (cue === 'session-complete') expect(length).toBeLessThanOrEqual(3);
      else if (cue === 'tick') expect(length).toBeLessThan(0.1);
      else expect(length).toBeLessThanOrEqual(1.8);
    }
  });

  it('is as loud as Classic, with the reminder and the tick quieter', () => {
    const classic = loudness(renderSound('complete', RATE));
    for (const cue of ['focus-end', 'break-end', 'session-complete', 'timer-done'] as const) {
      expect(loudness(renderSound(BOWL_SOUNDS[cue], RATE)) / classic).toBeCloseTo(1, 1);
    }
    expect(loudness(renderSound(BOWL_SOUNDS.reminder, RATE)) / classic).toBeLessThan(0.7);
    expect(loudness(renderSound(BOWL_SOUNDS.tick, RATE)) / classic).toBeLessThan(0.5);
  });

  it('falls when a focus block ends and rises when the break ends', () => {
    const notes = { D5: 587.33, A5: 880 };
    const down = renderSound(BOWL_SOUNDS['focus-end'], RATE);
    const up = renderSound(BOWL_SOUNDS['break-end'], RATE);
    // The first strike alone, then the window where the second one begins
    expect([louder(down, 0, 0.2, notes), louder(down, 0.23, 0.43, notes)]).toEqual(['A5', 'D5']);
    expect([louder(up, 0, 0.2, notes), louder(up, 0.23, 0.43, notes)]).toEqual(['D5', 'A5']);
  });
});

describe('soundFor', () => {
  const classic = { sessionComplete: 'chime', breakComplete: 'soft' };

  it('gives each moment its Bowl sound', () => {
    expect(soundFor('focus-end', 'bowl', classic)).toBe('bowl-down');
    expect(soundFor('break-end', 'bowl', classic)).toBe('bowl-up');
    expect(soundFor('tick', 'bowl', classic)).toBe('bowl-tick');
  });

  it('plays Classic as it always did, with its two choices', () => {
    expect(soundFor('session-complete', 'classic', classic)).toBe('chime');
    expect(soundFor('focus-end', 'classic', classic)).toBe('soft');
    expect(soundFor('focus-start', 'classic', classic)).toBe('default');
    expect(soundFor('break-end', 'classic', classic)).toBe('default');
    expect(soundFor('tick', 'classic', classic)).toBe('tick');
  });

  it('never plays a session sound for the Timer', () => {
    expect(soundFor('timer-done', 'classic', { ...classic, sessionComplete: 'complete' })).toBe(
      'chime',
    );
    expect(soundFor('timer-done', 'bowl', classic)).not.toBe(
      soundFor('session-complete', 'bowl', classic),
    );
  });

  it('falls back to the default for a choice that no longer exists', () => {
    expect(soundFor('session-complete', 'classic', { ...classic, sessionComplete: 'gone' })).toBe(
      'default',
    );
  });
});
