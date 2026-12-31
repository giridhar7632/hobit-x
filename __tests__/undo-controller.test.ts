import { createUndoController } from '@/utils/undo-controller';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('undo controller', () => {
  it('commits once when commit() is called', () => {
    const onCommit = jest.fn();
    const onUndo = jest.fn();
    const c = createUndoController();
    const a = c.schedule({ onCommit, onUndo, fallbackMs: 1000 });
    a.commit();
    a.commit();
    a.undo();
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onUndo).not.toHaveBeenCalled();
    expect(a.settled).toBe(true);
  });

  it('undo cancels the commit, including the fallback timer', () => {
    const onCommit = jest.fn();
    const onUndo = jest.fn();
    const c = createUndoController();
    const a = c.schedule({ onCommit, onUndo, fallbackMs: 1000 });
    a.undo();
    jest.advanceTimersByTime(5000);
    a.commit();
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('commits by itself after the fallback time', () => {
    const onCommit = jest.fn();
    const c = createUndoController();
    c.schedule({ onCommit, fallbackMs: 1000 });
    jest.advanceTimersByTime(999);
    expect(onCommit).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(c.pendingCount()).toBe(0);
  });

  it('flushAll commits everything still pending', () => {
    const c = createUndoController();
    const one = jest.fn();
    const two = jest.fn();
    const three = jest.fn();
    c.schedule({ onCommit: one, fallbackMs: 1000 });
    c.schedule({ onCommit: two, fallbackMs: 1000 }).undo();
    c.schedule({ onCommit: three, fallbackMs: 1000 });
    c.flushAll();
    expect(one).toHaveBeenCalledTimes(1);
    expect(two).not.toHaveBeenCalled();
    expect(three).toHaveBeenCalledTimes(1);
  });

  it('reports async commit failures', async () => {
    const onError = jest.fn();
    const c = createUndoController(onError);
    c.schedule({ onCommit: async () => { throw new Error('nope'); }, fallbackMs: 1000 }).commit();
    await Promise.resolve();
    await Promise.resolve();
    expect(onError).toHaveBeenCalledWith(expect.any(Error));
  });
});
