import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { useQuery } from 'meridian-lite';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DateSelector } from '@/components/home/date-selector';
import { HabitCardView } from '@/components/home/habit-card-view';
import { HabitGridView } from '@/components/home/habit-grid-view';
import { HabitListView } from '@/components/home/habit-list-view';
import { VIEW_MODE_STORAGE_KEY, ViewMode, ViewModeMenu } from '@/components/home/view-mode-menu';
import Button from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { FONTS } from '@/constants/fonts';
import { getContrastTextColor, getReadableAccentColor } from '@/constants/habit-colors';
import { CancelIcon, PlusIcon, SproutIcon } from '@/constants/icons';
import { useAuth } from '@/context/auth-context';
import { useAppTheme } from '@/context/theme-context';
import { useHabitTracking } from '@/hooks/use-habit-tracking';
import { useThemeColors } from '@/hooks/use-theme-colors';
import { getHabits, isHabitScheduledForDate, updateHabitNotificationIds } from '@/utils/actions';
import { getLocalDateISO, isOnLocalDate } from '@/utils/dates';
import { getHabitTotalReminders, refreshHabitNotifications } from '@/utils/notifications';
import { dismissFirstHint, hasDismissedFirstHint } from '@/utils/onboarding';
import { Habit } from '@/utils/types';

function getGreeting(name?: string): string {
  const hour = new Date().getHours();
  let timeGreeting = 'Good morning';
  if (hour >= 12 && hour < 17) timeGreeting = 'Good afternoon';
  else if (hour >= 17 || hour < 5) timeGreeting = 'Good evening';
  return name ? `${timeGreeting}, ${name}` : timeGreeting;
}

function isFullyCompleted(habit: Habit) {
  const total = getHabitTotalReminders(habit);
  return (habit.today_completed_count ?? 0) >= total && total > 0;
}

