/**
 * Pure helpers that predict what a track/untrack does to cached query data,
 * so the UI can update before the database write finishes.
 */
import { Habit, HabitEntry } from './types';

export type TrackStatus = 'Completed' | 'Skipped';

export interface DayStatusEntry {
  date: string;
  status: string;
}

export function applyTrack(habit: Habit, status: TrackStatus): Habit {
  if (status !== 'Completed') return habit;
  return {
    ...habit,
    today_completed_count: (habit.today_completed_count || 0) + 1,
    today_tracked_minutes: (habit.today_tracked_minutes || 0) + (habit.planned_time_minutes || 0),
  };
}

export function applyUntrack(habit: Habit): Habit {
  return {
    ...habit,
    today_completed_count: Math.max(0, (habit.today_completed_count || 0) - 1),
    today_tracked_minutes: Math.max(0, (habit.today_tracked_minutes || 0) - (habit.planned_time_minutes || 0)),
  };
}

export function applyClear(habit: Habit): Habit {
  return { ...habit, today_completed_count: 0, today_tracked_minutes: 0 };
}

export function patchHabitInList(
  list: Habit[] | undefined,
  habitId: string,
  patch: (h: Habit) => Habit
): Habit[] | undefined {
  if (!list) return list;
  return list.map((h) => (h.id === habitId ? patch(h) : h));
}

/** Sets (or with status null, removes) one day in the heatmap status list. */
export function patchDayStatus(
  list: DayStatusEntry[] | undefined,
  dateISO: string,
  status: string | null
): DayStatusEntry[] | undefined {
  if (!list) return list;
  const rest = list.filter((d) => d.date !== dateISO);
  if (status === null) return rest;
  // Completed wins over Skipped when both exist on a day.
  const existing = list.find((d) => d.date === dateISO);
  const next = existing?.status === 'Completed' && status === 'Skipped' ? 'Completed' : status;
  return [...rest, { date: dateISO, status: next }].sort((a, b) => a.date.localeCompare(b.date));
}

/** Day status after removing one completion, given how many remain. */
export function dayStatusAfterUntrack(remainingCompleted: number): string | null {
  return remainingCompleted > 0 ? 'Completed' : null;
}

export interface CalendarDayItem {
  habit: Habit;
  entries: HabitEntry[];
  isCompleted: boolean;
  isSkipped: boolean;
  totalTimeMinutes: number;
}

export type DayChange = 'track' | 'skip' | 'untrack' | 'clear';

/** Applies one change to the calendar's list for a day and recomputes its flags. */
export function patchCalendarDay(
  list: CalendarDayItem[] | undefined,
  habitId: string,
  change: DayChange,
  totalReminders: number
): CalendarDayItem[] | undefined {
  if (!list) return list;
  return list.map((item) => {
    if (item.habit.id !== habitId) return item;
    let entries = item.entries;
    if (change === 'clear') entries = [];
    else if (change === 'track' || change === 'skip') {
      entries = [
        ...entries,
        {
          id: `optimistic-${entries.length}`,
          habit_id: habitId,
          status: change === 'track' ? 'Completed' : 'Skipped',
          actual_time_minutes: 0,
        } as HabitEntry,
      ];
    } else {
      const idx = entries.map((e) => e.status).lastIndexOf('Completed');
      if (idx >= 0) entries = entries.filter((_, i) => i !== idx);
    }
    const completed = entries.filter((e) => e.status === 'Completed').length;
    return {
      ...item,
      entries,
      isCompleted: totalReminders > 0 && completed >= totalReminders,
      isSkipped: entries.some((e) => e.status === 'Skipped'),
    };
  });
}
