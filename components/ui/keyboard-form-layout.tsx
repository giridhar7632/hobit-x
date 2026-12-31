import React, { forwardRef, useState } from 'react';
import { Platform, StyleProp, View, ViewStyle } from 'react-native';
import {
  KeyboardAwareScrollView,
  KeyboardAwareScrollViewRef,
  KeyboardStickyView,
} from 'react-native-keyboard-controller';

/** Space kept between the footer and the top of the keyboard. */
const FOOTER_GAP_ABOVE_KEYBOARD = 10;
/** Space kept between the focused input and the top of the footer. */
const INPUT_GAP_ABOVE_FOOTER = 16;

interface KeyboardFormLayoutProps {
  children: React.ReactNode;
  /** Bottom action bar. Stays visible and rides on top of the keyboard. */
  footer: React.ReactNode;
  /**
   * Bottom padding the footer uses when the keyboard is closed (usually the
   * safe-area inset). It's dropped while the keyboard is open.
   */
  footerBottomPadding: number;
  header?: React.ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
}

/**
 * Scrollable form with a sticky footer. The focused input is scrolled
 * above the footer and keyboard automatically on iOS and Android
 * (including Android edge-to-edge, where adjustResize no longer applies).
 */
export const KeyboardFormLayout = forwardRef<KeyboardAwareScrollViewRef, KeyboardFormLayoutProps>(
  function KeyboardFormLayout(
    { children, footer, footerBottomPadding, header, contentContainerStyle },
    ref
  ) {
    const [footerHeight, setFooterHeight] = useState(72);
    const openedOffset = Math.max(0, footerBottomPadding - FOOTER_GAP_ABOVE_KEYBOARD);

    return (
      <View style={{ flex: 1 }}>
        {header}
        <KeyboardAwareScrollView
          ref={ref}
          style={{ flex: 1 }}
          contentContainerStyle={contentContainerStyle}
          bottomOffset={footerHeight - openedOffset + INPUT_GAP_ABOVE_FOOTER}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          showsVerticalScrollIndicator={false}
        >
          {children}
        </KeyboardAwareScrollView>
        <KeyboardStickyView offset={{ closed: 0, opened: openedOffset }}>
          <View onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}>{footer}</View>
        </KeyboardStickyView>
      </View>
    );
  }
);
