/**
 * Notification sounds, synthesized in code rather than shipped as audio files:
 * no licensing, no asset loading, identical in dev and the packaged app.
 *
 * Two sets:
 * - Bowl (the default): one instrument, a soft mallet on a small singing bowl,
 *   in one key (D major pentatonic). Pitch direction carries the meaning:
 *   falling when work stops, rising when it starts again.
 * - Classic: the original sounds, with a choice for each of two moments.
 *
 * `renderSound` is pure (sample rate in, PCM samples out) so it can be unit
 * tested without an AudioContext.
 */

export const SOUND_SETS = [
  { value: 'bowl', label: 'Bowl' },
  { value: 'classic', label: 'Classic' },
] as const;

export type SoundSet = (typeof SOUND_SETS)[number]['value'];

/** The moments the app makes a sound for. */
export type SoundCue =
  | 'focus-start'
  | 'focus-end'
  | 'break-end'
  | 'session-complete'
  | 'reminder'
  | 'timer-done'
  | 'tick';

/** Classic: the choices offered for its two moments. */
export const SOUND_OPTIONS = {
  sessionComplete: [
    { value: 'default', label: 'Default' },
    { value: 'complete', label: 'Achievement' },
    { value: 'chime', label: 'Chime' },
  ],
  breakComplete: [
    { value: 'default', label: 'Default' },
    { value: 'break', label: 'Gentle Bell' },
    { value: 'soft', label: 'Soft Chime' },
  ],
} as const;

/** Bowl: one sound per moment. */
export const BOWL_SOUNDS: Record<SoundCue, BowlSoundName> = {
  'focus-start': 'bowl-start',
  'focus-end': 'bowl-down',
  'break-end': 'bowl-up',
  'session-complete': 'bowl-complete',
  reminder: 'bowl-reminder',
  'timer-done': 'bowl-timer',
  tick: 'bowl-tick',
};

type ClassicSoundName = 'default' | 'complete' | 'chime' | 'break' | 'soft' | 'tick';
type BowlSoundName =
  | 'bowl-start'
  | 'bowl-down'
  | 'bowl-up'
  | 'bowl-complete'
  | 'bowl-reminder'
  | 'bowl-timer'
  | 'bowl-tick';
export type SoundName = ClassicSoundName | BowlSoundName;

interface Note {
  /** Fundamental frequency in Hz */
  freq: number;
  /** Start offset in seconds */
  at: number;
  /** Length in seconds */
  dur: number;
  /** Peak amplitude before normalization */
  amp?: number;
  /** Exponential decay rate (1/s); higher is shorter */
  decay?: number;
  /** Attack time in seconds */
  attack?: number;
  /** Overtones as [frequency ratio, relative amplitude, decay multiplier (default 1)] */
  partials?: [number, number, number?][];
  /** Detune (Hz) of a second copy of each partial: the slow shimmer of a real bowl */
  beat?: number;
  /** A short burst of soft noise at the start: the knock of wood */
  noise?: number;
}

const BELL: [number, number][] = [
  [1, 1],
  [2, 0.5],
  [2.76, 0.35],
  [5.4, 0.15],
];
const SOFT: [number, number][] = [
  [1, 1],
  [2, 0.15],
];
const PURE: [number, number][] = [[1, 1]];
/** A struck bowl's modes: the higher ones die away faster, which keeps it warm. */
const BOWL: [number, number, number][] = [
  [1, 1, 1],
  [2.71, 0.32, 1.9],
  [5.15, 0.1, 3.2],
  [8.43, 0.03, 5],
];
const WOOD: [number, number][] = [
  [1, 1],
  [2.387, 0.35],
];

const C5 = 523.25,
  E5 = 659.25,
  G5 = 783.99,
  A5 = 880,
  B5 = 987.77,
  C6 = 1046.5,
  E6 = 1318.51;
const A4 = 440,
  D5 = 587.33,
  Fs5 = 739.99;

