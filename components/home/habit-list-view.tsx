import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { CompletionIndicator } from '@/components/home/completion-indicator';
import { StartTimerButton, TimerControls } from '@/components/home/timer-controls';
import { ActiveDot } from '@/components/ui/active-dot';
import { getContrastTextColor, getHabitColor, getReadableAccentColor } from '@/constants/habit-colors';
import {
    ClockIcon,
    FlameIcon,
    MoonIcon,
    renderHabitIcon,
    SparklesIcon,
    SunIcon,
    SunsetIcon,
} from '@/constants/icons';
import { useTimer } from '@/context/timer-context';
import type { Celebration } from '@/hooks/use-habit-tracking';
import { useThemeColors } from '@/hooks/use-theme-colors';
import { groupHabitsByTimeOfDay } from '@/utils/habit-grouping';
import { getHabitTotalReminders, TimeOfDay } from '@/utils/notifications';
import { formatStreak, streakAccessibilityLabel } from '@/utils/streak-copy';
import { formatActiveTime } from '@/utils/time-format';
import { Habit } from '@/utils/types';

export interface HabitViewProps {
  habits: Habit[];
  onPressHabit: (habit: Habit) => void;
  onTrackHabit: (habit: Habit) => void;
  onUntrackHabit: (habit: Habit) => void;
  isFullyCompleted: (habit: Habit) => boolean;
  celebrations: Record<string, Celebration>;
}

const SECTIONS: { key: TimeOfDay; label: string; icon: (props: any) => React.ReactElement }[] = [
  { key: 'morning', label: 'Morning', icon: SunIcon },
  { key: 'afternoon', label: 'Afternoon', icon: SunsetIcon },
  { key: 'evening', label: 'Evening', icon: MoonIcon },
  { key: 'anytime', label: 'Anytime', icon: SparklesIcon },
];

function InlineTimerRow({ habit }: { habit: Habit }) {
  const { secondsElapsed, isRunning } = useTimer();
  const theme = useThemeColors();
  const color = getReadableAccentColor(habit.color, theme.isDark);

  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      exiting={FadeOut.duration(150)}
      layout={LinearTransition.duration(250).easing(Easing.inOut(Easing.ease))}
      className="flex-row items-center gap-2 mt-1"
    >
      <ActiveDot color={color} running={isRunning} />
      <Text maxFontSizeMultiplier={1.3} className="font-psemibold text-xs" style={{ color }}>
        {isRunning ? 'Active' : 'Paused'} · {formatActiveTime(secondsElapsed)}
      </Text>
    </Animated.View>
  );
}

