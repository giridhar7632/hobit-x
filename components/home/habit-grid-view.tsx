import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { CompletionIndicator } from '@/components/home/completion-indicator';
import { onColorPalette } from '@/components/home/habit-card-view';
import type { HabitViewProps } from '@/components/home/habit-list-view';
import { StartTimerButton, TimerControls } from '@/components/home/timer-controls';
import { ActiveDot } from '@/components/ui/active-dot';
import { getHabitColor } from '@/constants/habit-colors';
import { ClockIcon, FlameIcon, renderHabitIcon } from '@/constants/icons';
import { useTimer } from '@/context/timer-context';
import { getHabitTotalReminders } from '@/utils/notifications';
import { formatStreak, streakAccessibilityLabel } from '@/utils/streak-copy';
import { formatActiveTime } from '@/utils/time-format';

export function HabitGridView({
  habits,
  onPressHabit,
  onTrackHabit,
  onUntrackHabit,
  isFullyCompleted,
  celebrations,
}: HabitViewProps) {
  const { habit: activeHabit, secondsElapsed, isRunning } = useTimer();

  const sortedHabits = React.useMemo(() => {
    if (!activeHabit) return habits;
    return [...habits].sort((a, b) => (a.id === activeHabit.id ? -1 : b.id === activeHabit.id ? 1 : 0));
  }, [habits, activeHabit]);

  return (
    <View className="flex-row flex-wrap px-4 gap-3">
      {sortedHabits.map((habit) => {
        const colorDef = getHabitColor(habit.color);
        const completed = isFullyCompleted(habit);
        const isThisActive = activeHabit?.id === habit.id;
        const c = onColorPalette(colorDef.hex);
        const openLabel = `${habit.name}${habit.current_streak > 0 ? `, ${streakAccessibilityLabel(habit, habit.current_streak)}` : ''}`;

        return (
          <View
            key={habit.id}
            style={[
              {
                width: '48%',
                backgroundColor: colorDef.hex,
                borderColor: isThisActive ? c.text : c.border,
                borderWidth: isThisActive ? 1.5 : 1,
              },
              completed && { opacity: 0.7 },
            ]}
            className="rounded-[22px] p-3 min-h-[156px] justify-between shadow-sm shadow-black/5"
          >
            <View className="flex-row items-center justify-between">
              <View style={{ backgroundColor: c.chip }} className="w-9 h-9 rounded-xl items-center justify-center">
                {renderHabitIcon(habit.icon, c.text, 20)}
              </View>
              <CompletionIndicator
                label={habit.name}
                isCompleted={completed}
                completedCount={habit.today_completed_count || 0}
                totalCount={getHabitTotalReminders(habit)}
                accentColor={c.text}
                size={36}
                onTrack={() => onTrackHabit(habit)}
                onUntrack={() => onUntrackHabit(habit)}
                celebration={celebrations[habit.id]}
              />
            </View>

            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => onPressHabit(habit)}
              accessibilityRole="button"
              accessibilityLabel={openLabel}
              accessibilityHint="Opens habit details"
              className="my-2 min-h-[44px] justify-center"
            >
              <Text
                numberOfLines={2}
                style={{ color: c.text, textDecorationLine: completed ? 'line-through' : 'none' }}
                className="font-pbold text-[15px] tracking-tight leading-5"
              >
                {habit.name}
              </Text>

              {isThisActive ? (
                <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(150)} className="flex-row items-center gap-1.5 mt-1">
                  <ActiveDot color={c.text} running={isRunning} size={6} />
                  <Text maxFontSizeMultiplier={1.3} className="font-psemibold text-xs" style={{ color: c.text }}>
                    {formatActiveTime(secondsElapsed)}
                  </Text>
                </Animated.View>
              ) : habit.description ? (
                <Text numberOfLines={1} style={{ color: c.subtext }} className="font-pregular text-xs mt-0.5">
                  {habit.description}
                </Text>
              ) : null}
            </TouchableOpacity>

            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-1.5 flex-shrink">
                {habit.planned_time_minutes && !isThisActive ? (
                  <View style={{ backgroundColor: c.chip }} className="flex-row items-center gap-1 px-2 py-0.5 rounded-lg">
                    <ClockIcon size={12} color={c.text} />
                    <Text maxFontSizeMultiplier={1.3} style={{ color: c.text }} className="font-psemibold text-xs">
                      {habit.planned_time_minutes}m
                    </Text>
                  </View>
                ) : null}
                {habit.current_streak > 0 && !isThisActive ? (
                  <View style={{ backgroundColor: c.chip }} className="flex-row items-center gap-1 px-2 py-0.5 rounded-lg">
                    <FlameIcon size={12} color={c.text} />
                    <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={{ color: c.text }} className="font-psemibold text-xs">
                      {formatStreak(habit, habit.current_streak)}
                    </Text>
                  </View>
                ) : null}
              </View>

              {isThisActive ? (
                <TimerControls habit={habit} color={c.text} background={c.control} stopColor={c.stop} compact />
              ) : habit.planned_time_minutes && !completed && !activeHabit ? (
                <StartTimerButton habit={habit} color={c.text} background={c.control} />
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}
