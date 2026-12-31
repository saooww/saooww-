import { useMemo, useRef, useState } from "react";
import { IncomeMonthNav, useMonthIncomes } from "./Incomes";
import { ChevronLeft, ChevronRight } from "../../ui/glyphs";
import { forecastMovements } from "../../lib/analytics";
import { addDays, capitalize, formatDate, formatRelative, startOfMonth } from "../../lib/dates";
import { useAppData, useToday } from "../../store/hooks";
import { Money } from "../../ui/Money";
import { usePrivateText } from "../../ui/privateText";
import { motion, useReducedMotion } from "framer-motion";
import { useData } from "../../store/store";
import { DateMark, Facet } from "../../ui/Facet";
import { MoneyMark } from "../../ui/MoneyMark";
import { haptic } from "../../lib/haptics";
import { nav } from "../../store/ui";
import { BalanceHero } from "./BalanceHero";
import { ForecastStrip } from "./Forecast";
import { DayStrip } from "./DayBudget";
import { tr } from "../../i18n/i18n";

/**
 * Balance and frequently used actions, followed by the daily allowance and forecast.
 */
export function HomeHero() {
  return (
    <BalanceHero actions={(walletId) => <QuickActions walletId={walletId} />}>
      <DayStrip />
      <NextPayment />
      <ForecastStrip />
    </BalanceHero>
  );
}

/** Same open payments and base currency as the cash forecast. */
function NextPayment() {
  const data = useAppData();
  const today = useToday();
  const payments = useMemo(() => forecastMovements(data, today, addDays(today, 90))
    .cash.events.filter(e => e.kind === "expense" && e.amount > 0), [data, today]);
  const [picked, setPicked] = useState<{day:string; index:number}>();
  const index = picked?.day === today && picked.index < payments.length ? picked.index : 0;
  const next = payments[index];
  const touch = useRef<{x:number;y:number}>();
  const cycle = (by:number) => {
    if (payments.length < 2) return;
    haptic();
    setPicked({ day:today, index:(index+by+payments.length)%payments.length });
  };
  const month = useMonthIncomes();
  const display = usePrivateText();
  const showIncome = !data.settings.homeHidden?.includes("income");
  const date = month.month === startOfMonth(today) ? today : month.month;
  const showPosted = month.received > 0;
  const showLeft = !showPosted && month.advance > 0;
  const value = showPosted ? month.received : showLeft ? month.left : month.expected;
  const showAmount = (value > 0 || showLeft) && !month.overflow && !month.missing.length;
  if (!next && !showIncome) return null;
  const receiptStatus = showPosted ? tr("Получено") : showLeft ? tr("Осталось получить") : tr("План на месяц");
  const upcoming = showIncome && (
    <div className="ard-receipt book-income">
      <button type="button" className="income-lead book-link" onClick={()=>{
        haptic();
        if (month.list.length) nav.sheet("incomes");
        else nav.sheet("plan", { kind:"income", date });
      }}>
        <span className="book-symbol" aria-hidden="true"><Facet name="money" size={44} tone="mint"/></span>
        <span className="book-title">{tr("Ожидаемый доход")}</span>
        <span className="book-total">
          {showAmount ? <>
            <span className="income-lead-value">{!showPosted && month.estimate && !data.settings.hideAmounts ? "≈ " : ""}
              <Money value={value} currency={data.settings.baseCurrency}/></span>
            <span className="sr-only">{receiptStatus}</span>
          </> : <span className="text-positive">{month.list.length ? tr("Все доходы") : <><span aria-hidden>+ </span>{tr("Запланировать")}</>}</span>}
        </span>
        <ChevronRight className="book-next" size={16}/>
      </button>
      <div className="book-period">
        <IncomeMonthNav compact />
        {showAmount && <span className="book-note" aria-hidden="true">{receiptStatus}</span>}
      </div>
    </div>
  );
  if (!next) return <div className="ard-dates money-book">{upcoming}</div>;
  const open = () => {
    haptic();
    if (next.source === "debt") nav.push("debts");
    else if (next.source === "recurring") nav.push("subscriptions");
    else nav.push("plans", { calendarFirst: true, day:next.date });
  };
  return (
    <div className="ard-dates money-book">
      <div className="red-schedule" role="group" aria-label={tr("Ближайшие платежи")}
        onTouchStart={e => { const p=e.touches[0]; touch.current=e.touches.length===1 ? {x:p.clientX,y:p.clientY} : undefined; }}
        onTouchCancel={()=>{ touch.current=undefined; }}
        onTouchEnd={e => {
          const start=touch.current; touch.current=undefined;
          if (!start || e.touches.length || !e.changedTouches.length) return;
          const dx=e.changedTouches[0].clientX-start.x, dy=e.changedTouches[0].clientY-start.y;
          if (Math.abs(dx)>44 && Math.abs(dx)>2*Math.abs(dy)) cycle(dx<0 ? 1 : -1);
        }}>
        <button type="button" className="ard-upcoming book-link" onClick={open} aria-live="polite">
          <span className="book-symbol" key={next.date}><DateMark date={next.date} size={44}/></span>
          <span className="book-title">{index===0 ? tr("Ближайший платёж") : tr("Ближайшие платежи")}
            <span className="sr-only"> · {formatDate(next.date,{long:true})} {data.settings.hideAmounts ? "" : display(next.title)}</span>
          </span>
          <span className="book-total"><Money value={next.amount} currency={data.settings.baseCurrency}/></span>
          <ChevronRight className="book-next" size={16}/>
        </button>
        <div className="book-period">
          <div className="payment-nav" data-single={payments.length===1}>
            {payments.length>1 && <button type="button" aria-label={tr("Предыдущий платёж")} onClick={()=>cycle(-1)}><ChevronLeft size={17}/></button>}
            <button type="button" className="payment-merchant" onClick={open}>
              <span>{data.settings.hideAmounts || !next.title ? formatDate(next.date) : display(next.title)}</span>
            </button>
            {payments.length>1 && <button type="button" aria-label={tr("Следующий платёж")} onClick={()=>cycle(1)}><ChevronRight size={17}/></button>}
          </div>
          <span className="book-note">{capitalize(formatRelative(next.date))}</span>
        </div>
      </div>
      {upcoming}
    </div>
  );
}

const ACTIONS = [
  { kind: "expense", label: tr("Расход") },
  { kind: "income", label: tr("Доход") },
  { kind: "transfer", label: tr("Перевод") }
] as const;

function QuickActions({ walletId }: { walletId?: string }) {
  const animations = useData((s) => s.settings.animations);
  const reduced = useReducedMotion();
  const animate = animations && !reduced;
  return (
    <div className="nf-actions grid grid-cols-3">
      {ACTIONS.map(({ kind, label }) => (
        <motion.button
          key={kind}
          type="button"
          data-action-tone={kind}
          onClick={() => {
            haptic();
            nav.sheet("composer", { kind, walletId });
          }}
          whileTap={animate ? { scale: 0.96 } : undefined}
          className="horizon-action flex min-w-0 justify-center items-center gap-1.5 px-1 py-2 text-center"
        >
          <span className="nf-arrow grid place-items-center rounded-full">
            <MoneyMark kind={kind} />
          </span>
          <span className="text-footnote font-semibold leading-tight text-white [overflow-wrap:anywhere]">{label}</span>
        </motion.button>
      ))}
    </div>
  );
}

export const QUESTIONS = [tr("На что ушло больше всего?"), tr("Почему траты выросли?"), tr("Сколько можно отложить?"), tr("Что скоро списать?")];
