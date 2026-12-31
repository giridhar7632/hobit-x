import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Linking, Text, TouchableOpacity, View } from 'react-native';

import { StepSummary } from '@/components/create/step-summary';
import { CustomTimePicker } from '@/components/time-picker';
import FormInput from '@/components/ui/form-input';
import Button from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { CustomSwitch } from '@/components/ui/switch';
import { getContrastTextColor } from '@/constants/habit-colors';
import { BellIcon, CancelIcon, ClockIcon } from '@/constants/icons';
import { useThemeColors } from '@/hooks/use-theme-colors';
import {
  areRemindersEnabled,
  decideReminderToggle,
  getNotificationPermission,
  PermissionState,
  requestNotificationPermissions,
} from '@/utils/notifications';

interface StepReminderProps {
  notify: boolean;
  onChangeNotify: (notify: boolean) => void;
  notifyTime?: Date;
  notifyTimes?: Date[];
  onChangeNotifyTime?: (time: Date) => void;
  onChangeNotifyTimes?: (times: Date[]) => void;
  reminderMessage: string;
  onChangeReminderMessage: (msg: string) => void;
  name?: string;
  accentColor?: string;
  // Summary props for inline display when notify is false
  icon?: string;
  description?: string;
  color?: string;
  timeOfDay?: string;
  timesOfDay?: string[];
  frequency?: string;
  targetDays?: number[];
  interval?: number;
  completionType?: string;
  plannedMinutes?: number;
  targetValue?: number;
  targetUnit?: string;
  onJumpToStep?: (step: number) => void;
  onFocusReminderMessage?: () => void;
}

