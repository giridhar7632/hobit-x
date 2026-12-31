import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { recomputeAllHabitStats } from '@/utils/actions';
import { getDb } from '@/utils/database';
import { Habit, HabitEntry } from '@/utils/types';
import { Platform } from 'react-native';

// Global lock to prevent overlapping sync/migration processes
let isSyncInProgress = false;

const HABIT_COLUMNS = [
  'id', 'user_id', 'name', 'description', 'color', 'time_spent', 'planned_time_minutes',
  'frequency', 'target_days', 'interval', 'start_date', 'end_date', 'created_at',
  'updated_at', 'notify', 'notify_time', 'base_points', 'total_points',
  'current_streak', 'longest_streak', 'last_completed_date', 'last_active_date',
  'notification_ids', 'time_of_day', 'icon', 'sort_order', 'completion_type',
  'target_value', 'target_unit', 'reminder_message',
];

const ENTRY_COLUMNS = [
  'id', 'habit_id', 'user_id', 'note', 'actual_time_minutes', 'entry_date',
  'status', 'created_at', 'updated_at', 'points', 'streak_on_day',
];

/**
 * Upsert that updates the row in place. INSERT OR REPLACE deletes the old
 * row first, and with ON DELETE CASCADE that wipes every local entry of
 * the habit, including ones that haven't been uploaded yet.
 */
function upsertSql(table: string, columns: string[]): string {
  const placeholders = columns.map(() => '?').join(', ');
  const updates = columns
    .filter((c) => c !== 'id')
    .map((c) => `"${c}" = excluded."${c}"`)
    .join(', ');
  return `INSERT INTO ${table} (${columns.map((c) => `"${c}"`).join(', ')}) VALUES (${placeholders})
    ON CONFLICT(id) DO UPDATE SET ${updates}`;
}

