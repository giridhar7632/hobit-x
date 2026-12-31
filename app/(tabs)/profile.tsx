import Constants from 'expo-constants';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { getStorage, useMeridianContext, useMeridianMutation, useQuery, useQueryClient } from 'meridian-lite';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Linking, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Button from '@/components/ui/button';
import { CustomSwitch } from '@/components/ui/switch';
import { getReadableAccentColor } from '@/constants/habit-colors';
import { BellIcon, CloudSyncIcon, GoogleIcon, MoonIcon, SparklesIcon, SunIcon, UserIcon } from '@/constants/icons';
import { useAuth } from '@/context/auth-context';
import { useAppTheme } from '@/context/theme-context';
import { useThemeMode } from '@/hooks/use-color-scheme';
import { useThemeColors } from '@/hooks/use-theme-colors';
import { APP_NAME } from '@/lib/meridian';
import { pullFromCloud } from '@/lib/sync';
import { deleteAccountOnServer, deleteAllLocalData } from '@/utils/account';
import { getHabits, updateHabitNotificationIds } from '@/utils/actions';
import { CustomAlert as Alert } from '@/utils/custom-alert';
import { getLocalDateISO, isOnLocalDate } from '@/utils/dates';
import { exportDataAsCsv } from '@/utils/export';
import {
    areRemindersEnabled,
    cancelAllHabitReminders,
    getNotificationPermission,
    PermissionState,
    refreshHabitNotifications,
    requestNotificationPermissions,
    setRemindersEnabled,
} from '@/utils/notifications';
import { formatStreak } from '@/utils/streak-copy';
import { showErrorToast, showInfoToast } from '@/utils/toast';
import { Habit } from '@/utils/types';

const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';

const ALL_QUERY_PREFIXES = [['habits'], ['habit'], ['habit_entries'], ['habit-dates'], ['calendar-month'], ['calendar-day'], ['calendar-earliest']];

function SectionTitle({ children, color }: { children: string; color: string }) {
  return (
    <Text accessibilityRole="header" className="text-xs font-pbold tracking-[1.5px] uppercase mb-3 ml-2" style={{ color }}>
      {children}
    </Text>
  );
}

