import { CustomAlert as Alert } from "@/utils/custom-alert";
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import { getDb } from './database';
import { getLocalDateISO, toLocalDateISO } from './dates';
import { cancelHabitNotifications, getHabitTotalReminders } from './notifications';
import { computeStreak, DayStatus, isHabitScheduledForDate, mergeDayStatus } from './streaks';
import { Habit, HabitEntry } from "./types";

export { isHabitScheduledForDate };

type Db = Awaited<ReturnType<typeof getDb>>;

/**
 * Rebuilds current_streak, longest_streak, last_completed_date and
 * last_active_date for one habit from its full entry history.
 * Does not open a transaction, so it is safe to call inside one.
 */
export async function recomputeHabitStats(habitId: string, dbArg?: Db) {
  const db = dbArg ?? (await getDb());
  const habit: any = await db.getFirstAsync(`SELECT * FROM habits WHERE id = ?`, [habitId]);
  if (!habit) return null;

  const entries = await db.getAllAsync<{ id: string; entry_date: string; status: string }>(
    `SELECT id, entry_date, status FROM habit_entries WHERE habit_id = ?`,
    [habitId]
  );

  const totalReminders = getHabitTotalReminders(habit);
  const days = new Map<string, DayStatus>();
  const completedPerDay = new Map<string, { count: number; latest: string }>();
  let lastActive: string | null = null;

  for (const e of entries || []) {
    const day = toLocalDateISO(e.entry_date);
    if (!day) continue;
    days.set(day, mergeDayStatus(days.get(day), e.status));

    if (e.status !== 'Missed' && (!lastActive || new Date(e.entry_date) > new Date(lastActive))) {
      lastActive = e.entry_date;
    }
    if (e.status === 'Completed') {
      const prev = completedPerDay.get(day);
      const latest = !prev || new Date(e.entry_date) > new Date(prev.latest) ? e.entry_date : prev.latest;
      completedPerDay.set(day, { count: (prev?.count ?? 0) + 1, latest });
    }
  }

  let lastCompleted: string | null = null;
  let lastCompletedDay = '';
  for (const [day, info] of completedPerDay) {
    if (info.count >= totalReminders && day > lastCompletedDay) {
      lastCompletedDay = day;
      lastCompleted = info.latest;
    }
  }

  const result = computeStreak(habit, days, getLocalDateISO());

  await db.runAsync(
    `UPDATE habits
     SET current_streak = ?, longest_streak = ?, last_completed_date = ?, last_active_date = ?
     WHERE id = ?`,
    [result.current, result.longest, lastCompleted, lastActive, habitId]
  );

  return { ...result, lastCompleted, lastActive };
}

/** Recomputes stats for every habit. Run at startup, on foreground and after a cloud pull. */
export async function recomputeAllHabitStats() {
  if (Platform.OS === 'web') return;
  try {
    const db = await getDb();
    const habits = await db.getAllAsync<{ id: string }>(`SELECT id FROM habits`);
    for (const h of habits || []) {
      await recomputeHabitStats(h.id, db);
    }
  } catch (error) {
    console.error('Error recomputing habit stats:', error);
  }
}

export async function getHabits(dateISO?: string): Promise<Habit[]> {
  const db = await getDb();
  const targetDateISO = dateISO || getLocalDateISO();
  try {
    const result = await db.getAllAsync<Habit>(
      `SELECT 
         h.*,
         COALESCE((
           SELECT COUNT(*) 
           FROM habit_entries he 
           WHERE he.habit_id = h.id 
             AND DATE(he.entry_date, 'localtime') = ? 
             AND he.status = 'Completed'
         ), 0) AS today_completed_count,
         COALESCE((
           SELECT SUM(he.actual_time_minutes) 
           FROM habit_entries he 
           WHERE he.habit_id = h.id 
             AND DATE(he.entry_date, 'localtime') = ?
         ), 0) AS today_tracked_minutes
       FROM habits h
       ORDER BY h.sort_order ASC, h.created_at DESC`,
      [targetDateISO, targetDateISO]
    );
    return result || [];
  } catch (error: any) {
    Alert.alert('Error fetching habits', error.message);
    return [];
  }
}

