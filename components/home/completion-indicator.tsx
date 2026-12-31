import React, { useEffect, useRef, useState } from 'react';
import { StyleProp, Text, TouchableOpacity, View, ViewStyle } from 'react-native';
import Animated, {
    Easing,
    SharedValue,
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withDelay,
    withSequence,
    withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { hitSlopFor } from '@/components/ui/icon-button';
import { FONTS } from '@/constants/fonts';
import { getContrastTextColor } from '@/constants/habit-colors';
import { TickIcon } from '@/constants/icons';
import { useColorScheme } from '@/hooks/use-color-scheme';
import type { Celebration } from '@/hooks/use-habit-tracking';

interface CompletionIndicatorProps {
  /** Habit name, used in the screen reader label. */
  label: string;
  isCompleted: boolean;
  completedCount?: number;
  totalCount?: number;
  accentColor: string;
  size?: number;
  onTrack: () => void;
  onUntrack?: () => void;
  /** Text to pop above the circle. Shown each time `key` changes. */
  celebration?: Celebration;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

function animatePress(scale: SharedValue<number>, to: number, reduceMotion: boolean) {
  if (reduceMotion) return;
  scale.value = withTiming(to, { duration: to < 1 ? 90 : 120, easing: Easing.out(Easing.quad) });
}

export function CompletionIndicator({
  label,
  isCompleted,
  completedCount = 0,
  totalCount = 1,
  accentColor,
  size = 38,
  onTrack,
  onUntrack,
  celebration,
  disabled,
  style,
}: CompletionIndicatorProps) {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const reduceMotion = useReducedMotion();

  const tickScale = useSharedValue(isCompleted ? 1 : 0);
  const ringScale = useSharedValue(0);
  const ringOpacity = useSharedValue(0);
  const pressScale = useSharedValue(1);
  const microCopyOpacity = useSharedValue(0);
  const [microCopyText, setMicroCopyText] = useState('');
  const isFirstRender = useRef(true);
  const lastCelebrationKey = useRef(celebration?.key);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    if (isCompleted) {
      if (reduceMotion) {
        tickScale.value = 1;
        return;
      }
      tickScale.value = withSequence(
        withTiming(1.18, { duration: 140, easing: Easing.out(Easing.quad) }),
        withTiming(1, { duration: 120, easing: Easing.out(Easing.quad) })
      );
      ringScale.value = 0.5;
      ringOpacity.value = 0.6;
      ringScale.value = withTiming(1.7, { duration: 450, easing: Easing.out(Easing.ease) });
      ringOpacity.value = withTiming(0, { duration: 450, easing: Easing.out(Easing.ease) });
    } else {
      tickScale.value = reduceMotion ? 0 : withTiming(0, { duration: 120, easing: Easing.in(Easing.quad) });
      ringScale.value = 0;
      ringOpacity.value = 0;
    }
  }, [isCompleted, reduceMotion, ringOpacity, ringScale, tickScale]);

  // Celebration text arrives from the parent once the save finishes, so it
  // can say "Streak +1" only when the streak really grew.
  useEffect(() => {
    if (!celebration || celebration.key === lastCelebrationKey.current) return;
    lastCelebrationKey.current = celebration.key;
    setMicroCopyText(celebration.text);
    microCopyOpacity.value = 0;
    microCopyOpacity.value = withSequence(
      withTiming(1, { duration: reduceMotion ? 0 : 160 }),
      withDelay(900, withTiming(0, { duration: reduceMotion ? 0 : 220 }))
    );
  }, [celebration, microCopyOpacity, reduceMotion]);

  const tickAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: tickScale.value }],
  }));
  const ringAnimatedStyle = useAnimatedStyle(() => ({
    opacity: ringOpacity.value,
    transform: [{ scale: ringScale.value }],
  }));
  const pressAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }));
  const microCopyAnimatedStyle = useAnimatedStyle(() => ({
    opacity: microCopyOpacity.value,
    transform: [{ translateY: reduceMotion ? 0 : (1 - microCopyOpacity.value) * 6 }],
  }));

  const handlePress = () => {
    if (isCompleted) onUntrack?.();
    else onTrack();
  };

  const strokeWidth = 2.5;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const progressRatio = totalCount > 0 ? Math.min(completedCount / totalCount, 1) : 0;
  const strokeDashoffset = circumference - progressRatio * circumference;

  const isLightAccent = accentColor === '#FFFFFF' || accentColor === '#ffffff';
  const isDarkAccent = accentColor === '#1C1C1E' || accentColor === '#11181C' || accentColor === '#000000';

  const ringStroke = isCompleted
    ? accentColor
    : isLightAccent
      ? 'rgba(255,255,255,0.6)'
      : isDarkAccent
        ? 'rgba(0,0,0,0.35)'
        : isDark
          ? 'rgba(255,255,255,0.3)'
          : 'rgba(0,0,0,0.25)';

  const centerDotBg = isLightAccent
    ? 'rgba(255,255,255,0.35)'
    : isDarkAccent
      ? 'rgba(0,0,0,0.2)'
      : isDark
        ? 'rgba(255,255,255,0.08)'
        : 'rgba(0,0,0,0.05)';

  const progressText = totalCount > 1 ? `, ${Math.min(completedCount, totalCount)} of ${totalCount} done` : '';
  const hint = isCompleted
    ? onUntrack
      ? 'Double tap to mark as not done'
      : undefined
    : 'Double tap to mark as done';

  return (
    <View style={[{ alignItems: 'center', justifyContent: 'center', overflow: 'visible', zIndex: 9999 }, style]}>
      <Animated.View
        pointerEvents="none"
        style={[
          { position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: accentColor },
          ringAnimatedStyle,
        ]}
      />

      <TouchableOpacity
        activeOpacity={0.85}
        disabled={disabled}
        onPressIn={() => animatePress(pressScale, 0.92, reduceMotion)}
        onPressOut={() => animatePress(pressScale, 1, reduceMotion)}
        onPress={handlePress}
        hitSlop={hitSlopFor(size)}
        accessibilityRole="checkbox"
        accessibilityLabel={`${label}${progressText}`}
        accessibilityState={{ checked: isCompleted, disabled: !!disabled }}
        accessibilityHint={hint}
      >
        <Animated.View
          style={[
            { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' },
            pressAnimatedStyle,
            disabled ? { opacity: 0.4 } : null,
          ]}
        >
          <Svg width={size} height={size} style={{ position: 'absolute' }}>
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke={ringStroke}
              strokeWidth={strokeWidth}
              fill={isCompleted ? accentColor : 'transparent'}
            />
            {totalCount > 1 && !isCompleted && completedCount > 0 && (
              <Circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                stroke={accentColor}
                strokeWidth={strokeWidth}
                strokeDasharray={`${circumference} ${circumference}`}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
                fill="none"
              />
            )}
          </Svg>

          {isCompleted ? (
            <Animated.View style={tickAnimatedStyle}>
              <TickIcon size={size * 0.52} color={getContrastTextColor(accentColor)} />
            </Animated.View>
          ) : totalCount > 1 && completedCount > 0 ? (
            <Text
              maxFontSizeMultiplier={1.2}
              style={{ fontFamily: FONTS.bold, fontSize: 12, color: accentColor }}
            >
              {completedCount}/{totalCount}
            </Text>
          ) : (
            <View
              style={{
                width: size * 0.35,
                height: size * 0.35,
                borderRadius: (size * 0.35) / 2,
                backgroundColor: centerDotBg,
              }}
            />
          )}
        </Animated.View>
      </TouchableOpacity>

      {microCopyText ? (
        <Animated.View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={[
            {
              position: 'absolute',
              bottom: size + 6,
              width: 140,
              left: (size - 140) / 2,
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 9999,
            },
            microCopyAnimatedStyle,
          ]}
        >
          <View
            style={{
              backgroundColor: accentColor,
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderRadius: 14,
              shadowColor: '#000',
              shadowOpacity: 0.18,
              shadowOffset: { width: 0, height: 2 },
              shadowRadius: 5,
              elevation: 6,
            }}
          >
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
              style={{
                fontFamily: FONTS.bold,
                color: getContrastTextColor(accentColor),
                fontSize: 12,
                textAlign: 'center',
                includeFontPadding: false,
              }}
            >
              {microCopyText}
            </Text>
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}
