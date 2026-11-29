import type { TimerCommand, TimerStatus } from '../../src/features/timer/commands';

/**
 * What Windows shows of the timer: the tray menu, the taskbar button's
 * progress and thumbnail buttons, the jump list and the window title. Pure,
 * so each is tested without Electron; index.ts applies them.
 */

export interface SessionControl {
  command: TimerCommand;
  label: string;
}

const isActive = (s: TimerStatus) => s.phase === 'running' || s.phase === 'paused';

/** The controls for the timer as it is now: the same choices as the app's own buttons. */
export function sessionControls(s: TimerStatus): SessionControl[] {
  if (!isActive(s)) {
    return [
      { command: 'start-focus', label: 'Start focus' },
      { command: 'start-break', label: 'Start a break' },
    ];
  }
  const skip: SessionControl[] = s.canSkip
    ? [{ command: 'skip', label: s.isBreak ? 'Skip the break' : 'Skip to the break' }]
    : [];
  const stop: SessionControl = { command: 'stop', label: 'Stop session' };
  if (s.isWaiting) {
    return [{ command: 'resume', label: s.isBreak ? 'Start break' : 'Start focus' }, ...skip, stop];
  }
  if (s.phase === 'paused') return [{ command: 'resume', label: 'Resume' }, ...skip, stop];
  return [{ command: 'pause', label: 'Pause' }, ...skip, stop];
}

export type Glyph = 'play' | 'pause' | 'next' | 'stop';

const GLYPHS: Partial<Record<TimerCommand, Glyph>> = {
  'start-focus': 'play',
  resume: 'play',
  pause: 'pause',
  skip: 'next',
  stop: 'stop',
};

/**
 * The buttons under the taskbar thumbnail: the session controls that have a
 * symbol everyone reads the same way ("Start a break" has none, so it stays
 * in the tray and the jump list).
 */
export function thumbnailControls(s: TimerStatus): (SessionControl & { glyph: Glyph })[] {
  return sessionControls(s).flatMap((control) => {
    const glyph = GLYPHS[control.command];
    return glyph ? [{ ...control, glyph }] : [];
  });
}

/** One line for the tray tooltip and the window title, in the app's own words. */
export function statusLine(s: TimerStatus): string {
  const left = `${s.minutesLeft} min left`;
  switch (s.phase) {
    case 'running':
      return `${s.isBreak ? 'Break' : 'Focus'}, ${left}`;
    case 'paused':
      if (s.isWaiting) return s.isBreak ? 'Break next' : 'Focus next';
      return `Paused, ${left}`;
    case 'complete':
      return 'Done';
    default:
      return 'Ready';
  }
}

export const windowTitle = (s: TimerStatus) => `Focus Sessions - ${statusLine(s)}`;

export interface TaskbarProgress {
  /** 0 to 1; -1 removes the bar. */
  progress: number;
  mode: 'none' | 'normal' | 'paused';
}

/**
 * The progress bar on the taskbar button: the current segment filling up,
 * yellow while paused, and full yellow while waiting for the user.
 */
export function taskbarProgress(s: TimerStatus): TaskbarProgress {
  if (!isActive(s)) return { progress: -1, mode: 'none' };
  if (s.isWaiting) return { progress: 1, mode: 'paused' };
  // A sliver at the very start, so the bar is there from the first second
  const progress = Math.max(0.01, Math.min(1, s.progress));
  return { progress, mode: s.phase === 'paused' ? 'paused' : 'normal' };
}

/** The flag a jump-list task launches the app with, as `--focus-command=start-focus`. */
export const LAUNCH_FLAG = '--focus-command';

/** Only the two ways to begin can come from a command line. */
const LAUNCH_COMMANDS: readonly TimerCommand[] = ['start-focus', 'start-break'];

/** The command a jump-list task passed, if any. */
export function commandFromArgv(argv: readonly string[]): TimerCommand | null {
  for (const arg of argv) {
    if (!arg.startsWith(`${LAUNCH_FLAG}=`)) continue;
    const value = arg.slice(LAUNCH_FLAG.length + 1) as TimerCommand;
    return LAUNCH_COMMANDS.includes(value) ? value : null;
  }
  return null;
}

/** Quotes an argument for a Windows command line when it needs it. */
const quote = (arg: string) => (/[\s"]/.test(arg) ? `"${arg.replace(/"/g, '\\"')}"` : arg);

export interface JumpListTask {
  program: string;
  arguments: string;
  title: string;
  description: string;
  iconPath: string;
  iconIndex: number;
}

/**
 * The jump list's tasks. `baseArgs` is what must come before the flag: the
 * app's path when running unpackaged (`electron.exe <app> --focus-command=…`),
 * nothing once packaged.
 */
export function jumpListTasks(program: string, baseArgs: readonly string[]): JumpListTask[] {
  const task = (command: TimerCommand, title: string, description: string): JumpListTask => ({
    program,
    arguments: [...baseArgs, `${LAUNCH_FLAG}=${command}`].map(quote).join(' '),
    title,
    description,
    iconPath: program,
    iconIndex: 0,
  });
  return [
    task('start-focus', 'Start focus', 'Start a focus session, or continue the one paused'),
    task('start-break', 'Start a break', 'Take a short break now'),
  ];
}
