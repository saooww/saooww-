import "./forecastHub.css";
import { useMemo, useState } from "react";
import { LineChart } from "../../charts/LineChart";
import { tr } from "../../i18n/i18n";
import { addMonths, eachDay, endOfMonth, formatDate, monthTitle, startOfMonth, weekdayIndex, WEEKDAYS_SHORT, type DayKey } from "../../lib/dates";
import type { LedgerEntry } from "../../lib/finance";
import { formatMoney, formatNumber } from "../../lib/money";
import { outlook, type Horizon, type Outlook, type Scenario } from "../../lib/outlook35";
import { useData } from "../../store/store";
import type { AppData, ID } from "../../store/types";
import { nav } from "../../store/ui";
import { DateMark, Facet } from "../../ui/Facet";
import { ChevronLeft, ChevronRight, TriangleAlert } from "../../ui/glyphs";
import { Money } from "../../ui/Money";

type Page = "health" | "calendar" | "debts";
type Details = { o:Outlook; currency:string };

export function ForecastHub({ data, balances, ledger, today }: {
  data:AppData; balances:Record<ID,number>; ledger:LedgerEntry[]; today:DayKey;
}) {
  const [months, setMonths] = useState<Horizon>(3);
  const [scenario, setScenario] = useState<Scenario>("usual");
  const [page, setPage] = useState<Page>("health");
  const [date, setDate] = useState(today);
  const [scrub, setScrub] = useState<number|null>(null);
  const {baseCurrency:currency, hideAmounts} = data.settings;
  const report = useMemo(()=>hideAmounts ? null : outlook(data,balances,ledger,today,months,scenario),
    [data,balances,ledger,today,months,scenario,hideAmounts]);
  if (!report) return <div className="flow-summary mt-5">
    <p className="flow-caption">{tr("Суммы и графики скрыты")}</p>
    <button type="button" className="flow-box mt-4 w-full text-center" onClick={()=>useData.getState().updateSettings({hideAmounts:false})}>{tr("Показать суммы")}</button>
  </div>;
  const o = report.result;
  const point = o && ((scrub !== null && o.days[scrub]) || o.end);
  const selected = o && date >= today && date <= o.until ? date : today;
  const scenarios = [
    ["usual",tr("Обычный темп")],["save",tr("Траты −10%")],["late",tr("Задержка")]
  ] as const;
  const pages = [["health",tr("Состояние")], ["calendar",tr("Календарь")], ["debts",tr("Долги")]] as const;
  return <section className="a35" aria-label={tr("Прогноз капитала")}>
    <div className="a35-period">
      <span>{tr("Все счета")}</span>
      <div role="group" aria-label={tr("На сколько месяцев")}>
        {([3,6,12] as const).map(n=><button type="button" key={n} aria-pressed={months===n}
          onClick={()=>{setMonths(n); setScrub(null); setDate(today);}}>{tr("{0} мес.",n)}</button>)}
      </div>
    </div>
    {!o || !point ? <button className="a35-card a35-row" type="button" onClick={()=>nav.push("currencies")}>
      {tr("Для расчёта нужен курс {0}",report.missing.join(", "))}<ChevronRight size={18}/></button> :
      !o.hasWallets ? <div className="a35-card">{tr("Добавьте счёт и включите его в общий баланс.")}</div> : <>
      <div className="a35-hero">
        <h2><Facet name="analytics" size={24}/>{tr("Капитал к {0}",formatDate(point.day,{year:"always"}))}</h2>
        <Money value={point.value} currency={currency} variant="hero" className="a35-main"/>
        <div className="a35-delta">
          <Money value={point.value-o.worth.total} sign="always" currency={currency} className={point.value>=o.worth.total ? "a35-profit" : "a35-loss"}/>
          <span>{tr("к текущему капиталу")}</span>
        </div>
        <LineChart key={months+scenario} points={o.days} height={108} padY={12} color="var(--a35-line)"
          strokeWidth={2.2} onScrub={setScrub} ariaLabel={tr("Прогноз капитала")} />
        <div className="a35-axis"><span>{tr("Сегодня")}</span><span>{formatDate(o.until,{year:"always"})}</span></div>
        <div className="a35-summary">
          <div>{tr("На счетах")}<Money value={point.accounts} currency={currency}/></div>
          <div>{tr("Для трат")}{o.cashEnabled ? <Money value={point.cash} currency={currency} className={point.cash<0?"a35-loss":point.cash>0?"a35-profit":""}/> : <strong>—</strong>}</div>
        </div>
      </div>
      <div>
        <div className="a35-modes" role="group" aria-label={tr("Сценарий")}>
          {scenarios.map(([value,label])=><button key={value} type="button" aria-pressed={value===scenario}
            onClick={()=>{setScrub(null);setScenario(value);}}>{label}</button>)}
        </div>
        <p className="a35-copy" aria-live="polite">
          {scenario === "late" ? tr("Поступления и возвраты вам на 14 дней позже. Сроки списаний прежние.") :
            scenario === "save" ? tr("Повседневные траты ниже на 10%. Плановые платежи прежние.") :
              tr("Учтены только внесённые планы, регулярные операции и долги со сроком.")}
          {" "}{o.hasRoutine ? tr("Обычные траты в день — {0}.",formatMoney(o.daily,{currency})) :
            tr("Расходы сверх плана пока не рассчитаны.")}
        </p>
      </div>
      <div className="a35-tabs" role="tablist" aria-label={tr("Раздел прогноза")}>
        {pages.map(([key,label])=><button type="button" key={key} role="tab" aria-selected={page===key} onClick={()=>setPage(key)}>{label}</button>)}
      </div>
      {page==="health" ? <Health o={o} currency={currency} onDay={d=>{setPage("calendar");setDate(d);}} onLoans={()=>setPage("debts")}/> :
        page==="calendar" ? <Calendar o={o} currency={currency} date={selected} pick={setDate}/> :
        <Loans o={o} currency={currency}/>}
    </>}
  </section>;
}

