import { useFonts } from "expo-font";
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import '../global.css';
// Defines the background task for reminder Done / Skip buttons. Must load before render.
import '@/utils/reminder-task';

import { CustomAlertProvider } from '@/components/custom-alert-provider';
import { ReminderActionListener } from '@/components/reminder-action-listener';
import { StreakRefresher } from '@/components/streak-refresher';
import { ToastHost } from '@/components/toast-host';
import { AuthProvider } from '@/context/auth-context';
import { ThemeProvider } from '@/context/theme-context';
import { TimerProvider } from '@/context/timer-context';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { APP_NAME, databaseMigrations, handleSync } from '@/lib/meridian';
import { supabase } from '@/lib/supabase';
import { pushAllToCloud } from '@/lib/sync';
import { recomputeAllHabitStats } from '@/utils/actions';
import { initDatabase } from '@/utils/database';
import { ANDROID_REMINDER_CHANNEL, setupReminderCategory } from '@/utils/notifications';
import * as Notifications from 'expo-notifications';
import * as SplashScreen from "expo-splash-screen";
import { MeridianProvider, MutationRecord } from 'meridian-lite';
import { useEffect, useState } from 'react';
import { Platform } from "react-native";
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';

function onDeadLetter(mutation: MutationRecord, error: unknown) {
  console.error('[Meridian] Mutation dead-lettered:', mutation, error);
  // Safety net: re-upload the full local state so a dropped create/update/track
  // still reaches the server. (A dropped delete is not recovered this way.)
  (async () => {
    try {
      const { data } = await supabase.auth.getSession();
      if (data.session?.user) {
        await pushAllToCloud(data.session.user.id);
      }
    } catch (e) {
      console.error('[Meridian] Dead-letter recovery push failed:', e);
    }
  })();
}

export const unstable_settings = {
  initialRouteName: 'index',
};

SplashScreen.preventAutoHideAsync();
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export default function RootLayout() {
  const [dbReady, setDbReady] = useState(false);
  const colorScheme = useColorScheme();

  const [fontsLoaded, fontError] = useFonts({
    "Obviously-Bold": require("../assets/fonts/ObviouslyDemo-Bold.otf"),
    "Obviously-Black": require("../assets/fonts/ObviouslyDemo-Black.otf"),
    "Obviously-RegularItalic": require("../assets/fonts/ObviouslyDemo-RegularItalic.otf"),
    "Obviously-Medium": require("../assets/fonts/ObviouslyDemo-Medium.otf"),
    "Obviously-Regular": require("../assets/fonts/ObviouslyDemo-Regular.otf"),
    "Obviously-SemiBold": require("../assets/fonts/ObviouslyDemo-Semibold.otf"),
  });

  useEffect(() => {
    async function setupNotifications() {
      if (Platform.OS === 'android') {
        // The old 'default' channel bypassed Do Not Disturb. Android keeps channel
        // settings for an ID forever, so reminders move to a new channel.
        await Notifications.deleteNotificationChannelAsync('default').catch(() => {});
        await Notifications.setNotificationChannelAsync(ANDROID_REMINDER_CHANNEL, {
          name: 'Habit reminders',
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#FF231F7C',
          lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        });
      }
      // Permission is requested only when the user turns a reminder on.
      await setupReminderCategory();
    }
    setupNotifications().catch((e) => console.warn('Notification setup failed:', e));
  }, []);

  useEffect(() => {
    async function prepareDatabase() {
      try {
        await initDatabase();
        await recomputeAllHabitStats();
        setDbReady(true);
      } catch (e) {
        console.error("CRITICAL SQLITE ERROR:", e);
        setDbReady(true);
      }
    }
    prepareDatabase();
  }, []);

  useEffect(() => {
    if ((fontsLoaded || fontError) && dbReady) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError, dbReady]);

  if ((!fontsLoaded && !fontError) || !dbReady) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <AuthProvider>
          <MeridianProvider
            appName={APP_NAME}
            migrations={databaseMigrations}
            onSync={handleSync}
            maxRetries={30}
            onDeadLetter={onDeadLetter}
          >
            <ThemeProvider>
              <TimerProvider>
                <StreakRefresher />
              <ReminderActionListener />
                <CustomAlertProvider>
                  <Stack>
                    <Stack.Screen name="index" options={{ headerShown: false }} />
                    <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
                    <Stack.Screen name="auth" options={{ headerShown: false }} />
                    <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                    <Stack.Screen name="+not-found" options={{ headerShown: false }} />
                  </Stack>
                  <ToastHost />
                </CustomAlertProvider>
                <StatusBar style={colorScheme === "light" ? "dark" : "light"} />
              </TimerProvider>
            </ThemeProvider>
          </MeridianProvider>
        </AuthProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}