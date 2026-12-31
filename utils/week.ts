import { addDays, parseLocalDate } from './dates';

export interface WeekDay {
  dateISO: string;
  dayNumber: number;
  /** "MON", "TUE"... */
  dayLabel: string;
  /** "Monday, September 7" for screen readers. */
  fullLabel: string;
  isToday: boolean;
  /** Future days can't be selected: nothing can be logged for them yet. */
  isFuture: boolean;
}

/** Monday of the week containing dateISO. */
export function mondayOf(dateISO: string): string {
  const day = parseLocalDate(dateISO).getDay();
  return addDays(dateISO, day === 0 ? -6 : 1 - day);
}

export function buildWeek(todayISO: string, weekOffset: number): WeekDay[] {
  const monday = addDays(mondayOf(todayISO), weekOffset * 7);
  return Array.from({ length: 7 }, (_, i) => {
    const dateISO = addDays(monday, i);
    const d = parseLocalDate(dateISO);
    return {
      dateISO,
      dayNumber: d.getDate(),
      dayLabel: d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase().slice(0, 3),
      fullLabel: d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }),
      isToday: dateISO === todayISO,
      isFuture: dateISO > todayISO,
    };
  });
}

/** The current week is the latest one you can browse to. */
export function canGoToNextWeek(weekOffset: number): boolean {
  return weekOffset < 0;
}

export function weekLabel(todayISO: string, weekOffset: number): string {
  if (weekOffset === 0) return 'This week';
  if (weekOffset === -1) return 'Last week';
  const monday = addDays(mondayOf(todayISO), weekOffset * 7);
  const fmt = (iso: string) => parseLocalDate(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `${fmt(monday)} to ${fmt(addDays(monday, 6))}`;
}
