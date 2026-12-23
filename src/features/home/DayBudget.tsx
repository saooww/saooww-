import { useEffect, useMemo, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronRight } from "../../ui/glyphs";
import { formatMoney } from "../../lib/money";
import { safeToSpend } from "../../lib/safeToSpend";
import { haptic } from "../../lib/haptics";
import { useAppData, useBalances, useLedger, useToday } from "../../store/hooks";
import { nav } from "../../store/ui";
import { AnimatedMoney } from "../../ui/Money";
import { spring } from "../../ui/motion";
import { tr } from "../../i18n/i18n";

/** Daily allowance and its live progress, paired with the forecast. */
export function DayStrip() {
  const data = useAppData();
  const balances = useBalances();
  const { entries } = useLedger();
  const today = useToday();
  const base = data.settings.baseCurrency;
  const s = useMemo(() => safeToSpend(data, balances, entries, today), [data, balances, entries, today]);

  // a warning when an operation takes today over the norm, or close to it
  const prev = useRef<number | null>(null);
  useEffect(() => {
    if (!s || s.allowance <= 0) return;
    const before = prev.current;
    prev.current = s.today;
    if (before === null || s.today >= before) return;
    if (before >= 0 && s.today < 0) nav.toast(tr("Норма дня превышена на {0}. Завтрашняя норма станет меньше.", formatMoney(-s.today, { currency: base })), { tone: "warning" });
    else if (before > s.allowance * 0.2 && s.today >= 0 && s.today <= s.allowance * 0.2) nav.toast(tr("На сегодня осталось {0} — меньше пятой части нормы", formatMoney(s.today, { currency: base })), { tone: "warning" });
  }, [s, base]);

  const hidden = data.settings.hideAmounts;
  const reduced = useReducedMotion();
  const animate = data.settings.animations && !reduced;
  const over = Boolean(s && s.today < 0);
  if (!s || s.allowance <= 0) {
    return (
      <button type="button" onClick={() => nav.tab("wallets")} aria-label={tr("Карта дня")} className="horizon-metric flex items-center gap-1">
        <span className="flex-1 text-subhead font-semibold">{tr("Добавьте остатки — посчитаю сумму на день")}</span>
        <ChevronRight size={16} className="opacity-70" />
      </button>
    );
  }

  const share = over ? 1 : Math.max(0, Math.min(1, s.today / s.allowance));
  return (
    <motion.button
      type="button"
      aria-label={`${over ? tr("Сегодня сверх нормы") : tr("Можно потратить сегодня")}: ${hidden ? tr("Сумма скрыта") : `${Math.abs(s.today) / 100} ${base}`}`}
      onClick={() => {
        haptic();
        nav.sheet("day");
      }}
      onPointerDownCapture={(e) => e.stopPropagation()}
      whileTap={animate ? { scale: 0.98 } : undefined}
      transition={spring.press}
      className="horizon-metric"
    >
      <span className="min-w-0 flex-1">
        <span className="horizon-caption">{over ? tr("Сегодня сверх нормы") : tr("Можно потратить сегодня")}</span>
        <AnimatedMoney value={Math.abs(s.today)} currency={base} variant="hero" privacy className={`horizon-value ${over ? "text-negative" : "text-ink"}`} />
      </span>
      <span className="horizon-allowance">
        <span aria-hidden="true" className="block h-1 grow overflow-hidden rounded-full bg-[var(--line)]">
          <motion.span className="block h-full w-full origin-left rounded-full" style={{ background: over ? "var(--negative)" : "var(--accent)" }} initial={animate ? { scaleX: 0 } : false} animate={{ scaleX: hidden ? 0 : share }} transition={{ duration: animate ? 0.32 : 0, ease: [0.22, 1, 0.36, 1] }} />
        </span>
        <span className="num text-[11px] text-ink-2">{hidden ? "••••" : tr("из {0}", formatMoney(s.allowance, { currency: base }))}</span>
      </span>
    </motion.button>
  );
}
