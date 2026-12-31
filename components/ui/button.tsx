import * as Haptics from "expo-haptics";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Insets,
  StyleProp,
  Text,
  TextStyle,
  TouchableOpacity,
  ViewStyle,
} from "react-native";
import { useColorScheme } from "@/hooks/use-color-scheme";

import { getContrastTextColor } from "@/constants/habit-colors";
import { Colors } from "@/constants/theme";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "accent"
  | "outline"
  | "text"
  | "ghost"
  | "danger";

export type ButtonSize = "sm" | "md" | "lg" | "default";

export interface ButtonProps {
  title?: string;
  onPress?: () => void;
  handlePress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  accentColor?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
  containerStyles?: string;
  textClassName?: string;
  textStyles?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  children?: React.ReactNode;
  enableHaptics?: boolean;
  hitSlop?: Insets | number;
  /** Defaults to the title. Required when the button has no title. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

export default function Button({
  title,
  onPress,
  handlePress,
  variant = "primary",
  size = "default",
  accentColor,
  leftIcon,
  rightIcon,
  loading = false,
  disabled = false,
  className = "",
  containerStyles = "",
  textClassName = "",
  textStyles = "",
  style,
  textStyle,
  children,
  enableHaptics = true,
  hitSlop = { top: 10, bottom: 10, left: 10, right: 10 },
  accessibilityLabel,
  accessibilityHint,
}: ButtonProps) {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";

  const [isPressed, setIsPressed] = useState(false);

  const triggerPress = () => {
    if (disabled || loading) return;
    if (enableHaptics) {
      Haptics.selectionAsync().catch(() => { });
    }
    if (onPress) {
      onPress();
    } else if (handlePress) {
      handlePress();
    }
  };

  const getSizeStyles = () => {
    switch (size) {
      case "sm":
        return {
          container: "min-h-[44px] px-3.5 rounded-xl gap-1.5",
          text: "text-sm font-pbold",
          spinnerSize: "small" as const,
        };
      case "md":
        return {
          container: "min-h-[48px] px-5 rounded-2xl gap-2",
          text: "text-sm font-pbold",
          spinnerSize: "small" as const,
        };
      case "lg":
      case "default":
      default:
        return {
          container: "min-h-[56px] px-6 rounded-[18px] gap-2.5",
          text: "text-base font-pbold",
          spinnerSize: "small" as const,
        };
    }
  };

  const getVariantStyles = () => {
    switch (variant) {
      case "accent": {
        const bg = accentColor || "#4655E0";
        const fg = getContrastTextColor(bg);
        return {
          container: "",
          text: "",
          inlineStyle: { backgroundColor: bg },
          inlineTextStyle: { color: fg },
          spinnerColor: fg,
        };
      }
      case "secondary":
        return {
          container: isDark
            ? "bg-neutral-800 border border-neutral-700"
            : "bg-neutral-200 border border-neutral-300",
          text: isDark ? "text-neutral-100" : "text-neutral-900",
          inlineStyle: {
            backgroundColor: isDark ? "#262626" : "#E5E5E5",
            borderColor: isDark ? "#404040" : "#D4D4D4",
          },
          inlineTextStyle: {
            color: isDark ? "#F5F5F5" : "#171717",
          },
          spinnerColor: isDark ? "#FFFFFF" : "#11181C",
        };
      case "outline":
        return {
          container: isDark
            ? "bg-transparent border border-neutral-700"
            : "bg-transparent border border-neutral-300",
          text: isDark ? "text-neutral-100" : "text-neutral-900",
          inlineStyle: {
            backgroundColor: "transparent",
            borderColor: isDark ? "#52525B" : "#A1A1AA",
          },
          inlineTextStyle: {
            color: isDark ? "#F5F5F5" : "#171717",
          },
          spinnerColor: isDark ? "#FFFFFF" : "#11181C",
        };
      case "ghost":
      case "text":
        return {
          container: "bg-transparent",
          text: isDark ? "text-neutral-300" : "text-neutral-600",
          inlineStyle: {
            backgroundColor: "transparent",
          },
          inlineTextStyle: {
            color: isDark ? Colors.dark.textSecondary : Colors.light.textSecondary,
          },
          spinnerColor: isDark ? "#FFFFFF" : "#11181C",
        };
      case "danger":
        return {
          container: "bg-red-500/10 border border-red-500/30",
          text: "text-red-500",
          inlineStyle: {
            backgroundColor: "rgba(239, 68, 68, 0.1)",
            borderColor: "rgba(239, 68, 68, 0.3)",
          },
          inlineTextStyle: {
            color: isDark ? Colors.dark.danger : Colors.light.danger,
          },
          spinnerColor: isDark ? Colors.dark.danger : Colors.light.danger,
        };
      case "primary":
      default:
        return {
          container: isDark ? "bg-white" : "bg-neutral-900",
          text: isDark ? "text-neutral-900" : "text-white",
          inlineStyle: {
            backgroundColor: isDark ? "#FFFFFF" : "#171717",
          },
          inlineTextStyle: {
            color: isDark ? "#171717" : "#FFFFFF",
          },
          spinnerColor: isDark ? "#11181C" : "#FFFFFF",
        };
    }
  };

  const sizeStyle = getSizeStyles();
  const variantStyle = getVariantStyles();
  const isDisabled = disabled || loading;

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={triggerPress}
      disabled={isDisabled}
      onPressIn={() => setIsPressed(true)}
      onPressOut={() => setIsPressed(false)}
      hitSlop={hitSlop}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={[
        variantStyle.inlineStyle,
        style,
        {
          opacity: isDisabled ? 0.5 : 1,
          transform: [{ scale: isPressed && !isDisabled ? 0.985 : 1 }],
        },
      ]}
      className={`flex-row items-center justify-center ${sizeStyle.container} ${variantStyle.container} ${className} ${containerStyles}`}
    >
      {loading ? (
        <ActivityIndicator
          animating={loading}
          color={variantStyle.spinnerColor}
          size={sizeStyle.spinnerSize}
        />
      ) : (
        <>
          {leftIcon}
          {children}
          {title ? (
            <Text
              maxFontSizeMultiplier={1.5}
              className={`${sizeStyle.text} ${variantStyle.text} ${textClassName} ${textStyles}`}
              style={[variantStyle.inlineTextStyle, textStyle]}
            >
              {title}
            </Text>
          ) : null}
          {rightIcon}
        </>
      )}
    </TouchableOpacity>
  );
}