function Row({label,value,currency,signed=false}:{label:string;value:number;currency:string;signed?:boolean}) {
  return <div className="a35-row"><span>{label}</span>
    <Money value={value} currency={currency} sign={signed ? "always" : "auto"} /></div>;
}

function Health({o,currency,onDay,onLoans}:Details & {onDay:(d:string)=>void;onLoans:()=>void}) {
  const overdue = o.debtRows.some(d=>d.overdue);
  const low = o.gap ? o.gap.day : o.lowestCash.day;

  return <>
    <section className="a35-card">
      <h3>{tr("Финансовое здоровье")}</h3>
      {o.cashEnabled ? <button className="a35-item" type="button" onClick={()=>onDay(low)}>
        {o.gap || overdue ? <TriangleAlert size={25} className="text-warning"/> : <Facet name="check" size={28} tone="mint"/>}
        <span><b>{o.gap ? tr("Нехватка денег с {0}",formatDate(low)) : tr("По плану денег хватает")}</b>
          <small>{o.gap ? tr("В день первого дефицита на расходных счетах не хватает {0}.",formatMoney(o.gap.amount,{currency})) :
            tr("Минимум для трат — {0} на {1}.",formatMoney(o.lowestCash.value,{currency}),formatDate(low))}</small></span>
        <ChevronRight size={16}/>
      </button> : <p className="a35-copy">{tr("Нет расходных счетов для проверки платежей.")}</p>}
      <div className="a35-item">
        <Facet name="wallet" size={28} tone="ice"/>
        <span><b>{o.reserveMonths===null ? tr("Запас пока неизвестен") : tr("Запас на {0} мес.",formatNumber(o.reserveMonths*100))}</b>
          <small>{o.avg===null ? tr("Нужны расходы хотя бы за один прошедший месяц.") :
            tr("Накопления {0}. Средние расходы {1} за месяц.",formatMoney(o.reserve,{currency}),formatMoney(o.avg,{currency}))}</small>
          {o.avg!==null && <small>{tr("Из трёх прошлых месяцев учтены месяцы с расходами — {0}.",o.historyMonths)}</small>}
        </span>
      </div>
      <button className="a35-item" type="button" onClick={onLoans}>
        <Facet name="debt" size={28} tone={overdue ? "amber" : "red"}/>
        <span><b>{overdue ? tr("Есть просроченные долги") : o.debtRows.length ? tr("Вы должны") : tr("У вас нет долгов к выплате")}</b>
          {o.debtRows.length>0 && <small>{tr("Остаток {0}. К выплате за период {1}.",formatMoney(o.worth.liabilities,{currency}),formatMoney(o.debtDue,{currency}))}</small>}</span>
        <ChevronRight size={16}/>
      </button>
    </section>
    <details className="a35-card">
      <summary>{tr("Как рассчитан капитал")}</summary>
      <Row label={tr("На счетах сейчас")} value={o.worth.wallets} currency={currency}/>
      <Row label={tr("Цели вне счетов")} value={o.worth.goals} currency={currency} signed/>
      <Row label={tr("Вам должны")} value={o.worth.receivables} currency={currency} signed/>
      <Row label={tr("Вы должны")} value={-o.worth.liabilities} currency={currency} signed/>
      <Row label={tr("Капитал сейчас")} value={o.worth.total} currency={currency}/>
      <hr/>
      <Row label={tr("Поступления")} value={o.income} currency={currency} signed/>
      <Row label={tr("Обязательные платежи")} value={-o.obligations} currency={currency} signed/>
      <Row label={tr("Обычные траты")} value={-o.everyday} currency={currency} signed/>
      {!!o.transferNet && <Row label={tr("Переводы")} value={o.transferNet} currency={currency} signed/>}
      {!!o.outstandingChange && <Row label={tr("Изменение долгов")} value={o.outstandingChange} currency={currency} signed/>}
      <Row label={tr("Капитал к {0}",formatDate(o.until))} value={o.end.value} currency={currency}/>
      <p className="a35-copy">{tr("Погашение долга меняет остаток на счёте и сам долг на одну сумму. Капитал сохраняется.")}</p>
      {o.overdueIncome>0 && <p className="a35-copy">{tr("Просроченные поступления {0} исключены.",formatMoney(o.overdueIncome,{currency}))}</p>}
    </details>
  </>;
}

