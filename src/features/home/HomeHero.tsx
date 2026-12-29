import { useMemo } from "react";
import { IncomeMonthNav, useMonthIncomes } from "./Incomes";
import { CalendarDays, ChevronRight } from "../../ui/glyphs";
import { forecastMovements } from "../../lib/analytics";
import { addDays, formatDate, startOfMonth } from "../../lib/dates";
import { useAppData, useToday } from "../../store/hooks";
import { Money } from "../../ui/Money";
import { motion, useReducedMotion } from "framer-motion";
import { useData } from "../../store/store";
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
  const next = useMemo(() => forecastMovements(data, today, addDays(today, 90))
    .cash.events.find(e => e.kind === "expense" && e.amount > 0), [data, today]);
  const month = useMonthIncomes();
  const showIncome = !data.settings.homeHidden?.includes("income");
  const due = month.next;
  const full = month.expected > 0 && !month.overflow && !month.left;
  const date = month.month === startOfMonth(today) ? today : month.month;
  if (!next && !showIncome) return null;
  const upcoming = showIncome && (
    <div className="ard-receipt">
      <button type="button" className="income-lead" onClick={()=>{
        haptic();
        if (month.list.length) nav.sheet("incomes");
        else nav.sheet("plan", { kind:"income", date });
      }}>
        <span className="flex items-center justify-between gap-1">
          <span>{tr("Ожидаемый доход")}</span>
          <ChevronRight className="shrink-0 opacity-60" size={14}/>
        </span>
        {due ? <>
          <span className="income-lead-value">{due.plan.estimate && !data.settings.hideAmounts ? "≈ " : ""}<Money value={due.slot.left} currency={due.currency}/></span>
          <span className="block text-ink-2">{due.slot.date < today ? tr("ещё не пришло") : due.slot.date === today ? tr("Сегодня") : formatDate(due.slot.date,{long:true})}</span>
        </> : full ? <>
          <span className="income-lead-value"><Money value={month.received} currency={data.settings.baseCurrency}/></span>
          <span className="block text-ink-2">{tr("Получено")}</span>
        </> : <span className="block mt-1 text-positive">{month.list.length ? tr("Все доходы") : <><span aria-hidden>+ </span>{tr("Запланировать")}</>}</span>}
      </button>
      <IncomeMonthNav compact />
    </div>
  );
  if (!next) return <div className="ard-dates">{upcoming}</div>;
  const open = () => {
    haptic();
    if (next.source === "debt") nav.push("debts");
    else if (next.source === "recurring") nav.push("subscriptions");
    else nav.push("plans", { calendarFirst: true });
  };
  return (
    <div className="ard-dates">
    <button type="button" className="ard-upcoming" onClick={open}>
      {showIncome ? <>
        <span className="flex items-center justify-between gap-1">
          <CalendarDays size={17} className="shrink-0 text-[#fb5153]"/>
          <span className="min-w-0 flex-1">{tr("Ближайший платёж")}</span>
          <ChevronRight className="shrink-0 opacity-60" size={14}/>
        </span>
        <Money value={next.amount} currency={data.settings.baseCurrency} className="mt-1.5 block"/>
        <span className="mt-1 block text-ink-2">{next.date === today ? tr("Сегодня") : formatDate(next.date, { long:true })}</span>
      </> : <>
      <CalendarDays size={25} className="shrink-0" strokeWidth={1.8} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{tr("Ближайший платёж")}</span>
        <span className="mt-1 block text-ink-2">{next.date === today ? tr("Сегодня") : formatDate(next.date, { long:true })}</span>
      </span>
      <Money value={next.amount} currency={data.settings.baseCurrency} className="font-semibold" />
      <ChevronRight className="shrink-0" size={17} />
      </>}
    </button>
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
