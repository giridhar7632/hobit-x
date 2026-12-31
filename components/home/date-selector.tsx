import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';

import { IconButton } from '@/components/ui/icon-button';
import { getContrastTextColor } from '@/constants/habit-colors';
import { ChevronIcon } from '@/constants/icons';
import { useThemeColors } from '@/hooks/use-theme-colors';
import { diffDays, getLocalDateISO } from '@/utils/dates';
import { buildWeek, canGoToNextWeek, mondayOf, weekLabel } from '@/utils/week';

interface DateSelectorProps {
  selectedDate: string; // 'YYYY-MM-DD'
  onSelectDate: (dateISO: string) => void;
  tintColor?: string;
}

export function DateSelector({ selectedDate, onSelectDate, tintColor = '#4655E0' }: DateSelectorProps) {
  const theme = useThemeColors();
  const contrastText = getContrastTextColor(tintColor);
  const todayISO = getLocalDateISO();
  const offsetFor = (date: string) => Math.min(0, Math.round(diffDays(mondayOf(todayISO), mondayOf(date)) / 7));
  const [weekOffset, setWeekOffset] = useState(() => offsetFor(selectedDate));

  // If the selected date changes from outside (Today button, day rollover),
  // bring its week into view. Adjusting state during render avoids an extra pass.
  const [lastSelected, setLastSelected] = useState(selectedDate);
  if (lastSelected !== selectedDate) {
    setLastSelected(selectedDate);
    setWeekOffset(offsetFor(selectedDate));
  }

  const days = useMemo(() => buildWeek(todayISO, weekOffset), [todayISO, weekOffset]);
  const label = weekLabel(todayISO, weekOffset);
  const canGoNext = canGoToNextWeek(weekOffset);
  const showToday = selectedDate !== todayISO || weekOffset !== 0;

  const goToday = () => {
    Haptics.selectionAsync();
    setWeekOffset(0);
    onSelectDate(todayISO);
  };

  return (
    <View className="my-2.5 px-5">
      <View className="flex-row items-center justify-between mb-1 pl-1">
        <View className="flex-row items-center gap-1">
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.3}
            className="text-xs font-pbold tracking-wider uppercase"
            style={{ color: theme.textMuted }}
          >
            {label}
          </Text>
          {showToday && (
            <IconButton
              wide
              size={28}
              onPress={goToday}
              accessibilityLabel="Go to today"
              style={{ paddingHorizontal: 10, borderRadius: 14, backgroundColor: theme.isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)' }}
            >
              <Text maxFontSizeMultiplier={1.3} className="text-xs font-psemibold" style={{ color: theme.textSecondary }}>
                Today
              </Text>
            </IconButton>
          )}
        </View>

        <View className="flex-row items-center">
          <IconButton
            size={32}
            onPress={() => {
              Haptics.selectionAsync();
              setWeekOffset((w) => w - 1);
            }}
            accessibilityLabel="Previous week"
            className="rounded-full"
            style={{ backgroundColor: theme.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)' }}
          >
            <ChevronIcon direction="left" size={14} color={theme.textMuted} />
          </IconButton>
          <IconButton
            size={32}
            disabled={!canGoNext}
            onPress={() => {
              Haptics.selectionAsync();
              setWeekOffset((w) => Math.min(0, w + 1));
            }}
            accessibilityLabel="Next week"
            className="rounded-full"
            style={{ backgroundColor: theme.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)' }}
          >
            <ChevronIcon direction="right" size={14} color={theme.textMuted} />
          </IconButton>
        </View>
      </View>

      <View className="flex-row justify-between items-center">
        {days.map((item) => {
          const isSelected = item.dateISO === selectedDate;
          const labelColor = isSelected ? contrastText : theme.textMuted;
          const numberColor = isSelected ? contrastText : item.isFuture ? theme.textDisabled : theme.textPrimary;

          return (
            <TouchableOpacity
              key={item.dateISO}
              activeOpacity={0.7}
              disabled={item.isFuture}
              onPress={() => {
                Haptics.selectionAsync();
                onSelectDate(item.dateISO);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${item.isToday ? 'Today, ' : ''}${item.fullLabel}`}
              accessibilityState={{ selected: isSelected, disabled: item.isFuture }}
              style={{
                backgroundColor: isSelected
                  ? tintColor
                  : theme.isDark
                    ? 'rgba(255,255,255,0.04)'
                    : 'rgba(0,0,0,0.03)',
                borderColor: item.isToday && !isSelected ? tintColor : 'transparent',
                borderWidth: item.isToday && !isSelected ? 1.5 : 0,
                opacity: item.isFuture ? 0.55 : 1,
              }}
              className="w-[13%] min-h-[60px] rounded-2xl items-center justify-center py-2"
            >
              <Text
                maxFontSizeMultiplier={1.2}
                style={{ color: labelColor }}
                className="font-psemibold text-xs tracking-wide mb-1"
              >
                {item.dayLabel}
              </Text>
              <Text maxFontSizeMultiplier={1.2} style={{ color: numberColor }} className="font-pbold text-base leading-none">
                {item.dayNumber}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}
