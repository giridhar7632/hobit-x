import {
  applyClear,
  applyTrack,
  applyUntrack,
  dayStatusAfterUntrack,
  patchCalendarDay,
  patchDayStatus,
  patchHabitInList,
} from '@/utils/optimistic';
import { Habit } from '@/utils/types';

const habit = (over: Partial<Habit> = {}): Habit =>
  ({ id: 'h', name: 'Read', planned_time_minutes: 10, today_completed_count: 0, today_tracked_minutes: 0, ...over }) as Habit;

describe('optimistic habit patches', () => {
  it('track adds a completion and planned minutes', () => {
    expect(applyTrack(habit(), 'Completed')).toMatchObject({ today_completed_count: 1, today_tracked_minutes: 10 });
  });

  it('skip does not change the completion count', () => {
    const h = habit();
    expect(applyTrack(h, 'Skipped')).toBe(h);
  });

  it('untrack never goes below zero', () => {
    expect(applyUntrack(habit({ today_completed_count: 2, today_tracked_minutes: 20 }))).toMatchObject({
      today_completed_count: 1,
      today_tracked_minutes: 10,
    });
    expect(applyUntrack(habit())).toMatchObject({ today_completed_count: 0, today_tracked_minutes: 0 });
  });

  it('clear resets the day', () => {
    expect(applyClear(habit({ today_completed_count: 3 }))).toMatchObject({ today_completed_count: 0 });
  });

  it('patches only the matching habit and leaves missing lists alone', () => {
    const list = [habit({ id: 'a' }), habit({ id: 'b' })];
    const out = patchHabitInList(list, 'b', (h) => applyTrack(h, 'Completed'))!;
    expect(out[0].today_completed_count).toBe(0);
    expect(out[1].today_completed_count).toBe(1);
    expect(patchHabitInList(undefined, 'a', (h) => h)).toBeUndefined();
  });
});

describe('patchDayStatus', () => {
  const days = [
    { date: '2026-09-01', status: 'Completed' },
    { date: '2026-09-03', status: 'Skipped' },
  ];

  it('adds a day in date order', () => {
    expect(patchDayStatus(days, '2026-09-02', 'Completed')!.map((d) => d.date)).toEqual([
      '2026-09-01',
      '2026-09-02',
      '2026-09-03',
    ]);
  });

  it('removes a day with null and keeps Completed over a later skip', () => {
    expect(patchDayStatus(days, '2026-09-01', null)).toEqual([{ date: '2026-09-03', status: 'Skipped' }]);
    expect(patchDayStatus(days, '2026-09-01', 'Skipped')!.find((d) => d.date === '2026-09-01')!.status).toBe('Completed');
  });

  it('keeps a day completed while sessions remain', () => {
    expect(dayStatusAfterUntrack(1)).toBe('Completed');
    expect(dayStatusAfterUntrack(0)).toBeNull();
  });
});

describe('patchCalendarDay', () => {
  const item = (entries: { status: string }[]) => ({
    habit: habit({ id: 'h' }),
    entries: entries as any,
    isCompleted: false,
    isSkipped: false,
    totalTimeMinutes: 0,
  });

  it('track completes a single-session habit', () => {
    expect(patchCalendarDay([item([])], 'h', 'track', 1)![0]).toMatchObject({ isCompleted: true, isSkipped: false });
  });

  it('needs every session for a multi-session habit', () => {
    const out = patchCalendarDay([item([])], 'h', 'track', 2)!;
    expect(out[0].isCompleted).toBe(false);
    expect(patchCalendarDay(out, 'h', 'track', 2)![0].isCompleted).toBe(true);
  });

  it('untrack removes one completion, clear removes all, skip marks skipped', () => {
    const two = item([{ status: 'Completed' }, { status: 'Completed' }]);
    expect(patchCalendarDay([two], 'h', 'untrack', 2)![0].entries).toHaveLength(1);
    expect(patchCalendarDay([two], 'h', 'clear', 2)![0].entries).toHaveLength(0);
    expect(patchCalendarDay([item([])], 'h', 'skip', 1)![0].isSkipped).toBe(true);
  });

  it('leaves other habits alone', () => {
    const other = { ...item([]), habit: habit({ id: 'x' }) };
    expect(patchCalendarDay([other], 'h', 'track', 1)![0]).toBe(other);
  });
});
