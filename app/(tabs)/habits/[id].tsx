import { formatRelative } from 'date-fns';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useMeridianMutation, useQuery, useQueryClient } from 'meridian-lite';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DaySheet } from '@/components/day-sheet';
import { formatCountdown, formatDurationLabel, formatEndTime, SmoothProgressRing } from '@/components/habit-timer';
import Heatmap, { formatDayLabel } from '@/components/heat-map';
import Button from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { getContrastTextColor, getHabitColor, getReadableAccentColor } from '@/constants/habit-colors';
import {
    BellDisabledIcon,
    BellIcon,
    BinIcon,
    CalendarIcon,
    CancelIcon,
    ChevronIcon,
    ClockIcon,
    EditIcon,
    FlameIcon,
    renderHabitIcon,
    SkipIcon,
    TickIcon,
} from '@/constants/icons';
import { STREAK_MESSAGES } from '@/constants/messages';
import { useAppTheme } from '@/context/theme-context';
import { useTimer } from '@/context/timer-context';
import { useHabitTracking } from '@/hooks/use-habit-tracking';
import { useThemeColors } from '@/hooks/use-theme-colors';
import { deleteEntry, getHabitActivity, getHabitById, getHabitCompletedDates } from '@/utils/actions';
import { getLocalDateISO } from '@/utils/dates';
import { HeatmapCell } from '@/utils/heatmap';
import { formatHabitSchedule, formatTimesOfDay, getHabitTotalReminders, parseNotifyTimes } from '@/utils/notifications';
import { formatStreak, formatStreakSentence } from '@/utils/streak-copy';
import { showUndoToast } from '@/utils/toast';
import { Habit, HabitEntry } from '@/utils/types';

const HISTORY_PREVIEW = 5;
const HISTORY_ALL = 500;

const STATUS_LABEL: Record<string, string> = {
  Completed: 'Done',
  Skipped: 'Skipped',
  Partial: 'Partly done',
  Missed: 'Missed',
};

