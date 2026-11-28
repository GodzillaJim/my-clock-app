import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onceEver } from '../electron/main/once';

let dir: string;
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('onceEver', () => {
  it('runs the first time only, also across restarts', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'focus-once-'));
    const action = vi.fn();
    onceEver(dir, 'hint', action);
    onceEver(dir, 'hint', action);
    expect(action).toHaveBeenCalledOnce();
    expect(fs.existsSync(path.join(dir, 'hint'))).toBe(true);
  });

  it('skips the action when the marker cannot be written', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'focus-once-'));
    const action = vi.fn();
    onceEver(path.join(dir, 'missing'), 'hint', action);
    expect(action).not.toHaveBeenCalled();
  });
});
