import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

interface ActiveDotProps {
  color: string;
  /** Pulses while running. A paused timer shows a faded, still dot. */
  running: boolean;
  size?: number;
}

/** Status dot for a running timer. Stays still when Reduce Motion is on. */
export function ActiveDot({ color, running, size = 7 }: ActiveDotProps) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const animate = running && !reduceMotion;

  useEffect(() => {
    if (animate) {
      scale.value = withRepeat(
        withTiming(1.4, { duration: 900, easing: Easing.inOut(Easing.ease) }),
        -1,
        true
      );
    } else {
      cancelAnimation(scale);
      scale.value = 1;
    }
    return () => cancelAnimation(scale);
  }, [animate, scale]);

  const style = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const base = { width: size, height: size, borderRadius: size / 2, backgroundColor: color };
  if (!running) return <View style={[base, { opacity: 0.4 }]} />;
  return <Animated.View style={[base, style]} />;
}
