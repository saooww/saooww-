import { haptic } from "../lib/haptics";
import { pickData, useData } from "./store";
import { nav } from "./ui";
import { tr } from "../i18n/i18n";

/**
 * Runs a change and offers to take it back. The snapshot is just the
 * previous immutable state, so restoring it is exact and cheap.
 */
export function undoable(message: string, change: () => void) {
  const previous = useData.getState();
  const snapshot = pickData(previous);
  change();
  // Rejected mutations have nothing to undo and must not signal success.
  const committed = useData.getState();
  if (committed === previous) return false;
  nav.toast(message, {
    action: {
      label: tr("Отменить"),
      run: () => {
        // Two toasts can overlap. An older snapshot would discard later edits,
        // including a just-confirmed allocation of the same income.
        if (useData.getState() !== committed) {
          nav.toast(tr("После этой операции данные изменились. Отмена недоступна."));
          return;
        }
        haptic();
        useData.getState().replaceAll(snapshot);
      }
    }
  });
  return true;
}

export function confirmDelete(opts: { title: string; message?: string; confirmLabel?: string; onConfirm: () => void }) {
  nav.sheet("confirm", { title: opts.title, message: opts.message, confirmLabel: opts.confirmLabel ?? tr("Удалить"), destructive: true, onConfirm: opts.onConfirm });
}
