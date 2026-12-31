import { parseTimesOfDay, TimeOfDay } from './notifications';
import { Habit } from './types';

const SECTION_ORDER: TimeOfDay[] = ['morning', 'afternoon', 'evening', 'anytime'];

/**
 * Groups habits by their earliest time of day. A habit set for several
 * times appears once; its circle shows progress like "1/2".
 */
export function groupHabitsByTimeOfDay(habits: Habit[]): Record<TimeOfDay, Habit[]> {
  const map: Record<TimeOfDay, Habit[]> = { morning: [], afternoon: [], evening: [], anytime: [] };
  for (const habit of habits) {
    const times = parseTimesOfDay(habit.time_of_day);
    const first = SECTION_ORDER.find((k) => times.includes(k)) ?? 'anytime';
    map[first].push(habit);
  }
  return map;
}
