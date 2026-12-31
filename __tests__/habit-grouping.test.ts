import { groupHabitsByTimeOfDay } from '@/utils/habit-grouping';
import { Habit } from '@/utils/types';

const h = (id: string, time_of_day: string | null) => ({ id, time_of_day }) as unknown as Habit;

describe('groupHabitsByTimeOfDay', () => {
  it('puts a multi-time habit once, under its earliest time', () => {
    const g = groupHabitsByTimeOfDay([h('a', JSON.stringify(['evening', 'morning'])), h('b', 'evening')]);
    expect(g.morning.map((x) => x.id)).toEqual(['a']);
    expect(g.evening.map((x) => x.id)).toEqual(['b']);
  });

  it('falls back to anytime', () => {
    const g = groupHabitsByTimeOfDay([h('a', null), h('b', 'anytime')]);
    expect(g.anytime.map((x) => x.id)).toEqual(['a', 'b']);
  });
});
