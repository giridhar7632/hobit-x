import * as Notifications from 'expo-notifications';
import { useQueryClient } from 'meridian-lite';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { REMINDER_ACTION_DONE } from '@/utils/notifications';
import { handleReminderResponse, parseReminderResponse } from '@/utils/reminder-task';
import { showErrorToast, showInfoToast } from '@/utils/toast';

const QUERY_PREFIXES = [['habits'], ['habit'], ['habit_entries'], ['habit-dates'], ['calendar-month'], ['calendar-day']];

/**
 * Handles reminder Done / Skip taps that reach the running app: while it's
 * open, and on iOS when the tap launched it. The background task covers the
 * rest; both paths are idempotent.
 */
export function ReminderActionListener() {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (Platform.OS === 'web') return;

    const handle = async (response: Notifications.NotificationResponse) => {
      const parsed = parseReminderResponse(response);
      if (!parsed || parsed.actionId === Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      try {
        const outcome = await handleReminderResponse(response);
        if (outcome === 'ignored') return;
        for (const queryKey of QUERY_PREFIXES) queryClient.invalidateQueries({ queryKey });
        if (outcome !== 'already-done') {
          showInfoToast(parsed.actionId === REMINDER_ACTION_DONE ? 'Logged from your reminder' : 'Skipped for today');
        }
      } catch (e) {
        showErrorToast("Couldn't log from the reminder", e);
      }
    };

    Notifications.getLastNotificationResponseAsync()
      .then(async (r) => {
        if (!r) return;
        Notifications.clearLastNotificationResponse();
        await handle(r);
      })
      .catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(handle);
    return () => sub.remove();
  }, [queryClient]);

  return null;
}
