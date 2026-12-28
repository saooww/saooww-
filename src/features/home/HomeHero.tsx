import { useMemo } from "react";
import { useMonthIncomes } from "./Incomes";
import { ArrowDownLeft, CalendarDays, ChevronRight } from "../../ui/glyphs";
import { forecastMovements } from "../../lib/analytics";
import { addDays, formatDate } from "../../lib/dates";
import { useAppData, useToday } from "../../store/hooks";
import { Money } from "../../ui/Money";
import { motion, useReducedMotion } from "framer-motion";
import { useData } from "../../store/store";
import { OpticalGlyph } from "../../ui/OpticalGlyph";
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
  const due = !data.settings.homeHidden?.includes("income") ? month.next : undefined;
  if (!next && !due) return null;
  const upcoming = due && (
    <button type="button" className="ard-receipt" onClick={()=>{haptic();nav.sheet("incomes");}}>
      <span className="flex items-center justify-between gap-1">
        <ArrowDownLeft size={18} className="shrink-0 text-positive"/>
        <span className="min-w-0 flex-1">{tr("Ожидаемый доход")}</span>
        <ChevronRight className="shrink-0 opacity-60" size={14}/>
      </span>
      <span className="mt-1.5 block text-positive">{due.plan.estimate && !data.settings.hideAmounts ? "≈ " : ""}<Money value={due.slot.left} currency={due.currency}/></span>
      <span className="mt-1 block text-ink-2">{due.slot.date < today ? tr("ещё не пришло") : due.slot.date === today ? tr("Сегодня") : formatDate(due.slot.date,{long:true})}</span>
    </button>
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
      {due ? <>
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
            <OpticalGlyph name={kind} size={23} />
          </span>
          <span className="text-footnote font-semibold leading-tight text-white [overflow-wrap:anywhere]">{label}</span>
        </motion.button>
      ))}
    </div>
  );
}

export const QUESTIONS = [tr("На что ушло больше всего?"), tr("Почему траты выросли?"), tr("Сколько можно отложить?"), tr("Что скоро списать?")];
