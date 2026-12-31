import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { CompletionIndicator } from '@/components/home/completion-indicator';
import type { HabitViewProps } from '@/components/home/habit-list-view';
import { StartTimerButton, TimerControls } from '@/components/home/timer-controls';
import { ActiveDot } from '@/components/ui/active-dot';
import { getContrastTextColor, getHabitColor } from '@/constants/habit-colors';
import { BellIcon, ClockIcon, FlameIcon, renderHabitIcon } from '@/constants/icons';
import { useTimer } from '@/context/timer-context';
import { getHabitTotalReminders, parseNotifyTimes } from '@/utils/notifications';
import { formatStreak, streakAccessibilityLabel } from '@/utils/streak-copy';
import { formatActiveTime } from '@/utils/time-format';
import { Habit } from '@/utils/types';

/** Colors that read on a saturated habit-colored surface. */
export function onColorPalette(hex: string) {
  const contrast = getContrastTextColor(hex);
  const light = contrast === '#FFFFFF';
  return {
    text: contrast,
    subtext: light ? 'rgba(255,255,255,0.85)' : 'rgba(28,28,30,0.78)',
    chip: light ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.08)',
    control: light ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.12)',
    border: light ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.08)',
    divider: light ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.08)',
    glow: light ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.06)',
    stop: light ? '#FFFFFF' : '#9F1239',
  };
}

function reminderLabel(habit: Habit): string | null {
  if (!habit.notify || !habit.notify_time) return null;
  const times = parseNotifyTimes(habit.notify_time);
  if (times.length === 0) return null;
  const first = new Date(times[0]);
  if (isNaN(first.getTime())) return null;
  const formatted = first.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return times.length > 1 ? `${formatted} (+${times.length - 1})` : formatted;
}

function Chip({ icon, label, bg, color }: { icon: React.ReactNode; label: string; bg: string; color: string }) {
  return (
    <View style={{ backgroundColor: bg }} className="flex-row items-center gap-1.5 px-2.5 py-1 rounded-[10px]">
      {icon}
      <Text maxFontSizeMultiplier={1.3} style={{ color }} className="font-psemibold text-xs">
        {label}
      </Text>
    </View>
  );
}

export function HabitCardView({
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
    <View className="px-5 gap-3.5">
      {sortedHabits.map((habit) => {
        const colorDef = getHabitColor(habit.color);
        const completed = isFullyCompleted(habit);
        const isThisActive = activeHabit?.id === habit.id;
        const c = onColorPalette(colorDef.hex);
        const remindAt = reminderLabel(habit);
        const openLabel = `${habit.name}${habit.current_streak > 0 ? `, ${streakAccessibilityLabel(habit, habit.current_streak)}` : ''}`;

        return (
          <View
            key={habit.id}
            style={[
              {
                backgroundColor: colorDef.hex,
                borderColor: isThisActive ? c.text : c.border,
                borderWidth: isThisActive ? 1.5 : 1,
              },
              completed && { opacity: 0.7 },
            ]}
            className="rounded-[24px] px-4 py-5 shadow-sm shadow-black/5"
          >
            <View className="flex-row items-center gap-3">
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => onPressHabit(habit)}
                accessibilityRole="button"
                accessibilityLabel={openLabel}
                accessibilityHint="Opens habit details"
                className="flex-1 flex-row items-center gap-3.5 min-h-[44px]"
              >
                <View style={{ backgroundColor: c.chip }} className="w-11 h-11 rounded-[14px] items-center justify-center">
                  {renderHabitIcon(habit.icon, c.text, 24)}
                </View>
                <View className="flex-1">
                  <Text
                    numberOfLines={1}
                    style={{ color: c.text, textDecorationLine: completed ? 'line-through' : 'none' }}
                    className="font-pbold text-[17px] tracking-tight"
                  >
                    {habit.name}
                  </Text>
                  {habit.description ? (
                    <Text numberOfLines={1} style={{ color: c.subtext }} className="font-pregular text-xs mt-0.5">
                      {habit.description}
                    </Text>
                  ) : null}
                </View>
              </TouchableOpacity>

              <CompletionIndicator
                label={habit.name}
                isCompleted={completed}
                completedCount={habit.today_completed_count || 0}
                totalCount={getHabitTotalReminders(habit)}
                accentColor={c.text}
                size={40}
                onTrack={() => onTrackHabit(habit)}
                onUntrack={() => onUntrackHabit(habit)}
                celebration={celebrations[habit.id]}
              />
            </View>

            {isThisActive ? (
              <Animated.View
                entering={FadeIn.duration(200)}
                exiting={FadeOut.duration(150)}
                className="mt-4 pt-3 border-t flex-row items-center gap-2"
                style={{ borderTopColor: c.divider }}
              >
                <View style={{ backgroundColor: c.glow }} className="flex-1 flex-row items-center gap-2 px-3 py-2.5 rounded-[12px]">
                  <ActiveDot color={c.text} running={isRunning} />
                  <Text maxFontSizeMultiplier={1.3} className="font-psemibold text-xs flex-1" style={{ color: c.text }}>
                    {isRunning ? 'Active' : 'Paused'} · {formatActiveTime(secondsElapsed)}
                  </Text>
                </View>
                <TimerControls habit={habit} color={c.text} background={c.control} stopColor={c.stop} />
              </Animated.View>
            ) : (
              <View style={{ borderTopColor: c.divider }} className="flex-row items-center justify-between mt-4 pt-2 border-t">
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => onPressHabit(habit)}
                  accessible={false}
                  className="flex-1 flex-row items-center flex-wrap gap-2 min-h-[44px]"
                >
                  {habit.planned_time_minutes ? (
                    <Chip icon={<ClockIcon size={12} color={c.text} />} label={`${habit.planned_time_minutes} min`} bg={c.chip} color={c.text} />
                  ) : null}
                  {habit.current_streak > 0 ? (
                    <Chip
                      icon={<FlameIcon size={12} color={c.text} />}
                      label={formatStreak(habit, habit.current_streak)}
                      bg={c.chip}
                      color={c.text}
                    />
                  ) : null}
                  {remindAt ? <Chip icon={<BellIcon size={12} color={c.text} />} label={remindAt} bg={c.chip} color={c.text} /> : null}
                </TouchableOpacity>

                {habit.planned_time_minutes && !completed && !activeHabit ? (
                  <StartTimerButton habit={habit} color={c.text} background={c.control} />
                ) : null}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}
