/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import { Platform } from 'react-native';

const tintColorLight = '#4655E0';
const tintColorDark = '#4655E0';
// const tintColorDark = '#6D7CFF';

export const Colors = {
  light: {
    text: '#11181C',
    background: '#FAFAF8',
    surface: '#F2F1EE',
    tint: tintColorLight,
    icon: '#687076',
    tabIconDefault: '#5F6670',
    tabIconSelected: tintColorLight,
    /** Cards and grouped lists. */
    card: '#FFFFFF',
    /** Inset rows inside cards. */
    cardAlt: '#F6F8FA',
    /** Text tokens. Each passes 4.5:1 on background, surface, card and cardAlt. */
    textPrimary: '#11181C',
    textSecondary: '#4B5563',
    textMuted: '#5F6670',
    /** Disabled text. Exempt from contrast rules, never use for content. */
    textDisabled: '#A3A9B0',
    border: 'rgba(0,0,0,0.08)',
    /** Background of neutral icon buttons and chips. */
    control: 'rgba(0,0,0,0.05)',
    danger: '#C62828',
    success: '#047857',
    warning: '#A04A08',
  },
  dark: {
    text: '#ECEDEE',
    background: '#151718',
    surface: '#27272A',
    tint: tintColorDark,
    icon: '#9BA1A6',
    tabIconDefault: '#9BA1A6',
    tabIconSelected: tintColorDark,
    card: '#1C1D20',
    cardAlt: '#232428',
    textPrimary: '#ECEDEE',
    textSecondary: '#C4C7CC',
    textMuted: '#9BA1A6',
    textDisabled: '#5C6166',
    border: 'rgba(255,255,255,0.08)',
    control: 'rgba(255,255,255,0.08)',
    danger: '#F87171',
    success: '#34D399',
    warning: '#FBBF24',
  },
};

export type ThemeColors = (typeof Colors)['light'];

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
