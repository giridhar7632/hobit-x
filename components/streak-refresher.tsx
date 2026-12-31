import { useQueryClient } from 'meridian-lite';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { recomputeAllHabitStats } from '@/utils/actions';
import { getLocalDateISO } from '@/utils/dates';

/**
 * Recomputes streaks when the app returns to the foreground on a new day,
 * so a missed day shows up without a cold start.
 */
export function StreakRefresher() {
  const queryClient = useQueryClient();
  const lastDayRef = useRef(getLocalDateISO());

  useEffect(() => {
    const sub = AppState.addEventListener('change', async (state) => {
      if (state !== 'active') return;
      const today = getLocalDateISO();
      if (today === lastDayRef.current) return;
      lastDayRef.current = today;
      await recomputeAllHabitStats();
      queryClient.invalidateQueries({ queryKey: ['habits'] });
      queryClient.invalidateQueries({ queryKey: ['habit'] });
    });
    return () => sub.remove();
  }, [queryClient]);

  return null;
}
