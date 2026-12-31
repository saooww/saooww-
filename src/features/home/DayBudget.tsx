import "../../styles/nightfall-money.css";
import "./allowance.css";
import { useEffect, useId, useMemo, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronRight } from "../../ui/glyphs";
import { formatDate } from "../../lib/dates";
import { formatMoney, formatNumber, formatShare } from "../../lib/money";
import { missingDailyRates, safeToSpend } from "../../lib/safeToSpend";
import { haptic } from "../../lib/haptics";
import { useAppData, useBalances, useLedger, useToday } from "../../store/hooks";
import { nav } from "../../store/ui";
import { AnimatedMoney } from "../../ui/Money";
import { ReserveLight } from "./ReserveLight";
import { spring } from "../../ui/motion";
import { tr } from "../../i18n/i18n";

/** Both views use the same remaining share. Never draw debt as positive capacity. */
export function AllowanceProgress({ fraction, animated, warning = false, spending }: {
  fraction:number; animated:boolean; warning?:boolean; spending?:string;
}) {
  const value = Math.max(0, Math.min(1, fraction));
  const tone = warning ? "warning" : value <= .2 ? "low" : "free";
  return <span className="daily-pulse" data-tone={tone}>
    <ReserveLight fraction={value} animated={animated} />
    <span className="pulse-caption text-footnote">
      {spending && <span className="num text-ink-2">{spending}</span>}
      <span className="num pulse-share">
        {spending ? tr("Осталось {0}", formatShare(value)) : tr("Осталось {0} дневного лимита", formatShare(value))}
      </span>
    </span>
  </span>;
}

/** Daily allowance and its live progress, paired with the forecast. */
export function DayStrip() {
  const data = useAppData();
  const balances = useBalances();
  const { entries } = useLedger();
  const today = useToday();
  const base = data.settings.baseCurrency;
  const s = useMemo(() => safeToSpend(data, balances, entries, today), [data, balances, entries, today]);

  // a warning when an operation takes today over the norm, or close to it
  const prev = useRef<{day:string; value:number} | null>(null);
  useEffect(() => {
    if (!s || s.allowance <= 0 || data.settings.hideAmounts) { prev.current = null; return; }
    const before = prev.current?.day === today ? prev.current.value : null;
    prev.current = {day:today, value:s.today};
    if (before === null || s.today >= before) return;
    if (before >= 0 && s.today < 0) nav.toast(tr("Норма дня превышена на {0}", formatMoney(-s.today, { currency: base })), { tone: "warning" });
    else if (before > s.allowance * 0.2 && s.today >= 0 && s.today <= s.allowance * 0.2) nav.toast(tr("На сегодня осталось {0} — меньше пятой части нормы", formatMoney(s.today, { currency: base })), { tone: "warning" });
  }, [s, today, base, data.settings.hideAmounts]);

  const gapId = useId();
  const hidden = data.settings.hideAmounts;
  const reduced = useReducedMotion();
  const animate = data.settings.animations && !reduced;
  const over = !hidden && !!s && s.today < 0;
  if (!s) {
    const rates = missingDailyRates(data, today);
    if (rates.length) return (
      <button type="button" className="horizon-metric nf-daily cash36-hero" onClick={() => nav.push("currencies")}>
        <span className="horizon-caption items-center gap-2">{tr("Можно потратить сегодня")} <ChevronRight className="ml-auto" size={18}/></span>
        <span className="mt-2 block text-subhead text-warning">{tr("Для расчёта нужен курс {0}", rates.join(", "))}</span>
      </button>
    );
    return (
      <button type="button" onClick={() => nav.tab("wallets")} aria-label={tr("Карта дня")} className="horizon-metric flex items-center gap-1">
        <span className="flex-1 text-subhead font-semibold">{tr("Добавьте остатки — посчитаю сумму на день")}</span>
        <ChevronRight size={16} className="opacity-70" />
      </button>
    );
  }

  const available = !hidden && s.allowance > 0 ? Math.max(0, s.today / s.allowance) : null;
  const empty = !hidden && !s.today;
  const spending = hidden ? "" : s.spentToday === 0 ? tr("Потрачено") + " " + formatMoney(0, {currency:base}) : tr("Потрачено {0} из {1}", formatNumber(s.spentToday), formatMoney(s.allowance, {currency:base}));
  return (
    <motion.button
      type="button"
      aria-describedby={hidden ? undefined : gapId}
      aria-label={`${over ? tr("Сегодня сверх нормы") : empty ? tr("На сегодня лимит исчерпан") : tr("Можно потратить сегодня")}: ${hidden ? tr("Сумма скрыта") : `${Math.abs(s.today) / 100} ${base}`}`}
      onClick={() => {
        haptic();
        nav.sheet("day");
      }}
      onPointerDownCapture={(e) => e.stopPropagation()}
      whileTap={animate ? { scale: 0.98 } : undefined}
      transition={spring.press}
      className="horizon-metric nf-daily cash36-hero"
    >
      <span className="allowance-readout">
        <span className="min-w-0">
          <span className="horizon-caption flex items-center justify-between"><ChevronRight className="order-last" size={18} />{over ? tr("Сегодня сверх нормы") : empty ? tr("На сегодня лимит исчерпан") : tr("Можно потратить сегодня")}</span>
          <AnimatedMoney value={Math.abs(s.today)} currency={base} variant="hero" privacy className={`horizon-value ${over ? "text-negative" : "text-ink"}`} />
        </span>
      </span>
      {!hidden && <span id={gapId} className="block">
        {available !== null
          ? <AllowanceProgress spending={spending} fraction={available} animated={animate} warning={over || !!s.shortfall} />
          : <span className="num mt-1.5 block text-footnote text-ink-2 [overflow-wrap:anywhere]">{spending}</span>}
        {s.shortfall && <span className="mt-2 block text-caption text-warning">
          {tr("{0} на платежи не хватит", formatDate(s.shortfall.day))} {formatMoney(s.shortfall.amount, { currency: base })}
        </span>}
      </span>}
    </motion.button>
  );
}
