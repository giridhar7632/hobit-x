import { buildHeatmapGrid, HeatmapColumn } from '@/utils/heatmap';

const TODAY = '2026-09-09'; // Wednesday

const cell = (cols: HeatmapColumn[], date: string) => cols.flatMap((c) => c.cells).find((c) => c.date === date)!;

describe('buildHeatmapGrid', () => {
  it('lays out calendar weeks, Monday first, ending with the current week', () => {
    const cols = buildHeatmapGrid({ frequency: 'daily', start_date: '2026-01-01' }, [], TODAY, 3);
    expect(cols).toHaveLength(3);
    expect(cols.map((c) => c.weekStart)).toEqual(['2026-08-24', '2026-08-31', '2026-09-07']);
    expect(cols[2].cells.map((c) => c.date)).toEqual([
      '2026-09-07', '2026-09-08', '2026-09-09', '2026-09-10', '2026-09-11', '2026-09-12', '2026-09-13',
    ]);
  });

  it('marks daily states: done, missed, pending today, future', () => {
    const cols = buildHeatmapGrid(
      { frequency: 'daily', start_date: '2026-01-01' },
      [{ date: '2026-09-07', status: 'Completed' }, { date: '2026-09-08', status: 'Skipped' }],
      TODAY,
      2
    );
    expect(cell(cols, '2026-09-06').state).toBe('missed');
    expect(cell(cols, '2026-09-07').state).toBe('done');
    expect(cell(cols, '2026-09-08').state).toBe('skipped');
    expect(cell(cols, '2026-09-09').state).toBe('pending');
    expect(cell(cols, '2026-09-10').state).toBe('future');
    expect(cell(cols, '2026-09-10').actionable).toBe(false);
  });

  it('keeps off days in place for an every-3-days habit', () => {
    const cols = buildHeatmapGrid({ frequency: 'interval', interval: 3, start_date: '2026-09-01' }, [], TODAY, 2);
    expect(cell(cols, '2026-09-01').state).toBe('missed');
    expect(cell(cols, '2026-09-02').state).toBe('off');
    expect(cell(cols, '2026-09-03').state).toBe('off');
    expect(cell(cols, '2026-09-04').state).toBe('missed');
    expect(cell(cols, '2026-09-07').state).toBe('missed');
    expect(cols[1].cells).toHaveLength(7);
  });

  it('shows a log on an off day', () => {
    const cols = buildHeatmapGrid(
      { frequency: 'interval', interval: 3, start_date: '2026-09-01' },
      [{ date: '2026-09-03', status: 'Completed' }],
      TODAY,
      2
    );
    expect(cell(cols, '2026-09-03').state).toBe('done');
  });

  it('follows weekly target days (Mon, Wed, Fri)', () => {
    const cols = buildHeatmapGrid(
      { frequency: 'weekly', target_days: JSON.stringify([1, 3, 5]), start_date: '2026-08-01' },
      [],
      TODAY,
      1
    );
    expect(cols[0].cells.map((c) => c.state)).toEqual(['missed', 'off', 'pending', 'future', 'future', 'future', 'future']);
  });

  it('treats days before the habit started as off and not actionable', () => {
    const cols = buildHeatmapGrid({ frequency: 'daily', start_date: '2026-09-08' }, [], TODAY, 1);
    expect(cell(cols, '2026-09-07')).toMatchObject({ state: 'off', actionable: false });
    expect(cell(cols, '2026-09-08')).toMatchObject({ state: 'missed', actionable: true });
  });

  it('labels the first column and weeks that contain the 1st of a month', () => {
    const cols = buildHeatmapGrid({ frequency: 'daily' }, [], TODAY, 3);
    expect(cols.map((c) => c.monthLabel)).toEqual(['Aug', 'Sep', null]);
  });
});
