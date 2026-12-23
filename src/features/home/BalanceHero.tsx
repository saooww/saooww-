import { useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { capitalChange } from "../../lib/analytics";
import { formatMoney, formatPercent } from "../../lib/money";
import { useAppData, useBalances, useToday } from "../../store/hooks";
import { ChevronDown, Eye, EyeOff } from "../../ui/glyphs";
import type { ReactNode } from "react";
import { cn } from "../../lib/cn";
import { haptic } from "../../lib/haptics";
import { useData } from "../../store/store";
import { nav, useUI } from "../../store/ui";
import { spring } from "../../ui/motion";
import { Money } from "../../ui/Money";
import { useCardModels, type CardModel } from "./WalletCarousel";
import { City } from "./nightfall/City";
import { tr } from "../../i18n/i18n";

function greeting(hour: number): string {
  if (hour >= 5 && hour < 12) return tr("Доброе утро");
  if (hour >= 12 && hour < 18) return tr("Добрый день");
  if (hour >= 18 && hour < 23) return tr("Добрый вечер");
  return tr("Доброй ночи");
}

export function BalanceHero({ actions, children }: { actions: (id?: string) => ReactNode; children: ReactNode }) {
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

  const [direction, setDirection] = useState(0);
  const swiped = useRef(false);
  const go = (n: number) => {
    if (cards.length < 2) return;
    const next = (n + cards.length) % cards.length;
    if (next === i) return;
    haptic();
    setDirection(Math.sign(n - i));
    setIndex(next);
  };
  const open = (c: CardModel) => c.walletId ? nav.push("wallet", { id: c.walletId }) : nav.tab("wallets");
  const start = Math.max(0, Math.min(i - 2, cards.length - 5));
  const digits = card && !hidden ? formatMoney(card.amount, { currency: card.currency }).length : 8;

  return (
    <div role="region" aria-roledescription={tr("карусель")} aria-label={tr("Кошельки")}>
      <div className="nf-head">
        <City index={i} count={cards.length} direction={direction} />
        <motion.div
          className="nf-swipe touch-pan-y"
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") go(i + 1);
            if (e.key === "ArrowLeft") go(i - 1);
          }}
          onPointerDownCapture={() => { swiped.current = false; }}
          onClickCapture={(e) => {
            if (swiped.current && e.detail) e.stopPropagation();
            swiped.current = false;
          }}
          onPanEnd={(_, { offset, velocity }) => {
            if (Math.abs(offset.x) <= Math.abs(offset.y) || Math.abs(offset.x) < 14) return;
            if (Math.abs(offset.x) < 38 && Math.abs(velocity.x) < 350) return;
            swiped.current = true;
            go(i + (offset.x < 0 ? 1 : -1));
          }}
        >
          <div className="nf-name truncate text-footnote">{greeting(new Date().getHours())}{name && ", " + name}</div>
          <div className="nf-selection flex items-center">
            <button type="button" className="inline-flex min-h-11 min-w-0 items-center gap-2 text-body font-semibold"
              onClick={() => {
                if (!card) return nav.sheet("wallet");
                haptic();
                nav.sheet("picker", {
                  title: tr("Счёт"), value: card.key,
                  options: cards.map(c => ({ value: c.key, label: c.title, sub: c.subtitle })),
                  onSelect: (v: string) => go(Math.max(0, cards.findIndex(c => c.key === v)))
                });
              }}>
              <span className="truncate">{card ? (card.walletId ? card.title : tr("Все счета · {0}", wallets.length)) : tr("Счета")}</span>
              <ChevronDown size={15} className="shrink-0 opacity-80" />
            </button>
            {card && (
              <button type="button" aria-label={hidden ? tr("Показать баланс") : tr("Скрыть баланс")}
                className="ml-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-white/90"
                onClick={() => {
                  haptic();
                  useData.getState().updateSettings({ hideAmounts: !useData.getState().settings.hideAmounts });
                }}>
                {hidden ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            )}
          </div>
          {card ? (
            <button type="button" aria-label={tr("Подробнее")} onClick={() => open(card)}
              className="nf-balance block min-h-11 text-left" style={{ fontSize: "clamp(20px, " + Math.min(11.25, 115 / digits) + "cqw, 54px)" }}>
              <motion.span className="block" key={card.key} initial={animateCard ? { opacity: 0.6 } : false} animate={{ opacity: 1 }} transition={{ duration: animateCard ? .26 : 0 }}>
                <Money value={card.amount} currency={card.currency} variant="hero" privacy className="block !whitespace-normal [overflow-wrap:anywhere]" />
              </motion.span>
            </button>
          ) : (
            <button type="button" onClick={() => nav.sheet("wallet")} className="min-h-11 max-w-[64%] text-left text-title-2 font-semibold">{tr("Добавьте первый счёт")}</button>
          )}
          <div aria-live="polite" className="nf-caption mt-2 text-footnote">
            {hidden ? tr("Суммы скрыты") : card?.walletId ? card.subtitle : card && change.delta !== 0 ? (
              <div aria-label={tr("Капитал за месяц")}>
                <span className={cn("font-semibold", change.delta > 0 ? "text-[#88f6cb]" : "text-[#ffabb0]")}>
                  {change.delta > 0 ? "↗ +" : "↘ −"}{formatMoney(Math.abs(change.delta), { currency: card.currency })}
                  {change.pct !== null ? " · " + formatPercent(Math.abs(change.pct), Math.abs(change.pct) < 0.1 ? 1 : 0) : ""}
                </span>{" "}{tr("за этот месяц")}
              </div>
            ) : null}
            {card?.footnote && <span>{card.footnote}</span>}
          </div>
          {cards.length > 1 && (
            <div className="nf-dots flex">
              {cards.slice(start, start + 5).map((c, k) => (
                <button key={c.key} type="button" aria-label={c.title} aria-pressed={start + k === i} onClick={() => go(start + k)} className="grid h-11 w-11 place-items-center">
                  <motion.span className="block h-[5px] rounded-full bg-white" initial={false}
                    animate={{ width: start + k === i ? 20 : 6, opacity: start + k === i ? 1 : 0.48 }}
                    transition={animateCard ? spring.snappy : { duration: 0 }} />
                </button>
              ))}
            </div>
          )}
        </motion.div>
        {actions(card?.walletId ?? undefined)}
      </div>
      <div className="nf-summary">{children}</div>
    </div>
  );
}
