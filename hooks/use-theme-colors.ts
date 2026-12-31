import { Colors, ThemeColors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

/** Theme tokens for the active (possibly user-overridden) color scheme. */
export function useThemeColors(): ThemeColors & { isDark: boolean } {
  const scheme = useColorScheme();
  return { ...Colors[scheme], isDark: scheme === 'dark' };
}
