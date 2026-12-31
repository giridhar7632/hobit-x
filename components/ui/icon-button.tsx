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

import { useAppTheme } from '@/context/theme-context';
import { useThemeColors } from '@/hooks/use-theme-colors';

/** Minimum touch target: 44pt (Apple HIG). Android's 48dp is met with hitSlop. */
export const MIN_TOUCH_TARGET = 44;
const ANDROID_TARGET = 48;

/**
 * - plain: no background (icon on its own)
 * - neutral: soft grey from the theme
 * - tonal: soft tint of the accent color
 * - elevated: card color with a shadow, for buttons floating over color
 * - danger: soft red
 */
export type IconButtonVariant = 'plain' | 'neutral' | 'tonal' | 'elevated' | 'danger';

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
  variant?: IconButtonVariant;
  /** Accent for the tonal variant. Defaults to the active theme color. */
  tint?: string;
  /** Override the background, e.g. on a habit-colored card. */
  background?: string;
  disabled?: boolean;
  /** Content, usually an icon or a short label. */
  children: React.ReactNode;
  /** Layout tweaks only (margins). Shape and color come from the variant. */
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Extra touch area so a visible size reaches the minimum target. */
export function hitSlopFor(width: number, height: number = width): Insets {
  const x = Math.max(0, (ANDROID_TARGET - width) / 2);
  const y = Math.max(0, (ANDROID_TARGET - height) / 2);
  return { top: y, bottom: y, left: x, right: x };
}

/**
 * Corner radius for every icon button: a rounded square, never a circle,
 * and never more than half the height (Android squares off larger radii).
 */
export function iconButtonRadius(size: number): number {
  return Math.min(12, Math.floor(size * 0.3));
}

/**
 * Pressable icon or short label with a guaranteed touch target and one
 * shared, theme-aware look. Visible sizes below 44pt get a 44pt box.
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
  variant = 'plain',
  tint,
  background,
  disabled,
  children,
  style,
  testID,
}: IconButtonProps) {
  const theme = useThemeColors();
  const { activeColor } = useAppTheme();
  const box = Math.max(size, MIN_TOUCH_TARGET);
  const accent = tint ?? activeColor.accent;

  const fill: ViewStyle =
    background !== undefined
      ? { backgroundColor: background }
      : variant === 'neutral'
        ? { backgroundColor: theme.control }
        : variant === 'tonal'
          ? { backgroundColor: `${accent}${theme.isDark ? '2E' : '1F'}` }
          : variant === 'danger'
            ? { backgroundColor: theme.isDark ? 'rgba(248,113,113,0.18)' : 'rgba(198,40,40,0.1)' }
            : variant === 'elevated'
              ? {
                  backgroundColor: theme.card,
                  shadowColor: '#000',
                  shadowOpacity: 0.08,
                  shadowOffset: { width: 0, height: 3 },
                  shadowRadius: 8,
                  elevation: 3,
                }
              : {};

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
      style={[
        {
          minWidth: box,
          width: wide ? undefined : box,
          height: box,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: disabled ? 0.4 : 1,
        },
        style,
      ]}
    >
      <View
        style={[
          {
            height: size,
            borderRadius: iconButtonRadius(size),
            borderCurve: 'continuous',
            alignItems: 'center',
            justifyContent: 'center',
          },
          wide ? { minWidth: size, paddingHorizontal: 12 } : { width: size },
          fill,
        ]}
      >
        {children}
      </View>
    </TouchableOpacity>
  );
}
