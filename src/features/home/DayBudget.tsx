import "../../styles/nightfall-money.css";
import "./allowance.css";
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
import { dur, ease, spring } from "../../ui/motion";
import { tr } from "../../i18n/i18n";

// A single die-cut track. The arc and its moving jewel use the same origin
// and timing, including when a second transaction interrupts the first.
const RIM_TICKS = Array.from({ length: 60 }, (_, i) => {
  const angle = i * Math.PI / 30;
  const x = Math.sin(angle), y = -Math.cos(angle);
  const r = i % 5 ? 54 : 51.5;
  return `M${(64 + x * r).toFixed(2)} ${(62 + y * r).toFixed(2)}L${(64 + x * 56).toFixed(2)} ${(62 + y * 56).toFixed(2)}`;
}).join("");

export function AllowanceRing({ fraction, animated }: { fraction: number; animated: boolean }) {
  // The day sheet and the home screen may be mounted simultaneously.
  const id = "daily-" + useId().replace(/:/g, "");
  const paint = (name: string) => `url(#${id}-${name})`;
  const value = Math.max(0, Math.min(1, fraction));
  const transition = { duration: animated ? dur.nav : 0, ease: ease.out };
  const arc = "M64 17.5a44.5 44.5 0 1 1 0 89a44.5 44.5 0 1 1 0-89";
  return (
    <svg className="allowance-ring" viewBox="0 0 128 128" fill="none" focusable="false" aria-hidden="true">
      <defs>
        <linearGradient id={id+"-gold"} x1="0" y1="0" x2=".82" y2="1">
          <stop stopColor="#75422a"/><stop offset=".15" stopColor="#ffe2aa"/>
          <stop offset=".24" stopColor="#fffce1"/><stop offset=".36" stopColor="#987152"/>
          <stop offset=".55" stopColor="#36251b"/><stop offset=".75" stopColor="#d5aa69"/>
          <stop offset=".83" stopColor="#fff3cd"/><stop offset="1" stopColor="#8e623f"/>
        </linearGradient>
        <linearGradient id={id+"-edge"}>
          <stop stopColor="#4a2d18"/><stop offset=".11" stopColor="#ffe6aa"/>
          <stop offset=".25" stopColor="#a27545"/><stop offset=".51" stopColor="#37241c"/>
          <stop offset=".84" stopColor="#e9b778"/><stop offset="1" stopColor="#51361c"/>
        </linearGradient>
        <radialGradient id={id+"-face"} cx=".33" cy=".03" r=".89">
          <stop stopColor="#435762"/><stop offset=".43" stopColor="#152431"/>
          <stop offset=".85" stopColor="#070e19"/><stop offset="1" stopColor="#142535"/>
        </radialGradient>
        <radialGradient id={id+"-glass"} gradientUnits="userSpaceOnUse" cx="64" cy="62" r="51">
          <stop offset=".74" stopColor="#0d574e"/><stop offset=".79" stopColor="#35cbb8"/>
          <stop offset=".88" stopColor="#8cf9df"/><stop offset=".93" stopColor="#dbfff6"/>
          <stop offset=".96" stopColor="#6af1d1"/><stop offset="1" stopColor="#118574"/>
        </radialGradient>
        <radialGradient id={id+"-spark"}>
          <stop stopColor="white"/><stop offset=".2" stopColor="#fcffe9"/>
          <stop offset=".38" stopColor="#a1ffe9" stopOpacity=".93"/>
          <stop offset="1" stopColor="#38f3ce" stopOpacity="0"/>
        </radialGradient>
      </defs>
      <circle cx="64" cy="65" r="60" fill={paint("edge")}/>
      <circle cx="64" cy="62" r="60" fill="#060b13" stroke={paint("gold")} strokeWidth="2"/>
      <circle cx="64" cy="62" r="57.5" fill={paint("face")} stroke={paint("gold")} strokeWidth="1.2"/>
      <path d={RIM_TICKS} stroke="#ffeac1" strokeWidth="1.45" strokeLinecap="round" opacity=".8"/>
      <circle cx="64" cy="62" r="37" stroke={paint("gold")} strokeWidth="1.5"/>
      <path d={arc} stroke="#07111b" strokeWidth="13"/>
      <path d={arc} stroke="#273946" strokeWidth="10"/>
      <path d={arc} stroke="#3b505e" strokeWidth="5"/>
      <motion.path d={arc} stroke={paint("glass")} strokeWidth="12" initial={animated ? { pathLength: 0 } : false}
        animate={{ pathLength: value }} transition={transition}/>
      <path d="M22 44A46 46 0 0 1 75 18M105 82A46 46 0 0 1 84 103" stroke="#fff" opacity=".38" strokeWidth="1.5" strokeLinecap="round"/>
      <path d="M34 46Q61 17 95 48Q70 39 34 46" fill="white" opacity=".09"/>
      <motion.g style={{ originX: "64px", originY: "62px" }}
        initial={animated ? { rotate: 0 } : false} animate={{ rotate: value * 360, opacity: value ? 1 : 0 }} transition={transition}>
        <circle cx="64" cy="17.5" r="16" fill={paint("spark")}/>
        <circle cx="64" cy="17.5" r="5" stroke={paint("gold")} strokeWidth="1.5" fill="#fbfff6"/>
      </motion.g>
      <text x="64" y="70" textAnchor="middle" fill="#f3fffb" fontSize={value >= .995 ? 23 : 26} fontWeight="650" letterSpacing="-.8">{formatPercent(value)}</text>
    </svg>
  );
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
  return (
    <motion.button
      type="button"
      aria-describedby={(!hidden && s.shortfall) || available !== null ? gapId : undefined}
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
        {available !== null && <AllowanceRing fraction={available} animated={animate} />}
        {available !== null && !s.shortfall && <span className="sr-only" id={gapId}>
          {tr("Осталось {0} дневного лимита", formatPercent(available))}
        </span>}
      </span>
      <span className="block">
        {!hidden && (s.shortfall ? (
          <span id={gapId} className="mt-2 block text-caption text-warning">
            {tr("{0} на платежи не хватит", formatDate(s.shortfall.day))} {formatMoney(s.shortfall.amount, { currency: base })}
          </span>
        ) : (
          <span className="num mt-2 flex flex-wrap items-baseline justify-between gap-x-2 text-footnote text-ink-2">
            <span className="[overflow-wrap:anywhere]">{tr("Потрачено {0} из {1}", formatNumber(s.spentToday), formatMoney(s.allowance, { currency: base }))}</span>
          </span>
        ))}
      </span>
    </motion.button>
  );
}
