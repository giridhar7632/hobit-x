import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { useQuery, useQueryClient } from 'meridian-lite';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CompletionIndicator } from '@/components/home/completion-indicator';
import { IconButton } from '@/components/ui/icon-button';
import { FONTS } from '@/constants/fonts';
import { getContrastTextColor, getHabitColor, getReadableAccentColor } from '@/constants/habit-colors';
import { CalendarIcon, ChevronIcon, ClockIcon, FlameIcon, renderHabitIcon } from '@/constants/icons';
import { useAppTheme } from '@/context/theme-context';
import { useHabitTracking } from '@/hooks/use-habit-tracking';
import { useThemeColors } from '@/hooks/use-theme-colors';
import { getCalendarMonthData, getEarliestHabitDate, getHabitsWithEntriesForDate } from '@/utils/actions';
import { getLocalDateISO, parseLocalDate } from '@/utils/dates';
import { getHabitTotalReminders } from '@/utils/notifications';
import { CalendarDayItem } from '@/utils/optimistic';
import { formatStreak } from '@/utils/streak-copy';
import { showErrorToast } from '@/utils/toast';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function formatISODate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

type DayProgress = 'all' | 'some' | 'none';

/** Dot that differs by shape as well as color: filled (all), ring with a center (some), or empty ring (none). */
function ProgressDot({ progress, color, mutedColor }: { progress: DayProgress; color: string; mutedColor: string }) {
  const size = 8;
  const round = { width: size, height: size, borderRadius: size / 2, alignItems: 'center' as const, justifyContent: 'center' as const };
  if (progress === 'all') return <View style={[round, { backgroundColor: color }]} />;
  if (progress === 'some') {
    return (
      <View style={[round, { borderWidth: 1.5, borderColor: color }]}>
        <View style={{ width: 3, height: 3, borderRadius: 1.5, backgroundColor: color }} />
      </View>
    );
  }
  return <View style={[round, { borderWidth: 1.5, borderColor: mutedColor }]} />;
}