export function StepReminder({
  notify,
  onChangeNotify,
  notifyTime,
  notifyTimes,
  onChangeNotifyTime,
  onChangeNotifyTimes,
  reminderMessage,
  onChangeReminderMessage,
  name,
  accentColor = '#4655E0',
  icon = 'SparklesIcon',
  description,
  color = 'purple',
  timeOfDay,
  timesOfDay,
  frequency = 'daily',
  targetDays = [],
  interval = 1,
  completionType = 'check',
  plannedMinutes = 0,
  targetValue = 0,
  targetUnit = '',
  onJumpToStep,
  onFocusReminderMessage,
}: StepReminderProps) {
  const [isTimePickerVisible, setIsTimePickerVisible] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);

  const theme = useThemeColors();
  const isDark = theme.isDark;
  const textColor = theme.textPrimary;

  // Permission is asked here, when the user turns reminders on, never at launch.
  const [permission, setPermission] = useState<PermissionState | null>(null);
  const [prompt, setPrompt] = useState<'explain' | 'blocked' | null>(null);
  const [appRemindersOn, setAppRemindersOn] = useState(true);

  const refreshPermission = useCallback(async () => {
    const p = await getNotificationPermission();
    setPermission(p);
    setAppRemindersOn(await areRemindersEnabled());
    return p;
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getNotificationPermission(), areRemindersEnabled()]).then(([p, on]) => {
      if (cancelled) return;
      setPermission(p);
      setAppRemindersOn(on);
    });
    // Coming back from the Settings app may have changed the permission.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        refreshPermission().then((p) => {
          if (p === 'granted') setPrompt(null);
        });
      }
    });
    return () => {
      cancelled = true;
      sub.remove();
    };
  }, [refreshPermission]);

  const handleToggle = async (next: boolean) => {
    if (!next) {
      setPrompt(null);
      onChangeNotify(false);
      return;
    }
    const decision = decideReminderToggle(await refreshPermission());
    if (decision === 'enable') {
      setPrompt(null);
      onChangeNotify(true);
    } else {
      setPrompt(decision);
    }
  };

  const handleAllow = async () => {
    const granted = await requestNotificationPermissions();
    await refreshPermission();
    if (granted) {
      setPrompt(null);
      onChangeNotify(true);
    } else {
      setPrompt('blocked');
    }
  };

  const dynamicSuggestions = useMemo(() => {
    const label = name?.trim() || 'your habit';
    return [
      `Time for ${label}!`,
      `Ready to focus on ${label}?`,
      `Keep your ${label} streak alive!`,
      `Small steps: ${label} time`,
    ];
  }, [name]);

  // Normalize notify times array
  const currentNotifyTimes: Date[] = useMemo(() => {
    if (notifyTimes && notifyTimes.length > 0) return notifyTimes;
    if (notifyTime) return [notifyTime];
    const d = new Date();
    d.setHours(9, 0, 0, 0);
    return [d];
  }, [notifyTimes, notifyTime]);

  const handleAddTime = () => {
    if (currentNotifyTimes.length >= 5) return;
    Haptics.selectionAsync();
    setEditingIndex(null);
    setIsTimePickerVisible(true);
  };

  const handleEditTime = (idx: number) => {
    Haptics.selectionAsync();
    setEditingIndex(idx);
    setIsTimePickerVisible(true);
  };

  const handleRemoveTime = (idxToRemove: number) => {
    Haptics.selectionAsync();
    if (currentNotifyTimes.length <= 1) {
      return;
    }
    const updated = currentNotifyTimes.filter((_, idx) => idx !== idxToRemove);
    if (onChangeNotifyTimes) {
      onChangeNotifyTimes(updated);
    }
    if (onChangeNotifyTime && updated[0]) {
      onChangeNotifyTime(updated[0]);
    }
  };

  const handleSaveTime = (newDate: Date) => {
    let updated: Date[];
    if (editingIndex !== null && editingIndex < currentNotifyTimes.length) {
      updated = currentNotifyTimes.map((d, idx) => (idx === editingIndex ? newDate : d));
    } else {
      updated = [...currentNotifyTimes, newDate];
    }
    updated.sort((a, b) => a.getHours() * 60 + a.getMinutes() - (b.getHours() * 60 + b.getMinutes()));

    if (onChangeNotifyTimes) {
      onChangeNotifyTimes(updated);
    }
    if (onChangeNotifyTime && updated[0]) {
      onChangeNotifyTime(updated[0]);
    }
    setIsTimePickerVisible(false);
    setEditingIndex(null);
  };

  return (
    <View className="px-5 gap-5">
      <View
        style={{
          borderColor: notify ? `${accentColor}50` : (isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)'),
        }}
        className="flex-row items-center justify-between p-4 rounded-2xl border bg-white dark:bg-[#1F2023] shadow-sm shadow-black/5"
      >
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => {
            Haptics.selectionAsync();
            handleToggle(!notify);
          }}
          accessible={false}
          className="flex-1 pr-3 gap-0.5"
        >
          <Text className="font-pbold text-base" style={{ color: theme.textPrimary }}>
            Remind me
          </Text>
          <Text className="font-pregular text-sm" style={{ color: theme.textMuted }}>
            Get a notification with Done and Skip buttons
          </Text>
        </TouchableOpacity>

        <CustomSwitch
          value={notify}
          onValueChange={handleToggle}
          activeColor={accentColor}
          accessibilityLabel="Remind me"
          testID="enable-reminders-switch"
        />
      </View>

      {prompt === 'explain' && !notify && (
        <View className="p-4 rounded-2xl border gap-3" style={{ backgroundColor: theme.cardAlt, borderColor: theme.border }}>
          <View className="flex-row items-center gap-2.5">
            <BellIcon size={18} color={accentColor} />
            <Text className="font-pbold text-base flex-1" style={{ color: theme.textPrimary }}>
              Allow notifications?
            </Text>
          </View>
          <Text className="font-pregular text-sm leading-5" style={{ color: theme.textSecondary }}>
            Hobit only sends the reminders you set here, at the times you pick. You can turn them off anytime.
          </Text>
          <View className="flex-row gap-2">
            <Button variant="ghost" size="md" title="Not now" onPress={() => setPrompt(null)} className="flex-1" />
            <Button variant="accent" accentColor={accentColor} size="md" title="Allow" onPress={handleAllow} className="flex-1" />
          </View>
        </View>
      )}

      {(prompt === 'blocked' || (notify && permission === 'blocked')) && (
        <View className="p-4 rounded-2xl border gap-3" style={{ backgroundColor: theme.cardAlt, borderColor: theme.border }}>
          <Text className="font-pbold text-base" style={{ color: theme.textPrimary }}>
            Notifications are off for Hobit
          </Text>
          <Text className="font-pregular text-sm leading-5" style={{ color: theme.textSecondary }}>
            Turn them on in Settings to get reminders. Your habit still works without them.
          </Text>
          <Button variant="outline" size="md" title="Open Settings" onPress={() => Linking.openSettings()} />
        </View>
      )}

      {notify && permission === 'granted' && !appRemindersOn && (
        <Text className="font-pregular text-sm px-1" style={{ color: theme.warning }}>
          Reminders are turned off for the whole app in Profile, so this one won&apos;t fire until you turn them back on.
        </Text>
      )}

      {notify ? (
        <View className="gap-5">
          <View className="gap-2.5">
            <View className="flex-row items-center justify-between px-1">
              <Text
                accessibilityRole="header"
                className="font-pbold text-xs tracking-wider uppercase"
                style={{ color: theme.textMuted }}
              >
                Reminder times
              </Text>
              {currentNotifyTimes.length < 5 && (
                <IconButton
                  wide
                  size={32}
                  onPress={handleAddTime}
                  accessibilityLabel="Add a reminder time"
                  style={{
                    borderWidth: 1,
                    borderColor: `${accentColor}50`,
                    backgroundColor: isDark ? `${accentColor}18` : `${accentColor}10`,
                    borderRadius: 12,
                    paddingHorizontal: 12,
                  }}
                >
                  <Text style={{ color: theme.textPrimary }} className="font-pbold text-xs">
                    + Add time
                  </Text>
                </IconButton>
              )}
            </View>

            {/* List of Time Items */}
            <View className="gap-2">
              {currentNotifyTimes.map((dateObj, idx) => {
                const formattedTime = dateObj.toLocaleTimeString([], {
                  hour: 'numeric',
                  minute: '2-digit',
                });

                return (
                  <View
                    key={idx}
                    className="flex-row items-center justify-between min-h-[52px] rounded-2xl border pl-4 pr-1"
                    style={{ backgroundColor: theme.card, borderColor: theme.border }}
                  >
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => handleEditTime(idx)}
                      accessibilityRole="button"
                      accessibilityLabel={`Reminder at ${formattedTime}`}
                      accessibilityHint="Changes this time"
                      className="flex-row items-center gap-2.5 flex-1 min-h-[48px]"
                    >
                      <ClockIcon size={18} color={accentColor} />
                      <Text className="font-pbold text-base" style={{ color: theme.textPrimary }}>
                        {formattedTime}
                      </Text>
                      <Text className="font-psemibold text-xs ml-1" style={{ color: theme.textMuted }}>
                        Change
                      </Text>
                    </TouchableOpacity>

                    {currentNotifyTimes.length > 1 && (
                      <IconButton
                        size={32}
                        onPress={() => handleRemoveTime(idx)}
                        accessibilityLabel={`Remove reminder at ${formattedTime}`}
                        className="rounded-full bg-black/[0.04] dark:bg-white/[0.06]"
                      >
                        <CancelIcon size={14} color={theme.textMuted} />
                      </IconButton>
                    )}
                  </View>
                );
              })}
            </View>
          </View>

          <View className="gap-2.5">
            <FormInput
              label="Notification message"
              value={reminderMessage}
              onChangeText={onChangeReminderMessage}
              onFocus={onFocusReminderMessage}
              placeholder={name ? `Time for ${name}!` : "e.g. Time to build momentum!"}
              accentColor={accentColor}
              size="md"
              maxLength={80}
              helperText={
                reminderMessage.trim()
                  ? 'This message shows on every reminder.'
                  : "We'll pick a short, varied message each time."
              }
            />

            <View className="flex-row flex-wrap gap-2 mt-1">
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => {
                  Haptics.selectionAsync();
                  onChangeReminderMessage('');
                }}
                style={{
                  backgroundColor: !reminderMessage.trim()
                    ? accentColor
                    : isDark
                      ? 'rgba(255,255,255,0.06)'
                      : 'rgba(0,0,0,0.04)',
                  borderColor: !reminderMessage.trim() ? accentColor : (isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)'),
                }}
                className="px-3 min-h-[44px] justify-center rounded-xl border"
              >
                <Text
                  style={{
                    color: !reminderMessage.trim()
                      ? getContrastTextColor(accentColor)
                      : textColor,
                  }}
                  className="font-psemibold text-xs"
                >
                  Suggested
                </Text>
              </TouchableOpacity>

              {dynamicSuggestions.map((sug) => {
                const isSelected = reminderMessage === sug;
                return (
                  <TouchableOpacity
                    key={sug}
                    activeOpacity={0.7}
                    onPress={() => {
                      Haptics.selectionAsync();
                      if (isSelected) {
                        onChangeReminderMessage('');
                      } else {
                        onChangeReminderMessage(sug);
                      }
                    }}
                    style={{
                      backgroundColor: isSelected
                        ? accentColor
                        : isDark
                          ? 'rgba(255,255,255,0.06)'
                          : 'rgba(0,0,0,0.04)',
                      borderColor: isSelected ? accentColor : (isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)'),
                    }}
                    className="px-3 min-h-[44px] justify-center rounded-xl border"
                  >
                    <Text
                      style={{
                        color: isSelected
                          ? getContrastTextColor(accentColor)
                          : textColor,
                      }}
                      className="font-psemibold text-xs"
                    >
                      {sug}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      ) : (
        <View className="-mx-5">
          <StepSummary
            icon={icon}
            name={name || ''}
            description={description}
            color={color}
            timeOfDay={timeOfDay}
            timesOfDay={timesOfDay}
            frequency={frequency}
            targetDays={targetDays}
            interval={interval}
            completionType={completionType}
            plannedMinutes={plannedMinutes}
            targetValue={targetValue}
            targetUnit={targetUnit}
            notify={false}
            notifyTimes={currentNotifyTimes}
            reminderMessage=""
            accentColor={accentColor}
            onJumpToStep={onJumpToStep || (() => { })}
          />
        </View>
      )}

      <CustomTimePicker
        visible={isTimePickerVisible}
        onClose={() => {
          setIsTimePickerVisible(false);
          setEditingIndex(null);
        }}
        initialTime={
          editingIndex !== null && currentNotifyTimes[editingIndex]
            ? currentNotifyTimes[editingIndex]
            : new Date()
        }
        onSave={handleSaveTime}
        accentColor={accentColor}
      />
    </View>
  );
}
