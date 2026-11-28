/**
 * The app's tools, in shortcut order: Ctrl+1 opens the first. A tool is its
 * index here, as `currentTool` in the app and the Dashboard.
 */
export const TOOLS = [
  { label: 'Focus', shortcut: 'Ctrl+1' },
  { label: 'Timer', shortcut: 'Ctrl+2' },
  { label: 'Stopwatch', shortcut: 'Ctrl+3' },
  { label: 'Challenges', shortcut: 'Ctrl+4' },
] as const;

/** Zen offers the three timers; Challenges lives in the Dashboard. */
export const ZEN_TOOL_COUNT = 3;

/** The tool a Ctrl+number shortcut opens, or null when the key is not one. */
export function toolForShortcut(event: KeyboardEvent): number | null {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return null;
  const n = Number(event.key);
  return Number.isInteger(n) && n >= 1 && n <= TOOLS.length ? n - 1 : null;
}

/** The ARIA keyshortcuts value for a shortcut written as "Ctrl+1". */
export const ariaShortcut = (shortcut: string) => shortcut.replace('Ctrl', 'Control');