export function HabitListView({
  habits,
  onPressHabit,
  onTrackHabit,
  onUntrackHabit,
  isFullyCompleted,
  celebrations,
}: HabitViewProps) {
  const theme = useThemeColors();
  const { habit: activeHabit } = useTimer();
  const grouped = React.useMemo(() => groupHabitsByTimeOfDay(habits), [habits]);

  return (
    <View className="px-5">
      {SECTIONS.map((section) => {
        const sectionHabits = grouped[section.key];
        if (!sectionHabits || sectionHabits.length === 0) return null;
        const SectionIcon = section.icon;

        return (
          <View key={section.key} className="mb-6">
            <View
              accessible
              accessibilityRole="header"
              accessibilityLabel={`${section.label}, ${sectionHabits.length} ${sectionHabits.length === 1 ? 'habit' : 'habits'}`}
              className="flex-row items-center gap-1.5 mb-2.5 px-1"
            >
              <SectionIcon size={14} color={theme.textMuted} />
              <Text
                maxFontSizeMultiplier={1.3}
                className="font-pbold text-xs tracking-wider uppercase"
                style={{ color: theme.textMuted }}
              >
                {section.label}
              </Text>
              <Text maxFontSizeMultiplier={1.3} className="font-pmedium text-xs" style={{ color: theme.textMuted }}>
                · {sectionHabits.length}
              </Text>
            </View>

            <View
              className="rounded-[20px] border shadow-sm shadow-black/5 overflow-visible"
              style={{ backgroundColor: theme.card, borderColor: theme.border }}
            >
              {sectionHabits.map((habit, idx) => {
                const colorDef = getHabitColor(habit.color);
                const readableAccent = getReadableAccentColor(habit.color, theme.isDark);
                const completed = isFullyCompleted(habit);
                const totalReminders = getHabitTotalReminders(habit);
                const completedCount = habit.today_completed_count || 0;
                const isThisActive = activeHabit?.id === habit.id;
                const isLast = idx === sectionHabits.length - 1;

                return (
                  <Animated.View
                    key={habit.id}
                    layout={LinearTransition.duration(300).easing(Easing.inOut(Easing.ease))}
                    className={`overflow-visible ${idx === 0 ? 'rounded-t-[20px]' : ''} ${isLast ? 'rounded-b-[20px]' : 'border-b'}`}
                    style={[
                      !isLast ? { borderBottomColor: theme.border } : null,
                      isThisActive ? { backgroundColor: `${colorDef.accent}${theme.isDark ? '1F' : '14'}` } : null,
                    ]}
                  >
                    <View className="flex-row items-center py-3 pl-4 pr-2 gap-3 overflow-visible">
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => onPressHabit(habit)}
                        accessibilityRole="button"
                        accessibilityLabel={`${habit.name}${habit.current_streak > 0 ? `, ${streakAccessibilityLabel(habit, habit.current_streak)}` : ''}`}
                        accessibilityHint="Opens habit details"
                        className="flex-1 flex-row items-center gap-3.5 min-h-[44px]"
                      >
                        <View
                          style={{ backgroundColor: colorDef.pastelBg, opacity: completed ? 0.7 : 1 }}
                          className="w-[38px] h-[38px] rounded-xl items-center justify-center"
                        >
                          {renderHabitIcon(habit.icon, getContrastTextColor(colorDef.pastelBg), 18)}
                        </View>

                        <View className="flex-1">
                          <Text
                            numberOfLines={1}
                            className={`font-psemibold text-[15px] tracking-tight ${completed ? 'line-through' : ''}`}
                            style={{ color: completed ? theme.textMuted : theme.textPrimary }}
                          >
                            {habit.name}
                          </Text>

                          {isThisActive ? (
                            <InlineTimerRow habit={habit} />
                          ) : (
                            <View className="flex-row items-center gap-2.5 mt-0.5">
                              {habit.planned_time_minutes ? (
                                <View className="flex-row items-center gap-1">
                                  <ClockIcon size={12} color={readableAccent} />
                                  <Text maxFontSizeMultiplier={1.3} className="font-pmedium text-xs" style={{ color: theme.textMuted }}>
                                    {habit.planned_time_minutes} min
                                  </Text>
                                </View>
                              ) : null}

                              {habit.current_streak > 0 ? (
                                <View className="flex-row items-center gap-1">
                                  <FlameIcon size={12} color={readableAccent} />
                                  <Text maxFontSizeMultiplier={1.3} className="font-pmedium text-xs" style={{ color: theme.textMuted }}>
                                    {formatStreak(habit, habit.current_streak)}
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                          )}
                        </View>
                      </TouchableOpacity>

                      <View className="flex-row items-center gap-1 overflow-visible z-[9999]">
                        {isThisActive ? (
                          <TimerControls
                            habit={habit}
                            color={readableAccent}
                            background={theme.isDark ? `${readableAccent}26` : `${readableAccent}1A`}
                            stopColor={theme.danger}
                            compact
                          />
                        ) : habit.planned_time_minutes && !completed && !activeHabit ? (
                          <StartTimerButton
                            habit={habit}
                            color={readableAccent}
                            background={theme.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)'}
                          />
                        ) : null}

                        <CompletionIndicator
                          label={habit.name}
                          isCompleted={completed}
                          completedCount={completedCount}
                          totalCount={totalReminders}
                          accentColor={colorDef.accent}
                          size={36}
                          onTrack={() => onTrackHabit(habit)}
                          onUntrack={() => onUntrackHabit(habit)}
                          celebration={celebrations[habit.id]}
                          style={{ marginHorizontal: 4 }}
                        />
                      </View>
                    </View>
                  </Animated.View>
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
}
