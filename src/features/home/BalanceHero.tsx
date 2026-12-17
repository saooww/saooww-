import { useId, useMemo } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { capitalChange } from "../../lib/analytics";
import { formatMoney, formatPercent } from "../../lib/money";
import { useAppData, useBalances, useToday } from "../../store/hooks";
import { ChevronDown, ChevronRight, Eye, EyeOff } from "../../ui/glyphs";
import type { ReactNode } from "react";
import { cn } from "../../lib/cn";
import { haptic } from "../../lib/haptics";
import { MARK } from "../../ui/brandPaths";
import { useData } from "../../store/store";
import { nav, useUI } from "../../store/ui";
import { ease } from "../../ui/motion";
import { AnimatedMoney } from "../../ui/Money";
import { useCardModels, type CardModel } from "./WalletCarousel";
import { tr } from "../../i18n/i18n";

/** Engraved from the actual corporate sail, never a generic watermark. */
function SailFoil() {
  const foil = useId().replace(/:/g, "");
  return (
    <svg className="ard-foil" viewBox={`0 0 ${MARK.w} ${MARK.h}`} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={foil} x1="0" y1="0" x2="1" y2="1" gradientUnits="objectBoundingBox">
          <stop offset="0" stopColor="white" stopOpacity=".02" />
          <stop offset=".44" stopColor="white" stopOpacity=".09" />
          <stop offset=".57" stopColor="white" stopOpacity=".45" />
          <stop offset=".59" stopColor="white" stopOpacity=".10" />
          <stop offset="1" stopColor="black" stopOpacity=".16" />
        </linearGradient>
        <clipPath id={`${foil}-cut`}><path d={MARK.d} /></clipPath>
        <linearGradient id={`${foil}-glint`}>
          <stop offset="0" stopColor="white" stopOpacity="0" />
          <stop offset=".5" stopColor="white" stopOpacity=".47" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={MARK.d} fill={`url(#${foil})`} stroke="currentColor" strokeOpacity=".20" strokeWidth=".5" />
      <g clipPath={`url(#${foil}-cut)`}>
        <rect className="ard-foil-glint" x="-26" y="0" width="24" height={MARK.h} fill={`url(#${foil}-glint)`} />
      </g>
    </svg>
  );
}

function greeting(hour: number): string {
  if (hour >= 5 && hour < 12) return tr("Доброе утро");
  if (hour >= 12 && hour < 18) return tr("Добрый день");
  if (hour >= 18 && hour < 23) return tr("Добрый вечер");
  return tr("Доброй ночи");
}

/**
 * The portfolio is a red lacquered plate. Individual wallets keep their own
 * materials. The same account models drive the swipe, picker and details.
 */
