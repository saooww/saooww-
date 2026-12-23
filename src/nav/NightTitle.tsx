import { useMemo, type ReactNode } from "react";
import { useData } from "../store/store";
import { useAppData, useBalances, useToday, useTotalBalance } from "../store/hooks";
import { nav } from "../store/ui";
import { capitalChange } from "../lib/analytics";
import { formatMoney } from "../lib/money";
import { formatDate, capitalize, weekdayIndex, WEEKDAYS_LONG } from "../lib/dates";
import { dayPlan } from "../lib/tasks";
import { Wordmark } from "../ui/Brand";
import { IconButton } from "../ui/primitives";
import { Eye, EyeOff, Search, Sparkles } from "../ui/glyphs";
import { Money } from "../ui/Money";
import { tr } from "../i18n/i18n";

export function NightTools({ actions, search }: { actions?: ReactNode; search: boolean }) {
  return <div className="nf-tools flex w-full items-center justify-between">
    <Wordmark wordColor="white" />
    <div className="horizon-tools flex items-center">
      <IconButton icon={Sparkles} label={tr("Спросить Ardessa")} variant="plain" size={44} iconSize={20} onClick={() => nav.push("assistant", {})} />
      {search && <IconButton icon={Search} label={tr("Поиск")} variant="plain" size={44} iconSize={20} onClick={() => nav.sheet("search")} />}
      {actions}
    </div>
  </div>;
}

export function MoneyTitle() {
  const { total, missing } = useTotalBalance();
  const data = useAppData();
  const today = useToday();
  const balances = useBalances();
  const change = useMemo(() => capitalChange(data, balances, today), [balances, today, data]);
  const { hideAmounts, baseCurrency: currency } = data.settings;
  return <div className="nf-banner">
    <button className="inline-flex min-h-11 items-center gap-3 text-callout font-semibold" type="button"
      aria-label={hideAmounts ? tr("Показать баланс") : tr("Скрыть баланс")}
      onClick={() => useData.getState().updateSettings({ hideAmounts: !hideAmounts })}>
      {tr("Все счета")}{hideAmounts ? <EyeOff size={19} /> : <Eye size={19} />}
    </button>
    <Money value={total} currency={currency} privacy variant="hero" className="nf-title block !whitespace-normal" />
    <div className="mt-2 text-footnote">
      {hideAmounts ? tr("Суммы скрыты") : missing.length ? tr("без {0} — нет курса", missing.join(", ")) :
        <><b style={{color: change.delta >= 0 ? "#88f6cb" : "#ffabb0"}}>{change.delta >= 0 ? "↗ +" : "↘ −"}{formatMoney(Math.abs(change.delta), {currency})}</b> {tr("за этот месяц")}</>}
    </div>
  </div>;
}

export function TasksTitle() {
  const today = useToday();
  const tasks = useData(s => s.tasks);
  const plan = useMemo(() => dayPlan(tasks, today), [tasks, today]);
  return <div className="nf-banner">
    <div className="text-footnote">{capitalize(WEEKDAYS_LONG[weekdayIndex(today)])}, {formatDate(today, {long:true, year:"never"})}</div>
    <h1 className="nf-title mt-2 font-display">{tr("Дела")}</h1>
    <div className="mt-2 text-footnote">{plan.total ? tr("{0} из {1}", plan.completed, plan.total) + " · " + tr("Сегодня") : tr("Дел на сегодня пока нет")}</div>
  </div>;
}