export async function getHabitById(habitId: string): Promise<Habit | null> {
  const db = await getDb();
  const todayISO = getLocalDateISO();
  try {
    const result = await db.getFirstAsync<Habit>(
      `SELECT 
         h.*,
         COALESCE((
           SELECT COUNT(*) 
           FROM habit_entries he 
           WHERE he.habit_id = h.id 
             AND DATE(he.entry_date, 'localtime') = ? 
             AND he.status = 'Completed'
         ), 0) AS today_completed_count,
         COALESCE((
           SELECT SUM(he.actual_time_minutes) 
           FROM habit_entries he 
           WHERE he.habit_id = h.id 
             AND DATE(he.entry_date, 'localtime') = ?
         ), 0) AS today_tracked_minutes
       FROM habits h
       WHERE h.id = ?`,
      [todayISO, todayISO, habitId]
    );
    return result || null;
  } catch (error: any) {
    Alert.alert('Error fetching habit', error.message);
    return null;
  }
}

export async function getHabitActivity(habitId: string, limit = 5): Promise<HabitEntry[]> {
  const db = await getDb();
  try {
    const result = await db.getAllAsync<HabitEntry>(
      `SELECT id, habit_id, user_id, entry_date, status, actual_time_minutes, points, streak_on_day, note
       FROM habit_entries
       WHERE habit_id = ?
       ORDER BY entry_date DESC
       LIMIT ?`,
      [habitId, limit]
    );
    return result || [];
  } catch (error: any) {
    Alert.alert('Error fetching habit activity', error.message);
    return [];
  }
}

export async function getHabitActivitySummary(habitId: string) {
  const db = await getDb();
  try {
    const rows = await db.getAllAsync(
      `SELECT entry_date, total_time_minutes
       FROM habit_entries_summary
       WHERE habit_id = ?
       ORDER BY entry_date DESC`,
      [habitId]
    );

    return rows.map((d: any) => ({
      date: d.entry_date,
      count: d.total_time_minutes,
    }));
  } catch (error: any) {
    Alert.alert('Error fetching habit activity summary', error.message);
    return [];
  }
}

export async function getHabitCompletedDates(habitId: string): Promise<{ date: string; status: string }[]> {
  const db = await getDb();
  try {
    const rows = await db.getAllAsync<{ entry_date: string; status: string }>(
      `SELECT DATE(entry_date, 'localtime') as entry_date,
              CASE 
                WHEN SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) > 0 THEN 'Completed'
                WHEN SUM(CASE WHEN status = 'Skipped' THEN 1 ELSE 0 END) > 0 THEN 'Skipped'
                ELSE 'Partial'
              END as status
       FROM habit_entries
       WHERE habit_id = ? AND status IN ('Completed', 'Skipped', 'Partial')
       GROUP BY DATE(entry_date, 'localtime')
       ORDER BY entry_date ASC`,
      [habitId]
    );
    return rows.map(r => ({ date: r.entry_date, status: r.status })) || [];
  } catch (error: any) {
    Alert.alert('Error fetching completed dates', error.message);
    return [];
  }
}