function formatCreatedDate(dateStr?: string | null): string {
  if (!dateStr) return 'recently';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return 'recently';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function HabitScreen() {
  const { id } = useLocalSearchParams();
  const habitId = id?.toString() ?? '';
  const insets = useSafeAreaInsets();
  const theme = useThemeColors();
  const isDark = theme.isDark;
  const { setActiveColor } = useAppTheme();
  const { track, untrack, clearDay } = useHabitTracking();
  const {
    habit: activeTimerHabit,
    secondsElapsed,
    isRunning,
    pauseTimer,
    resumeTimer,
    saveTimer,
    cancelTimer,
  } = useTimer();

  const [sheetCell, setSheetCell] = useState<HeatmapCell | null>(null);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [hiddenEntries, setHiddenEntries] = useState<Set<string>>(new Set());

  const historyLimit = showAllHistory ? HISTORY_ALL : HISTORY_PREVIEW + 1;

  const { data: habit, isLoading: isLoadingHabit, isError: isErrorHabit, error: errorHabit } = useQuery<Habit | null>({
    queryKey: ['habit', habitId],
    queryFn: async () => {
      const h = await getHabitById(habitId);
      if (!h) throw new Error('Habit not found');
      return h;
    },
  });

  const { data: activity = [], isLoading: isLoadingActivity } = useQuery<HabitEntry[]>({
    queryKey: ['habit_entries', habitId, historyLimit],
    queryFn: () => getHabitActivity(habitId, historyLimit),
  });

  const { data: completedDates = [], isLoading: isLoadingDates } = useQuery<{ date: string; status: string }[]>({
    queryKey: ['habit-dates', habitId],
    queryFn: () => getHabitCompletedDates(habitId),
  });

  const queryClient = useQueryClient();
  const { mutate: mutateOutbox } = useMeridianMutation({
    invalidateKeys: [['habits'], ['habit', habitId], ['habit_entries', habitId], ['habit-dates', habitId]],
  });

  const invalidateAll = useCallback(() => {
    for (const queryKey of [['habit', habitId], ['habits'], ['habit_entries', habitId], ['habit-dates', habitId], ['calendar-month'], ['calendar-day']]) {
      queryClient.invalidateQueries({ queryKey });
    }
  }, [habitId, queryClient]);

  useFocusEffect(
    useCallback(() => {
      if (habit?.color) setActiveColor(habit.color);
    }, [habit, setActiveColor])
  );

  const parsedNotifyTimes = useMemo(() => parseNotifyTimes(habit?.notify_time), [habit?.notify_time]);
  const totalDailyTarget = useMemo(() => getHabitTotalReminders(habit), [habit]);

  const onDeleteEntry = (entry: HabitEntry) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setHiddenEntries((s) => new Set(s).add(entry.id));
    const unhide = () =>
      setHiddenEntries((s) => {
        const next = new Set(s);
        next.delete(entry.id);
        return next;
      });

    showUndoToast({
      message: 'Entry deleted',
      onUndo: unhide,
      onCommit: async () => {
        try {
          const result = await deleteEntry(entry.id, habitId);
          invalidateAll();
          await mutateOutbox('delete_entry', result);
        } catch (e) {
          unhide();
          throw e;
        }
      },
    });
  };

  if (isLoadingHabit) {
    return (
      <View className="flex-1 justify-center items-center p-6" style={{ backgroundColor: theme.background }}>
        <ActivityIndicator size="large" color={theme.tint} accessibilityLabel="Loading habit" />
      </View>
    );
  }

  if (isErrorHabit || !habit) {
    return (
      <View className="flex-1 justify-center items-center p-6 gap-4" style={{ backgroundColor: theme.background }}>
        <Text className="text-xl font-pbold text-center" style={{ color: theme.textPrimary }}>
          {(errorHabit as any)?.message || 'Habit not found'}
        </Text>
        <Button title="Back to habits" variant="outline" size="md" onPress={() => router.replace('/habits')} className="px-6" />
      </View>
    );
  }

  const colorDef = getHabitColor(habit.color);
  const accentColor = colorDef.accent;
  const readableAccent = getReadableAccentColor(habit.color, isDark);
  const heroBg = isDark ? colorDef.pastelBgDark : colorDef.pastelBg;
  const contentBg = theme.card;
  const textColor = theme.textPrimary;
  const mutedColor = theme.textMuted;
  const borderColor = theme.border;
  const cardBg = theme.cardAlt;

  const completedToday = habit.today_completed_count || 0;
  const isFullyDoneToday = completedToday >= totalDailyTarget;

  const goalLabel =
    habit.completion_type === 'time'
      ? `${habit.planned_time_minutes || 20} min`
      : habit.completion_type === 'quantity'
        ? `${habit.target_value || 10} ${habit.target_unit || 'units'}`
        : 'Check off';

  const reminderLabel =
    habit.notify === 1 && parsedNotifyTimes.length > 0
      ? parsedNotifyTimes.length === 1
        ? new Date(parsedNotifyTimes[0]).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
        : `${parsedNotifyTimes.length} daily reminders`
      : 'Off';

  const streak = habit.current_streak || 0;
  const streakText =
    streak > 0
      ? `${formatStreakSentence(habit, streak)}. ${STREAK_MESSAGES[streak % STREAK_MESSAGES.length]}`
      : 'No streak yet. Check in today to start one.';

  const bottomPad = insets.bottom > 0 ? insets.bottom + 12 : 20;
  const isTimerActive = activeTimerHabit?.id === habitId;
  const targetSeconds = (habit.planned_time_minutes || 10) * 60;
  const isOvertime = secondsElapsed > targetSeconds;
  const remainingSeconds = Math.max(targetSeconds - secondsElapsed, 0);
  const timerProgress = isOvertime ? 1.0 : remainingSeconds / targetSeconds;
  const countdownLabel = isOvertime ? `+${formatCountdown(secondsElapsed - targetSeconds)}` : formatCountdown(remainingSeconds);
  const endTimeLabel = isOvertime ? 'Overtime' : formatEndTime(remainingSeconds);
  const originalDurationLabel = formatDurationLabel(targetSeconds);
  const DANGER_COLOR = theme.danger;

  const visibleActivity = activity.filter((e) => !hiddenEntries.has(e.id));
  const shownActivity = showAllHistory ? visibleActivity : visibleActivity.slice(0, HISTORY_PREVIEW);
  const hasMoreHistory = !showAllHistory && visibleActivity.length > HISTORY_PREVIEW;

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'Completed':
        return <TickIcon color={readableAccent} size={16} />;
      case 'Skipped':
        return <SkipIcon color={theme.textMuted} size={16} />;
      default:
        return <CancelIcon color={theme.textMuted} size={16} />;
    }
  };

  const headerButtonStyle = {
    backgroundColor: isDark ? 'rgba(30,30,35,0.85)' : '#FFFFFF',
    elevation: 3,
    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 8,
  };

  const openEdit = () => {
    Haptics.selectionAsync();
    router.push(`/habits/edit?id=${habitId}`);
  };

  return (
    <View className="flex-1" style={{ backgroundColor: heroBg }}>
      <View
        className="justify-center items-center relative"
        style={{ paddingTop: insets.top, paddingBottom: isTimerActive ? 32 : 28, minHeight: 250 }}
      >
        <View className="absolute z-10" style={{ left: 20, top: insets.top + (Platform.OS === 'ios' ? 8 : 16) }}>
          <IconButton
            onPress={() => {
              Haptics.selectionAsync();
              if (router.canGoBack()) router.back();
              else router.replace('/(tabs)/habits');
            }}
            accessibilityLabel="Back"
            className="rounded-full"
            style={headerButtonStyle}
          >
            <ChevronIcon direction="left" size={20} color={textColor} />
          </IconButton>
        </View>

        {isTimerActive ? (
          <View className="items-center justify-center mt-2">
            <View
              style={{ width: 148, height: 148 }}
              className="items-center justify-center"
              accessible
              accessibilityRole="timer"
              accessibilityLabel={`${isOvertime ? 'Overtime' : 'Time left'} ${countdownLabel}. ${isRunning ? 'Running' : 'Paused'}`}
            >
              <SmoothProgressRing
                size={148}
                strokeWidth={5}
                progress={timerProgress}
                color={isOvertime ? DANGER_COLOR : accentColor}
                trackColor={isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)'}
              />
              <View
                style={{
                  width: 128,
                  height: 128,
                  backgroundColor: theme.cardAlt,
                  elevation: 3,
                  shadowColor: '#000000',
                  shadowOpacity: 0.06,
                  shadowOffset: { width: 0, height: 4 },
                  shadowRadius: 10,
                }}
                className="rounded-full items-center justify-center absolute"
              >
                <Text maxFontSizeMultiplier={1.1} className="font-pmedium text-xs mb-0.5" style={{ color: isOvertime ? DANGER_COLOR : mutedColor }}>
                  {isOvertime ? 'Overtime' : originalDurationLabel}
                </Text>
                <Text
                  maxFontSizeMultiplier={1.1}
                  className="font-pbold tracking-tight"
                  style={{ fontSize: remainingSeconds >= 3600 ? 24 : 30, color: isOvertime ? DANGER_COLOR : textColor }}
                >
                  {countdownLabel}
                </Text>
                <Text maxFontSizeMultiplier={1.1} className="font-pmedium text-xs mt-0.5" style={{ color: mutedColor }}>
                  {endTimeLabel}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              activeOpacity={0.75}
              onPress={isRunning ? pauseTimer : resumeTimer}
              accessibilityRole="button"
              accessibilityLabel={isRunning ? 'Pause timer' : 'Resume timer'}
              className="flex-row items-center gap-1.5 px-5 min-h-[44px] rounded-full mt-3 shadow-sm"
              style={{
                backgroundColor: theme.cardAlt,
                borderWidth: 1,
                borderColor: isRunning ? `${readableAccent}40` : theme.border,
                elevation: 2,
              }}
            >
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: isRunning ? readableAccent : theme.textMuted }} />
              <Text className="font-psemibold text-sm" style={{ color: isRunning ? readableAccent : textColor }}>
                {isRunning ? 'Pause' : 'Resume'}
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View className="items-center justify-center" importantForAccessibility="no-hide-descendants">
            <View className="w-[132px] h-[132px] rounded-full border-2 items-center justify-center" style={{ borderColor: `${accentColor}30` }}>
              <View
                className="w-24 h-24 rounded-full border-[1.5px] items-center justify-center"
                style={{
                  backgroundColor: theme.cardAlt,
                  borderColor: `${accentColor}50`,
                  elevation: 3,
                  shadowColor: '#000000',
                  shadowOpacity: 0.06,
                  shadowOffset: { width: 0, height: 4 },
                  shadowRadius: 10,
                }}
              >
                {renderHabitIcon(habit.icon, readableAccent, 46)}
              </View>
            </View>
          </View>
        )}
      </View>

      <View
        className="flex-1 rounded-t-[32px] -mt-7 overflow-hidden"
        style={{
          backgroundColor: contentBg,
          elevation: 6,
          shadowColor: '#000000',
          shadowOpacity: 0.08,
          shadowOffset: { width: 0, height: -4 },
          shadowRadius: 16,
        }}
      >
        <ScrollView
          contentContainerClassName="px-5 pt-6 gap-5"
          contentContainerStyle={{ paddingBottom: bottomPad + (isTimerActive ? 132 : 96) }}
          showsVerticalScrollIndicator={false}
        >
          <View className="flex-row items-start gap-2">
            <View className="flex-1 gap-1">
              <Text accessibilityRole="header" numberOfLines={2} className="font-pbold text-[26px] tracking-[-0.5px]" style={{ color: textColor }}>
                {habit.name}
              </Text>
              <Text className="font-pregular text-sm leading-5" style={{ color: mutedColor }}>
                {habit.description || `Since ${formatCreatedDate(habit.created_at)}`}
              </Text>
            </View>

            <IconButton
              onPress={openEdit}
              accessibilityLabel="Edit habit"
              className="rounded-full"
              style={{ backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#F2F4F7' }}
            >
              <EditIcon size={18} color={readableAccent} />
            </IconButton>
          </View>

          <View
            accessible
            accessibilityLabel={`Streak. ${streakText}`}
            className="flex-row items-center p-4 rounded-[22px] border gap-4 shadow-sm"
            style={{ backgroundColor: cardBg, borderColor, elevation: 1 }}
          >
            <View
              className="w-[52px] h-[52px] rounded-[18px] items-center justify-center"
              style={{ backgroundColor: `${accentColor}20` }}
            >
              <FlameIcon size={26} color={readableAccent} />
            </View>
            <View className="flex-1 gap-0.5">
              <View className="flex-row items-baseline gap-2">
                <Text className="font-pbold text-base tracking-[-0.2px]" style={{ color: textColor }}>
                  Streak
                </Text>
                <Text className="font-pbold text-base" style={{ color: readableAccent }}>
                  {formatStreak(habit, streak)}
                </Text>
              </View>
              <Text className="font-pregular text-sm leading-5" style={{ color: mutedColor }}>
                {streakText}
              </Text>
              {(habit.longest_streak || 0) > streak ? (
                <Text className="font-pmedium text-xs mt-0.5" style={{ color: mutedColor }}>
                  Best: {formatStreak(habit, habit.longest_streak)}
                </Text>
              ) : null}
            </View>
          </View>

          <View className="gap-3">
            <View className="flex-row items-center justify-between">
              <Text accessibilityRole="header" className="font-pbold text-base tracking-[-0.3px]" style={{ color: textColor }}>
                Activity
              </Text>
              <Text className="font-pmedium text-xs" style={{ color: mutedColor }}>
                Tap a day to log or change it
              </Text>
            </View>

            {!isLoadingDates ? (
              <Heatmap completedDates={completedDates} habit={habit} onDayPress={setSheetCell} />
            ) : (
              <ActivityIndicator color={accentColor} size="small" />
            )}
          </View>

          <TouchableOpacity
            activeOpacity={0.75}
            onPress={openEdit}
            accessibilityRole="button"
            accessibilityLabel={`Schedule: ${formatTimesOfDay(habit.time_of_day)}, ${formatHabitSchedule(habit)}. Target: ${goalLabel}. Reminder: ${reminderLabel}`}
            accessibilityHint="Opens edit"
            className="rounded-[20px] border overflow-hidden py-1"
            style={{ backgroundColor: cardBg, borderColor }}
          >
            {[
              { label: 'Schedule', value: `${formatTimesOfDay(habit.time_of_day)} · ${formatHabitSchedule(habit)}`, icon: <CalendarIcon size={15} color={readableAccent} /> },
              { label: 'Target', value: goalLabel, icon: <ClockIcon size={15} color={readableAccent} /> },
              {
                label: 'Reminder',
                value: reminderLabel,
                icon: habit.notify === 1 ? <BellIcon size={15} color={readableAccent} /> : <BellDisabledIcon size={15} color={mutedColor} />,
              },
            ].map((row, i) => (
              <View key={row.label}>
                {i > 0 && <View className="h-[1px] mx-3.5" style={{ backgroundColor: borderColor }} />}
                <View className="flex-row items-center px-3.5 py-3 gap-3">
                  <View className="w-[30px] h-[30px] rounded-[10px] items-center justify-center" style={{ backgroundColor: `${accentColor}15` }}>
                    {row.icon}
                  </View>
                  <View className="flex-1">
                    <Text className="font-pbold text-xs tracking-[0.7px] uppercase mb-0.5" style={{ color: mutedColor }}>
                      {row.label}
                    </Text>
                    <Text className="font-psemibold text-sm" style={{ color: textColor }}>
                      {row.value}
                    </Text>
                  </View>
                  {i === 2 && <ChevronIcon direction="right" size={14} color={mutedColor} />}
                </View>
              </View>
            ))}
          </TouchableOpacity>

          <View className="gap-2">
            <Text accessibilityRole="header" className="font-pbold text-base tracking-[-0.3px]" style={{ color: textColor }}>
              History
            </Text>

            {isLoadingActivity && activity.length === 0 ? (
              <ActivityIndicator color={accentColor} size="small" />
            ) : visibleActivity.length === 0 ? (
              <Text className="font-pregular text-sm leading-5" style={{ color: mutedColor }}>
                Nothing logged yet. Your check-ins show up here.
              </Text>
            ) : (
              <>
                {shownActivity.map((entry) => {
                  const when = entry.entry_date ? formatRelative(new Date(entry.entry_date), new Date()) : '';
                  const label = STATUS_LABEL[entry.status] || entry.status;
                  return (
                    <View
                      key={entry.id || entry.entry_date}
                      className="flex-row items-center pl-3 pr-1 py-1.5 rounded-2xl border gap-2.5"
                      style={{ backgroundColor: cardBg, borderColor }}
                    >
                      <View
                        className="w-8 h-8 rounded-[10px] items-center justify-center"
                        style={{ backgroundColor: entry.status === 'Completed' ? `${accentColor}18` : isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)' }}
                      >
                        {getStatusIcon(entry.status || 'Missed')}
                      </View>
                      <View className="flex-1" accessible accessibilityLabel={`${label}, ${when}${entry.actual_time_minutes ? `, ${entry.actual_time_minutes} minutes` : ''}`}>
                        <Text className="font-pbold text-sm" style={{ color: textColor }}>
                          {label}
                        </Text>
                        <Text className="font-pregular text-xs mt-[1px]" style={{ color: mutedColor }}>
                          {when}
                          {entry.note === 'Logged retroactively' ? ' · logged later' : ''}
                        </Text>
                      </View>
                      {entry.actual_time_minutes ? (
                        <Text className="font-pbold text-xs" style={{ color: readableAccent }} importantForAccessibility="no">
                          {entry.actual_time_minutes}m
                        </Text>
                      ) : null}
                      <IconButton onPress={() => onDeleteEntry(entry)} accessibilityLabel={`Delete entry, ${label}, ${when}`}>
                        <BinIcon size={16} color={theme.danger} />
                      </IconButton>
                    </View>
                  );
                })}
                {(hasMoreHistory || showAllHistory) && (
                  <Button
                    variant="ghost"
                    size="md"
                    title={showAllHistory ? 'Show less' : 'See all history'}
                    onPress={() => setShowAllHistory((v) => !v)}
                  />
                )}
              </>
            )}
          </View>
        </ScrollView>

        <View
          className="absolute bottom-0 left-0 right-0 pt-3 px-5 border-t"
          style={{ paddingBottom: bottomPad, backgroundColor: contentBg, borderTopColor: borderColor }}
        >
          {isTimerActive ? (
            (() => {
              const plannedSec = (habit.planned_time_minutes || 0) * 60;
              const cumulativeSec = (habit.today_tracked_minutes || 0) * 60 + secondsElapsed;
              const isThresholdMet = plannedSec <= 0 || cumulativeSec >= plannedSec * 0.5;
              const minutes = Math.max(1, Math.round(secondsElapsed / 60));
              return (
                <View className="gap-1">
                  <TouchableOpacity
                    activeOpacity={0.88}
                    onPress={() => {
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                      saveTimer();
                    }}
                    accessibilityRole="button"
                    className="flex-row items-center justify-center gap-2.5 min-h-[56px] rounded-[18px]"
                    style={{ backgroundColor: accentColor }}
                  >
                    <TickIcon size={18} color={getContrastTextColor(accentColor)} />
                    <Text className="font-pbold text-base tracking-[-0.2px]" style={{ color: getContrastTextColor(accentColor) }}>
                      {isThresholdMet ? 'Finish and save' : 'Save progress'} · {minutes}m
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={cancelTimer}
                    accessibilityRole="button"
                    accessibilityHint="You can undo this"
                    className="items-center justify-center min-h-[44px]"
                  >
                    <Text className="font-psemibold text-sm" style={{ color: theme.danger }}>
                      Discard session
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })()
          ) : (
            <TouchableOpacity
              activeOpacity={0.88}
              onPress={() => (isFullyDoneToday ? untrack(habit) : track(habit))}
              accessibilityRole="button"
              accessibilityState={{ checked: isFullyDoneToday }}
              accessibilityHint={isFullyDoneToday ? 'Marks today as not done. You can undo this.' : undefined}
              className="flex-row items-center justify-center gap-2.5 min-h-[56px] rounded-[18px]"
              style={{ backgroundColor: isFullyDoneToday ? (isDark ? 'rgba(255,255,255,0.08)' : '#F2F4F7') : accentColor }}
            >
              {isFullyDoneToday ? (
                <>
                  <TickIcon size={18} color={theme.textSecondary} />
                  <Text className="font-pbold text-base tracking-[-0.2px]" style={{ color: theme.textSecondary }}>
                    Done today · Undo
                  </Text>
                </>
              ) : (
                <>
                  <TickIcon size={18} color={getContrastTextColor(accentColor)} />
                  <Text className="font-pbold text-base tracking-[-0.2px]" style={{ color: getContrastTextColor(accentColor) }}>
                    {completedToday > 0 ? `Check in again · ${completedToday} of ${totalDailyTarget} done` : 'Mark as done'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          )}
        </View>
      </View>

      <DaySheet
        cell={sheetCell}
        accentColor={accentColor}
        onClose={() => setSheetCell(null)}
        onDone={(c) => track(habit, c.date, 'Completed')}
        onSkip={(c) => track(habit, c.date, 'Skipped')}
        onClear={(c) => clearDay(habit, c.date, c.date === getLocalDateISO() ? 'today' : formatDayLabel(c.date))}
      />
    </View>
  );
}
