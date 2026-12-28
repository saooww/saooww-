import "../../styles/nightfall-money.css";
import { useEffect, useId, useMemo, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronRight } from "../../ui/glyphs";
import { formatDate } from "../../lib/dates";
import { formatMoney, formatNumber, formatPercent } from "../../lib/money";
import { missingDailyRates, safeToSpend } from "../../lib/safeToSpend";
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
      <button type="button" className="horizon-metric nf-daily" onClick={() => nav.push("currencies")}>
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

  const share = s.allowance ? Math.min(1, s.spentToday / s.allowance) : 1;
  const tone = hidden ? "transparent" : over || s.shortfall ? "var(--negative)" : share >= 0.8 ? "var(--warning)" : "var(--ard-chart)";
  const empty = !hidden && !s.today;
  return (
    <motion.button
      type="button"
      aria-describedby={!hidden && s.shortfall ? gapId : undefined}
      aria-label={`${over ? tr("Сегодня сверх нормы") : empty ? tr("На сегодня лимит исчерпан") : tr("Можно потратить сегодня")}: ${hidden ? tr("Сумма скрыта") : `${Math.abs(s.today) / 100} ${base}`}`}
      onClick={() => {
        haptic();
        nav.sheet("day");
      }}
      onPointerDownCapture={(e) => e.stopPropagation()}
      whileTap={animate ? { scale: 0.98 } : undefined}
      transition={spring.press}
      className="horizon-metric nf-daily"
    >
      <span className="min-w-0 flex-1">
        <span className="horizon-caption flex items-center justify-between"><ChevronRight className="order-last" size={18} />{over ? tr("Сегодня сверх нормы") : empty ? tr("На сегодня лимит исчерпан") : tr("Можно потратить сегодня")}</span>
        <AnimatedMoney value={Math.abs(s.today)} currency={base} variant="hero" privacy className={`horizon-value ${over ? "text-negative" : "text-ink"}`} />
      </span>
      <span className="mt-3 block">
        <span aria-hidden="true" className="ard-track block overflow-hidden rounded-full" style={{ maskImage:"repeating-linear-gradient(90deg,black 0 calc(10% - 2px),transparent calc(10% - 2px) 10%)" }}>
          <motion.span className="block h-full w-full origin-left rounded-full" style={{ background: tone }} initial={animate ? { scaleX: 0 } : false} animate={{ scaleX: hidden ? 0 : share }} transition={{ duration: animate && !hidden ? 0.32 : 0, ease: [0.22, 1, 0.36, 1] }} />
        </span>
        {!hidden && (s.shortfall ? (
          <span id={gapId} className="mt-2 block text-caption text-warning">
            {tr("{0} на платежи не хватит", formatDate(s.shortfall.day))} {formatMoney(s.shortfall.amount, { currency: base })}
          </span>
        ) : (
          <span className="num mt-2 flex flex-wrap items-baseline justify-between gap-x-2 text-footnote text-ink-2">
            <span className="[overflow-wrap:anywhere]">{tr("Потрачено {0} из {1}", formatNumber(s.spentToday), formatMoney(s.allowance, { currency: base }))}</span>
            {!!s.allowance && <span aria-hidden="true" className="font-semibold" style={{ color:tone }}>{formatPercent(s.spentToday / s.allowance)}</span>}
          </span>
        ))}
      </span>
    </motion.button>
  );
}
