import React from 'react';
import {
  AccessibilityState,
  GestureResponderEvent,
  Insets,
  StyleProp,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';

/** Minimum touch target: 44pt (Apple HIG). Android's 48dp is met with hitSlop. */
export const MIN_TOUCH_TARGET = 44;
const ANDROID_TARGET = 48;

export interface IconButtonProps {
  onPress: (e: GestureResponderEvent) => void;
  onLongPress?: (e: GestureResponderEvent) => void;
  /** Required: icon-only controls have no visible text for screen readers. */
  accessibilityLabel: string;
  accessibilityHint?: string;
  accessibilityState?: AccessibilityState;
  accessibilityRole?: 'button' | 'checkbox' | 'tab' | 'link';
  /** Visible size of the button. The touch target is never smaller than 44pt. */
  size?: number;
  /** Grow horizontally to fit a text label instead of staying square. */
  wide?: boolean;
  disabled?: boolean;
  /** Content, usually an icon or a short label. */
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Extra classes for the visible shape (background, radius). */
  className?: string;
  testID?: string;
}

/** Extra touch area so a visible size reaches the minimum target. */
export function hitSlopFor(width: number, height: number = width): Insets {
  const x = Math.max(0, (ANDROID_TARGET - width) / 2);
  const y = Math.max(0, (ANDROID_TARGET - height) / 2);
  return { top: y, bottom: y, left: x, right: x };
}

/**
 * Pressable icon or short label with a guaranteed touch target. Visible
 * sizes below 44pt get a 44pt box, so layout and touch area stay honest.
 */
export function IconButton({
  onPress,
  onLongPress,
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  accessibilityRole = 'button',
  size = MIN_TOUCH_TARGET,
  wide,
  disabled,
  children,
  style,
  className,
  testID,
}: IconButtonProps) {
  const box = Math.max(size, MIN_TOUCH_TARGET);

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      hitSlop={hitSlopFor(box)}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled, ...accessibilityState }}
      testID={testID}
      style={{
        minWidth: box,
        width: wide ? undefined : box,
        height: box,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <View
        className={className}
        style={[
          { height: size, alignItems: 'center', justifyContent: 'center' },
          wide ? { minWidth: size } : { width: size },
          style,
        ]}
      >
        {children}
      </View>
    </TouchableOpacity>
  );
}
