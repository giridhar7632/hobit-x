import {
  addDays,
  diffDays,
  formatLocalDate,
  isOnLocalDate,
  localDateToEntryTimestamp,
  parseLocalDate,
  toLocalDateISO,
} from '@/utils/dates';

describe('dates', () => {
  it('formats and parses local dates', () => {
    expect(formatLocalDate(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(formatLocalDate(parseLocalDate('2026-03-09'))).toBe('2026-03-09');
  });

  it('adds days across month and year ends', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('counts whole days regardless of DST', () => {
    expect(diffDays('2026-03-01', '2026-04-01')).toBe(31);
    expect(diffDays('2026-11-01', '2026-10-25')).toBe(-7);
  });

  it('converts stored timestamps to the local date', () => {
    const local = new Date(2026, 8, 2, 0, 30);
    expect(toLocalDateISO(local.toISOString())).toBe('2026-09-02');
    expect(toLocalDateISO('2026-09-02')).toBe('2026-09-02');
    expect(toLocalDateISO(null)).toBeNull();
    expect(toLocalDateISO('not a date')).toBeNull();
  });

  it('stores backfills at local noon so the date survives', () => {
    expect(toLocalDateISO(localDateToEntryTimestamp('2026-09-03'))).toBe('2026-09-03');
    expect(isOnLocalDate(localDateToEntryTimestamp('2026-09-03'), '2026-09-03')).toBe(true);
  });
});
