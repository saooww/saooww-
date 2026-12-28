import { useMemo, useState } from "react";
import { tr } from "../../i18n/i18n";
import { formatDate, WEEKDAYS_SHORT, type DayKey } from "../../lib/dates";
import { goalSaved } from "../../lib/finance";
import { formatMoney, formatPercent } from "../../lib/money";
import { nextWeeklyPayment, weeklyReview, weekWindow, type WeeklyReview } from "../../lib/weekly36";
import { Screen } from "../../nav/Screen";
import { useAppData, useBalances, useEnvelopes, useLedger, useSettings, useToday } from "../../store/hooks";
import { showcase } from "../../store/showcase";
import { nav, useUI } from "../../store/ui";
import { CalendarClock, CalendarRange, ChevronDown, ChevronLeft, ChevronRight, EyeOff, ReceiptText, Target } from "../../ui/glyphs";
import { Money } from "../../ui/Money";
import { Segmented } from "../../ui/primitives";
import { closestGoal } from "../more/personalActions";
import "./weekly.css";

type Kind = "expense" | "income";
const preference = "ardessa-weekly-hints-v1";

function dates(start:DayKey, end:DayKey) {
  return start === end ? formatDate(start) : formatDate(start) + " – " + formatDate(end);
}

function showRecords(kind:Kind, from:DayKey, to:DayKey, categoryId?:string) {
  const ui = useUI.getState();
  ui.setTxFilter({ kind, categoryId, period:"custom", from, to }, true);
  ui.popToRoot("transactions");
  ui.setTab("transactions");
}

export function WeeklyScreen() {
  const hidden = useSettings().hideAmounts;
  return <Screen title={tr("Обзор недели")}>
    <div className="wk36">
      {hidden ? <section className="wk36-hero">
        <EyeOff size={23}/><h2>{tr("Суммы скрыты")}</h2>
        <p>{tr("Включите показ сумм на главном экране, чтобы увидеть сравнение и подсказки.")}</p>
      </section> : <Review/>}
    </div>
  </Screen>;
}

function Review() {
  const data = useAppData();
  const today = useToday();
  const { entries } = useLedger();
  const currency = data.settings.baseCurrency;
  const [offset, setOffset] = useState(0);
  const review = useMemo(() => weeklyReview(data, entries, today, offset), [data, entries, today, offset]);
  const weeks = useMemo(() => {
    const choices = Array.from({length:13}, (_,i) => -i);
    if (offset < -12) choices.push(offset);
    return choices.map(value => {
      const {from, end} = weekWindow(today, value);
      return { value, label: dates(from, end) };
    });
  }, [today, offset]);
  if (!review) return null;
  const {current, previous} = review;
  const now = current.totals;
  const missing = [...new Set([...current.missing, ...previous.missing])];
  const title = offset === 0 ? tr("Эта неделя") : offset === -1 ? tr("Прошлая неделя") : dates(current.start,current.end);
  return <>
    <div className="wk36-pager">
      <button type="button" aria-label={tr("Предыдущая неделя")} onClick={()=>setOffset(offset-1)}><ChevronLeft size={19}/></button>
      <label><CalendarRange size={19}/><span>{title}</span><ChevronDown size={16}/>
        <select aria-label={tr("Выбрать неделю")} value={offset} onChange={e=>setOffset(Number(e.target.value))}>
          {weeks.map(w=><option key={w.value} value={w.value}>{w.value===0 && tr("Эта неделя")+" · "}{w.label}</option>)}
        </select>
      </label>
      <button type="button" aria-label={tr("Следующая неделя")} disabled={!offset} onClick={()=>setOffset(offset+1)}><ChevronRight size={19}/></button>
    </div>
    <section className="wk36-hero" aria-live="polite">
      <div className="wk36-date">{dates(current.start,current.end)}</div>
      {!now ? <h2>{tr("Нужен курс валюты")}</h2> : !now.count ? <>
        <h2>{tr("Нет доходов и расходов")}</h2>
        <p>{tr("Выберите другую неделю или добавьте операцию.")}</p>
        <button type="button" onClick={()=>data.wallets.some(w=>!w.archived)
          ? nav.sheet("composer",{kind:"expense",day:current.end}) : nav.sheet("wallet")}>
          {data.wallets.some(w=>!w.archived) ? tr("Добавить расход") : tr("Добавить счёт")}</button>
      </> : <>
        <div className="wk36-caption">{tr("Доходы минус расходы")}</div>
        <Money value={now.net} currency={currency} sign="always" variant="hero" className="wk36-net"/>
        <div className="wk36-split">
          <div>{tr("Доходы")}<Money value={now.income} currency={currency}/></div>
          <div>{tr("Расходы")}<Money value={now.expense} currency={currency}/></div>
        </div>
      </>}
    </section>
    {!!missing.length && <section className="wk36-panel">
      <p>{tr("Для сравнения нужен курс {0}.", missing.join(", "))}</p>
      <button type="button" className="wk36-link" onClick={()=>nav.push("currencies")}>{tr("Настроить курсы")} →</button>
    </section>}
    {!!now?.count && <Comparison key={current.start} review={review} currency={currency}/>}
    <Hints review={review} live={offset === 0}/>
    {!!now?.count && <p className="wk36-note">{tr("Учитываем доходы и расходы по всем счетам по текущим курсам. Переводы, долги, цели и корректировки баланса исключены.")}</p>}
  </>;
}

