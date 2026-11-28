import { describe, expect, it } from 'vitest';
import { ariaShortcut, toolForShortcut } from '@/features/timer/tools';

const key = (k: string, mods: Partial<KeyboardEvent> = { ctrlKey: true }) =>
  new KeyboardEvent('keydown', { key: k, ...mods });

describe('toolForShortcut', () => {
  it('maps Ctrl+1 to Ctrl+4 onto the four tools', () => {
    expect(['1', '2', '3', '4'].map((k) => toolForShortcut(key(k)))).toEqual([0, 1, 2, 3]);
    expect(toolForShortcut(key('2', { metaKey: true }))).toBe(1);
  });

  it('ignores other keys and modifier mixes', () => {
    expect(toolForShortcut(key('5'))).toBeNull();
    expect(toolForShortcut(key('0'))).toBeNull();
    expect(toolForShortcut(key(' '))).toBeNull();
    expect(toolForShortcut(key('1', {}))).toBeNull();
    expect(toolForShortcut(key('1', { ctrlKey: true, shiftKey: true }))).toBeNull();
    expect(toolForShortcut(key('1', { ctrlKey: true, altKey: true }))).toBeNull();
  });
});

describe('ariaShortcut', () => {
  it('spells the modifier as ARIA does', () => expect(ariaShortcut('Ctrl+3')).toBe('Control+3'));
});
