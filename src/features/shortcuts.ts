import { TOOLS } from '@/features/timer/tools';

export interface Shortcut {
  /** The keys pressed together, as printed on the keyboard. */
  keys: string[];
  action: string;
  /** Where it works, when not everywhere. */
  note?: string;
}

export interface ShortcutGroup {
  title: string;
  shortcuts: Shortcut[];
}

/** The shortcut that opens the list itself. */
export const isShortcutsKey = (event: KeyboardEvent) =>
  event.key === '?' && !event.ctrlKey && !event.metaKey && !event.altKey;

/**
 * Every keyboard shortcut, as the Keyboard shortcuts dialog lists them. The
 * global ones are registered in `electron/main/index.ts`; a test keeps the two
 * in step.
 */
export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'Timer and tools',
    shortcuts: [
      { keys: ['Space'], action: 'Start, pause or resume focus' },
      ...TOOLS.map((tool) => ({
        keys: tool.shortcut.split('+'),
        action: tool.label,
        ...(tool.label === 'Challenges' && { note: 'Dashboard' }),
      })),
    ],
  },
  {
    title: 'Windows',
    shortcuts: [
      { keys: ['Ctrl', 'H'], action: 'History' },
      { keys: ['Ctrl', 'S'], action: 'Settings' },
      { keys: ['?'], action: 'Keyboard shortcuts' },
      { keys: ['Esc'], action: 'Close' },
    ],
  },
  {
    title: 'From any app',
    shortcuts: [
      { keys: ['Ctrl', 'Shift', 'Alt', 'S'], action: 'Start or resume focus' },
      { keys: ['Ctrl', 'Shift', 'Alt', 'T'], action: 'Bring Focus Sessions to the front' },
    ],
  },
];
