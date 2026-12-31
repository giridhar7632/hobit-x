/**
 * Handles Done / Skip on reminder notifications while the app is in the
 * background or closed. Imported for its side effects from app/_layout.tsx so
 * the task is defined at module scope, before the app renders.
 */
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { formatLocalDate, getLocalDateISO } from './dates';
import { handleReminderAction, ReminderActionOutcome } from './reminder-actions';

export const REMINDER_ACTION_TASK = 'hobit-reminder-action';

/** Pulls the action and habit out of a notification response. */
export function parseReminderResponse(
  response: unknown
): { actionId: string; habitId?: string; deliveredOn?: string } | null {
  const r = response as Notifications.NotificationResponse | undefined;
  if (!r || typeof r.actionIdentifier !== 'string') return null;
  const data = r.notification?.request?.content?.data as { habitId?: unknown } | undefined;
  const date = r.notification?.date;
  return {
    actionId: r.actionIdentifier,
    habitId: typeof data?.habitId === 'string' ? data.habitId : undefined,
    deliveredOn: typeof date === 'number' && date > 0 ? formatLocalDate(new Date(date)) : undefined,
  };
}

export async function handleReminderResponse(response: unknown): Promise<ReminderActionOutcome> {
  const parsed = parseReminderResponse(response);
  if (!parsed) return 'ignored';
  // A reminder from an earlier day must not log today.
  if (parsed.deliveredOn && parsed.deliveredOn !== getLocalDateISO()) return 'ignored';
  return handleReminderAction(parsed.actionId, parsed.habitId);
}

if (Platform.OS !== 'web' && !TaskManager.isTaskDefined(REMINDER_ACTION_TASK)) {
  TaskManager.defineTask<Notifications.NotificationTaskPayload>(REMINDER_ACTION_TASK, async ({ data, error }) => {
    if (error || !data || !('actionIdentifier' in data)) {
      return Notifications.BackgroundNotificationTaskResult.NoData;
    }
    try {
      const outcome = await handleReminderResponse(data);
      return outcome === 'tracked' || outcome === 'skipped'
        ? Notifications.BackgroundNotificationTaskResult.NewData
        : Notifications.BackgroundNotificationTaskResult.NoData;
    } catch (e) {
      console.error('[Reminders] Background action failed:', e);
      return Notifications.BackgroundNotificationTaskResult.Failed;
    }
  });

  Notifications.registerTaskAsync(REMINDER_ACTION_TASK).catch((e) =>
    console.warn('[Reminders] Could not register background task:', e)
  );
}