function Comparison({review, currency}:{review:WeeklyReview; currency:string}) {
  const [kind, setKind] = useState<Kind>("expense");
  const [day, select] = useState<number>();
  const {current, previous} = review;
  const now = current.totals!;
  const prior = previous.totals?.count ? previous.totals : undefined;
  const peak = Math.max(1,...now.days.map(d=>d[kind]),...(prior?.days.map(d=>d[kind]) ?? []));
  const options = [{value:"expense" as const,label:tr("Расходы")},{value:"income" as const,label:tr("Доходы")}];
  const sample = (p:WeeklyReview["current"]) => {
    const selected = day === undefined ? undefined : p.totals?.days[day];
    const start = selected?.date ?? p.start;
    const end = selected?.date ?? p.end;
    const amount = selected?.[kind] ?? p.totals![kind];
    return {start, end, amount};
  };
  const a = sample(current);
  const b = prior && sample(previous);
  const diff = b && a.amount - b.amount;
  const up = diff !== undefined && diff > 0;
  return <section className="wk36-panel" data-kind={kind}>
    <div className="wk36-row">
      <h2>{tr("Те же дни неделей ранее")}</h2>
      <Segmented<Kind> value={kind} options={options} onChange={setKind} size="sm"/>
    </div>
    <div className="wk36-chart">
      {WEEKDAYS_SHORT.map((wd,i)=>{
        const d = now.days[i];
        const before = prior?.days[i];
        const amount = d?.[kind] ?? 0;
        const old = before?.[kind] ?? 0;
        const label = d ? formatDate(d.date) + " · " + formatMoney(amount,{currency}) +
          (before ? " / " + formatDate(before.date) + " · " + formatMoney(old,{currency}) : "") : wd;
        return <button type="button" key={i} aria-label={label} disabled={!d} aria-pressed={day===i}
          onClick={()=>select(day===i ? undefined : i)}>
          <span aria-hidden>
            <i style={{height:amount/peak*100+"%"}}/>
            {prior && <i style={{height:old/peak*100+"%"}}/>}
          </span>{wd}
        </button>;
      })}
    </div>
    <div aria-live="polite">
      {[a,b].map(s=>s && <button className="wk36-series" type="button" key={s.start} disabled={!s.amount}
        onClick={()=>showRecords(kind,s.start,s.end)}>
        <span>{dates(s.start,s.end)}</span><Money value={s.amount} currency={currency}/>
        {!!s.amount && <ChevronRight size={15}/>}
      </button>)}
      {diff !== undefined && b ? <div className="wk36-delta">
        <span>{diff === 0 ? tr("Без изменений") : up ? tr("Больше на") : tr("Меньше на")}</span>
        {diff !== 0 && <strong><Money value={Math.abs(diff)} currency={currency}/>
          {b.amount > 0 && Math.abs(diff/b.amount)>=0.001 && " · " + formatPercent(Math.abs(diff/b.amount),1)}</strong>}
      </div> : previous.totals && <p>{tr("За те же дни прошлой недели записей нет.")}</p>}
    </div>
    {day !== undefined && <button className="wk36-link" type="button" onClick={()=>select(undefined)}>{tr("Все дни")}</button>}
  </section>;
}

