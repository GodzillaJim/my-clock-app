import { describe, expect, it } from 'vitest';
import { RETENTION_DAYS, retentionCutoff } from '../electron/main/database/retention';
import { useTimezone } from '../src/__tests__/timezone';

describe('retentionCutoff', () => {
  useTimezone('UTC');

  it('is exactly RETENTION_DAYS before now', () => {
    const now = new Date('2026-06-15T12:00:00Z');
    const { timestamp, date } = retentionCutoff(now);

    expect(RETENTION_DAYS).toBe(90);
    expect(now.getTime() - timestamp).toBe(90 * 24 * 60 * 60 * 1000);
    expect(date).toBe('2026-03-17');
  });
});

describe('retentionCutoff date', () => {
  const now = new Date('2027-01-01T00:30:00Z'); // cutoff: 2026-10-03T00:30Z

  describe('in California', () => {
    useTimezone('America/Los_Angeles');
    it('is the local date, matching how created_date is written', () => {
      expect(retentionCutoff(now).date).toBe('2026-10-02'); // 17:30 on Oct 2
    });
  });

  describe('in Nairobi', () => {
    useTimezone('Africa/Nairobi');
    it('is the local date, matching how created_date is written', () => {
      expect(retentionCutoff(now).date).toBe('2026-10-03'); // 03:30 on Oct 3
    });
  });
});
