jest.mock('expo-file-system', () => ({ File: jest.fn(), Paths: {} }));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn(), isAvailableAsync: jest.fn() }));

import { buildCsv, csvField } from '@/utils/export';

describe('csvField', () => {
  it('quotes only when needed and escapes quotes', () => {
    expect(csvField('Read')).toBe('Read');
    expect(csvField('Read, then sleep')).toBe('"Read, then sleep"');
    expect(csvField('Say "hi"')).toBe('"Say ""hi"""');
    expect(csvField('two\nlines')).toBe('"two\nlines"');
    expect(csvField(null)).toBe('');
    expect(csvField(0)).toBe('0');
  });
});

describe('buildCsv', () => {
  const habits = [
    { id: 'a', name: 'Read, daily', frequency: 'daily', current_streak: 2, longest_streak: 5 },
    { id: 'b', name: 'Run', frequency: 'interval', interval: 3, current_streak: 0, longest_streak: 0 },
  ];
  const entries = [
    { habit_id: 'a', entry_date: '2026-09-02', status: 'Completed', actual_time_minutes: 10, note: 'good "one"' },
    { habit_id: 'a', entry_date: '2026-09-01', status: 'Skipped', actual_time_minutes: 0, note: null },
  ];

  it('writes a header, one row per entry oldest first, and keeps habits with no entries', () => {
    const lines = buildCsv(habits, entries).trimEnd().split('\r\n');
    expect(lines[0]).toBe('Habit,Schedule,Date,Status,Minutes,Note,Current streak,Best streak');
    expect(lines[1]).toBe('"Read, daily",Every day,2026-09-01,Skipped,0,,2,5');
    expect(lines[2]).toBe('"Read, daily",Every day,2026-09-02,Completed,10,"good ""one""",2,5');
    expect(lines[3]).toBe('Run,Every 3 days,,,,,0,0');
    expect(lines).toHaveLength(4);
  });
});
