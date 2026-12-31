/**
 * Tracks actions that are shown as done but only committed later, so the
 * user can undo them. Each pending action settles exactly once: either
 * undo() runs onUndo, or commit() runs onCommit. A fallback timer commits
 * actions whose toast never reports back, and flushAll() commits everything
 * (used when the app goes to the background).
 */

export interface PendingAction {
  undo: () => void;
  commit: () => void;
  readonly settled: boolean;
}

export interface ScheduleOptions {
  onCommit: () => void | Promise<void>;
  onUndo?: () => void;
  /** Commit even if nothing calls commit() by then. */
  fallbackMs: number;
}

export interface UndoController {
  schedule: (options: ScheduleOptions) => PendingAction;
  flushAll: () => void;
  pendingCount: () => number;
}

export function createUndoController(onCommitError?: (error: unknown) => void): UndoController {
  const pending = new Set<PendingAction>();

  const schedule = ({ onCommit, onUndo, fallbackMs }: ScheduleOptions): PendingAction => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const settle = () => {
      settled = true;
      if (timer) clearTimeout(timer);
      timer = null;
      pending.delete(action);
    };

    const action: PendingAction = {
      get settled() {
        return settled;
      },
      undo: () => {
        if (settled) return;
        settle();
        onUndo?.();
      },
      commit: () => {
        if (settled) return;
        settle();
        try {
          const result = onCommit();
          if (result && typeof (result as Promise<void>).catch === 'function') {
            (result as Promise<void>).catch((e) => onCommitError?.(e));
          }
        } catch (e) {
          onCommitError?.(e);
        }
      },
    };

    pending.add(action);
    timer = setTimeout(action.commit, fallbackMs);
    return action;
  };

  return {
    schedule,
    flushAll: () => {
      for (const action of [...pending]) action.commit();
    },
    pendingCount: () => pending.size,
  };
}
