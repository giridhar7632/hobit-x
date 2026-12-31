import { addDays, parseLocalDate, toLocalDateISO } from './dates';
import { makeScheduleChecker } from './streaks';
import { mondayOf } from './week';

export type HeatmapCellState =
  /** Completed. */
  | 'done'
  /** Skipped on purpose. */
  | 'skipped'
  /** Some time logged, but not enough to complete. */
  | 'partial'
  /** Scheduled in the past and nothing logged. */
  | 'missed'
  /** Scheduled today and not logged yet. */
  | 'pending'
  /** Not a scheduled day (or before the habit started). */
  | 'off'
  /** After today. */
  | 'future';

export interface HeatmapCell {
  date: string;
  state: HeatmapCellState;
  scheduled: boolean;
  /** Can the user log or change this day? */
  actionable: boolean;
}

export interface HeatmapColumn {
  /** Monday of the week. */
  weekStart: string;
  /** Short month name when this week contains the 1st of a month (or is the first column). */
  monthLabel: string | null;
  cells: HeatmapCell[];
}

interface HeatmapHabit {
  frequency?: string | null;
  target_days?: string | null;
  interval?: number | null;
  start_date?: string | null;
  end_date?: string | null;
  created_at?: string | null;
}

const STATUS_TO_STATE: Record<string, HeatmapCellState> = {
  Completed: 'done',
  Skipped: 'skipped',
  Partial: 'partial',
};

/**
 * Lays days out as calendar weeks (Monday to Sunday), oldest column first.
 * Off days stay in place so rows always line up with weekdays.
 */
export function buildHeatmapGrid(
  habit: HeatmapHabit,
  statuses: { date: string; status: string }[],
  todayISO: string,
  weeks = 14
): HeatmapColumn[] {
  const byDate = new Map(statuses.map((s) => [s.date, s.status]));
  const isScheduled = makeScheduleChecker(habit);
  const startISO = toLocalDateISO(habit.start_date) ?? toLocalDateISO(habit.created_at);
  const firstMonday = addDays(mondayOf(todayISO), -(weeks - 1) * 7);

  const columns: HeatmapColumn[] = [];
  for (let w = 0; w < weeks; w++) {
    const weekStart = addDays(firstMonday, w * 7);
    const cells: HeatmapCell[] = [];
    let monthLabel: string | null = null;

    for (let d = 0; d < 7; d++) {
      const date = addDays(weekStart, d);
      if (date.endsWith('-01') || (w === 0 && d === 0)) {
        monthLabel = parseLocalDate(date).toLocaleDateString('en-US', { month: 'short' });
      }

      const scheduled = isScheduled(date);
      const logged = byDate.get(date);
      const beforeStart = !!startISO && date < startISO;
      let state: HeatmapCellState;

      if (date > todayISO) state = 'future';
      else if (logged && STATUS_TO_STATE[logged]) state = STATUS_TO_STATE[logged];
      else if (!scheduled || beforeStart) state = 'off';
      else if (date === todayISO) state = 'pending';
      else state = 'missed';

      cells.push({ date, state, scheduled: scheduled && !beforeStart, actionable: date <= todayISO && !beforeStart });
    }
    columns.push({ weekStart, monthLabel, cells });
  }
  return columns;
}

export const HEATMAP_STATE_LABEL: Record<HeatmapCellState, string> = {
  done: 'done',
  skipped: 'skipped',
  partial: 'partly done',
  missed: 'missed',
  pending: 'not done yet',
  off: 'not scheduled',
  future: 'upcoming',
};