/** A bowl strike that rings until `until` seconds into the sound. */
const strike = (
  freq: number,
  at: number,
  until: number,
  decay: number,
  extra: Partial<Note> = {},
): Note => ({
  freq,
  at,
  dur: until - at,
  decay,
  attack: 0.006,
  beat: 0.9,
  partials: BOWL,
  ...extra,
});

const CLASSIC: Record<ClassicSoundName, Note[]> = {
  // Two-note ping
  default: [
    { freq: A5, at: 0, dur: 0.25, decay: 14, partials: SOFT },
    { freq: E6, at: 0.12, dur: 0.35, decay: 10, partials: SOFT },
  ],
  // Rising C-major arpeggio, last note rings
  complete: [
    { freq: C5, at: 0, dur: 0.25, decay: 12, partials: SOFT },
    { freq: E5, at: 0.11, dur: 0.25, decay: 12, partials: SOFT },
    { freq: G5, at: 0.22, dur: 0.25, decay: 12, partials: SOFT },
    { freq: C6, at: 0.33, dur: 0.8, decay: 4, partials: SOFT },
  ],
  // Single bright bell strike
  chime: [{ freq: G5, at: 0, dur: 1.4, decay: 3, partials: BELL }],
  // Low, slowly decaying bell
  break: [{ freq: C5, at: 0, dur: 1.8, decay: 2.2, amp: 0.8, attack: 0.01, partials: BELL }],
  // Two overlapping soft tones with a gentle attack
  soft: [
    { freq: E5, at: 0, dur: 1.2, decay: 3, attack: 0.04, partials: SOFT },
    { freq: B5, at: 0.15, dur: 1.1, decay: 3, attack: 0.04, amp: 0.7, partials: SOFT },
  ],
  // Short click
  tick: [{ freq: 2000, at: 0, dur: 0.03, decay: 120, partials: PURE }],
};

/** Bowl sounds, each with its loudness relative to a normal event (1). */
const BOWL_RECIPES: Record<BowlSoundName, { level: number; notes: Note[] }> = {
  // One low note, short: settling in
  'bowl-start': { level: 0.8, notes: [strike(A4, 0, 1.2, 3.4)] },
  // Two notes falling: put the work down
  'bowl-down': { level: 1, notes: [strike(A5, 0, 1.8, 3), strike(D5, 0.22, 1.8, 2.4)] },
  // The same two notes rising: pick it up again
  'bowl-up': { level: 1, notes: [strike(D5, 0, 1.8, 3), strike(A5, 0.22, 1.8, 2.4)] },
  // Rising to an open fifth, left to ring: the closing moment
  'bowl-complete': {
    level: 1,
    notes: [
      strike(A4, 0, 3, 3),
      strike(D5, 0.24, 3, 3),
      strike(Fs5, 0.5, 3, 1.6, { amp: 0.8 }),
      strike(A5, 0.5, 3, 1.6, { amp: 0.6 }),
    ],
  },
  // The home note, quieter: a nudge
  'bowl-reminder': { level: 0.55, notes: [strike(D5, 0, 1.2, 3.4)] },
  // A plain double strike, unlike any session sound
  'bowl-timer': {
    level: 1,
    notes: [strike(E5, 0, 1.6, 5, { beat: 0 }), strike(E5, 0.3, 1.6, 3, { beat: 0 })],
  },
  // A soft wooden knock
  'bowl-tick': {
    level: 0.35,
    notes: [{ freq: 620, at: 0, dur: 0.06, decay: 70, attack: 0.0015, partials: WOOD, noise: 0.6 }],
  },
};

/** Classic sounds peak here. */
const PEAK = 0.5;
/**
 * Bowl sounds are matched by loudness rather than peak: this is the loudness
 * (RMS of the first 400 ms) of Classic's "Achievement", so the sets sound
 * equally loud.
 */
const BOWL_RMS = 0.177;
const MAX_PEAK = 0.89;

