import React from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatDayLabel } from '@/components/heat-map';
import Button from '@/components/ui/button';
import { useThemeColors } from '@/hooks/use-theme-colors';
import { getLocalDateISO } from '@/utils/dates';
import { HEATMAP_STATE_LABEL, HeatmapCell } from '@/utils/heatmap';

interface DaySheetProps {
  cell: HeatmapCell | null;
  accentColor: string;
  onClose: () => void;
  onDone: (cell: HeatmapCell) => void;
  onSkip: (cell: HeatmapCell) => void;
  onClear: (cell: HeatmapCell) => void;
}

/** Bottom sheet for one heatmap day: mark done, mark skipped, or clear. */
export function DaySheet({ cell, accentColor, onClose, onDone, onSkip, onClear }: DaySheetProps) {
  const theme = useThemeColors();
  const insets = useSafeAreaInsets();
  if (!cell) return null;

  const isToday = cell.date === getLocalDateISO();
  const title = isToday ? 'Today' : formatDayLabel(cell.date);
  const hasEntry = cell.state === 'done' || cell.state === 'skipped' || cell.state === 'partial';
  const statusLine = isToday && !hasEntry ? 'Not done yet' : `Status: ${HEATMAP_STATE_LABEL[cell.state]}`;
  const note = !cell.scheduled
    ? "This isn't a scheduled day. Logging it counts toward the next scheduled one."
    : 'Your streak updates to include this day. Skipping keeps your streak without adding to it.';

  const act = (fn: (c: HeatmapCell) => void) => () => {
    onClose();
    fn(cell);
  };

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable
        className="flex-1 bg-black/50 justify-end px-4"
        style={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}
        onPress={onClose}
        accessibilityLabel="Close"
      >
        <Pressable
          onPress={() => {}}
          accessibilityViewIsModal
          className="w-full rounded-[28px] p-6 gap-2"
          style={{ backgroundColor: theme.card }}
        >
          <Text accessibilityRole="header" className="font-pbold text-xl text-center" style={{ color: theme.textPrimary }}>
            {title}
          </Text>
          <Text className="font-pmedium text-sm text-center" style={{ color: theme.textSecondary }}>
            {statusLine}
          </Text>
          <Text className="font-pregular text-sm leading-5 text-center mt-1 mb-3" style={{ color: theme.textMuted }}>
            {note}
          </Text>

          <View className="gap-2">
            {cell.state !== 'done' && (
              <Button variant="accent" accentColor={accentColor} title="Mark as done" onPress={act(onDone)} />
            )}
            {cell.state !== 'skipped' && cell.state !== 'done' && (
              <Button variant="outline" title="Mark as skipped" onPress={act(onSkip)} />
            )}
            {hasEntry && <Button variant="outline" title="Clear this day" onPress={act(onClear)} />}
            <Button variant="ghost" title="Cancel" onPress={onClose} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