export default function HabitsScreen() {
  const theme = useThemeColors();
  const { resetColor, activeColor } = useAppTheme();
  const { user } = useAuth();
  const { track, untrack, celebrations } = useHabitTracking();

  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [selectedDate, setSelectedDate] = useState<string>(getLocalDateISO());
  const [showFirstHint, setShowFirstHint] = useState(false);
  const hasSyncedNotifications = useRef(false);

  useEffect(() => {
    hasDismissedFirstHint().then((dismissed) => {
      if (!dismissed) setShowFirstHint(true);
    });
    AsyncStorage.getItem(VIEW_MODE_STORAGE_KEY)
      .then((saved) => {
        if (saved === 'list' || saved === 'grid' || saved === 'card') setViewMode(saved);
      })
      .catch((e) => console.error('Failed to load view mode from storage', e));
  }, []);

  useFocusEffect(
    useCallback(() => {
      resetColor();
      // Picks up a new day if the screen stayed mounted past midnight.
      setSelectedDate((d) => (d > getLocalDateISO() ? getLocalDateISO() : d));
    }, [resetColor])
  );

  const habitsQueryKey = useMemo(() => ['habits', selectedDate], [selectedDate]);
  const { data: habits, isLoading, isError, error, refetch } = useQuery({
    queryKey: habitsQueryKey,
    queryFn: () => getHabits(selectedDate),
  });

  // Reschedule reminders once per launch so they reflect today's progress.
  useEffect(() => {
    if (!habits || hasSyncedNotifications.current) return;
    hasSyncedNotifications.current = true;
    (async () => {
      try {
        const todayISO = getLocalDateISO();
        for (const habit of habits.filter((h) => h.notify === 1)) {
          const isDone = isOnLocalDate(habit.last_completed_date, todayISO);
          const newIds = await refreshHabitNotifications(habit, habit.today_tracked_minutes || 0, isDone);
          await updateHabitNotificationIds({ id: habit.id, notification_ids: JSON.stringify(newIds) });
        }
      } catch (e) {
        console.error('Failed to background sync notifications:', e);
      }
    })();
  }, [habits]);

  const hideHint = () => {
    if (!showFirstHint) return;
    setShowFirstHint(false);
    dismissFirstHint();
  };

  const handleTrack = (habit: Habit) => {
    hideHint();
    track(habit, selectedDate);
  };

  const handleUntrack = (habit: Habit) => {
    hideHint();
    untrack(habit, selectedDate);
  };

  const scheduledHabits = useMemo(() => {
    if (!habits) return [];
    return habits.filter((h) => isHabitScheduledForDate(h, selectedDate) || (h.today_completed_count ?? 0) > 0);
  }, [habits, selectedDate]);

  const sortedHabits = useMemo(
    () =>
      scheduledHabits.slice().sort((a, b) => {
        const aDone = isFullyCompleted(a) ? 1 : 0;
        const bDone = isFullyCompleted(b) ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        return (b.last_completed_date || '').localeCompare(a.last_completed_date || '');
      }),
    [scheduledHabits]
  );

  const totalCount = scheduledHabits.length;
  const hasAnyHabits = !!habits && habits.length > 0;

  const displayName = useMemo(() => {
    if (!user) return undefined;
    const fullName = user.user_metadata?.full_name || user.user_metadata?.name;
    if (fullName) return fullName.split(' ')[0];
    if (user.email) return user.email.split('@')[0];
    return undefined;
  }, [user]);

  const accentText = getContrastTextColor(activeColor.accent);
  const openCreate = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push('/(tabs)/create');
  };

  const viewProps = {
    habits: sortedHabits,
    onPressHabit: (h: Habit) => router.push(`/habits/${h.id}`),
    onTrackHabit: handleTrack,
    onUntrackHabit: handleUntrack,
    isFullyCompleted,
    celebrations,
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.headerTextWrap}>
            <Text accessibilityRole="header" style={[styles.greetingTitle, { color: theme.textPrimary }]}>
              {getGreeting(displayName)}
            </Text>
            <Text style={[styles.greetingSubtitle, { color: theme.textMuted }]}>Make each day count</Text>
          </View>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={openCreate}
            accessibilityRole="button"
            accessibilityLabel="New habit"
            style={[styles.newHabitBtn, { backgroundColor: activeColor.accent }]}
          >
            <PlusIcon size={16} color={accentText} />
            <Text maxFontSizeMultiplier={1.3} style={[styles.newHabitBtnText, { color: accentText }]}>
              New
            </Text>
          </TouchableOpacity>
        </View>

        <DateSelector selectedDate={selectedDate} onSelectDate={setSelectedDate} tintColor={theme.tint} />

        {showFirstHint && totalCount > 0 && (
          <View
            style={[
              styles.firstHintBanner,
              {
                backgroundColor: theme.isDark ? '#1B2433' : '#F0F7FF',
                borderColor: theme.isDark ? '#2563EB40' : '#BAE6FD',
              },
            ]}
          >
            <View style={styles.firstHintTextWrap}>
              <Text style={[styles.firstHintTitle, { color: theme.isDark ? '#93C5FD' : '#0369A1' }]}>
                Tap the circle when you&apos;re done
              </Text>
              <Text style={[styles.firstHintDesc, { color: theme.textSecondary }]}>
                Each check-in builds your streak.
              </Text>
            </View>
            <IconButton size={32} onPress={hideHint} accessibilityLabel="Dismiss tip">
              <CancelIcon size={16} color={theme.textMuted} />
            </IconButton>
          </View>
        )}

        {totalCount > 0 && !isLoading && !isError && (
          <View style={styles.sectionHeaderRow}>
            <Text
              accessibilityRole="header"
              accessibilityLabel={`${totalCount} ${totalCount === 1 ? 'habit' : 'habits'}`}
              style={[styles.sectionHeadingText, { color: theme.textMuted }]}
            >
              HABITS · {totalCount}
            </Text>
            <ViewModeMenu viewMode={viewMode} onChangeViewMode={setViewMode} tintColor={activeColor.accent} />
          </View>
        )}

        <View style={styles.habitsArea}>
          {isLoading ? (
            <View style={styles.centerContainer}>
              <ActivityIndicator color={theme.tint} size="large" accessibilityLabel="Loading habits" />
            </View>
          ) : isError ? (
            <View style={styles.emptyContainer}>
              <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>Couldn&apos;t load your habits</Text>
              <Text style={[styles.emptyDesc, { color: theme.textMuted }]}>
                {error?.message || 'Something went wrong reading your data.'}
              </Text>
              <Button title="Try again" variant="outline" size="md" onPress={() => refetch()} className="mt-4 px-6" />
            </View>
          ) : totalCount === 0 ? (
            <View style={styles.emptyContainer}>
              <View
                style={[styles.emptyIcon, { backgroundColor: `${activeColor.accent}1F` }]}
                importantForAccessibility="no-hide-descendants"
              >
                <SproutIcon size={30} color={getReadableAccentColor(activeColor.id, theme.isDark)} />
              </View>
              <Text accessibilityRole="header" style={[styles.emptyTitle, { color: theme.textPrimary }]}>
                {hasAnyHabits ? 'Nothing scheduled' : 'Start your first habit'}
              </Text>
              <Text style={[styles.emptyDesc, { color: theme.textMuted }]}>
                {hasAnyHabits
                  ? selectedDate === getLocalDateISO()
                    ? 'None of your habits are due today. Enjoy the rest.'
                    : 'None of your habits were due on this day.'
                  : 'Pick something small you can do every day.'}
              </Text>
              {!hasAnyHabits && (
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={openCreate}
                  accessibilityRole="button"
                  style={[styles.emptyCreateBtn, { backgroundColor: activeColor.accent }]}
                >
                  <PlusIcon size={16} color={accentText} />
                  <Text style={[styles.emptyCreateBtnText, { color: accentText }]}>Create first habit</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : viewMode === 'grid' ? (
            <HabitGridView {...viewProps} />
          ) : viewMode === 'card' ? (
            <HabitCardView {...viewProps} />
          ) : (
            <HabitListView {...viewProps} />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scrollContent: { paddingBottom: 110, paddingTop: 12 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 22,
    marginBottom: 4,
  },
  headerTextWrap: { flex: 1, paddingRight: 12 },
  greetingTitle: { fontFamily: FONTS.bold, fontSize: 26, letterSpacing: -0.6 },
  greetingSubtitle: { fontFamily: FONTS.medium, fontSize: 13, marginTop: 2 },
  habitsArea: { flex: 1 },
  centerContainer: { marginTop: 40, alignItems: 'center' },
  emptyContainer: { marginTop: 40, alignItems: 'center', paddingHorizontal: 36 },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 20,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: { fontFamily: FONTS.bold, fontSize: 18, textAlign: 'center', marginBottom: 6 },
  emptyDesc: { fontFamily: FONTS.regular, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 22,
    paddingRight: 16,
    marginBottom: 8,
    marginTop: 6,
  },
  sectionHeadingText: { fontFamily: FONTS.bold, fontSize: 12, letterSpacing: 1 },
  newHabitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 64,
    paddingHorizontal: 16,
    borderRadius: 18,
    borderCurve: 'continuous',
    gap: 6,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 2,
  },
  newHabitBtnText: { fontFamily: FONTS.bold, fontSize: 14 },
  emptyCreateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingHorizontal: 20,
    borderRadius: 16,
    borderCurve: 'continuous',
    gap: 6,
    marginTop: 18,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 6,
    elevation: 3,
  },
  emptyCreateBtnText: { fontFamily: FONTS.bold, fontSize: 15 },
  firstHintBanner: {
    marginHorizontal: 20,
    marginBottom: 16,
    paddingVertical: 10,
    paddingLeft: 14,
    paddingRight: 4,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  firstHintTextWrap: { flex: 1, paddingRight: 6 },
  firstHintTitle: { fontFamily: FONTS.bold, fontSize: 14, marginBottom: 3 },
  firstHintDesc: { fontFamily: FONTS.regular, fontSize: 13, lineHeight: 18 },
});