export default function CalendarScreen() {
  const theme = useThemeColors();
  const isDark = theme.isDark;
  const { activeColor } = useAppTheme();
  const queryClient = useQueryClient();
  const { track, untrack, celebrations } = useHabitTracking();

  const [todayISO, setTodayISO] = useState(getLocalDateISO());
  const today = parseLocalDate(todayISO);
  const [currentMonthDate, setCurrentMonthDate] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState(todayISO);

  const currentYear = currentMonthDate.getFullYear();
  const currentMonthIndex = currentMonthDate.getMonth();

  useFocusEffect(
    useCallback(() => {
      setTodayISO(getLocalDateISO());
      queryClient.invalidateQueries({ queryKey: ['calendar-month'] });
      queryClient.invalidateQueries({ queryKey: ['calendar-day'] });
    }, [queryClient])
  );

  const { data: earliest } = useQuery({ queryKey: ['calendar-earliest'], queryFn: getEarliestHabitDate });

  const monthQuery = useQuery({
    queryKey: ['calendar-month', currentYear, currentMonthIndex],
    queryFn: async () => {
      const start = formatISODate(currentYear, currentMonthIndex, 1);
      const end = formatISODate(currentYear, currentMonthIndex, new Date(currentYear, currentMonthIndex + 1, 0).getDate());
      const rows = await getCalendarMonthData(start, end);
      const map: Record<string, { completedCount: number; totalScheduled: number }> = {};
      for (const r of rows) map[r.date] = { completedCount: r.completedCount, totalScheduled: r.totalScheduled };
      return map;
    },
  });

  const dayQuery = useQuery<CalendarDayItem[]>({
    queryKey: ['calendar-day', selectedDate],
    queryFn: () => getHabitsWithEntriesForDate(selectedDate),
  });

  useEffect(() => {
    if (monthQuery.isError) showErrorToast("Couldn't load this month", monthQuery.error);
  }, [monthQuery.isError, monthQuery.error]);
  useEffect(() => {
    if (dayQuery.isError) showErrorToast("Couldn't load this day", dayQuery.error);
  }, [dayQuery.isError, dayQuery.error]);

  const monthData = monthQuery.data ?? {};
  const dayDetails = useMemo(() => dayQuery.data ?? [], [dayQuery.data]);

  const minMonth = useMemo(() => {
    const d = earliest ? parseLocalDate(earliest) : today;
    return new Date(d.getFullYear(), d.getMonth(), 1);
  }, [earliest, today]);
  const thisMonthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const canGoPrev = new Date(currentYear, currentMonthIndex - 1, 1) >= minMonth;
  const canGoNext = new Date(currentYear, currentMonthIndex + 1, 1) <= thisMonthStart;

  const changeMonth = (delta: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCurrentMonthDate(new Date(currentYear, currentMonthIndex + delta, 1));
  };

  const jumpToToday = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCurrentMonthDate(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedDate(todayISO);
  };

  const calendarDays = useMemo(() => {
    const daysInMonth = new Date(currentYear, currentMonthIndex + 1, 0).getDate();
    const offset = (new Date(currentYear, currentMonthIndex, 1).getDay() + 6) % 7;
    const days: { dayNumber: number; dateISO: string; isCurrentMonth: boolean }[] = [];
    const prevMonthDays = new Date(currentYear, currentMonthIndex, 0).getDate();
    for (let i = offset - 1; i >= 0; i--) {
      const d = new Date(currentYear, currentMonthIndex - 1, prevMonthDays - i);
      days.push({ dayNumber: d.getDate(), dateISO: formatISODate(d.getFullYear(), d.getMonth(), d.getDate()), isCurrentMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      days.push({ dayNumber: d, dateISO: formatISODate(currentYear, currentMonthIndex, d), isCurrentMonth: true });
    }
    const remaining = (7 - (days.length % 7)) % 7;
    for (let i = 1; i <= remaining; i++) {
      const d = new Date(currentYear, currentMonthIndex + 1, i);
      days.push({ dayNumber: i, dateISO: formatISODate(d.getFullYear(), d.getMonth(), d.getDate()), isCurrentMonth: false });
    }
    return days;
  }, [currentYear, currentMonthIndex]);

  const selected = parseLocalDate(selectedDate);
  const formattedSelectedDate = selected.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
  const isPastSelected = selectedDate < todayISO;
  const isFutureSelected = selectedDate > todayISO;

  const stats = useMemo(
    () => ({
      total: dayDetails.length,
      completed: dayDetails.filter((d) => d.isCompleted).length,
      minutes: dayDetails.reduce((acc, d) => acc + d.totalTimeMinutes, 0),
    }),
    [dayDetails]
  );

  const isTodayInView = today.getFullYear() === currentYear && today.getMonth() === currentMonthIndex;
  const doneColor = theme.success;

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.textPrimary }]}>
            Calendar
          </Text>
          {(!isTodayInView || selectedDate !== todayISO) && (
            <IconButton
              wide
              size={36}
              onPress={jumpToToday}
              accessibilityLabel="Go to today"
              variant="tonal"
            >
              <Text style={[styles.todayJumpBtnText, { color: theme.textPrimary }]}>Today</Text>
            </IconButton>
          )}
        </View>

        <View style={[styles.calendarCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.monthHeaderRow}>
            <IconButton variant="neutral" size={36} onPress={() => changeMonth(-1)} disabled={!canGoPrev} accessibilityLabel="Previous month">
              <ChevronIcon direction="left" size={20} color={theme.textPrimary} />
            </IconButton>
            <Text accessibilityRole="header" style={[styles.monthTitleText, { color: theme.textPrimary }]}>
              {MONTH_NAMES[currentMonthIndex]} {currentYear}
            </Text>
            <IconButton variant="neutral" size={36} onPress={() => changeMonth(1)} disabled={!canGoNext} accessibilityLabel="Next month">
              <ChevronIcon direction="right" size={20} color={theme.textPrimary} />
            </IconButton>
          </View>

          <View style={styles.weekdayRow} importantForAccessibility="no-hide-descendants">
            {WEEKDAY_NAMES.map((w) => (
              <Text key={w} maxFontSizeMultiplier={1.2} style={[styles.weekdayText, { color: theme.textMuted }]}>
                {w}
              </Text>
            ))}
          </View>

          <View style={styles.gridContainer}>
            {calendarDays.map((item) => {
              const isSelected = item.dateISO === selectedDate;
              const isToday = item.dateISO === todayISO;
              const stat = monthData[item.dateISO];
              const total = stat?.totalScheduled ?? 0;
              const done = stat?.completedCount ?? 0;
              const isFuture = item.dateISO > todayISO;
              const showDot = item.isCurrentMonth && !isFuture && total > 0;
              const progress: DayProgress = done >= total ? 'all' : done > 0 ? 'some' : 'none';
              const selectedText = getContrastTextColor(activeColor.accent);
              const dayLabel = parseLocalDate(item.dateISO).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
              const a11yStatus = isFuture ? 'upcoming' : total === 0 ? 'nothing scheduled' : `${Math.min(done, total)} of ${total} done`;

              return (
                <TouchableOpacity
                  key={item.dateISO}
                  activeOpacity={0.7}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setSelectedDate(item.dateISO);
                    if (!item.isCurrentMonth) {
                      const d = parseLocalDate(item.dateISO);
                      setCurrentMonthDate(new Date(d.getFullYear(), d.getMonth(), 1));
                    }
                  }}
                  disabled={!item.isCurrentMonth && isFuture}
                  accessibilityRole="button"
                  accessibilityLabel={`${isToday ? 'Today, ' : ''}${dayLabel}, ${a11yStatus}`}
                  accessibilityState={{ selected: isSelected }}
                  style={styles.dayCell}
                >
                  <View
                    style={[
                      styles.dayContent,
                      isSelected && { backgroundColor: activeColor.accent },
                      isToday && !isSelected && { borderWidth: 1.5, borderColor: activeColor.accent },
                    ]}
                  >
                    <Text
                      maxFontSizeMultiplier={1.2}
                      style={[
                        styles.dayNumberText,
                        {
                          color: isSelected
                            ? selectedText
                            : !item.isCurrentMonth || isFuture
                              ? theme.textDisabled
                              : theme.textPrimary,
                          fontFamily: isSelected || isToday ? FONTS.bold : FONTS.medium,
                        },
                      ]}
                    >
                      {item.dayNumber}
                    </Text>
                    <View style={styles.indicatorContainer}>
                      {showDot ? (
                        <ProgressDot
                          progress={progress}
                          color={isSelected ? selectedText : doneColor}
                          mutedColor={isSelected ? selectedText : theme.textMuted}
                        />
                      ) : null}
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.legendRow} importantForAccessibility="no-hide-descendants">
            {([
              ['all', 'All done'],
              ['some', 'Some done'],
              ['none', 'None done'],
            ] as const).map(([p, label]) => (
              <View key={p} style={styles.legendItem}>
                <ProgressDot progress={p} color={doneColor} mutedColor={theme.textMuted} />
                <Text maxFontSizeMultiplier={1.3} style={[styles.legendText, { color: theme.textMuted }]}>
                  {label}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.detailsSection}>
          <View style={styles.detailsHeaderRow}>
            <View style={styles.detailsHeaderLeft}>
              <Text accessibilityRole="header" style={[styles.detailsDateTitle, { color: theme.textPrimary }]}>
                {formattedSelectedDate}
              </Text>
              <Text style={[styles.detailsSubtitle, { color: theme.textMuted }]}>
                {stats.total > 0
                  ? `${stats.completed} of ${stats.total} done`
                  : isPastSelected
                    ? 'No habits were scheduled'
                    : 'No habits scheduled'}
              </Text>
            </View>
            {stats.minutes > 0 && (
              <View style={[styles.timeBadge, { backgroundColor: theme.cardAlt }]}>
                <ClockIcon size={13} color={theme.textMuted} />
                <Text style={[styles.timeBadgeText, { color: theme.textPrimary }]}>{stats.minutes}m tracked</Text>
              </View>
            )}
          </View>

          {dayQuery.isLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator color={activeColor.accent} size="small" accessibilityLabel="Loading day" />
            </View>
          ) : dayDetails.length === 0 ? (
            <View style={[styles.emptyDayCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={[styles.emptyIcon, { backgroundColor: theme.control }]} importantForAccessibility="no-hide-descendants">
                <CalendarIcon size={20} color={theme.textMuted} />
              </View>
              <Text style={[styles.emptyDayTitle, { color: theme.textPrimary }]}>
                {isPastSelected ? 'Nothing was scheduled' : 'Nothing scheduled'}
              </Text>
              <Text style={[styles.emptyDaySubtitle, { color: theme.textMuted }]}>
                {isPastSelected
                  ? 'None of your habits were due on this day.'
                  : isFutureSelected
                    ? 'None of your habits are due on this day.'
                    : 'None of your habits are due today.'}
              </Text>
            </View>
          ) : (
            <View className="rounded-[20px] border shadow-sm shadow-black/5 overflow-visible" style={{ backgroundColor: theme.card, borderColor: theme.border }}>
              {dayDetails.map((item, idx) => {
                const habitDef = getHabitColor(item.habit.color);
                const readable = getReadableAccentColor(item.habit.color, isDark);
                const completedCount = item.entries.filter((e) => e.status === 'Completed').length;
                const habitForDay = { ...item.habit, today_completed_count: completedCount };
                const note = item.entries.find((e) => e.note && e.note !== 'Logged retroactively')?.note;
                const isLast = idx === dayDetails.length - 1;

                return (
                  <View
                    key={item.habit.id}
                    className={`flex-row items-center py-2.5 pl-4 pr-2 gap-3 overflow-visible ${isLast ? '' : 'border-b'}`}
                    style={!isLast ? { borderBottomColor: theme.border } : undefined}
                  >
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => {
                        Haptics.selectionAsync();
                        router.push(`/habits/${item.habit.id}`);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`${item.habit.name}${item.isSkipped && !item.isCompleted ? ', skipped' : ''}`}
                      accessibilityHint="Opens habit details"
                      className="flex-1 flex-row items-center gap-3.5 min-h-[44px]"
                    >
                      <View style={{ backgroundColor: habitDef.pastelBg }} className="w-[38px] h-[38px] rounded-xl items-center justify-center">
                        {renderHabitIcon(item.habit.icon, getContrastTextColor(habitDef.pastelBg), 18)}
                      </View>
                      <View className="flex-1">
                        <Text
                          numberOfLines={1}
                          className={`font-psemibold text-[15px] tracking-tight ${item.isCompleted ? 'line-through' : ''}`}
                          style={{ color: item.isCompleted ? theme.textMuted : theme.textPrimary }}
                        >
                          {item.habit.name}
                        </Text>
                        <View className="flex-row items-center gap-2.5 mt-0.5">
                          {item.isSkipped && !item.isCompleted ? (
                            <Text className="font-psemibold text-xs" style={{ color: theme.warning }}>
                              Skipped
                            </Text>
                          ) : null}
                          {item.totalTimeMinutes > 0 || item.habit.planned_time_minutes ? (
                            <View className="flex-row items-center gap-1">
                              <ClockIcon size={12} color={readable} />
                              <Text className="font-pmedium text-xs" style={{ color: theme.textMuted }}>
                                {item.totalTimeMinutes || item.habit.planned_time_minutes} min
                              </Text>
                            </View>
                          ) : null}
                          {item.habit.current_streak > 0 ? (
                            <View className="flex-row items-center gap-1">
                              <FlameIcon size={12} color={readable} />
                              <Text className="font-pmedium text-xs" style={{ color: theme.textMuted }}>
                                {formatStreak(item.habit, item.habit.current_streak)}
                              </Text>
                            </View>
                          ) : null}
                          {note ? (
                            <Text numberOfLines={1} className="font-pregular text-xs flex-1 italic" style={{ color: theme.textMuted }}>
                              {`"${note}"`}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                    </TouchableOpacity>

                    {!isFutureSelected && !item.isCompleted && !item.isSkipped ? (
                      <IconButton
                        wide
                        size={32}
                        onPress={() => track(habitForDay, selectedDate, 'Skipped')}
                        accessibilityLabel={`Skip ${item.habit.name} on ${formattedSelectedDate}`}
                        variant="neutral"
                      >
                        <Text className="font-psemibold text-xs" style={{ color: theme.textSecondary }}>
                          Skip
                        </Text>
                      </IconButton>
                    ) : null}

                    <CompletionIndicator
                      label={`${item.habit.name}, ${formattedSelectedDate}`}
                      isCompleted={item.isCompleted}
                      completedCount={completedCount}
                      totalCount={getHabitTotalReminders(item.habit)}
                      accentColor={habitDef.accent}
                      size={34}
                      disabled={isFutureSelected}
                      onTrack={() => track(habitForDay, selectedDate)}
                      onUntrack={() => untrack(habitForDay, selectedDate)}
                      celebration={celebrations[item.habit.id]}
                      style={{ marginHorizontal: 4 }}
                    />
                  </View>
                );
              })}
            </View>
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
    marginBottom: 12,
    minHeight: 48,
  },
  title: { fontFamily: FONTS.bold, fontSize: 26, letterSpacing: -0.6 },
  todayJumpBtnText: { fontFamily: FONTS.bold, fontSize: 13 },
  calendarCard: {
    marginHorizontal: 18,
    borderRadius: 22,
    padding: 12,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 2,
  },
  monthHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  monthTitleText: { fontFamily: FONTS.bold, fontSize: 17, letterSpacing: -0.3 },
  weekdayRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8, paddingHorizontal: 4 },
  weekdayText: { fontFamily: FONTS.semibold, flex: 1, textAlign: 'center', fontSize: 12 },
  gridContainer: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: { width: '14.285%', alignItems: 'center', paddingVertical: 2 },
  dayContent: {
    width: 42,
    height: 46,
    borderRadius: 12,
    borderCurve: 'continuous',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 3,
  },
  dayNumberText: { fontFamily: FONTS.medium, fontSize: 15 },
  indicatorContainer: { height: 10, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  legendRow: { flexDirection: 'row', justifyContent: 'center', gap: 14, marginTop: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendText: { fontFamily: FONTS.medium, fontSize: 12 },
  detailsSection: { marginTop: 22, paddingHorizontal: 20 },
  detailsHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  detailsHeaderLeft: { flex: 1, paddingRight: 8 },
  detailsDateTitle: { fontFamily: FONTS.bold, fontSize: 18, letterSpacing: -0.3 },
  detailsSubtitle: { fontFamily: FONTS.medium, fontSize: 13, marginTop: 2 },
  timeBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  timeBadgeText: { fontFamily: FONTS.semibold, fontSize: 12 },
  loadingContainer: { paddingVertical: 32, alignItems: 'center' },
  emptyDayCard: { padding: 24, borderRadius: 18, alignItems: 'center', borderWidth: 1, marginTop: 4 },
  emptyIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyDayTitle: { fontFamily: FONTS.bold, fontSize: 15, marginBottom: 4 },
  emptyDaySubtitle: { fontFamily: FONTS.regular, fontSize: 14, textAlign: 'center' },
});
