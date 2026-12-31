import React, { useMemo, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';

import { useAppTheme } from '@/context/theme-context';
import { useThemeColors } from '@/hooks/use-theme-colors';
import { getLocalDateISO, parseLocalDate } from '@/utils/dates';
import { buildHeatmapGrid, HEATMAP_STATE_LABEL, HeatmapCell, HeatmapCellState } from '@/utils/heatmap';
import { Habit } from '@/utils/types';

const WEEKS_TO_SHOW = 14;
const GAP = 4;
const LABEL_COLUMN = 26;
const WEEKDAY_LABELS = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'];

interface HeatmapProps {
  completedDates: { date: string; status: string }[];
  habit: Habit;
  /** Called for days that can be logged or changed. */
  onDayPress: (cell: HeatmapCell) => void;
}

export function formatDayLabel(dateISO: string): string {
  return parseLocalDate(dateISO).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}

export default function Heatmap({ completedDates, habit, onDayPress }: HeatmapProps) {
  const { activeColor } = useAppTheme();
  const theme = useThemeColors();
  const [width, setWidth] = useState(0);
  const todayISO = getLocalDateISO();

  const columns = useMemo(
    () => buildHeatmapGrid(habit, completedDates, todayISO, WEEKS_TO_SHOW),
    [habit, completedDates, todayISO]
  );

  const size = width > 0 ? Math.floor((width - LABEL_COLUMN - GAP * (WEEKS_TO_SHOW - 1)) / WEEKS_TO_SHOW) : 0;
  const accent = activeColor.accent;
  const emptyFill = theme.isDark ? '#2C2D31' : '#E4E6EA';

  const styleFor = (state: HeatmapCellState) => {
    switch (state) {
      case 'done':
        return { backgroundColor: accent };
      case 'partial':
        return { backgroundColor: `${accent}66` };
      case 'skipped':
        return { backgroundColor: `${accent}25`, borderWidth: 1.5, borderColor: `${accent}AA`, borderStyle: 'dashed' as const };
      case 'missed':
        return { backgroundColor: emptyFill };
      case 'pending':
        return { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: accent };
      case 'off':
        return { backgroundColor: emptyFill, opacity: 0.3 };
      case 'future':
        return { backgroundColor: 'transparent', borderWidth: 1, borderColor: theme.border };
    }
  };

  const legend: { state: HeatmapCellState; label: string }[] = [
    { state: 'done', label: 'Done' },
    { state: 'skipped', label: 'Skipped' },
    { state: 'missed', label: 'Missed' },
    { state: 'off', label: 'Off day' },
  ];

  return (
    <View className="w-full" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {size > 0 && (
        <>
          <View className="flex-row" style={{ marginLeft: LABEL_COLUMN, gap: GAP, marginBottom: 4 }} importantForAccessibility="no-hide-descendants">
            {columns.map((col) => (
              <View key={col.weekStart} style={{ width: size }}>
                {col.monthLabel ? (
                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.2}
                    className="font-pmedium text-xs"
                    style={{ color: theme.textMuted, width: size * 3 }}
                  >
                    {col.monthLabel}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>

          <View className="flex-row" style={{ gap: GAP }}>
            <View style={{ width: LABEL_COLUMN - GAP, gap: GAP }} importantForAccessibility="no-hide-descendants">
              {WEEKDAY_LABELS.map((l, i) => (
                <Text
                  key={i}
                  maxFontSizeMultiplier={1.1}
                  className="font-pmedium"
                  style={{ height: size, fontSize: Math.min(12, size * 0.6), lineHeight: size, color: theme.textMuted }}
                >
                  {l}
                </Text>
              ))}
            </View>

            {columns.map((col) => (
              <View key={col.weekStart} style={{ gap: GAP }}>
                {col.cells.map((cell) => (
                  <TouchableOpacity
                    key={cell.date}
                    disabled={!cell.actionable}
                    onPress={() => onDayPress(cell)}
                    hitSlop={{ top: GAP / 2, bottom: GAP / 2, left: GAP / 2, right: GAP / 2 }}
                    accessibilityRole="button"
                    accessibilityLabel={`${formatDayLabel(cell.date)}, ${HEATMAP_STATE_LABEL[cell.state]}`}
                    accessibilityState={{ disabled: !cell.actionable }}
                    style={[{ width: size, height: size, borderRadius: size * 0.25 }, styleFor(cell.state)]}
                  />
                ))}
              </View>
            ))}
          </View>

          <View className="flex-row flex-wrap justify-end items-center mt-3 gap-x-3 gap-y-1" importantForAccessibility="no-hide-descendants">
            {legend.map(({ state, label }) => (
              <View key={state} className="flex-row items-center gap-1.5">
                <View style={[{ width: 12, height: 12, borderRadius: 3 }, styleFor(state)]} />
                <Text maxFontSizeMultiplier={1.3} className="text-xs font-pmedium" style={{ color: theme.textMuted }}>
                  {label}
                </Text>
              </View>
            ))}
          </View>
        </>
      )}
    </View>
  );
}