function Calendar({o,currency,date,pick}:Details & {date:string;pick:(d:string)=>void}) {
  const first = startOfMonth(date);
  const last = endOfMonth(date);
  const byDay = new Map(o.days.map(d=>[d.day,d]));
  const point = byDay.get(date)!;
  const prev = addMonths(first,-1);
  return <>
    <div className="a35-card a35-calendar">
      <div className="a35-bar">
        <button type="button" aria-label={tr("Предыдущий месяц")} disabled={first<=o.today} onClick={()=>pick(prev<o.today?o.today:prev)}><ChevronLeft size={19}/></button>
        <h3>{monthTitle(first,"always")}</h3>
        <button type="button" aria-label={tr("Следующий месяц")} disabled={last>=o.until} onClick={()=>pick(addMonths(first,1))}><ChevronRight size={19}/></button>
      </div>
      <div className="a35-days">
        {WEEKDAYS_SHORT.map((w,i)=><span key={i}>{w}</span>)}
        {eachDay(first,last).map(d=>{
          const p = byDay.get(d);
          const warning = p && o.cashEnabled && p.cash<0;
          return <button key={d} type="button" disabled={!p} aria-pressed={date===d} data-warning={!!warning}
            style={d===first ? {gridColumnStart:weekdayIndex(d)+1} : undefined}
            aria-label={formatDate(d,{year:"always"}) + (p ? " · " + formatMoney(p.value,{currency}) + (warning ? " · "+tr("Дефицит") : "") : "")}
            onClick={()=>pick(d)}>
            {Number(d.slice(8))}{warning ? <i>!</i> : p && (p.events.length>0 || p.transfers!==0) ? <i>•</i> : null}
          </button>;
        })}
      </div>
      <p className="a35-copy">{tr("• Платёж или поступление")}<span className="ml-3 text-negative">{tr("! Дефицит")}</span></p>
      <hr/>
      <h3 className="red-chart-title"><DateMark date={date} size={40}/>{tr("Капитал к {0}",formatDate(date))}</h3>
      <Row label={tr("На конец дня")} value={point.value} currency={currency}/>
      <Row label={tr("На счетах")} value={point.accounts} currency={currency}/>
      {o.cashEnabled && <Row label={tr("Для трат")} value={point.cash} currency={currency}/>}
      {point.events.map((e,i)=><Row key={i} label={e.title} value={e.kind==="expense" ? -e.amount : e.amount} currency={currency} signed/>)}
      {!!point.transfers && <Row label={tr("Переводы")} value={point.transfers} currency={currency} signed/>}
      {!!point.routine && <Row label={tr("Обычные траты")} value={-point.routine} currency={currency} signed/>}
    </div>
  </>;
}

function Loans({o,currency}:Details) {
  return <section className="a35-card">
    <h3>{tr("План погашения")}</h3>
    <Row label={tr("Вы должны")} value={o.worth.liabilities} currency={currency}/>
    <Row label={tr("К выплате до {0}",formatDate(o.until))} value={o.debtDue} currency={currency}/>
    {o.debtRows.length>0 && <p className="a35-copy">{tr("Если откладывать с сегодняшнего дня раз в месяц. В прогнозе весь остаток списывается в срок. Проценты не начисляются.")}</p>}
    {o.debtRows.map(d=><button key={d.id} type="button" className="a35-item" onClick={()=>nav.push("debt",{id:d.id})}>
      {d.date ? <DateMark date={d.date} size={40}/> : <Facet name="debt" size={32}/>}
      <span><b>{d.name} · <Money value={d.remaining} currency={d.currency}/></b>
        <small>{d.date ? (d.overdue ? tr("Просрочено") : tr("Срок возврата"))+" · "+formatDate(d.date) : tr("Укажите срок для расчёта")}</small>
        {!!d.monthly && d.steps && d.steps>1 && <small>{tr("Откладывать по {0} в месяц",formatMoney(d.monthly,{currency:d.currency}))}</small>}
      </span><ChevronRight size={16}/>
    </button>)}
    <button type="button" className="a35-link" onClick={()=>nav.push("debts")}>{tr("Все долги")} <ChevronRight size={16}/></button>
  </section>;
}
