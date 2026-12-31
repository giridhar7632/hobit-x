import { hitSlopFor, iconButtonRadius, MIN_TOUCH_TARGET } from '@/components/ui/icon-button';
import { formatActiveTime } from '@/utils/time-format';

describe('hitSlopFor', () => {
  it('pads small controls up to 48dp', () => {
    expect(hitSlopFor(28)).toEqual({ top: 10, bottom: 10, left: 10, right: 10 });
    expect(hitSlopFor(MIN_TOUCH_TARGET)).toEqual({ top: 2, bottom: 2, left: 2, right: 2 });
  });

  it('adds nothing to controls that are already big enough', () => {
    expect(hitSlopFor(56, 60)).toEqual({ top: 0, bottom: 0, left: 0, right: 0 });
  });
});

describe('formatActiveTime', () => {
  it('formats seconds and minutes', () => {
    expect(formatActiveTime(45)).toBe('45s');
    expect(formatActiveTime(120)).toBe('2 min');
    expect(formatActiveTime(750)).toBe('12m 30s');
  });
});

describe('iconButtonRadius', () => {
  it('is a rounded square, never more than half the height', () => {
    for (const size of [28, 32, 36, 40, 44]) {
      expect(iconButtonRadius(size)).toBeLessThan(size / 2);
      expect(iconButtonRadius(size)).toBeLessThanOrEqual(12);
    }
  });
});
