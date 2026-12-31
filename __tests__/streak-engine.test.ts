import { applySchema, createTestDb, setNow, TestDb, useFakeDate } from './helpers/sqlite-db';

let mockDb: TestDb;
jest.mock('@/utils/database', () => ({
  ...jest.requireActual('@/utils/database'),
  getDb: async () => mockDb,
}));

import * as A from '@/utils/actions';
import { getLocalDateISO, localDateToEntryTimestamp } from '@/utils/dates';

const streak = (id: string) =>
  mockDb.raw.prepare('SELECT current_streak c, longest_streak l FROM habits WHERE id = ?').get(id);

async function createHabit(id: string, extra: Record<string, unknown>, startDay: string) {
  setNow(startDay);
  await A.createHabit({ id, name: id, start_date: new Date().toISOString(), ...extra });
}

/** Logs at `now` (local date, 10:00). If `day` is given it's a backfill for that day. */
async function log(id: string, now: string, day?: string, status: 'Completed' | 'Skipped' = 'Completed') {
  setNow(now);
  return A.trackHabit({
    habit_id: id,
    entry_date: day ? localDateToEntryTimestamp(day) : new Date().toISOString(),
    status,
    actual_time_minutes: 0,
  });
}

async function recomputeOn(day: string, time = '10:00') {
  setNow(day, time);
  await A.recomputeAllHabitStats();
}

beforeEach(async () => {
  useFakeDate();
  mockDb = createTestDb();
  await applySchema(mockDb);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('interval habit (every 3 days)', () => {
  beforeEach(async () => {
    await createHabit('i3', { frequency: 'interval', interval: 3 }, '2026-09-01');
  });

  it('counts each on-schedule log', async () => {
    for (const d of ['2026-09-01', '2026-09-04', '2026-09-07', '2026-09-10']) await log('i3', d);
    expect(streak('i3').c).toBe(4);
  });

  it('keeps the streak on off days, while due today, and breaks after a missed slot', async () => {
    for (const d of ['2026-09-01', '2026-09-04', '2026-09-07', '2026-09-10']) await log('i3', d);
    await recomputeOn('2026-09-12');
    expect(streak('i3').c).toBe(4);
    await recomputeOn('2026-09-13', '08:00');
    expect(streak('i3').c).toBe(4);
    await recomputeOn('2026-09-14');
    expect(streak('i3').c).toBe(0);
    expect(streak('i3').l).toBe(4);
  });

  it('counts an off-day log toward the next scheduled day', async () => {
    await log('i3', '2026-09-01');
    await log('i3', '2026-09-03');
    expect(streak('i3').c).toBe(2);
    await recomputeOn('2026-09-05');
    expect(streak('i3').c).toBe(2);
    await log('i3', '2026-09-07');
    expect(streak('i3').c).toBe(3);
  });
});

describe('daily habit', () => {
  beforeEach(async () => {
    await createHabit('d', { frequency: 'daily' }, '2026-09-01');
  });

  it('breaks on a missed day and restores after a backfill', async () => {
    for (const d of ['01', '02', '04', '05', '06']) await log('d', `2026-09-${d}`);
    expect(streak('d').c).toBe(3);
    const r = await log('d', '2026-09-06', '2026-09-03');
    expect(streak('d').c).toBe(6);
    expect(r.streak_on_day).toBe(3);
  });

  it('backfilling yesterday extends the current streak', async () => {
    for (const d of ['01', '02', '03', '05']) await log('d', `2026-09-${d}`);
    await log('d', '2026-09-05', '2026-09-04');
    expect(streak('d').c).toBe(5);
  });

  it('a skip passes through and deleting today keeps the prior streak', async () => {
    for (const d of ['01', '02', '03', '05']) await log('d', `2026-09-${d}`);
    await log('d', '2026-09-05', '2026-09-04');
    await log('d', '2026-09-07', '2026-09-06', 'Skipped');
    await log('d', '2026-09-07');
    expect(streak('d').c).toBe(6);

    const last = mockDb.raw
      .prepare("SELECT id FROM habit_entries WHERE habit_id = 'd' ORDER BY entry_date DESC LIMIT 1")
      .get();
    await A.deleteEntry(last.id, 'd');
    expect(streak('d').c).toBe(5);
  });

  it('a 00:30 log counts for the local day', async () => {
    await log('d', '2026-09-01');
    setNow('2026-09-02', '00:30');
    await A.trackHabit({ habit_id: 'd', entry_date: new Date().toISOString(), status: 'Completed', actual_time_minutes: 0 });
    expect(streak('d').c).toBe(2);

    setNow('2026-09-02', '00:40');
    const habits = await A.getHabits(getLocalDateISO());
    expect(habits[0].today_completed_count).toBe(1);
  });
});

describe('weekly habit (Mon, Wed, Fri)', () => {
  it('counts only scheduled weekdays', async () => {
    await createHabit('w', { frequency: 'weekly', target_days: JSON.stringify([1, 3, 5]) }, '2026-09-07');
    for (const d of ['07', '09', '11', '14']) await log('w', `2026-09-${d}`);
    expect(streak('w').c).toBe(4);
  });
});

describe('streak_increased', () => {
  beforeEach(async () => {
    await createHabit('d', { frequency: 'daily' }, '2026-09-01');
  });

  it('is true for the first completion of the day', async () => {
    expect((await log('d', '2026-09-01')).streak_increased).toBe(true);
    expect((await log('d', '2026-09-02')).streak_increased).toBe(true);
  });

  it('is false for a second session the same day', async () => {
    await log('d', '2026-09-01');
    expect((await log('d', '2026-09-01')).streak_increased).toBe(false);
  });

  it('is false for a skip and for a backfill that does not join the current run', async () => {
    await log('d', '2026-09-05');
    expect((await log('d', '2026-09-06', '2026-09-01')).streak_increased).toBe(false);
    expect((await log('d', '2026-09-06', '2026-09-06', 'Skipped')).streak_increased).toBe(false);
  });
});

describe('clearHabitDay', () => {
  it('removes every entry on that day and recomputes the streak', async () => {
    await createHabit('d', { frequency: 'daily' }, '2026-09-01');
    await log('d', '2026-09-01');
    await log('d', '2026-09-02');
    await log('d', '2026-09-02', '2026-09-02', 'Skipped');
    const results = await A.clearHabitDay('d', '2026-09-02');
    expect(results).toHaveLength(2);
    const left = mockDb.raw.prepare("SELECT COUNT(*) n FROM habit_entries WHERE habit_id = 'd'").get();
    expect(left.n).toBe(1);
    expect(streak('d').c).toBe(1);
  });
});

describe('getEarliestHabitDate', () => {
  it('returns null with no habits and the earliest start or entry otherwise', async () => {
    expect(await A.getEarliestHabitDate()).toBeNull();
    await createHabit('d', { frequency: 'daily' }, '2026-09-05');
    await log('d', '2026-09-06', '2026-09-02');
    expect(await A.getEarliestHabitDate()).toBe('2026-09-02');
  });
});
