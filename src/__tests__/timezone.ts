import { afterEach, beforeEach } from 'vitest';

/**
 * Runs every test in the enclosing `describe` (or file) with the process's local
 * timezone set to `tz`, an IANA name such as `America/Los_Angeles`. Node picks
 * up a change to `TZ` at once, so `Date` and `Intl` follow it.
 */
export function useTimezone(tz: string): void {
  let saved: string | undefined;
  beforeEach(() => {
    saved = process.env.TZ;
    process.env.TZ = tz;
  });
  afterEach(() => {
    if (saved === undefined) delete process.env.TZ;
    else process.env.TZ = saved;
  });
}
