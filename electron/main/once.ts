import fs from 'node:fs';
import path from 'node:path';

/**
 * Runs `action` the first time only, ever: a marker file named `name` in `dir`
 * remembers that it ran. If the marker can't be written, the action is skipped
 * rather than risk repeating it on every call.
 */
export function onceEver(dir: string, name: string, action: () => void): void {
  const marker = path.join(dir, name);
  if (fs.existsSync(marker)) return;
  try {
    fs.writeFileSync(marker, new Date().toISOString());
  } catch {
    return;
  }
  action();
}
