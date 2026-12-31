import * as Crypto from 'expo-crypto';
import { getStorage } from 'meridian-lite';

import { getHabitById, trackHabit, updateHabitNotificationIds } from './actions';
import { APP_NAME, databaseMigrations, initDatabase } from './database';
import {
  getHabitTotalReminders,
  REMINDER_ACTION_DONE,
  REMINDER_ACTION_SKIP,
  refreshHabitNotifications,
} from './notifications';

export type ReminderActionOutcome = 'tracked' | 'skipped' | 'already-done' | 'ignored';

/**
 * Handles Done / Skip tapped on a reminder notification. Runs without React,
 * possibly in a background task, so it opens the database itself and writes
 * the sync mutation straight to the outbox.
 */
export async function handleReminderAction(actionId: string, habitId: string | undefined): Promise<ReminderActionOutcome> {
  if (!habitId || (actionId !== REMINDER_ACTION_DONE && actionId !== REMINDER_ACTION_SKIP)) return 'ignored';

  await initDatabase();
  const habit = await getHabitById(habitId);
  if (!habit) return 'ignored';

  const doneToday = (habit.today_completed_count || 0) >= getHabitTotalReminders(habit);
  if (doneToday) return 'already-done';
  // Don't stack a skip on top of an existing check-in today.
  if (actionId === REMINDER_ACTION_SKIP && ((habit.today_completed_count || 0) > 0 || (habit.today_tracked_minutes || 0) > 0)) {
    return 'ignored';
  }

  const status = actionId === REMINDER_ACTION_DONE ? 'Completed' : 'Skipped';
  const result = await trackHabit({
    habit_id: habit.id,
    entry_date: new Date().toISOString(),
    status,
    actual_time_minutes: status === 'Completed' ? habit.planned_time_minutes ?? 0 : 0,
    note: '',
  });

  const storage = await getStorage(APP_NAME, databaseMigrations);
  await storage.add({
    id: Crypto.randomUUID(),
    type: 'track_habit',
    payload: result,
    createdAt: Date.now(),
    retryCount: 0,
  });

  const completed = (habit.today_completed_count || 0) + (status === 'Completed' ? 1 : 0);
  const isDone = status === 'Skipped' || completed >= getHabitTotalReminders(habit);
  const ids = await refreshHabitNotifications(
    { ...habit, notification_ids: result.habit_stats?.notification_ids ?? habit.notification_ids },
    (habit.today_tracked_minutes || 0) + (status === 'Completed' ? habit.planned_time_minutes || 0 : 0),
    isDone
  );
  await updateHabitNotificationIds({ id: habit.id, notification_ids: JSON.stringify(ids) });

  return status === 'Completed' ? 'tracked' : 'skipped';
}
