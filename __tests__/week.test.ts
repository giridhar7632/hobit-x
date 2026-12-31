import { buildWeek, canGoToNextWeek, mondayOf, weekLabel } from '@/utils/week';

describe('week helpers', () => {
  it('finds Monday, including from a Sunday', () => {
    expect(mondayOf('2026-09-09')).toBe('2026-09-07'); // Wednesday
    expect(mondayOf('2026-09-13')).toBe('2026-09-07'); // Sunday
    expect(mondayOf('2026-09-07')).toBe('2026-09-07');
  });

  it('marks days after today as future', () => {
    const week = buildWeek('2026-09-09', 0);
    expect(week.map((d) => d.dateISO)[0]).toBe('2026-09-07');
    expect(week.filter((d) => d.isFuture).map((d) => d.dateISO)).toEqual([
      '2026-09-10',
      '2026-09-11',
      '2026-09-12',
      '2026-09-13',
    ]);
    expect(week.find((d) => d.isToday)!.dateISO).toBe('2026-09-09');
  });

  it('has no future days in past weeks', () => {
    expect(buildWeek('2026-09-09', -1).some((d) => d.isFuture)).toBe(false);
  });

  it('stops at the current week', () => {
    expect(canGoToNextWeek(-2)).toBe(true);
    expect(canGoToNextWeek(0)).toBe(false);
  });

  it('labels weeks in sentence case', () => {
    expect(weekLabel('2026-09-09', 0)).toBe('This week');
    expect(weekLabel('2026-09-09', -1)).toBe('Last week');
    expect(weekLabel('2026-09-09', -2)).toBe('Aug 24 to Aug 30');
  });
});
