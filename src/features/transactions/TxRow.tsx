import { usePrivateText } from "../../ui/privateText";
import { memo, useMemo, useRef, useState } from "react";
import { animate, motion, useMotionValue, useTransform } from "framer-motion";
import { Camera, Split, Trash2 } from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { haptic } from "../../lib/haptics";
import { presentTx, type PresentCtx } from "../../lib/present";
import { useCategoryMap, useWalletMap } from "../../store/hooks";
import { useData } from "../../store/store";
import type { ID, Transaction } from "../../store/types";
import { Money } from "../../ui/Money";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { spring } from "../../ui/motion";
import { IconChip } from "../../ui/primitives";
import { tr } from "../../i18n/i18n";

export function usePresentCtx(): PresentCtx {
  const wallets = useWalletMap();
  const categories = useCategoryMap();
  const goals = useData((s) => s.goals);
  const debts = useData((s) => s.debts);
  const baseCurrency = useData((s) => s.settings.baseCurrency);
  const defaultWalletId = useData((s) => s.settings.defaultWalletId);
  return useMemo(
    () => ({ wallets, categories, goals: new Map(goals.map((g) => [g.id, g])), debts: new Map(debts.map((d) => [d.id, d])), baseCurrency, defaultWalletId }),
    [wallets, categories, goals, debts, baseCurrency, defaultWalletId]
  );
}

const REVEAL = 84;

export const TxRow = memo(function TxRow({
  tx,
  ctx,
  onOpen,
  onDelete,
  walletId,
  dense
}: {
  tx: Transaction;
  ctx: PresentCtx;
  onOpen: (tx: Transaction) => void;
  onDelete?: (tx: Transaction) => void;
  /** Present transfers from this wallet's point of view */
  walletId?: ID;
  dense?: boolean;
}) {
  const v = presentTx(tx, ctx, { walletId });
  const display = usePrivateText();
  const currency = tx.walletId ? v.currency : ctx.debts?.get(tx.debtId ?? "")?.currency ?? ctx.goals?.get(tx.goalId ?? "")?.currency ?? v.currency;
  const animated = useOpticalMotion();
  const x = useMotionValue(0);
  const [open, setOpen] = useState(false);
  // A swipe must never also count as a tap on the row.
  const dragged = useRef(false);
  const actionOpacity = useTransform(x, [-REVEAL, -24, 0], [1, 0.4, 0]);

  const settle = (to: number) => {
    setOpen(to !== 0);
    if (animated) animate(x, to, spring.snappy);
    else x.jump(to);
  };

  const row = (
    <div className={cn("journal-row flex w-full items-center gap-3 px-4", dense ? "min-h-[58px] py-2" : "min-h-[62px] py-2.5")}>
      <IconChip name={v.icon} color={v.color} size={40} />
      <div className="min-w-0 flex-1 text-left">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="journal-name truncate text-body text-ink">{display(v.title)}</span>
          {(tx.photos?.length ?? 0) > 0 && <Camera size={13} strokeWidth={2} className="shrink-0 text-ink-3" aria-label={tr("Есть фото чека")} />}
          {tx.splitId && <Split size={13} strokeWidth={2} className="shrink-0 text-ink-3" aria-label={tr("Часть чека")} />}
        </div>
        {v.subtitle && <div className="mt-0.5 truncate text-footnote text-ink-2">{display(v.subtitle)}</div>}
      </div>
      <div className="journal-sum flex max-w-[48%] shrink-0 flex-col items-end">
        <Money value={v.amount} currency={currency} sign={v.sign} tone={v.tone === "positive" ? "positive" : v.tone === "muted" ? "muted" : "default"} className="text-body font-medium !whitespace-normal text-right [overflow-wrap:anywhere]" />
        {v.time && <span className="mt-0.5 text-footnote text-ink-3 tnum">{v.time}</span>}
      </div>
    </div>
  );

  if (!onDelete) {
    return (
      <button type="button" onClick={() => onOpen(tx)} className={cn("block w-full active:bg-surface-press", animated && "transition-colors duration-100")}>
        {row}
      </button>
    );
  }

  return (
    <div className="relative overflow-hidden">
      <motion.button
        type="button"
        aria-label={tr("Удалить операцию")}
        aria-hidden={!open}
        tabIndex={open ? 0 : -1}
        disabled={!open}
        style={{ opacity: actionOpacity }}
        onClick={() => {
          haptic("warning");
          settle(0);
          onDelete(tx);
        }}
        className="absolute inset-y-0 right-0 flex w-[84px] flex-col items-center justify-center gap-1 bg-negative text-white"
      >
        <Trash2 size={18} />
        <span className="text-caption font-semibold">{tr("Удалить")}</span>
      </motion.button>
      <motion.div
        className="relative"
        style={{ x, touchAction: "pan-y", background: "var(--surface)" }}
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: -REVEAL, right: 0 }}
        dragElastic={animated ? { left: 0.25, right: 0.05 } : false}
        dragMomentum={false}
        onDragStart={() => (dragged.current = true)}
        onDragEnd={(_, info) => {
          settle(info.offset.x < -REVEAL / 2 || info.velocity.x < -400 ? -REVEAL : 0);
          window.setTimeout(() => (dragged.current = false), 80);
        }}
      >
        <button
          type="button"
          onClick={() => {
            if (dragged.current) return;
            if (open) settle(0);
            else onOpen(tx);
          }}
          className={cn("block w-full active:bg-surface-press", animated && "transition-colors duration-100")}
        >
          {row}
        </button>
      </motion.div>
    </div>
  );
});
