import { parseTargetDays } from './notifications';

interface FrequencyHabit {
  frequency?: string | null;
  interval?: number | null;
  target_days?: string | null;
}

/** True when the streak counts calendar days (one slot per day). */
export function countsDays(habit: FrequencyHabit | null | undefined): boolean {
  const freq = habit?.frequency || 'daily';
  if (freq === 'daily') return true;
  if (freq === 'interval') return Math.max(1, Number(habit?.interval) || 1) === 1;
  if (freq === 'weekly') {
    const days = parseTargetDays(habit?.target_days);
    return days.length === 0 || days.length === 7;
  }
  return false;
}

/** Short form for badges and stats: "1 day", "5 days", "4 in a row". */
export function formatStreak(habit: FrequencyHabit | null | undefined, n: number): string {
  const count = Math.max(0, Math.floor(n || 0));
  if (countsDays(habit)) return `${count} ${count === 1 ? 'day' : 'days'}`;
  return `${count} in a row`;
}

/** Sentence form: "5 days in a row", "1 day in a row", "4 times in a row". */
export function formatStreakSentence(habit: FrequencyHabit | null | undefined, n: number): string {
  const count = Math.max(0, Math.floor(n || 0));
  if (countsDays(habit)) return `${count} ${count === 1 ? 'day' : 'days'} in a row`;
  return `${count} ${count === 1 ? 'time' : 'times'} in a row`;
}

/** Screen reader label for a streak badge. */
export function streakAccessibilityLabel(habit: FrequencyHabit | null | undefined, n: number): string {
  return `Streak, ${formatStreakSentence(habit, n)}`;
}