/** Render a named sound to mono PCM samples in [-1, 1]. Unknown names render `default`. */
export function renderSound(name: string, sampleRate: number): Float32Array {
  if (name in BOWL_RECIPES) {
    const { level, notes } = BOWL_RECIPES[name as BowlSoundName];
    const out = synthesize(notes, sampleRate);
    const gain = Math.min((BOWL_RMS * level) / loudness(out, sampleRate), MAX_PEAK / peakOf(out));
    return scale(out, gain);
  }
  const out = synthesize(
    CLASSIC[name in CLASSIC ? (name as ClassicSoundName) : 'default'],
    sampleRate,
  );
  return scale(out, PEAK / peakOf(out));
}

function synthesize(notes: Note[], sampleRate: number): Float32Array {
  const length = Math.ceil(Math.max(...notes.map((n) => n.at + n.dur)) * sampleRate);
  const out = new Float32Array(length);

  for (const {
    freq,
    at,
    dur,
    amp = 1,
    decay = 6,
    attack = 0.005,
    partials = PURE,
    beat,
    noise,
  } of notes) {
    const start = Math.floor(at * sampleRate);
    const count = Math.floor(dur * sampleRate);
    const fadeOut = Math.min(count, Math.floor(0.01 * sampleRate)); // avoid an end click
    let seed = 7;
    let lowpassed = 0;
    for (let i = 0; i < count && start + i < length; i++) {
      const t = i / sampleRate;
      let env = amp * Math.min(1, t / attack);
      if (i > count - fadeOut) env *= (count - i) / fadeOut;
      let s = 0;
      for (const [ratio, weight, decayBy = 1] of partials) {
        const f = freq * ratio;
        const tone =
          beat === undefined
            ? Math.sin(2 * Math.PI * f * t)
            : 0.5 *
              (Math.sin(2 * Math.PI * f * t) + Math.sin(2 * Math.PI * (f + beat * ratio) * t));
        s += weight * Math.exp(-decay * decayBy * t) * tone;
      }
      if (noise) {
        seed = (seed * 16807) % 2147483647; // a fixed noise sequence: the same knock every time
        lowpassed += 0.25 * ((seed / 2147483647) * 2 - 1 - lowpassed);
        s += noise * Math.exp(-400 * t) * lowpassed;
      }
      out[start + i] += env * s;
    }
  }
  return out;
}

function peakOf(samples: Float32Array): number {
  let max = 0;
  for (const v of samples) max = Math.max(max, Math.abs(v));
  return max || 1;
}

/** RMS over the first 400 ms of sound, the part the ear judges loudness by. */
function loudness(samples: Float32Array, sampleRate: number): number {
  const window = Math.min(samples.length, Math.floor(0.4 * sampleRate));
  let sum = 0;
  let sounding = 0;
  for (let i = 0; i < window; i++) {
    if (samples[i] !== 0) sounding++;
    sum += samples[i] * samples[i];
  }
  return Math.sqrt(sum / Math.max(1, sounding)) || 1;
}

function scale(samples: Float32Array, gain: number): Float32Array {
  for (let i = 0; i < samples.length; i++) samples[i] *= gain;
  return samples;
}

/** The sound for a moment, in the chosen set. Classic's two choices come from Settings. */
export function soundFor(
  cue: SoundCue,
  set: SoundSet,
  classic: { sessionComplete: string; breakComplete: string },
): SoundName {
  if (set === 'bowl') return BOWL_SOUNDS[cue];
  switch (cue) {
    case 'session-complete':
      return asClassic(classic.sessionComplete);
    // Classic always played its "break" choice when a focus block ended
    case 'focus-end':
      return asClassic(classic.breakComplete);
    case 'timer-done':
      return 'chime';
    case 'tick':
      return 'tick';
    default:
      return 'default';
  }
}

const asClassic = (name: string): ClassicSoundName =>
  name in CLASSIC ? (name as ClassicSoundName) : 'default';
