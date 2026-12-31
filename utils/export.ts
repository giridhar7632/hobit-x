import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { getDb } from './database';
import { toLocalDateISO } from './dates';
import { formatHabitSchedule } from './notifications';

export interface ExportHabit {
  id: string;
  name: string;
  frequency?: string | null;
  interval?: number | null;
  target_days?: string | null;
  current_streak?: number | null;
  longest_streak?: number | null;
}

export interface ExportEntry {
  habit_id: string;
  entry_date: string;
  status: string;
  actual_time_minutes?: number | null;
  note?: string | null;
}

/** Quotes a CSV field when it holds a comma, quote or line break. */
export function csvField(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const HEADER = ['Habit', 'Schedule', 'Date', 'Status', 'Minutes', 'Note', 'Current streak', 'Best streak'];

/**
 * One row per logged entry, oldest first. Habits with no entries still get a
 * row so nothing is lost.
 */
export function buildCsv(habits: ExportHabit[], entries: ExportEntry[]): string {
  const byHabit = new Map<string, ExportEntry[]>();
  for (const e of entries) {
    const list = byHabit.get(e.habit_id) ?? [];
    list.push(e);
    byHabit.set(e.habit_id, list);
  }

  const rows: unknown[][] = [HEADER];
  for (const h of habits) {
    const schedule = formatHabitSchedule(h as any);
    const habitCols = [h.name, schedule];
    const streaks = [h.current_streak ?? 0, h.longest_streak ?? 0];
    const list = (byHabit.get(h.id) ?? []).sort((a, b) => a.entry_date.localeCompare(b.entry_date));
    if (list.length === 0) {
      rows.push([...habitCols, '', '', '', '', ...streaks]);
      continue;
    }
    for (const e of list) {
      rows.push([
        ...habitCols,
        toLocalDateISO(e.entry_date) ?? e.entry_date,
        e.status,
        e.actual_time_minutes ?? 0,
        e.note ?? '',
        ...streaks,
      ]);
    }
  }
  return rows.map((r) => r.map(csvField).join(',')).join('\r\n') + '\r\n';
}

/** Writes all habits and entries to a CSV file and opens the share sheet. */
export async function exportDataAsCsv(): Promise<void> {
  const db = await getDb();
  const habits = await db.getAllAsync<ExportHabit>(`SELECT * FROM habits ORDER BY sort_order ASC, created_at ASC`);
  const entries = await db.getAllAsync<ExportEntry>(`SELECT * FROM habit_entries`);
  const csv = buildCsv(habits || [], entries || []);

  const file = new File(Paths.cache, `hobit-export-${toLocalDateISO(new Date().toISOString())}.csv`);
  file.create({ overwrite: true });
  file.write(csv);

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Sharing is not available on this device.');
  }
  await Sharing.shareAsync(file.uri, {
    mimeType: 'text/csv',
    UTI: 'public.comma-separated-values-text',
    dialogTitle: 'Export habits',
  });
}
