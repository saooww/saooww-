import { useMemo } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { capitalChange } from "../../lib/analytics";
import { formatMoney, formatPercent } from "../../lib/money";
import { useAppData, useBalances, useToday } from "../../store/hooks";
import { ChevronDown, Eye, EyeOff } from "../../ui/glyphs";
import type { ReactNode } from "react";
import { cn } from "../../lib/cn";
import { haptic } from "../../lib/haptics";
import { useData } from "../../store/store";
import { nav, useUI } from "../../store/ui";
import { ease, spring } from "../../ui/motion";
import { AnimatedMoney } from "../../ui/Money";
import { useCardModels, type CardModel } from "./WalletCarousel";
import { Engraving } from "../../ui/Signature";
import { tr } from "../../i18n/i18n";

function greeting(hour: number): string {
  if (hour >= 5 && hour < 12) return tr("Доброе утро");
  if (hour >= 12 && hour < 18) return tr("Добрый день");
  if (hour >= 18 && hour < 23) return tr("Добрый вечер");
  return tr("Доброй ночи");
}

/** The sky belongs to the aggregate. Individual wallets retain their chosen material. */
export function BalanceHero({ actions, children }: { actions: ReactNode; children: ReactNode }) {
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
  const bg = card?.walletId ? card.material.background : undefined;
  const light = Boolean(card?.walletId && card.material.light);

  return (
    <div role="region" aria-roledescription={tr("карусель")} aria-label={tr("Кошельки")}>
      <div className={cn("horizon-hero", light ? "text-[#16140F]" : "text-white")}>
        <AnimatePresence initial={false} mode="sync">
          <motion.div
            key={card?.key ?? "none"}
            aria-hidden="true"
            className="horizon-sky pointer-events-none absolute inset-0"
            style={{ background: bg }}
            initial={animateCard ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: animateCard ? 0.36 : 0, ease: ease.out }}
          >
            {card?.walletId && <div className="hero-light absolute inset-0 opacity-60"><Engraving /></div>}
            {animateCard && !card?.walletId && (
              <motion.div
                className="horizon-sun"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: [0, 0.92, 0], scale: 1.15 }}
                transition={{ duration: 0.4, ease: ease.out }}
              />
            )}
          </motion.div>
        </AnimatePresence>

        <motion.div
          className="horizon-swipe relative flex flex-1 touch-pan-y flex-col items-center justify-center px-4 text-center"
          drag={cards.length > 1 ? "x" : false}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={animateCard ? 0.2 : 0}
          onDragEnd={(_, info) => {
            if (info.offset.x < -50 || info.velocity.x < -400) go(i + 1);
            else if (info.offset.x > 50 || info.velocity.x > 400) go(i - 1);
          }}
        >
          <div className={cn("horizon-greeting text-footnote font-medium", light ? "text-[#16140F]/80" : "text-white/85")}>{greeting(new Date().getHours())}{name ? `, ${name}` : ""}</div>
          <div className="flex max-w-full items-center justify-center">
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
              className="inline-flex min-h-11 min-w-0 items-center gap-1.5 rounded-[14px] px-2 text-subhead font-semibold"
            >
              <span className="truncate">{card ? (card.walletId ? card.title : tr("Все счета · {0}", wallets.length)) : tr("Счета")}</span>
              <ChevronDown size={14} className="shrink-0 opacity-70" />
            </button>
            {card && (
              <button
                type="button"
                aria-label={hidden ? tr("Показать баланс") : tr("Скрыть баланс")}
                className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-full", light ? "bg-black/10 text-[#16140F]" : "bg-black/15 text-white")}
                onClick={() => {
                  haptic();
                  useData.getState().updateSettings({ hideAmounts: !useData.getState().settings.hideAmounts });
                }}
              >
                {hidden ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            )}
          </div>
          <div className={cn(card?.walletId ? "mb-1 text-caption" : "sr-only", light ? "text-[#16140F]/70" : "text-white/80")}>{!card || !card.walletId ? tr("Сейчас на счетах") : card.subtitle ?? tr("Баланс")}</div>
          {card ? (
            <button type="button" aria-label={tr("Подробнее")} onClick={() => open(card)} className="flex min-h-11 w-full items-center justify-center text-center">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span className="min-w-0" key={card.key} initial={animateCard ? { opacity: 0, y: 8 } : false} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: animateCard ? 0.27 : 0, ease: ease.out }}>
                  <AnimatedMoney value={card.amount} currency={card.currency} variant="hero" privacy className="block !whitespace-normal [overflow-wrap:anywhere] horizon-balance leading-[1.05]" />
                </motion.span>
              </AnimatePresence>
            </button>
          ) : (
            <button type="button" onClick={() => nav.sheet("wallet")} className="mt-1 text-title-2 font-semibold">{tr("Добавьте первый счёт")}</button>
          )}
          {hidden && <div className={cn("mt-1 text-caption", light ? "text-[#16140F]/65" : "text-white/70")}>{tr("Суммы скрыты")}</div>}
          {card && !card.walletId && !hidden && change.delta !== 0 && (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 text-footnote font-semibold" aria-label={tr("Капитал за месяц")}>
              <span className={change.delta > 0 ? "text-[#9bf5cf]" : "text-[#ffd0d0]"}>
                {change.delta > 0 ? "↑" : "↓"} {change.delta > 0 ? "+" : "−"}
                {formatMoney(Math.abs(change.delta), { currency: card.currency })}
                {change.pct !== null ? ` · ${formatPercent(Math.abs(change.pct), Math.abs(change.pct) < 0.1 ? 1 : 0)}` : ""}
              </span>
              <span className="font-normal text-white/70">{tr("за этот месяц")}</span>
            </div>
          )}
        </motion.div>

        {cards.length > 1 && (
          <div className="horizon-dots absolute inset-x-0 flex justify-center gap-[5px]" aria-hidden="true">
            {cards.map((c, k) => (
              <motion.span key={c.key} className={cn("h-[5px] rounded-full", k === i ? (light ? "bg-[#16140F]" : "bg-white") : light ? "bg-[#16140F]/35" : "bg-white/45")} animate={{ width: k === i ? 20 : 5 }} transition={animateCard ? spring.snappy : { duration: 0 }} />
            ))}
          </div>
        )}
      </div>

      {actions}
      <div className="horizon-summary">{children}</div>
    </div>
  );
}
