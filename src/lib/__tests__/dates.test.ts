import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, localDate, startOfLocalDay } from '../dates';
import { useTimezone } from '@/__tests__/timezone';

const at = (iso: string) => Date.parse(iso);

describe('localDate in California (UTC-8, UTC-7 in summer)', () => {
  useTimezone('America/Los_Angeles');

  it('keeps an evening session on its own day, not tomorrow (UTC)', () => {
    // 17:30 on March 3 in California is already March 4 in UTC
    expect(localDate(at('2026-03-04T01:30:00Z'))).toBe('2026-03-03');
    expect(new Date(at('2026-03-04T01:30:00Z')).toISOString().slice(0, 10)).toBe('2026-03-04');
  });

  it('turns over at local midnight', () => {
    expect(localDate(at('2026-03-04T07:59:59.999Z'))).toBe('2026-03-03'); // 23:59:59.999
    expect(localDate(at('2026-03-04T08:00:00Z'))).toBe('2026-03-04'); // 00:00
  });

  it('follows daylight saving time', () => {
    // Midnight is 07:00 UTC in summer
    expect(localDate(at('2026-07-01T06:59:00Z'))).toBe('2026-06-30');
    expect(localDate(at('2026-07-01T07:00:00Z'))).toBe('2026-07-01');
  });

  it('accepts a Date and defaults to now', () => {
    expect(localDate(new Date(at('2026-03-04T01:30:00Z')))).toBe('2026-03-03');
    expect(localDate()).toBe(localDate(Date.now()));
  });

  it('starts a day at local midnight', () => {
    expect(startOfLocalDay('2026-03-03').toISOString()).toBe('2026-03-03T08:00:00.000Z');
    expect(localDate(startOfLocalDay('2026-03-03'))).toBe('2026-03-03');
  });

  it('adds whole calendar days across the spring-forward change', () => {
    // March 8, 2026 is 23 hours long here, November 1 is 25: each is still one day
    expect(addDays('2026-03-07', 1)).toBe('2026-03-08');
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09');
    expect(addDays('2026-11-01', 1)).toBe('2026-11-02');
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2);
  });
});

describe('localDate in Nairobi (UTC+3)', () => {
  useTimezone('Africa/Nairobi');

  it('keeps an early-morning session on its own day, not yesterday (UTC)', () => {
    // 01:00 on March 4 in Nairobi is still March 3 in UTC
    expect(localDate(at('2026-03-03T22:00:00Z'))).toBe('2026-03-04');
  });

  it('turns over at local midnight', () => {
    expect(localDate(at('2026-03-03T20:59:59.999Z'))).toBe('2026-03-03');
    expect(localDate(at('2026-03-03T21:00:00Z'))).toBe('2026-03-04');
    expect(startOfLocalDay('2026-03-04').toISOString()).toBe('2026-03-03T21:00:00.000Z');
  });
});

describe('calendar arithmetic', () => {
  it('moves across month and year ends, both ways', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(addDays('2026-03-10', 0)).toBe('2026-03-10');
    expect(addDays('2026-03-10', -90)).toBe('2025-12-10');
  });

  it('counts the days between two dates', () => {
    expect(daysBetween('2026-03-10', '2026-03-10')).toBe(0);
    expect(daysBetween('2026-02-28', '2026-03-01')).toBe(1);
    expect(daysBetween('2026-03-01', '2026-02-28')).toBe(-1);
    expect(daysBetween('2025-12-31', '2027-01-01')).toBe(366);
  });
});
