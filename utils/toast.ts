import { AccessibilityInfo } from 'react-native';
import { toast } from 'sonner-native';

import { createUndoController, PendingAction } from './undo-controller';

export const UNDO_TOAST_DURATION = 5000;

function messageOf(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string') return error;
  return undefined;
}

export function showErrorToast(title: string, error?: unknown) {
  const description = messageOf(error);
  toast.error(title, { description });
  AccessibilityInfo.announceForAccessibility(description ? `${title}. ${description}` : title);
}

export function showInfoToast(title: string, description?: string) {
  toast(title, { description });
  AccessibilityInfo.announceForAccessibility(description ? `${title}. ${description}` : title);
}

const undoController = createUndoController((e) => showErrorToast("Couldn't save that change", e));

/** Commits every pending undoable action. Call when the app leaves the foreground. */
export function flushPendingUndos() {
  undoController.flushAll();
}

interface UndoToastOptions {
  message: string;
  /** Runs when the toast closes without Undo. Persist the change here. */
  onCommit: () => void | Promise<void>;
  /** Runs when the user taps Undo. Restore the UI here. */
  onUndo?: () => void;
  undoLabel?: string;
  duration?: number;
}

/**
 * Shows a toast with an Undo button. The change should already look done in
 * the UI; onCommit makes it permanent when the toast closes.
 */
export function showUndoToast({
  message,
  onCommit,
  onUndo,
  undoLabel = 'Undo',
  duration = UNDO_TOAST_DURATION,
}: UndoToastOptions): PendingAction {
  // The fallback covers toasts that never report closing (for example when
  // the toaster unmounts). It's longer than the toast so it never wins a race.
  const pending = undoController.schedule({ onCommit, onUndo, fallbackMs: duration * 3 });

  const id = toast(message, {
    duration,
    action: {
      label: undoLabel,
      onClick: () => {
        pending.undo();
        toast.dismiss(id);
      },
    },
    onAutoClose: () => pending.commit(),
    onDismiss: () => pending.commit(),
  });

  AccessibilityInfo.announceForAccessibility(`${message}. ${undoLabel} available.`);
  return pending;
}
