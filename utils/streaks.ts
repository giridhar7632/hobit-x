import { addDays, diffDays, parseLocalDate, toLocalDateISO } from './dates';
import { parseTargetDays } from './notifications';

/**
 * Streak rules (strict):
 *  - Each scheduled date is a "slot". A slot is covered by any log made after
 *    the previous slot, up to and including the slot itself. So a log on an
 *    off day counts toward the next scheduled date.
 *  - Completed covers the slot (+1).
 *  - Skipped or Partial passes through (streak unchanged).
 *  - Nothing logged, or Missed, breaks the streak (back to 0).
 *  - Today's slot never breaks the streak while today is still running.
 */

export type DayStatus = 'Completed' | 'Skipped' | 'Missed';

interface ScheduleHabit {
  frequency?: string | null;
  target_days?: string | null;
  interval?: number | null;
  start_date?: string | null;
  end_date?: string | null;
}

export function makeScheduleChecker(habit: ScheduleHabit): (dateISO: string) => boolean {
  const startISO = toLocalDateISO(habit.start_date);
  const endISO = toLocalDateISO(habit.end_date);
  const freq = habit.frequency || 'daily';
  const weekDays = freq === 'weekly' ? parseTargetDays(habit.target_days) : [];
  const interval = Math.max(1, Number(habit.interval) || 1);
  const monthDay = startISO ? parseLocalDate(startISO).getDate() : 1;

  return (dateISO: string) => {
    if (startISO && dateISO < startISO) return false;
    if (endISO && dateISO > endISO) return false;

    if (freq === 'weekly') {
      if (weekDays.length === 0) return true;
      return weekDays.includes(parseLocalDate(dateISO).getDay());
    }
    if (freq === 'interval') {
      if (interval <= 1) return true;
      const diff = diffDays(startISO ?? dateISO, dateISO);
      return diff >= 0 && diff % interval === 0;
    }
    if (freq === 'monthly') {
      return parseLocalDate(dateISO).getDate() === monthDay;
    }
    return true;
  };
}

export function isHabitScheduledForDate(habit: ScheduleHabit, dateISO: string): boolean {
  return makeScheduleChecker(habit)(dateISO);
}

/** Collapses a day's entries into one status. Completed wins, then Missed. */
export function mergeDayStatus(current: DayStatus | undefined, entryStatus: string): DayStatus {
  const next: DayStatus =
    entryStatus === 'Completed' ? 'Completed' : entryStatus === 'Missed' ? 'Missed' : 'Skipped';
  if (!current) return next;
  if (current === 'Completed' || next === 'Completed') return 'Completed';
  if (current === 'Missed' || next === 'Missed') return 'Missed';
  return 'Skipped';
}

export interface StreakResult {
  current: number;
  longest: number;
  /** Streak value after the slot each logged date belongs to. */
  streakByDate: Record<string, number>;
}

export function computeStreak(
  habit: ScheduleHabit,
  days: Map<string, DayStatus>,
  todayISO: string
): StreakResult {
  const logged = [...days.keys()].filter((d) => d <= todayISO).sort();
  const streakByDate: Record<string, number> = {};
  if (logged.length === 0) return { current: 0, longest: 0, streakByDate };

  const isScheduled = makeScheduleChecker(habit);
  let run = 0;
  let longest = 0;
  let hasCompleted = false;
  let hasMissed = false;
  let hasSkipped = false;
  let windowDates: string[] = [];

  const closeWindow = () => {
    for (const d of windowDates) streakByDate[d] = run;
    longest = Math.max(longest, run);
    hasCompleted = hasMissed = hasSkipped = false;
    windowDates = [];
  };

  for (let d = logged[0]; d <= todayISO; d = addDays(d, 1)) {
    const status = days.get(d);
    if (status) {
      windowDates.push(d);
      if (status === 'Completed') hasCompleted = true;
      else if (status === 'Missed') hasMissed = true;
      else hasSkipped = true;
    }

    if (!isScheduled(d)) continue;

    const isToday = d === todayISO;
    if (hasCompleted) {
      run += 1;
    } else if (hasMissed) {
      run = 0;
    } else if (hasSkipped) {
      // passes through
    } else if (isToday) {
      // today's slot is still open; leave the window for the final step
      continue;
    } else {
      run = 0;
    }
    closeWindow();
  }

  // Logs after the last closed slot cover the next (future) slot.
  if (windowDates.length > 0) {
    if (hasCompleted) run += 1;
    else if (hasMissed) run = 0;
    closeWindow();
  }

  return { current: run, longest, streakByDate };
}
