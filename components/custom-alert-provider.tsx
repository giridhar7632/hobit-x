import React, { ReactNode, useEffect, useState } from 'react';
import { Modal, Text, TouchableOpacity, View } from 'react-native';

import { getContrastTextColor } from '@/constants/habit-colors';
import { Colors } from '@/constants/theme';
import { useAppTheme } from '@/context/theme-context';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { AlertButton, setGlobalAlert } from '@/utils/custom-alert';

type AlertState = {
  visible: boolean;
  title: string;
  message?: string;
  buttons: AlertButton[];
};

/** Which button the Android back button (or Escape) should trigger, if any. */
export function dismissButtonFor(buttons: AlertButton[]): AlertButton | null {
  const cancel = buttons.find((b) => b.style === 'cancel');
  if (cancel) return cancel;
  if (buttons.length === 1) return buttons[0];
  return null;
}

export const CustomAlertProvider = ({ children, overrideTheme }: { children: ReactNode; overrideTheme?: any }) => {
  const colorScheme = useColorScheme();
  const t = Colors[colorScheme];
  const { activeColor } = useAppTheme();
  const accent = (overrideTheme || activeColor).accent;

  const [alertState, setAlertState] = useState<AlertState>({ visible: false, title: '', buttons: [] });

  useEffect(() => {
    const previous = setGlobalAlert((title, message, buttons) => {
      setAlertState({ visible: true, title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }] });
    });
    return () => {
      if (previous) setGlobalAlert(previous);
    };
  }, []);

  const handleButtonPress = (btn: AlertButton) => {
    setAlertState((prev) => ({ ...prev, visible: false }));
    // Let the modal start closing before the action (which may open another alert).
    if (btn.onPress) setTimeout(btn.onPress, 50);
  };

  const { buttons } = alertState;
  const stacked = buttons.length > 2;

  return (
    <>
      {children}
      <Modal
        visible={alertState.visible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {
          const btn = dismissButtonFor(buttons);
          if (btn) handleButtonPress(btn);
        }}
      >
        <View className="flex-1 justify-center items-center px-6" style={{ backgroundColor: 'rgba(0,0,0,0.6)' }}>
          <View
            accessibilityViewIsModal
            accessibilityRole="alert"
            className="w-full max-w-sm rounded-3xl p-6 shadow-xl"
            style={{ backgroundColor: t.card }}
          >
            <Text accessibilityRole="header" className="text-xl font-pbold text-center mb-2" style={{ color: t.textPrimary }}>
              {alertState.title}
            </Text>

            {alertState.message ? (
              <Text className="text-base font-pregular text-center mb-6" style={{ color: t.textSecondary }}>
                {alertState.message}
              </Text>
            ) : (
              <View className="mb-4" />
            )}

            <View className={`justify-center gap-3 ${stacked ? 'flex-col' : 'flex-row'}`}>
              {buttons.map((btn, index) => {
                const isDestructive = btn.style === 'destructive';
                const isCancel = btn.style === 'cancel';
                const bgColor = isDestructive
                  ? colorScheme === 'dark'
                    ? 'rgba(248,113,113,0.18)'
                    : 'rgba(198,40,40,0.1)'
                  : isCancel
                    ? colorScheme === 'dark'
                      ? '#333333'
                      : '#E5E5E5'
                    : accent;
                const textColor = isDestructive ? t.danger : isCancel ? t.textPrimary : getContrastTextColor(accent);

                return (
                  <TouchableOpacity
                    key={index}
                    onPress={() => handleButtonPress(btn)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    className={`px-4 min-h-[48px] rounded-xl items-center justify-center ${stacked ? 'w-full' : 'flex-1'}`}
                    style={{ backgroundColor: bgColor }}
                  >
                    <Text maxFontSizeMultiplier={1.5} className="font-psemibold text-base text-center" style={{ color: textColor }}>
                      {btn.text || 'OK'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
};