function Hints({review, live}:{review:WeeklyReview; live:boolean}) {
  const [enabled, setEnabled] = useState(()=>{
    try { return showcase || localStorage.getItem(preference)!=="off"; } catch { return true; }
  });
  const toggle = () => {
    setEnabled(!enabled);
    if (showcase) return;
    try { localStorage.setItem(preference,enabled ? "off" : "on"); }
    catch { nav.toast(tr("Выбор сохранится до закрытия приложения"),{tone:"warning"}); }
  };
  return <section className="wk36-panel wk36-hints">
    <div className="wk36-row">
      <h2>{tr("Для вас")}</h2>
      <button type="button" className="wk36-link" aria-expanded={enabled} onClick={toggle}>
        {enabled ? tr("Скрыть подсказки") : tr("Показать подсказки")}
      </button>
    </div>
    {enabled && <Suggestions review={review} live={live}/>}
  </section>;
}

function Suggestions({review, live}:{review:WeeklyReview; live:boolean}) {
  const data = useAppData();
  const today = useToday();
  const balances = useBalances();
  const env = useEnvelopes();
  const {current, category} = review;
  const payment = useMemo(()=>live ? nextWeeklyPayment(data,today) : undefined,[data,live,today]);
  const closest = live && closestGoal(data,balances,env);
  const goal = closest && data.goals.find(g=>g.id === closest.id);
  const money = (value:number) => formatMoney(value,{currency:data.settings.baseCurrency});
  if (!category && !payment && !goal) return <p>{live
    ? tr("Подсказки появятся, когда будут траты по категориям, ближайшие платежи или цели.")
    : tr("За эту неделю нет трат в активных категориях.")}</p>;
  return <>
    {category && <button type="button" data-week-action="category"
      onClick={()=>showRecords("expense",current.start,current.end,category.id)}>
      <ReceiptText size={22}/>
      <span><strong>{category.name}</strong>
        <small>{category.previous !== null && category.amount > category.previous
          ? tr("За те же дни потрачено на {0} больше. Проверьте покупки.",money(category.amount-category.previous))
          : tr("За этот период потрачено {0}. Посмотрите, из чего сложилась сумма.",money(category.amount))}</small>
      </span><ChevronRight size={16}/>
    </button>}
    {payment && <button type="button" data-week-action="payment" onClick={()=>{
      if (payment.source === "debt") nav.push("debt",{id:payment.id});
      else if (payment.source === "plan") nav.sheet("planActions",{id:payment.id,slotId:payment.slotId});
      else nav.sheet("recurring",{editId:payment.id});
    }}>
      <CalendarClock size={22}/>
      <span><strong>{payment.source === "debt" ? tr("Вернуть долг: {0}",payment.title) : payment.title}</strong>
        <small>{tr("Ближайший платёж — {0}. Проверьте сумму {1}.",formatDate(payment.date),
          (payment.estimate ? "≈ " : "") + formatMoney(payment.amount,{currency:payment.currency}))}</small>
      </span><ChevronRight size={16}/>
    </button>}
    {goal && <button type="button" data-week-action="goal" onClick={()=>nav.push("goal",{id:goal.id})}>
      <Target size={22}/>
      <span><strong>{goal.name}</strong>
        <small>{tr("Эта цель ближе всего. Осталось накопить {0}.",formatMoney(goal.target-goalSaved(goal,env,balances),{currency:goal.currency}))}</small>
      </span><ChevronRight size={16}/>
    </button>}
  </>;
}