/** Number of local mutations still waiting to be uploaded. */
export async function getPendingOutboxCount(): Promise<number> {
  if (Platform.OS === 'web') return 0;
  try {
    const db = await getDb();
    const row = await db.getFirstAsync<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM outbox`);
    return row?.cnt ?? 0;
  } catch {
    return 0; // outbox table not created yet
  }
}

/**
 * Pulls all habits and habit entries for the authenticated user from Supabase
 * and merges them into the local SQLite database.
 */
export async function pullFromCloud(
  userId: string,
  isInternal = false
): Promise<{ success: boolean; count?: number; pending?: number }> {
  if (!isSupabaseConfigured() || !userId) return { success: false };

  if (isSyncInProgress && !isInternal) {
    console.log('[Sync] Pull skipped: another sync/migration process is in progress.');
    return { success: false };
  }

  if (!isInternal) {
    isSyncInProgress = true;
  }

  try {
    // Pulling while local changes are still queued would overwrite them with
    // older server data. Upload first; pull once the outbox is empty.
    if (!isInternal) {
      const pending = await getPendingOutboxCount();
      if (pending > 0) {
        console.log(`[Sync] Pull skipped: ${pending} local change(s) not uploaded yet.`);
        return { success: false, pending };
      }
    }

    const { data: remoteHabits, error: habitsError } = await supabase
      .from('habits')
      .select('*')
      .eq('user_id', userId);

    if (habitsError) {
      console.error('[Sync] Error fetching remote habits:', habitsError);
      return { success: false };
    }

    const { data: remoteEntries, error: entriesError } = await supabase
      .from('habit_entries')
      .select('*')
      .eq('user_id', userId);

    if (entriesError) {
      console.error('[Sync] Error fetching remote entries:', entriesError);
      return { success: false };
    }

    if (Platform.OS !== 'web') {
      const db = await getDb();
      try {
        await db.withTransactionAsync(async () => {
          for (const habit of remoteHabits || []) {
            await db.runAsync(
              upsertSql('habits', HABIT_COLUMNS),
              [
                habit.id,
                habit.user_id,
                habit.name,
                habit.description,
                habit.color,
                habit.time_spent ?? 0,
                habit.planned_time_minutes ?? 0,
                habit.frequency,
                typeof habit.target_days === 'string' ? habit.target_days : JSON.stringify(habit.target_days || []),
                habit.interval ?? 1,
                habit.start_date,
                habit.end_date,
                habit.created_at,
                habit.updated_at,
                habit.notify ?? 0,
                habit.notify_time,
                habit.base_points,
                habit.total_points ?? 0,
                habit.current_streak ?? 0,
                habit.longest_streak ?? 0,
                habit.last_completed_date,
                habit.last_active_date,
                typeof habit.notification_ids === 'string' ? habit.notification_ids : JSON.stringify(habit.notification_ids || []),
                typeof habit.time_of_day === 'object' && habit.time_of_day !== null ? JSON.stringify(habit.time_of_day) : (habit.time_of_day || 'anytime'),
                habit.icon || null,
                habit.sort_order ?? 0,
                habit.completion_type || 'check',
                habit.target_value ?? null,
                habit.target_unit || null,
                habit.reminder_message || null,
              ]
            );
          }

          for (const entry of remoteEntries || []) {
            await db.runAsync(
              upsertSql('habit_entries', ENTRY_COLUMNS),
              [
                entry.id,
                entry.habit_id,
                entry.user_id,
                entry.note,
                entry.actual_time_minutes ?? 0,
                entry.entry_date,
                entry.status,
                entry.created_at,
                entry.updated_at,
                entry.points ?? 0,
                entry.streak_on_day ?? 0,
              ]
            );
          }
        });
      } catch (e) {
        console.error('[Sync] Error inserting remote data into SQLite transaction:', e);
        return { success: false };
      }

      // Server streak fields may be stale; local history is the source of truth.
      await recomputeAllHabitStats();
    }

    return {
      success: true,
      count: (remoteHabits?.length || 0) + (remoteEntries?.length || 0),
    };
  } catch (error) {
    console.error('[Sync] Pull from cloud exception:', error);
    return { success: false };
  } finally {
    if (!isInternal) {
      isSyncInProgress = false;
    }
  }
}

/**
 * Pushes any existing local habits and entries to Supabase for the signed-in user.
 * Useful on first sign-in when the user created habits in guest mode.
 */
export async function pushAllToCloud(userId: string, isInternal = false): Promise<{ success: boolean }> {
  if (!isSupabaseConfigured() || !userId || Platform.OS === 'web') {
    return { success: false };
  }

  if (isSyncInProgress && !isInternal) {
    console.log('[Sync] Push skipped: another sync/migration process is in progress.');
    return { success: false };
  }

  if (!isInternal) {
    isSyncInProgress = true;
  }

  try {
    const db = await getDb();
    
    // Claim only unowned (guest) rows. Rows owned by another account that
    // signed in on this device earlier must not be uploaded into this one.
    await db.runAsync(`UPDATE habits SET user_id = ? WHERE user_id IS NULL`, [userId]);
    await db.runAsync(
      `UPDATE habit_entries SET user_id = ?
       WHERE user_id IS NULL AND habit_id IN (SELECT id FROM habits WHERE user_id = ?)`,
      [userId, userId]
    );

    const localHabits = (await db.getAllAsync<Habit>(`SELECT * FROM habits WHERE user_id = ?`, [userId])) || [];
    const localEntries =
      (await db.getAllAsync<HabitEntry>(
        `SELECT * FROM habit_entries WHERE habit_id IN (SELECT id FROM habits WHERE user_id = ?)`,
        [userId]
      )) || [];

    if (localHabits.length > 0) {
      const habitsToUpload = localHabits.map((h) => ({
        id: h.id,
        user_id: userId,
        name: h.name,
        description: h.description,
        color: h.color,
        time_spent: h.time_spent ?? 0,
        planned_time_minutes: h.planned_time_minutes ?? 0,
        frequency: h.frequency || 'daily',
        target_days:
          typeof h.target_days === 'string'
            ? h.target_days
            : JSON.stringify(h.target_days || []),
        interval: h.interval ?? 1,
        start_date: h.start_date,
        end_date: h.end_date,
        notify: h.notify ?? 0,
        notify_time: h.notify_time,
        base_points: h.base_points,
        total_points: h.total_points ?? 0,
        current_streak: h.current_streak ?? 0,
        longest_streak: h.longest_streak ?? 0,
        last_completed_date: h.last_completed_date,
        last_active_date: h.last_active_date,
        notification_ids:
          typeof h.notification_ids === 'string'
            ? h.notification_ids
            : JSON.stringify(h.notification_ids || []),
        time_of_day:
          typeof h.time_of_day === 'object' && h.time_of_day !== null
            ? JSON.stringify(h.time_of_day)
            : (h.time_of_day || 'anytime'),
        icon: h.icon || null,
        sort_order: h.sort_order ?? 0,
        completion_type: h.completion_type || 'check',
        target_value: h.target_value ?? null,
        target_unit: h.target_unit || null,
        reminder_message: h.reminder_message || null,
        updated_at: new Date().toISOString(),
      }));

      const { error: habitsError } = await supabase.from('habits').upsert(habitsToUpload);
      if (habitsError) {
        console.error('[Sync] Error pushing habits to cloud:', habitsError);
        return { success: false };
      }
    }

    if (localEntries.length > 0) {
      const entriesToUpload = localEntries.map((e) => ({
        id: e.id,
        habit_id: e.habit_id,
        user_id: userId,
        note: e.note || null,
        actual_time_minutes: e.actual_time_minutes ?? 0,
        entry_date: e.entry_date,
        status: e.status,
        points: e.points ?? 0,
        streak_on_day: e.streak_on_day ?? 0,
        updated_at: new Date().toISOString(),
      }));

      const { error: entriesError } = await supabase.from('habit_entries').upsert(entriesToUpload);
      if (entriesError) {
        console.error('[Sync] Error pushing entries to cloud:', entriesError);
        return { success: false };
      }
    }

    return { success: true };
  } catch (error) {
    console.error('[Sync] Push to cloud exception:', error);
    return { success: false };
  } finally {
    if (!isInternal) {
      isSyncInProgress = false;
    }
  }
}

/**
 * Unified helper to sync local and remote data in sequence with concurrency lock protection.
 */
export async function syncLocalAndCloud(userId: string): Promise<void> {
  if (isSyncInProgress) {
    console.log('[Sync] Synchronization already in progress. Skipping duplicate execution.');
    return;
  }
  isSyncInProgress = true;

  try {
    console.log('[Sync] Starting local to cloud sync...');
    const pushRes = await pushAllToCloud(userId, true);
    if (!pushRes.success) {
      // Don't pull over local data that failed to upload.
      console.log('[Sync] Push failed; skipping pull to protect local data.');
      return;
    }
    console.log('[Sync] Local habits pushed to cloud.');
    const pullRes = await pullFromCloud(userId, true);
    if (pullRes.success) {
      console.log('[Sync] Remote habits pulled to local.');
    }
  } catch (error) {
    console.error('[Sync] Error during syncLocalAndCloud:', error);
  } finally {
    isSyncInProgress = false;
  }
}

