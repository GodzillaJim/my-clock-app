import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SHORTCUT_GROUPS, isShortcutsKey } from '@/features/shortcuts';

const group = (title: string) => SHORTCUT_GROUPS.find((g) => g.title === title)!;

describe('SHORTCUT_GROUPS', () => {
  it('lists exactly the global shortcuts the main process registers', () => {
    const main = fs.readFileSync(path.resolve('electron/main/index.ts'), 'utf8');
    const registered = [...main.matchAll(/globalShortcut\.register\('([^']+)'/g)].map((m) => m[1]);
    const listed = group('From any app').shortcuts.map((s) =>
      s.keys.join('+').replace(/^Ctrl\+/, 'CommandOrControl+'),
    );
    expect(listed.sort()).toEqual(registered.sort());
  });

  it('lists Space, then every tool, marking the Dashboard-only one', () => {
    expect(group('Timer and tools').shortcuts[0].keys).toEqual(['Space']);
    expect(group('Timer and tools').shortcuts.slice(1)).toEqual([
      { keys: ['Ctrl', '1'], action: 'Focus' },
      { keys: ['Ctrl', '2'], action: 'Timer' },
      { keys: ['Ctrl', '3'], action: 'Stopwatch' },
      { keys: ['Ctrl', '4'], action: 'Challenges', note: 'Dashboard' },
    ]);
  });
});

describe('isShortcutsKey', () => {
  it('is ? alone', () => {
    expect(isShortcutsKey(new KeyboardEvent('keydown', { key: '?', shiftKey: true }))).toBe(true);
    expect(isShortcutsKey(new KeyboardEvent('keydown', { key: '?', ctrlKey: true }))).toBe(false);
    expect(isShortcutsKey(new KeyboardEvent('keydown', { key: '/' }))).toBe(false);
  });
});
