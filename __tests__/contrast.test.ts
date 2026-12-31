import { Colors } from '@/constants/theme';

function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT_TOKENS = ['textPrimary', 'textSecondary', 'textMuted', 'tabIconDefault', 'danger', 'success', 'warning'] as const;
const BACKGROUNDS = ['background', 'surface', 'card', 'cardAlt'] as const;

describe.each(['light', 'dark'] as const)('%s theme', (mode) => {
  const theme = Colors[mode];
  for (const text of TEXT_TOKENS) {
    for (const bg of BACKGROUNDS) {
      it(`${text} on ${bg} is at least 4.5:1`, () => {
        expect(contrastRatio(theme[text], theme[bg])).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});
