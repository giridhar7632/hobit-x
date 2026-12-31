import { useEffect } from 'react';
import { AppState } from 'react-native';
import { Toaster } from 'sonner-native';

import { FONTS } from '@/constants/fonts';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { flushPendingUndos } from '@/utils/toast';

/** Mounts the toaster and commits pending undo actions before the app is suspended. */
export function ToastHost() {
  const colorScheme = useColorScheme();

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') flushPendingUndos();
    });
    return () => sub.remove();
  }, []);

  return (
    <Toaster
      theme={colorScheme}
      position="bottom-center"
      offset={96}
      swipeToDismissDirection="left"
      visibleToasts={3}
      maxFontSizeMultiplier={1.4}
      toastOptions={{
        titleStyle: { fontFamily: FONTS.semibold, fontSize: 14 },
        descriptionStyle: { fontFamily: FONTS.regular, fontSize: 13 },
        actionButtonStyle: { minHeight: 44, minWidth: 64, paddingHorizontal: 14 },
        actionButtonTextStyle: { fontFamily: FONTS.bold, fontSize: 14 },
      }}
    />
  );
}