export async function createHabit(habitData: any) {
  const db = await getDb();
  try {
    const fullHabit = {
      id: habitData.id || Crypto.randomUUID(),
      user_id: habitData.user_id || null,
      name: habitData.name,
      description: habitData.description || null,
      color: habitData.color || 'purple',
      time_spent: habitData.time_spent || 0,
      planned_time_minutes: habitData.planned_time_minutes || 0,
      frequency: habitData.frequency || 'daily',
      target_days: typeof habitData.target_days === 'string' ? habitData.target_days : JSON.stringify(habitData.target_days || []),
      interval: habitData.interval || 1,
      start_date: habitData.start_date || new Date().toISOString(),
      end_date: habitData.end_date || null,
      created_at: habitData.created_at || new Date().toISOString(),
      updated_at: null,
      notify: habitData.notify ?? 0,
      notify_time: habitData.notify_time || null,
      base_points: habitData.base_points ?? 15,
      total_points: habitData.total_points ?? 0,
      current_streak: habitData.current_streak ?? 0,
      longest_streak: habitData.longest_streak ?? 0,
      last_completed_date: habitData.last_completed_date || null,
      last_active_date: habitData.last_active_date || null,
      notification_ids: typeof habitData.notification_ids === 'string' ? habitData.notification_ids : JSON.stringify(habitData.notification_ids || []),
      time_of_day: typeof habitData.time_of_day === 'object' && habitData.time_of_day !== null ? JSON.stringify(habitData.time_of_day) : (habitData.time_of_day || 'anytime'),
      icon: habitData.icon || null,
      sort_order: habitData.sort_order ?? 0,
      completion_type: habitData.completion_type || 'check',
      target_value: habitData.target_value ?? null,
      target_unit: habitData.target_unit || null,
      reminder_message: habitData.reminder_message || null,
    };

    await db.runAsync(
      `INSERT INTO habits (id, user_id, name, description, color, frequency, planned_time_minutes, interval, target_days, notify, notify_time, start_date, base_points, notification_ids, created_at, time_of_day, icon, sort_order, completion_type, target_value, target_unit, reminder_message) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [fullHabit.id, fullHabit.user_id, fullHabit.name, fullHabit.description, fullHabit.color, fullHabit.frequency, fullHabit.planned_time_minutes, fullHabit.interval, fullHabit.target_days, fullHabit.notify, fullHabit.notify_time, fullHabit.start_date, fullHabit.base_points, fullHabit.notification_ids, fullHabit.created_at, fullHabit.time_of_day, fullHabit.icon, fullHabit.sort_order, fullHabit.completion_type, fullHabit.target_value, fullHabit.target_unit, fullHabit.reminder_message]
    );

    return fullHabit;
  } catch (error) {
    console.error('Error creating habit:', error);
    throw error;
  }
}

export async function deleteHabit(habitId: string) {
  const db = await getDb();
  try {
    const habit: any = await db.getFirstAsync(
      `SELECT notification_ids FROM habits WHERE id = ?`,
      [habitId]
    );

    if (Platform.OS !== 'web') {
      await cancelHabitNotifications(habitId, habit?.notification_ids);
    }

    await db.runAsync(`DELETE FROM habit_entries WHERE habit_id = ?`, [habitId]);
    await db.runAsync(`DELETE FROM habits WHERE id = ?`, [habitId]);

    return habitId;
  } catch (error) {
    console.error('Error deleting habit:', error);
    throw error;
  }
}

export async function deleteEntry(entry_id: string, habit_id: string) {
  const db = await getDb();

  try {
    let updatedHabit: any = null;

    await db.withTransactionAsync(async () => {
      const entryToDelete: any = await db.getFirstAsync(
        `SELECT points FROM habit_entries WHERE id = ?`,
        [entry_id]
      );
      const pointsToDeduct = entryToDelete?.points || 0;

      await db.runAsync(`DELETE FROM habit_entries WHERE id = ?`, [entry_id]);
      await db.runAsync(
        `UPDATE habits SET total_points = MAX(0, total_points - ?) WHERE id = ?`,
        [pointsToDeduct, habit_id]
      );
      await recomputeHabitStats(habit_id, db);

      updatedHabit = await db.getFirstAsync(
        `SELECT total_points, current_streak, longest_streak, last_completed_date, last_active_date FROM habits WHERE id = ?`,
        [habit_id]
      );
    });

    return {
      entry_id,
      habit_id,
      habit_stats: updatedHabit,
    };
  } catch (error) {
    console.error('Error deleting habit entry:', error);
    throw error;
  }
}

export async function untrackHabitToday(habit_id: string, dateISO?: string) {
  const db = await getDb();
  const targetDateISO = dateISO || getLocalDateISO();
  try {
    const todayEntry: any = await db.getFirstAsync(
      `SELECT id FROM habit_entries WHERE habit_id = ? AND DATE(entry_date, 'localtime') = ? ORDER BY entry_date DESC LIMIT 1`,
      [habit_id, targetDateISO]
    );
    if (todayEntry) {
      return await deleteEntry(todayEntry.id, habit_id);
    }
    return null;
  } catch (error) {
    console.error('Error untracking habit:', error);
    throw error;
  }
}


/** Deletes every entry of a habit on one local date. Returns one result per deleted entry. */
export async function clearHabitDay(habit_id: string, dateISO: string) {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: string }>(
    `SELECT id FROM habit_entries WHERE habit_id = ? AND DATE(entry_date, 'localtime') = ?`,
    [habit_id, dateISO]
  );
  const results = [];
  for (const row of rows || []) {
    results.push(await deleteEntry(row.id, habit_id));
  }
  return results;
}

export async function trackHabit(formData: {
  entry_id?: string;
  habit_id: string;
  entry_date: string;
  status: 'Completed' | 'Missed' | 'Skipped' | 'Partial';
  actual_time_minutes?: number;
  note?: string;
  notification_ids?: string;
}) {
  const db = await getDb();
  const { habit_id, entry_date, status, actual_time_minutes, note } = formData;
  const entry_id = formData.entry_id || Crypto.randomUUID();
  const entryDayISO = toLocalDateISO(entry_date) ?? getLocalDateISO();

  try {
    const habit: any = await db.getFirstAsync(
      `SELECT * FROM habits WHERE id = ?`,
      [habit_id]
    );

    if (!habit) return { ...formData, entry_id };

    const dayEntries: any = await db.getFirstAsync(
      `SELECT 
         COALESCE(SUM(actual_time_minutes), 0) as total_minutes,
         COALESCE(SUM(points), 0) as total_points
       FROM habit_entries 
       WHERE habit_id = ? AND DATE(entry_date, 'localtime') = ? AND status IN ('Completed', 'Partial')`,
      [habit_id, entryDayISO]
    );

    const previousMinutesToday = dayEntries?.total_minutes || 0;
    const previousPointsToday = dayEntries?.total_points || 0;

    const isLoggingTime = status === 'Completed' || status === 'Partial';
    const addedMinutes = actual_time_minutes !== undefined
      ? actual_time_minutes
      : isLoggingTime ? (habit.planned_time_minutes || 0) : 0;
    const cumulativeMinutes = previousMinutesToday + addedMinutes;

    // Time-based 50% completion rule
    let finalStatus = status;
    if (isLoggingTime && (habit.planned_time_minutes || 0) > 0) {
      const minRequiredMinutes = habit.planned_time_minutes * 0.5;
      finalStatus = cumulativeMinutes < minRequiredMinutes ? 'Partial' : 'Completed';
    }

    const pointsPerMin = habit.base_points || 1;
    let earnedPoints = 0;
    if (finalStatus === 'Completed') {
      const totalPointsForHabit = Math.round(pointsPerMin * cumulativeMinutes);
      earnedPoints = Math.max(0, totalPointsForHabit - previousPointsToday);
    }

    let updatedHabit: any = null;
    let streakOnDay = 0;
    const streakBefore = habit.current_streak || 0;

    await db.withTransactionAsync(async () => {
      await db.runAsync(
        `INSERT INTO habit_entries (id, habit_id, user_id, entry_date, status, actual_time_minutes, points, streak_on_day, note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [entry_id, habit_id, habit.user_id ?? null, entry_date, finalStatus, addedMinutes, earnedPoints, 0, note || null]
      );

      if (formData.notification_ids) {
        await db.runAsync(
          `UPDATE habits SET total_points = total_points + ?, notification_ids = ? WHERE id = ?`,
          [earnedPoints, formData.notification_ids, habit_id]
        );
      } else {
        await db.runAsync(
          `UPDATE habits SET total_points = total_points + ? WHERE id = ?`,
          [earnedPoints, habit_id]
        );
      }

      const stats = await recomputeHabitStats(habit_id, db);
      streakOnDay = stats?.streakByDate[entryDayISO] ?? 0;
      await db.runAsync(`UPDATE habit_entries SET streak_on_day = ? WHERE id = ?`, [streakOnDay, entry_id]);

      updatedHabit = await db.getFirstAsync(
        `SELECT total_points, current_streak, longest_streak, last_completed_date, last_active_date, notification_ids FROM habits WHERE id = ?`,
        [habit_id]
      );
    });

    return {
      entry_id,
      habit_id,
      entry_date,
      status: finalStatus,
      actual_time_minutes: addedMinutes,
      points: earnedPoints,
      streak_on_day: streakOnDay,
      streak_increased: (updatedHabit?.current_streak || 0) > streakBefore,
      note,
      habit_stats: updatedHabit,
    };
  } catch (error) {
    console.error('Error adding habit entry:', error);
    throw error;
  }
}

