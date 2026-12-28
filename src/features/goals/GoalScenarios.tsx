import { useMemo, useState } from "react";
import { tr } from "../../i18n/i18n";
import { capitalForecast } from "../../lib/analytics";
import { addDays, addMonths, formatDate, type DayKey } from "../../lib/dates";
import type { GoalInfo } from "../../lib/finance";
import { amountToInput, parseBalance } from "../../lib/money";
import { missingDailyRates } from "../../lib/safeToSpend";
import { useAppData, useBalances, useLedger, useToday } from "../../store/hooks";
import type { Goal } from "../../store/types";
import { DateField } from "../../ui/DateField";
import { CalendarDays, ChevronDown, Coins, Target } from "../../ui/glyphs";
import { Money } from "../../ui/Money";
import { inputCls } from "../../ui/primitives";
import { compareSavings } from "./scenarios";

interface Props { goal:Goal; info:GoalInfo; monthly:number }

export function GoalScenarios(props:Props) {
  const [open,setOpen] = useState(false);
  return <div className="mt-3 border-t border-line">
    <button type="button" className="flex min-h-11 w-full items-center gap-2 pt-2 text-left text-subhead font-semibold"
      aria-expanded={open} onClick={()=>setOpen(!open)}>
      <Coins size={18} className="shrink-0 text-[var(--saving)]"/>
      <span className="flex-1">{tr("Сравнить три варианта")}</span>
      <ChevronDown size={16} className={open ? "rotate-180" : ""}/>
    </button>
    {open && <Scenarios {...props} key={props.monthly}/>}
  </div>;
}

const labels = {
  date:{icon:CalendarDays, name:tr("Сохранить темп и сумму")},
  amount:{icon:Target, name:tr("Подобрать сумму к сроку")},
  payment:{icon:Coins, name:tr("Подобрать взнос к сроку")}
};

function Scenarios({goal,info,monthly}:Props) {
  const data = useAppData();
  const today = useToday();
  const balances = useBalances();
  const { entries } = useLedger();
  const [deadline,setDeadline] = useState<DayKey>(goal.deadline && goal.deadline > today ? goal.deadline : addMonths(today,12));
  const [input,setInput] = useState(amountToInput(monthly));
  const base = data.settings.baseCurrency;
  const amount = parseBalance(input);
  const forecast = useMemo(()=>capitalForecast(data,balances,entries,today),[data,balances,entries,today]);
  const missing = useMemo(()=>missingDailyRates(data,today),[data,today]);
  const result = compareSavings(goal,info,today,deadline,amount ?? 0,data.settings,forecast,missing);
  if (data.settings.hideAmounts) return null;
  const invalid = amount === null || amount < 0;
  return <div className="mt-2 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-1 text-subhead">
      {tr("Желаемый срок")}
      <DateField className="min-h-11" label={tr("Желаемый срок")} min={addDays(today,1)}
        value={deadline} onChange={d=>{if(d>today && d.length===10)setDeadline(d);}}/>
    </div>
    <label className="flex min-h-11 flex-wrap items-center justify-between gap-2 text-subhead">
      {tr("Взнос в месяц")}
      <span className="tile flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl px-2.5">
        <input aria-label={tr("Взнос в месяц")} inputMode="decimal" autoComplete="off" placeholder="0"
          className={inputCls + " num min-w-[68px] flex-1 text-right"} value={input} aria-invalid={invalid}
          onChange={e=>setInput(e.target.value)}/>
        {goal.currency}
      </span>
    </label>
    {invalid ? <p role="alert" className="text-footnote text-warning">{tr("Введите сумму")}</p> :
    <div className="space-y-2" aria-live="polite">
      <p className="mb-3 text-footnote text-ink-2">
        {result.income ? tr("Минимум до поступления {0}", formatDate(result.income)) : tr("Минимум до конца месяца")}
        {" · "}{tr("если отложить один взнос сегодня")}
      </p>
      {result.rows.map(({kind,target,payment,date,minimum})=>{
        const {icon:Icon,name} = labels[kind];
        return <section key={kind} aria-label={name} className="tile rounded-[16px] p-3 text-footnote [overflow-wrap:anywhere]">
          <h3 className="mb-2 flex items-center gap-2 font-semibold">
            <Icon size={16} className="shrink-0 text-[var(--saving)]"/>{name}
          </h3>
          {!date ? <p className="text-ink-2">{payment===0 ? tr("Укажите взнос выше нуля") : tr("Срок слишком далёк")}</p> :
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-1">
                <Money className="!whitespace-normal text-headline font-semibold" value={target} currency={goal.currency}/>
                <span>{formatDate(date,{year:"always"})}</span>
              </div>
              <div className="my-1 flex flex-wrap justify-between gap-1 text-ink-2">
                <span>{tr("Взнос в месяц")}</span>
                <Money className="!whitespace-normal" value={payment} currency={goal.currency}/>
              </div>
              {minimum !== null && <div className="flex flex-wrap justify-between gap-1 font-semibold">
                <span>{minimum < 0 ? tr("Не хватит") : tr("Минимум")}</span>
                <Money className="!whitespace-normal" value={Math.abs(minimum)} tone={minimum<0 ? "negative" : "positive"} currency={base}/>
              </div>}
            </>}
        </section>;
      })}
      {!!result.missing.length && <p className="text-footnote text-warning">{tr("Для расчёта нужен курс {0}",result.missing.join(", "))}</p>}
      <p className="text-caption text-ink-2">{tr("Взносы раз в месяц, первый через месяц или к более раннему сроку. В минимуме учтены обычные траты и платежи с расходных счетов. Ничего не сохранится.")}</p>
    </div>}
  </div>;
}