export default function ProfileScreen() {
  const theme = useThemeColors();
  const isDark = theme.isDark;
  const { themeMode, setThemeMode } = useThemeMode();
  const { activeColor } = useAppTheme();
  const { user, signInWithGoogle, signOut } = useAuth();
  const { isOnline, isSyncing, sync } = useMeridianContext();
  const queryClient = useQueryClient();
  const { mutate: mutateOutbox } = useMeridianMutation({ invalidateKeys: [['habits']] });

  const [pendingCount, setPendingCount] = useState(0);
  const [isManualSyncing, setIsManualSyncing] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [remindersOn, setRemindersOn] = useState(true);
  const [permission, setPermission] = useState<PermissionState | null>(null);

  const { data: habits = [] } = useQuery<Habit[]>({ queryKey: ['habits', 'profile'], queryFn: () => getHabits() });
  const userId = user?.id ?? null;
  const accent = activeColor.accent;
  const accentText = getReadableAccentColor(activeColor.id, isDark);

  const best = useMemo(() => {
    let top: Habit | null = null;
    for (const h of habits) {
      const v = Math.max(h.longest_streak || 0, h.current_streak || 0);
      if (!top || v > Math.max(top.longest_streak || 0, top.current_streak || 0)) top = h;
    }
    return { habit: top, value: top ? Math.max(top.longest_streak || 0, top.current_streak || 0) : 0 };
  }, [habits]);
  const activeStreaksCount = habits.filter((h) => (h.current_streak || 0) > 0).length;

  const refreshOutbox = useCallback(async () => {
    if (!userId) return;
    try {
      const pending = await (await getStorage(APP_NAME)).getPending();
      setPendingCount(pending.length);
    } catch {
      // Outbox not ready yet.
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      refreshOutbox();
      areRemindersEnabled().then(setRemindersOn);
      getNotificationPermission().then(setPermission);
    }, [refreshOutbox])
  );

  // Refresh the pending count when a sync finishes.
  useEffect(() => {
    if (isSyncing || !userId) return;
    let cancelled = false;
    getStorage(APP_NAME)
      .then((storage) => storage.getPending())
      .then((pending) => {
        if (!cancelled) setPendingCount(pending.length);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isSyncing, userId]);

  const invalidateAll = () => {
    for (const queryKey of ALL_QUERY_PREFIXES) queryClient.invalidateQueries({ queryKey });
  };

  const handleEnableSync = async () => {
    setIsSigningIn(true);
    setSyncMessage(null);
    try {
      const { error } = await signInWithGoogle();
      if (error) setSyncMessage(error.message);
    } catch (e: any) {
      setSyncMessage(e.message || "Couldn't sign in. Try again.");
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSyncNow = async () => {
    setIsManualSyncing(true);
    setSyncMessage(null);
    try {
      await sync();
      if (user?.id) {
        const result = await pullFromCloud(user.id);
        if (result.success) {
          invalidateAll();
          setSyncMessage('Everything is synced.');
        } else if (result.pending) {
          setSyncMessage(
            `${result.pending} ${result.pending === 1 ? 'change is' : 'changes are'} still uploading. Check your connection and try again.`
          );
        } else {
          setSyncMessage("Some changes didn't sync. Try again in a moment.");
        }
      }
      await refreshOutbox();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (err: any) {
      setSyncMessage(err.message || "Sync didn't finish. Try again.");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    } finally {
      setIsManualSyncing(false);
    }
  };

  const rescheduleAll = async () => {
    const today = getLocalDateISO();
    for (const h of await getHabits(today)) {
      if (h.notify !== 1) continue;
      const ids = await refreshHabitNotifications(h, h.today_tracked_minutes || 0, isOnLocalDate(h.last_completed_date, today));
      await updateHabitNotificationIds({ id: h.id, notification_ids: JSON.stringify(ids) });
    }
  };

  const handleToggleReminders = async (next: boolean) => {
    try {
      if (next) {
        let p = await getNotificationPermission();
        if (p === 'undetermined') {
          await requestNotificationPermissions();
          p = await getNotificationPermission();
        }
        setPermission(p);
        if (p !== 'granted') {
          setRemindersOn(false);
          return;
        }
        await setRemindersEnabled(true);
        setRemindersOn(true);
        await rescheduleAll();
        showInfoToast('Reminders on');
      } else {
        await setRemindersEnabled(false);
        setRemindersOn(false);
        await cancelAllHabitReminders();
        showInfoToast('Reminders off', "Your habits' reminder settings are kept for when you turn this back on.");
      }
    } catch (e) {
      showErrorToast("Couldn't update reminders", e);
    }
  };

  const handleExport = async () => {
    setIsExporting(true);
    try {
      await exportDataAsCsv();
    } catch (e) {
      showErrorToast("Couldn't export your data", e);
    } finally {
      setIsExporting(false);
    }
  };

  const handleDeleteAllData = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    Alert.alert(
      'Delete all habits?',
      user
        ? 'This deletes every habit and its history on this device and in your cloud backup. You can\'t undo this.'
        : 'This deletes every habit and its history on this device. You can\'t undo this.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete all',
          style: 'destructive',
          onPress: async () => {
            try {
              const ids = await deleteAllLocalData();
              if (user) {
                for (const id of ids) await mutateOutbox('delete_habit', { id });
              }
              invalidateAll();
              showInfoToast('All habits deleted');
            } catch (e) {
              showErrorToast("Couldn't delete your data", e);
            }
          },
        },
      ]
    );
  };

  const handleDeleteAccount = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    Alert.alert(
      'Delete your account?',
      'This permanently deletes your account, your cloud backup and the habits on this device. You can\'t undo this.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete account',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteAccountOnServer();
            } catch (e) {
              // Keep the user signed in so they can retry; nothing local was removed.
              showErrorToast("Couldn't delete your account", e);
              return;
            }
            try {
              await deleteAllLocalData({ clearOutbox: true });
              invalidateAll();
              await signOut();
              router.replace('/auth' as any);
            } catch (e) {
              showErrorToast('Your account was deleted, but clearing this device failed', e);
            }
          },
        },
      ]
    );
  };

  const handleSignOut = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    Alert.alert('Sign out?', 'Your habits stay saved on this device.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          try {
            await signOut();
            router.replace('/auth' as any);
          } catch (err: any) {
            Alert.alert("Couldn't sign out", err?.message || 'Try again.');
          }
        },
      },
    ]);
  };

  const userAvatar = user?.user_metadata?.avatar_url || user?.user_metadata?.picture;
  const userName = user?.user_metadata?.full_name || user?.user_metadata?.name || user?.email?.split('@')[0] || 'Guest';
  const userEmail = user?.email || 'Saved on this device only';

  const cardStyle = { backgroundColor: theme.card, borderColor: theme.border };
  const subCardBg = isDark ? '#2C2C2E' : '#F3F4F6';
  const divider = { backgroundColor: theme.border };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ backgroundColor: theme.background }} className="flex-1">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 16, paddingBottom: 110 }}>
        <Text accessibilityRole="header" className="text-3xl font-pbold tracking-tight mb-6 mt-2" style={{ color: theme.textPrimary }}>
          Profile
        </Text>

        <View
          className="p-6 rounded-[32px] mb-8 border"
          style={[cardStyle, { shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: isDark ? 0.2 : 0.04, shadowRadius: 24, elevation: 4 }]}
        >
          <View className="flex-row items-center gap-5 mb-7">
            {userAvatar ? (
              <Image
                source={{ uri: userAvatar }}
                accessibilityIgnoresInvertColors
                className="w-[68px] h-[68px] rounded-full border-2"
                style={{ borderColor: accent }}
              />
            ) : (
              <View className="w-[68px] h-[68px] rounded-full items-center justify-center" style={{ backgroundColor: `${accent}15` }}>
                <UserIcon size={32} color={accentText} />
              </View>
            )}
            <View className="flex-1 justify-center">
              <Text className="text-[22px] font-pbold leading-tight" style={{ color: theme.textPrimary }} numberOfLines={1}>
                {userName}
              </Text>
              <Text className="text-sm font-pmedium mt-1" style={{ color: theme.textMuted }} numberOfLines={1}>
                {userEmail}
              </Text>
            </View>
          </View>

          <View className="h-[1px] mb-6" style={divider} />
          <View className="flex-row justify-between items-end px-1">
            <View
              accessible
              accessibilityLabel={`Best streak: ${best.habit ? `${formatStreak(best.habit, best.value)}, ${best.habit.name}` : 'none yet'}`}
              className="flex-1 pr-3"
            >
              <Text className="text-xs font-pbold tracking-[1.5px] uppercase mb-1" style={{ color: accentText }}>
                Best streak
              </Text>
              <Text className="text-[36px] font-pbold leading-none tracking-tighter" style={{ color: theme.textPrimary }}>
                {best.value}
              </Text>
              <Text className="text-sm font-pmedium mt-1" style={{ color: theme.textMuted }} numberOfLines={1}>
                {best.habit && best.value > 0
                  ? `${formatStreak(best.habit, best.value).replace(/^\d+\s*/, '')} · ${best.habit.name}`
                  : 'Check in to start one'}
              </Text>
            </View>

            <View className="items-end gap-3.5 pb-1">
              <View accessible accessibilityLabel={`${activeStreaksCount} active streaks`} className="items-end">
                <Text className="text-xl font-pbold leading-none" style={{ color: theme.textPrimary }}>
                  {activeStreaksCount}
                </Text>
                <Text className="text-xs font-pbold tracking-[1px] uppercase mt-1" style={{ color: theme.textMuted }}>
                  Active streaks
                </Text>
              </View>
              <View accessible accessibilityLabel={`${habits.length} habits`} className="items-end">
                <Text className="text-xl font-pbold leading-none" style={{ color: theme.textPrimary }}>
                  {habits.length}
                </Text>
                <Text className="text-xs font-pbold tracking-[1px] uppercase mt-1" style={{ color: theme.textMuted }}>
                  Habits
                </Text>
              </View>
            </View>
          </View>
        </View>

        <View className="mb-8">
          <SectionTitle color={theme.textMuted}>Appearance</SectionTitle>
          <View className="p-5 rounded-[28px] border" style={cardStyle}>
            <View accessibilityRole="radiogroup" className="flex-row p-1.5 rounded-[20px]" style={{ backgroundColor: subCardBg }}>
              {(
                [
                  { mode: 'system', label: 'System', Icon: SparklesIcon },
                  { mode: 'light', label: 'Light', Icon: SunIcon },
                  { mode: 'dark', label: 'Dark', Icon: MoonIcon },
                ] as const
              ).map(({ mode, label, Icon }) => {
                const isSelected = themeMode === mode;
                return (
                  <TouchableOpacity
                    key={mode}
                    activeOpacity={0.7}
                    accessibilityRole="radio"
                    accessibilityLabel={`${label} theme`}
                    accessibilityState={{ checked: isSelected }}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setThemeMode(mode);
                    }}
                    className="flex-1 min-h-[44px] rounded-2xl flex-row items-center justify-center gap-2"
                    style={{
                      backgroundColor: isSelected ? (isDark ? '#3A3A3C' : '#FFFFFF') : 'transparent',
                      shadowColor: '#000',
                      shadowOffset: { width: 0, height: 2 },
                      shadowOpacity: isSelected ? 0.06 : 0,
                      shadowRadius: 4,
                      elevation: isSelected ? 2 : 0,
                    }}
                  >
                    <Icon size={15} color={isSelected ? accentText : theme.textMuted} />
                    <Text className="text-sm font-psemibold" style={{ color: isSelected ? theme.textPrimary : theme.textMuted }}>
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>

        <View className="mb-8">
          <SectionTitle color={theme.textMuted}>Notifications</SectionTitle>
          <View className="p-5 rounded-[28px] border gap-3" style={cardStyle}>
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-row items-center gap-2.5 flex-1">
                <BellIcon size={18} color={accentText} />
                <View className="flex-1">
                  <Text className="text-sm font-psemibold" style={{ color: theme.textPrimary }}>
                    Habit reminders
                  </Text>
                  <Text className="text-xs font-pregular mt-0.5" style={{ color: theme.textMuted }}>
                    Turns every habit&apos;s reminders on or off
                  </Text>
                </View>
              </View>
              <CustomSwitch
                value={remindersOn && permission === 'granted'}
                onValueChange={handleToggleReminders}
                activeColor={accent}
                accessibilityLabel="Habit reminders"
              />
            </View>
            {permission === 'blocked' && (
              <View className="gap-2">
                <Text className="text-sm font-pregular" style={{ color: theme.textSecondary }}>
                  Notifications are off for Hobit in system settings.
                </Text>
                <Button variant="outline" size="md" title="Open Settings" onPress={() => Linking.openSettings()} />
              </View>
            )}
          </View>
        </View>

        <View className="mb-8">
          <SectionTitle color={theme.textMuted}>Data and sync</SectionTitle>
          <View className="p-5 rounded-[28px] border" style={cardStyle}>
            {user ? (
              <View>
                <View className="flex-row items-center justify-between pb-4 border-b" style={{ borderColor: theme.border }}>
                  <View className="flex-row items-center gap-2.5">
                    <CloudSyncIcon size={18} color={accentText} />
                    <Text className="text-sm font-psemibold" style={{ color: theme.textPrimary }}>
                      Connection
                    </Text>
                  </View>
                  <View className="flex-row items-center gap-2" accessible accessibilityLabel={isOnline ? 'Online' : 'Offline'}>
                    <View className="w-2 h-2 rounded-full" style={{ backgroundColor: isOnline ? theme.success : theme.danger }} />
                    <Text className="text-sm font-psemibold" style={{ color: isOnline ? theme.success : theme.danger }}>
                      {isOnline ? 'Online' : 'Offline'}
                    </Text>
                  </View>
                </View>

                <View className="flex-row items-center justify-between pt-4 pb-1">
                  <Text className="text-sm font-pmedium" style={{ color: theme.textMuted }}>
                    Waiting to upload
                  </Text>
                  <Text className="text-sm font-pbold" style={{ color: theme.textPrimary }}>
                    {pendingCount === 0 ? 'Nothing, all synced' : `${pendingCount} ${pendingCount === 1 ? 'change' : 'changes'}`}
                  </Text>
                </View>

                {syncMessage && (
                  <View accessibilityLiveRegion="polite" className="p-3.5 rounded-2xl mt-4 border" style={{ backgroundColor: `${accent}10`, borderColor: `${accent}25` }}>
                    <Text className="text-sm font-psemibold text-center leading-5" style={{ color: theme.textPrimary }}>
                      {syncMessage}
                    </Text>
                  </View>
                )}

                <Button
                  title="Sync now"
                  variant="accent"
                  accentColor={accent}
                  size="md"
                  loading={isManualSyncing || isSyncing}
                  disabled={isManualSyncing || isSyncing}
                  onPress={handleSyncNow}
                  className="w-full mt-5"
                />
              </View>
            ) : (
              <View>
                <Text className="text-base font-pbold mb-2" style={{ color: theme.textPrimary }}>
                  Back up your habits
                </Text>
                <Text className="text-sm font-pregular leading-[22px] mb-5" style={{ color: theme.textMuted }}>
                  Your habits are saved only on this device. Sign in with Google to back them up and use them on other devices.
                </Text>
                {syncMessage && (
                  <Text accessibilityLiveRegion="polite" className="text-sm font-pmedium text-center mb-4" style={{ color: theme.danger }}>
                    {syncMessage}
                  </Text>
                )}
                <Button
                  title="Sign in with Google"
                  variant="outline"
                  size="md"
                  loading={isSigningIn}
                  disabled={isSigningIn}
                  onPress={handleEnableSync}
                  leftIcon={<GoogleIcon size={18} />}
                  className="w-full"
                />
              </View>
            )}

            <View className="h-[1px] my-5" style={divider} />
            <Button
              title="Export as CSV"
              variant="outline"
              size="md"
              loading={isExporting}
              disabled={isExporting}
              onPress={handleExport}
              accessibilityHint="Opens the share sheet with a spreadsheet of your habits and history"
              className="w-full"
            />
          </View>
        </View>

        <View className="mb-6 gap-3">
          <SectionTitle color={theme.textMuted}>Account</SectionTitle>
          {user && <Button title="Sign out" variant="outline" size="md" onPress={handleSignOut} className="w-full" />}
          <Button title="Delete all habits" variant="danger" size="md" onPress={handleDeleteAllData} className="w-full" />
          {user && <Button title="Delete account" variant="danger" size="md" onPress={handleDeleteAccount} className="w-full" />}
        </View>

        <View className="items-center justify-center mt-6 mb-2" accessible accessibilityLabel={`Hobit version ${APP_VERSION}`}>
          <Text className="text-xs font-pbold tracking-wider mb-1.5" style={{ color: theme.textMuted }}>
            HOBIT · v{APP_VERSION}
          </Text>
          <Text className="text-xs font-pmedium" style={{ color: theme.textMuted }}>
            Small habits, every day
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
