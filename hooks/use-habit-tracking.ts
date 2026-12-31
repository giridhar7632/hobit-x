import * as Haptics from 'expo-haptics';
import { useMeridianMutation, useQueryClient } from 'meridian-lite';
import { useCallback, useRef, useState } from 'react';

import {
  clearHabitDay,
  trackHabit,
  untrackHabitToday,
  updateHabitNotificationIds,
} from '@/utils/actions';
import { getLocalDateISO, localDateToEntryTimestamp } from '@/utils/dates';
import { getHabitTotalReminders, refreshHabitNotifications } from '@/utils/notifications';
import {
  applyClear,
  applyTrack,
  applyUntrack,
  CalendarDayItem,
  DayChange,
  DayStatusEntry,
  dayStatusAfterUntrack,
  patchCalendarDay,
  patchDayStatus,
  patchHabitInList,
  TrackStatus,
} from '@/utils/optimistic';
import { showErrorToast, showUndoToast } from '@/utils/toast';
import { Habit } from '@/utils/types';

const CELEBRATIONS = ['Done!', 'Nice!', 'Nailed it!', 'Keep going!', 'Great work!'];

export interface Celebration {
  text: string;
  /** Changes on every celebration so the same text can show twice. */
  key: number;
}

type Snapshot = { key: unknown[]; data: unknown }[];

/** Keys whose data changes when one habit is tracked on one date. */
const RELATED_PREFIXES = [['habits'], ['habit'], ['habit_entries'], ['habit-dates'], ['calendar-month'], ['calendar-day']];

/**
 * Track, skip, untrack and clear a habit with an instant UI update.
 *
 * - The cache is patched first, so the tick appears immediately.
 * - One haptic per action.
 * - If the save fails, the cache is restored and an error toast shows.
 * - Untrack and clear are undoable: they look done at once and are only
 *   written when the undo toast closes.
 */
export function useHabitTracking() {
  const queryClient = useQueryClient();
  const { mutate: mutateOutbox } = useMeridianMutation({ invalidateKeys: RELATED_PREFIXES });
  const [celebrations, setCelebrations] = useState<Record<string, Celebration>>({});
  const celebrationKey = useRef(0);

  const invalidate = useCallback(() => {
    for (const queryKey of RELATED_PREFIXES) queryClient.invalidateQueries({ queryKey });
  }, [queryClient]);

  /** Patches the cached queries one habit/date change touches; returns what to restore. */
  const patchCache = useCallback(
    (
      habit: Habit,
      dateISO: string,
      habitPatch: (h: Habit) => Habit,
      dayStatus: string | null | undefined,
      change: DayChange
    ) => {
      const habitId = habit.id;
      const snapshot: Snapshot = [];
      const patch = <T>(key: unknown[], fn: (data: T | undefined) => T | undefined) => {
        const data = queryClient.getQueryData<T>(key as any);
        if (data === undefined) return;
        snapshot.push({ key, data });
        queryClient.setQueryData(key as any, fn(data) as any);
      };

      patch<Habit[]>(['habits', dateISO], (list) => patchHabitInList(list, habitId, habitPatch));
      if (dateISO === getLocalDateISO()) {
        patch<Habit | null>(['habit', habitId], (h) => (h ? habitPatch(h) : h));
      }
      if (dayStatus !== undefined) {
        patch<DayStatusEntry[]>(['habit-dates', habitId], (list) => patchDayStatus(list, dateISO, dayStatus));
      }
      patch<CalendarDayItem[]>(['calendar-day', dateISO], (list) =>
        patchCalendarDay(list, habitId, change, getHabitTotalReminders(habit))
      );
      return snapshot;
    },
    [queryClient]
  );

  const restore = useCallback(
    (snapshot: Snapshot) => {
      for (const { key, data } of snapshot) queryClient.setQueryData(key as any, data as any);
    },
    [queryClient]
  );

  const refreshReminders = useCallback(async (habit: Habit, dateISO: string, completedCount: number, minutes: number) => {
    if (dateISO !== getLocalDateISO()) return;
    const isDone = completedCount >= getHabitTotalReminders(habit);
    const ids = await refreshHabitNotifications(habit, minutes, isDone);
    await updateHabitNotificationIds({ id: habit.id, notification_ids: JSON.stringify(ids) });
  }, []);

  const track = useCallback(
    async (habit: Habit, dateISO: string = getLocalDateISO(), status: TrackStatus = 'Completed') => {
      const today = getLocalDateISO();
      if (dateISO > today) return null;

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const snapshot = patchCache(habit, dateISO, (h) => applyTrack(h, status), status, status === 'Completed' ? 'track' : 'skip');

      try {
        const result = await trackHabit({
          habit_id: habit.id,
          actual_time_minutes: status === 'Completed' ? habit.planned_time_minutes ?? 0 : 0,
          status,
          entry_date: dateISO === today ? new Date().toISOString() : localDateToEntryTimestamp(dateISO),
          note: dateISO === today ? '' : 'Logged retroactively',
        });

        if (status === 'Completed' && result.status === 'Completed') {
          celebrationKey.current += 1;
          const text = (result as any).streak_increased
            ? 'Streak +1'
            : CELEBRATIONS[celebrationKey.current % CELEBRATIONS.length];
          setCelebrations((c) => ({ ...c, [habit.id]: { text, key: celebrationKey.current } }));
        }

        invalidate();
        await mutateOutbox('track_habit', result);
        const updated = applyTrack(habit, status);
        refreshReminders(habit, dateISO, updated.today_completed_count || 0, updated.today_tracked_minutes || 0).catch(
          (e) => console.warn('Reminder refresh failed:', e)
        );
        return result;
      } catch (e) {
        restore(snapshot);
        showErrorToast(`Couldn't log ${habit.name}`, e);
        return null;
      }
    },
    [invalidate, mutateOutbox, patchCache, refreshReminders, restore]
  );

  const untrack = useCallback(
    (habit: Habit, dateISO: string = getLocalDateISO()) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const remaining = Math.max(0, (habit.today_completed_count || 0) - 1);
      const snapshot = patchCache(habit, dateISO, applyUntrack, dayStatusAfterUntrack(remaining), 'untrack');

      showUndoToast({
        message: `${habit.name} marked as not done`,
        onUndo: () => restore(snapshot),
        onCommit: async () => {
          try {
            const result = await untrackHabitToday(habit.id, dateISO);
            invalidate();
            if (result) await mutateOutbox('delete_entry', result);
            const updated = applyUntrack(habit);
            await refreshReminders(habit, dateISO, remaining, updated.today_tracked_minutes || 0);
          } catch (e) {
            restore(snapshot);
            invalidate();
            throw e;
          }
        },
      });
    },
    [invalidate, mutateOutbox, patchCache, refreshReminders, restore]
  );

  /** Removes everything logged for a habit on one day (heatmap "Clear"). */
  const clearDay = useCallback(
    (habit: Habit, dateISO: string, label: string) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const snapshot = patchCache(habit, dateISO, applyClear, null, 'clear');

      showUndoToast({
        message: `Cleared ${label}`,
        onUndo: () => restore(snapshot),
        onCommit: async () => {
          try {
            const results = await clearHabitDay(habit.id, dateISO);
            invalidate();
            for (const r of results) await mutateOutbox('delete_entry', r);
            await refreshReminders(habit, dateISO, 0, 0);
          } catch (e) {
            restore(snapshot);
            invalidate();
            throw e;
          }
        },
      });
    },
    [invalidate, mutateOutbox, patchCache, refreshReminders, restore]
  );

  return { track, untrack, clearDay, celebrations };
}