export async function updateHabit(habitData: any) {
  const db = await getDb();
  try {
    await db.runAsync(
      `UPDATE habits SET 
        name = ?, 
        description = ?, 
        color = ?, 
        frequency = ?, 
        planned_time_minutes = ?, 
        interval = ?, 
        target_days = ?, 
        notify = ?, 
        notify_time = ?, 
        base_points = ?,
        notification_ids = ?,
        time_of_day = ?,
        icon = ?,
        sort_order = ?,
        completion_type = ?,
        target_value = ?,
        target_unit = ?,
        reminder_message = ?,
        updated_at = datetime('now')
       WHERE id = ?`,
      [
        habitData.name,
        habitData.description,
        habitData.color,
        habitData.frequency,
        habitData.planned_time_minutes,
        habitData.interval,
        typeof habitData.target_days === 'string' ? habitData.target_days : JSON.stringify(habitData.target_days || []),
        habitData.notify,
        habitData.notify_time,
        habitData.base_points,
        typeof habitData.notification_ids === 'string' ? habitData.notification_ids : JSON.stringify(habitData.notification_ids || []),
        typeof habitData.time_of_day === 'object' && habitData.time_of_day !== null ? JSON.stringify(habitData.time_of_day) : (habitData.time_of_day || 'anytime'),
        habitData.icon || null,
        habitData.sort_order ?? 0,
        habitData.completion_type || 'check',
        habitData.target_value ?? null,
        habitData.target_unit || null,
        habitData.reminder_message || null,
        habitData.id,
      ]
    );
    return habitData;
  } catch (error) {
    console.error('Error updating habit:', error);
    throw error;
  }
}

