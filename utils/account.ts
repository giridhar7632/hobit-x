import { isSupabaseConfigured, supabase } from '@/lib/supabase';

import { getDb } from './database';
import { cancelAllHabitReminders } from './notifications';

/**
 * Deletes every habit and entry on this device and cancels their reminders.
 * Returns the deleted habit ids so the caller can queue server deletes.
 */
export async function deleteAllLocalData({ clearOutbox = false } = {}): Promise<string[]> {
  await cancelAllHabitReminders().catch(() => {});
  const db = await getDb();
  const habits = await db.getAllAsync<{ id: string }>(`SELECT id FROM habits`);
  await db.withTransactionAsync(async () => {
    await db.runAsync(`DELETE FROM habit_entries`);
    await db.runAsync(`DELETE FROM habits`);
    if (clearOutbox) {
      // The outbox table belongs to meridian-lite and may not exist yet.
      await db.runAsync(`DELETE FROM outbox`).catch(() => {});
    }
  });
  return (habits || []).map((h) => h.id);
}

/**
 * Deletes the signed-in user's account and all of their synced data through
 * the delete-account Edge Function. Throws if the server didn't confirm.
 */
export async function deleteAccountOnServer(): Promise<void> {
  if (!isSupabaseConfigured()) throw new Error('Cloud sync is not set up in this build.');
  const { data, error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
  if (error) throw error;
  if (!data?.deleted) throw new Error('The server did not confirm the deletion.');
}
