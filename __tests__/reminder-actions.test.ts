import { applySchema, createTestDb, setNow, TestDb, useFakeDate } from './helpers/sqlite-db';

let mockDb: TestDb;
jest.mock('@/utils/database', () => ({
  ...jest.requireActual('@/utils/database'),
  getDb: async () => mockDb,
  initDatabase: async () => {},
}));

const mockOutboxAdd = jest.fn();
jest.mock('meridian-lite', () => ({
  getStorage: async () => ({ add: mockOutboxAdd }),
}));

import * as A from '@/utils/actions';
import { handleReminderAction } from '@/utils/reminder-actions';

const entries = () => mockDb.raw.prepare("SELECT status FROM habit_entries WHERE habit_id = 'h'").all();
const streak = () => mockDb.raw.prepare("SELECT current_streak c FROM habits WHERE id = 'h'").get().c;

beforeEach(async () => {
  useFakeDate();
  mockDb = createTestDb();
  await applySchema(mockDb);
  mockOutboxAdd.mockClear();
  setNow('2026-09-01');
  await A.createHabit({ id: 'h', name: 'Read', frequency: 'daily', start_date: new Date().toISOString() });
  setNow('2026-09-02', '09:00');
});

afterEach(() => jest.useRealTimers());

describe('handleReminderAction', () => {
  it('Done logs a completion, updates the streak and queues a sync', async () => {
    expect(await handleReminderAction('done', 'h')).toBe('tracked');
    expect(entries()).toEqual([{ status: 'Completed' }]);
    expect(streak()).toBe(1);
    expect(mockOutboxAdd).toHaveBeenCalledWith(expect.objectContaining({ type: 'track_habit' }));
  });

  it('Skip logs a skipped day', async () => {
    expect(await handleReminderAction('skip', 'h')).toBe('skipped');
    expect(entries()).toEqual([{ status: 'Skipped' }]);
  });

  it('does nothing for an unknown habit or action', async () => {
    expect(await handleReminderAction('done', 'missing')).toBe('ignored');
    expect(await handleReminderAction('expo.modules.notifications.actions.DEFAULT', 'h')).toBe('ignored');
    expect(await handleReminderAction('done', undefined)).toBe('ignored');
    expect(entries()).toEqual([]);
    expect(mockOutboxAdd).not.toHaveBeenCalled();
  });

  it('is idempotent once today is done', async () => {
    await handleReminderAction('done', 'h');
    expect(await handleReminderAction('done', 'h')).toBe('already-done');
    expect(await handleReminderAction('skip', 'h')).toBe('already-done');
    expect(entries()).toHaveLength(1);
    expect(mockOutboxAdd).toHaveBeenCalledTimes(1);
  });
});