export const updateHabitNotificationIds = async ({ id, notification_ids }: { id: string, notification_ids: string }) => {
  const db = await getDb();
  await db.runAsync(
    `UPDATE habits SET notification_ids = ? WHERE id = ?;`,
    [notification_ids, id]
  );
};

/** Earliest local date any habit (or entry) exists for, or null with no habits. */
export async function getEarliestHabitDate(): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ h: string | null; e: string | null }>(
    `SELECT (SELECT MIN(COALESCE(start_date, created_at)) FROM habits) AS h,
            (SELECT MIN(entry_date) FROM habit_entries) AS e`
  );
  const dates = [toLocalDateISO(row?.h), toLocalDateISO(row?.e)].filter((d): d is string => !!d);
  return dates.length ? dates.sort()[0] : null;
}

export async function getHabitsWithEntriesForDate(dateISO: string): Promise<{
  habit: Habit;
  entries: HabitEntry[];
  isCompleted: boolean;
  isSkipped: boolean;
  totalTimeMinutes: number;
}[]> {
  const db = await getDb();
  try {
    const habits = await db.getAllAsync<Habit>(`SELECT * FROM habits ORDER BY sort_order ASC, created_at DESC`);
    const entries = await db.getAllAsync<HabitEntry>(
      `SELECT * FROM habit_entries WHERE DATE(entry_date, 'localtime') = ?`,
      [dateISO]
    );

    const scheduled = (habits || []).filter(h => isHabitScheduledForDate(h, dateISO));

    return scheduled.map(habit => {
      const habitEntries = (entries || []).filter(e => e.habit_id === habit.id);
      const completedEntries = habitEntries.filter(e => e.status === 'Completed');
      const isSkipped = habitEntries.some(e => e.status === 'Skipped');
      const totalTime = habitEntries.reduce((acc, e) => acc + (e.actual_time_minutes || 0), 0);
      const totalReminders = getHabitTotalReminders(habit);
      const isCompleted = completedEntries.length >= totalReminders && totalReminders > 0;

      return {
        habit,
        entries: habitEntries,
        isCompleted,
        isSkipped,
        totalTimeMinutes: totalTime,
      };
    });
  } catch (error: any) {
    console.error('Error in getHabitsWithEntriesForDate:', error);
    return [];
  }
}

export async function getCalendarMonthData(startDateISO: string, endDateISO: string): Promise<{
  date: string;
  completedCount: number;
  totalScheduled: number;
  pointsEarned: number;
}[]> {
  const db = await getDb();
  try {
    const habits = await db.getAllAsync<Habit>(`SELECT * FROM habits`);
    const entries = await db.getAllAsync<HabitEntry>(
      `SELECT habit_id, DATE(entry_date, 'localtime') as entry_date, status, points, actual_time_minutes 
       FROM habit_entries 
       WHERE DATE(entry_date, 'localtime') >= ? AND DATE(entry_date, 'localtime') <= ?`,
      [startDateISO, endDateISO]
    );

    const start = new Date(startDateISO + 'T00:00:00');
    const end = new Date(endDateISO + 'T00:00:00');
    const dayMap: Record<string, { completedCount: number; totalScheduled: number; pointsEarned: number }> = {};

    for (let cur = new Date(start); cur <= end; cur.setDate(cur.getDate() + 1)) {
      const y = cur.getFullYear();
      const m = String(cur.getMonth() + 1).padStart(2, '0');
      const d = String(cur.getDate()).padStart(2, '0');
      const iso = `${y}-${m}-${d}`;
      const scheduledOnDay = (habits || []).filter(h => isHabitScheduledForDate(h, iso));
      dayMap[iso] = {
        completedCount: 0,
        totalScheduled: scheduledOnDay.length,
        pointsEarned: 0,
      };
    }

    (entries || []).forEach(e => {
      const dateKey = (e as any).entry_date;
      if (dayMap[dateKey]) {
        if (e.status === 'Completed') {
          dayMap[dateKey].completedCount += 1;
        }
        dayMap[dateKey].pointsEarned += (e.points || 0);
      }
    });

    return Object.entries(dayMap).map(([date, data]) => ({
      date,
      ...data,
    }));
  } catch (error: any) {
    console.error('Error in getCalendarMonthData:', error);
    return [];
  }
}