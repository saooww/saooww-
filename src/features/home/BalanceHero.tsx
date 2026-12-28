import { useMemo, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { capitalChange, spendableBalance, spendingBalances } from "../../lib/analytics";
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
import { City, TourButton, usePhone, useAccountCamera } from "./nightfall/City";
import { accountView } from "./nightfall/scene.mjs";
import { tr } from "../../i18n/i18n";

export function BalanceHero({ actions, children }: { actions: (id?: string) => ReactNode; children: ReactNode }) {
  const cards = useCardModels();
  const animations = useData((s) => s.settings.animations);
  const reducedMotion = useReducedMotion();
  const animateCard = animations && !reducedMotion;
  const index = useUI((s) => s.homeCardIndex);
  const setIndex = useUI((s) => s.setHomeCardIndex);
  const hidden = useData((s) => s.settings.hideAmounts);
  const camera = useAccountCamera();
  const i = Math.min(index, Math.max(0, cards.length - 1));
  const card = cards[i];

  const data = useAppData();
  const balances = useBalances();
  const today = useToday();
  const change = useMemo(() => capitalChange(data, balances, today), [data, balances, today]);

  const spendable = useMemo(() => spendableBalance(data, spendingBalances(data, balances, today)), [data, balances, today]);
  const mobile = usePhone();
  const swiped = useRef(false);
  const go = (n: number) => {
    if (cards.length < 2) return;
    const next = (n + cards.length) % cards.length;
    if (next === i) return;
    haptic();
    setIndex(next);
  };
  const open = (c: CardModel) => c.walletId ? nav.push("wallet", { id: c.walletId }) : nav.tab("wallets");
  const start = Math.max(0, Math.min(i - 2, cards.length - 6));
  const digits = card && !hidden ? formatMoney(card.amount, { currency: card.currency }).length : 8;

  return (
    <div role="region" aria-roledescription={tr("карусель")} aria-label={tr("Кошельки")}>
      <div className="nf-head">
        {!mobile && <City />}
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
          onPointerCancel={() => camera?.current?.cancelPan()}
          onPan={(_, { offset }) => {
            if (cards.length < 2 || !animateCard) return;
            const size = 210;
            const amount = Math.abs(offset.x);
            if (!swiped.current && (amount < 7 || amount < Math.abs(offset.y))) return;
            swiped.current = true;
            const side = offset.x < 0 ? 1 : -1;
            const other = (i + side + cards.length) % cards.length;
            camera?.current?.scrub(accountView(other, cards.length), Math.min(1, amount / size));
          }}
          onPanEnd={(event, { offset, velocity }) => {
            if (event.type === "pointercancel" || Math.abs(offset.x) <= Math.abs(offset.y) || Math.abs(offset.x) < 14 ||
                (Math.abs(offset.x) < 66 && Math.abs(velocity.x) < 350)) {
              camera?.current?.cancelPan();
              return;
            }
            swiped.current = true;
            go(i + (offset.x < 0 ? 1 : -1));
          }}
        >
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
              <span className="truncate">{card ? card.title : tr("Счета")}</span>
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
              className="nf-balance block min-h-11 text-left" style={{ fontSize: "clamp(20px, " + Math.min(10.3, 104 / digits) + "cqw, 54px)" }}>
              <motion.span className="block" key={card.key} initial={animateCard ? { opacity: 0.6 } : false} animate={{ opacity: 1 }} transition={{ duration: animateCard ? .26 : 0 }}>
                <Money value={card.amount} currency={card.currency} variant="hero" privacy className="block !whitespace-normal [overflow-wrap:anywhere]" />
              </motion.span>
            </button>
          ) : (
            <button type="button" onClick={() => nav.sheet("wallet")} className="min-h-11 max-w-[64%] text-left text-title-2 font-semibold">{tr("Добавьте первый счёт")}</button>
          )}
          <div aria-live="polite" className="nf-caption mt-2 text-footnote">
            {hidden ? tr("Суммы скрыты") : card?.walletId ? [card.subtitle === card.title ? card.currency : card.subtitle, card.ident].filter(Boolean).join(" · ") : card ? (
              <button type="button" className="-my-2 inline-flex min-h-11 flex-wrap items-center gap-2 text-left" onClick={()=>spendable.missing.length ? nav.push("currencies") : nav.sheet("day",{accountsOpen:true})}>
                {spendable.missing.length ? tr("Для расчёта нужен курс {0}",spendable.missing.join(", ")) : <>{tr("Для трат")} <Money value={spendable.total} currency={card.currency} privacy /><ChevronDown size={14}/></>}
              </button>
            ) : null}
            {!hidden && card?.footnote && !spendable.missing.length && <span>{card.footnote}</span>}
          </div>
          {cards.length > 1 && (
            <div className="nf-dots flex">
              {cards.slice(start, start + 6).map((c, k) => (
                <button key={c.key} type="button" aria-label={c.title} aria-pressed={start + k === i} onClick={() => go(start + k)} className="grid h-11 w-11 place-items-center">
                  <motion.span className="block h-[6px] rounded-full bg-white shadow-sm" initial={false}
                    animate={{ width: start + k === i ? 20 : 6, opacity: start + k === i ? 1 : 0.48 }}
                    transition={animateCard ? spring.snappy : { duration: 0 }} />
                </button>
              ))}
            </div>
          )}
          <TourButton />
        </motion.div>
        {actions(card?.walletId ?? undefined)}
      </div>
      <div className="nf-summary">{children}</div>
      {card && !card.walletId && !hidden && change.delta !== 0 ? (
        <div className="nf-month" aria-label={tr("Капитал за месяц")}>
          <span className={cn("font-semibold", change.delta > 0 ? "text-positive" : "text-negative")}>
            {change.delta > 0 ? "↗ +" : "↘ −"}{formatMoney(Math.abs(change.delta), { currency: card.currency })}
            {change.pct !== null ? " · " + formatPercent(Math.abs(change.pct), Math.abs(change.pct) < 0.1 ? 1 : 0) : ""}
          </span>{" "}<span className="inline-block">{tr("за этот месяц")}</span>
        </div>
      ) : null}
    </div>
  );
}
