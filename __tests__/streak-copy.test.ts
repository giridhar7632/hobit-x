import { formatStreak, formatStreakSentence, streakAccessibilityLabel } from '@/utils/streak-copy';

const daily = { frequency: 'daily' };
const every3 = { frequency: 'interval', interval: 3 };
const every1 = { frequency: 'interval', interval: 1 };
const mwf = { frequency: 'weekly', target_days: JSON.stringify([1, 3, 5]) };
const allWeek = { frequency: 'weekly', target_days: JSON.stringify([0, 1, 2, 3, 4, 5, 6]) };

describe('formatStreak', () => {
  it('uses days for daily schedules', () => {
    expect(formatStreak(daily, 0)).toBe('0 days');
    expect(formatStreak(daily, 1)).toBe('1 day');
    expect(formatStreak(daily, 5)).toBe('5 days');
    expect(formatStreak(every1, 2)).toBe('2 days');
    expect(formatStreak(allWeek, 3)).toBe('3 days');
  });

  it('uses "in a row" for other schedules', () => {
    expect(formatStreak(every3, 4)).toBe('4 in a row');
    expect(formatStreak(mwf, 1)).toBe('1 in a row');
  });

  it('treats a missing habit as daily and clamps bad input', () => {
    expect(formatStreak(null, 2)).toBe('2 days');
    expect(formatStreak(daily, -3)).toBe('0 days');
  });
});

describe('formatStreakSentence', () => {
  it('pluralises correctly', () => {
    expect(formatStreakSentence(daily, 1)).toBe('1 day in a row');
    expect(formatStreakSentence(daily, 7)).toBe('7 days in a row');
    expect(formatStreakSentence(every3, 1)).toBe('1 time in a row');
    expect(formatStreakSentence(every3, 4)).toBe('4 times in a row');
  });

  it('builds the screen reader label', () => {
    expect(streakAccessibilityLabel(every3, 4)).toBe('Streak, 4 times in a row');
  });
});