export function BalanceHero({ children }: { children?: ReactNode }) {
  const readingId = useId();
  const cards = useCardModels();
  const animations = useData((s) => s.settings.animations);
  const reducedMotion = useReducedMotion();
  const animateCard = animations && !reducedMotion;
  const index = useUI((s) => s.homeCardIndex);
  const setIndex = useUI((s) => s.setHomeCardIndex);
  const hidden = useData((s) => s.settings.hideAmounts);
  const name = useData((s) => s.settings.name.trim().split(/\s+/)[0]);
  const i = Math.min(index, Math.max(0, cards.length - 1));
  const card = cards[i];
  const wallets = cards.filter((c) => c.walletId);
  const data = useAppData();
  const balances = useBalances();
  const today = useToday();
  const change = useMemo(() => capitalChange(data, balances, today), [data, balances, today]);

  const go = (n: number) => {
    const next = Math.max(0, Math.min(cards.length - 1, n));
    if (next !== i) haptic();
    setIndex(next);
  };
  const open = (c: CardModel) => (c.walletId ? nav.push("wallet", { id: c.walletId }) : nav.tab("wallets"));
  const bg = card?.walletId ? card.material.background : "var(--ard-portfolio)";
  const light = Boolean(card?.walletId && card.material.light);

  return (
    <div className="ard-overview" data-motion={animateCard ? "full" : "quiet"} role="region" aria-roledescription={tr("карусель")} aria-label={tr("Кошельки")}>
      <div className={cn("ard-plate", light && "ard-plate--light")}>
        <AnimatePresence initial={false} mode="sync">
          <motion.div
            key={card?.key ?? "none"}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{ background: bg }}
            initial={animateCard ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: animateCard ? 0.36 : 0, ease: ease.out }}
          >
            <motion.div
              className="hero-light ard-plate-light absolute inset-0"
              initial={animateCard ? { x: "-9%", opacity: 0.65 } : false}
              animate={{ x: 0, opacity: 1 }}
              transition={{ duration: animateCard ? 0.36 : 0, ease: ease.out }}
            />
            <SailFoil />
          </motion.div>
        </AnimatePresence>

        <motion.div
          className="ard-plate-body relative touch-pan-y"
          drag={cards.length > 1 ? "x" : false}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={animateCard ? 0.2 : 0}
          onDragEnd={(_, info) => {
            if (info.offset.x < -50 || info.velocity.x < -400) go(i + 1);
            else if (info.offset.x > 50 || info.velocity.x > 400) go(i - 1);
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 break-words text-callout font-medium">{greeting(new Date().getHours())}{name ? `, ${name}` : ""}</div>
            {card && (
              <button
                type="button"
                aria-label={hidden ? tr("Показать баланс") : tr("Скрыть баланс")}
                className="ard-eye grid h-11 w-11 shrink-0 place-items-center rounded-full"
                onClick={() => {
                  haptic();
                  useData.getState().updateSettings({ hideAmounts: !useData.getState().settings.hideAmounts });
                }}
              >
                {hidden ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            )}
          </div>
          <div className="ard-reading">
            <div className="text-subhead font-medium">{!card || !card.walletId ? tr("Сейчас на счетах") : card.subtitle ?? tr("Баланс")}</div>
            {card ? (
              <button type="button" aria-label={tr("Подробнее")} aria-describedby={`${readingId}-${card.key}`} onClick={() => open(card)} className="mt-1 flex min-h-11 w-full items-center gap-1 text-left">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span id={`${readingId}-${card.key}`} className="min-w-0" key={card.key} initial={animateCard ? { opacity: 0, y: 8 } : false} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: animateCard ? 0.27 : 0, ease: ease.out }}>
                    <AnimatedMoney value={card.amount} currency={card.currency} variant="hero" privacy className="block !whitespace-normal [overflow-wrap:anywhere] ard-balance-amount leading-[1.05]" />
                  </motion.span>
                </AnimatePresence>
                <ChevronRight size={22} className="mt-1 shrink-0 opacity-60" />
              </button>
            ) : (
              <button type="button" onClick={() => nav.sheet("wallet")} className="mt-1 min-h-11 text-left text-title-2 font-semibold">{tr("Добавьте первый счёт")}</button>
            )}
            {!hidden && card?.footnote && <div className="mt-1 text-footnote font-medium">{card.footnote}</div>}
            {hidden && <div className={cn("mt-1 text-caption", light ? "text-[#16140F]/65" : "text-white/70")}>{tr("Суммы скрыты")}</div>}
            {card && !card.walletId && !hidden && change.delta !== 0 && (
              <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-footnote font-semibold" aria-label={tr("Капитал за месяц")}>
                <span className={change.delta > 0 ? "text-[#9bf5cf]" : "text-[#ffd0d0]"}>
                  {change.delta > 0 ? "↑" : "↓"} {change.delta > 0 ? "+" : "−"}
                  {formatMoney(Math.abs(change.delta), { currency: card.currency })}
                  {change.pct !== null ? ` · ${formatPercent(Math.abs(change.pct), Math.abs(change.pct) < 0.1 ? 1 : 0)}` : ""}
                </span>
                <span className="font-normal text-white/70">{tr("за этот месяц")}</span>
              </div>
            )}
          </div>
          <div className="ard-plate-footer">
            <button
              type="button"
              onClick={() => {
                haptic();
                nav.sheet("picker", {
                  title: tr("Счёт"),
                  value: card?.key,
                  options: cards.map((c) => ({ value: c.key, label: c.title, sub: c.subtitle })),
                  onSelect: (v: string) => setIndex(Math.max(0, cards.findIndex((c) => c.key === v)))
                });
              }}
              className="ard-picker inline-flex min-h-11 min-w-0 items-center gap-1.5 text-subhead font-semibold"
            >
              <span className="truncate">{card ? (card.walletId ? card.title : tr("Все счета · {0}", wallets.length)) : tr("Счета")}</span>
              <ChevronDown size={14} className="shrink-0 opacity-70" />
            </button>
            {cards.length > 1 && (
              <span className="ard-index num" aria-hidden="true">
                {String(i + 1).padStart(2, "0")} <span>/</span> {String(cards.length).padStart(2, "0")}
              </span>
            )}
          </div>
        </motion.div>
      </div>
      <div className="home-bento ard-console">{children}</div>
    </div>
  );
}
