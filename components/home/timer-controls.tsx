import React from 'react';
import { Text, View } from 'react-native';

import { IconButton } from '@/components/ui/icon-button';
import { PauseIcon, PlayIcon, StopIcon } from '@/constants/icons';
import { useTimer } from '@/context/timer-context';
import { Habit } from '@/utils/types';

interface TimerControlsProps {
  habit: Habit;
  /** Text/icon color on the current surface. */
  color: string;
  /** Background of each control. */
  background: string;
  /** Danger color for Stop, chosen to read on the current surface. */
  stopColor: string;
  /** Icon-only buttons for tight layouts. */
  compact?: boolean;
}

/** Pause/Resume and Stop for the running timer. Stop is undoable. */
export function TimerControls({ habit, color, background, stopColor, compact }: TimerControlsProps) {
  const { isRunning, pauseTimer, resumeTimer, cancelTimer } = useTimer();
  const size = compact ? 32 : 36;

  return (
    <View className="flex-row items-center">
      <IconButton
        size={size}
        wide={!compact}
        onPress={isRunning ? pauseTimer : resumeTimer}
        accessibilityLabel={`${isRunning ? 'Pause' : 'Resume'} ${habit.name} timer`}
        style={{ backgroundColor: background, borderRadius: 10, paddingHorizontal: compact ? 0 : 12 }}
      >
        {compact ? (
          isRunning ? <PauseIcon size={14} color={color} /> : <PlayIcon size={14} color={color} />
        ) : (
          <Text maxFontSizeMultiplier={1.3} className="font-psemibold text-xs" style={{ color }}>
            {isRunning ? 'Pause' : 'Resume'}
          </Text>
        )}
      </IconButton>

      <IconButton
        size={size}
        wide={!compact}
        onPress={cancelTimer}
        accessibilityLabel={`Stop ${habit.name} timer without saving`}
        style={{ backgroundColor: 'rgba(239,68,68,0.15)', borderRadius: 10, paddingHorizontal: compact ? 0 : 12 }}
      >
        {compact ? (
          <StopIcon size={13} color={stopColor} />
        ) : (
          <Text maxFontSizeMultiplier={1.3} className="font-psemibold text-xs" style={{ color: stopColor }}>
            Stop
          </Text>
        )}
      </IconButton>
    </View>
  );
}

interface StartTimerButtonProps {
  habit: Habit;
  color: string;
  background: string;
}

export function StartTimerButton({ habit, color, background }: StartTimerButtonProps) {
  const { startTimer } = useTimer();
  return (
    <IconButton
      size={36}
      wide
      onPress={() => startTimer(habit)}
      accessibilityLabel={`Start ${habit.name} timer`}
      style={{ backgroundColor: background, borderRadius: 12, paddingHorizontal: 12 }}
    >
      <Text maxFontSizeMultiplier={1.3} className="font-psemibold text-xs" style={{ color }}>
        Start
      </Text>
    </IconButton>
  );
}
