import { useMemo, useState } from "react";
import { locale, tr } from "../../i18n/i18n";
import { formatDate, parseDay } from "../../lib/dates";
import { formatMoney } from "../../lib/money";
import { nearestPayday, paydayChoices, paydayProjection, samePaySeries, type PaydayProjection } from "../../lib/payday36";
import { spendingWallets } from "../../lib/analytics";
import { Screen } from "../../nav/Screen";
import { useAppData, useBalances, useLedger, useSettings, useToday } from "../../store/hooks";
import { nav } from "../../store/ui";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, EyeOff, Plus } from "../../ui/glyphs";
import { Money } from "../../ui/Money";
import "./payday.css";

export function PaydayScreen() {
  const hidden = useSettings().hideAmounts;
  return <Screen title={tr("До зарплаты")}>
    <div className="pd36">
      {hidden ? <section className="pd36-box"><EyeOff size={23}/><h2>{tr("Суммы скрыты")}</h2>
        <p>{tr("Включите показ сумм на главном экране, чтобы увидеть расчёт и график выплат.")}</p>
      </section> : <PaydayBudget/>}
    </div>
  </Screen>;
}

function PaydayBudget() {
  const data = useAppData();
  const today = useToday();
  const balances = useBalances();
  const { entries } = useLedger();
  const currency = data.settings.baseCurrency;
  const [picked, setPicked] = useState("");
  const [delay, setDelay] = useState(0);
  const [parts, setParts] = useState(true);
  const choices = useMemo(() => paydayChoices(data), [data]);
  const selected = choices.find(p => p.key === picked);
  const target = selected ?? nearestPayday(choices, today);
  const daysLate = picked && !selected ? 0 : delay;
  const [base, result] = useMemo(() => {
    if (!target) return [];
    const run = (days: number) => paydayProjection(data, balances, entries, today, target, choices, days, parts);
    const original = run(0);
    return [original, daysLate ? run(daysLate) : original];
  }, [data, balances, entries, today, target, choices, daysLate, parts]);
  const addIncome = () => nav.sheet("plan", {kind: "income", date: today});
  if (!spendingWallets(data).length) return <section className="pd36-box"><h2>{tr("Нужен счёт для трат")}</h2>
    <p>{tr("Накопления и инвестиции не участвуют в этом бюджете.")}</p>
    <button type="button" className="pd36-main" onClick={() => nav.sheet("wallet")}>{tr("Добавить счёт")}</button></section>;
  if (!target || !result) return <section className="pd36-hero">
    <CalendarDays size={26}/><h2>{tr("Когда следующая выплата?")}</h2>
    <p>{tr("Укажите сумму и дату. Если получаете аванс, разбейте зарплату на части.")}</p>
    <button className="pd36-main" type="button" onClick={addIncome}>{tr("Добавить доход")}</button>
  </section>;
  const linked = choices.filter(p => p.date >= today && samePaySeries(target, p));
  const choose = (key: string) => { setPicked(key); setDelay(0); setParts(true); };
  const edit = () => nav.sheet(target.source === "plan" ? "plan" : "recurring", {editId: target.id});
  const ready = result.status === "ready" ? result : null;
  const amount = (value: number) => <Money value={value} currency={currency}/>;
  const delayOptions = [tr("В срок"), tr("+3 дня"), tr("+7 дней"), tr("+14 дней")];
  const limit = ready?.rows[0].limit ?? 0;
  const before = base?.status === "ready" ? base.rows[0].limit : null;
  return <>
    {ready && <section className="pd36-hero" aria-live="polite">
      <div className="pd36-kicker"><CalendarDays size={16}/>{tr("До {0}", formatDate(ready.until))}</div>
      <div className="pd36-caption">{tr("Можно потратить сегодня")}</div>
      <Money className="pd36-figure" value={limit} currency={currency} variant="hero"/>
      <div className="pd36-tally">
        <span>{tr("Уже потрачено")}<strong>{amount(ready.spent)}</strong></span>
        <span>{tr("На платежи")}<strong>{amount(ready.reserved)}</strong></span>
      </div>
    </section>}
    {ready?.shortfall && <section className="pd36-box pd36-warning" role="status">
      <h2>{tr("Денег не хватит {0}", formatDate(ready.shortfall))}</h2>
      <p>{tr("Даже без новых трат нужно пополнить счёт минимум на {0}.", formatMoney(-ready.minimum.balance, {currency}))}</p>
      <button type="button" onClick={() => nav.push("plans")}>{tr("Проверить платежи")}</button>
    </section>}
    <section className="pd36-box">
      <div className="pd36-row"><h2>{tr("До какой выплаты")}</h2>
        <button type="button" className="pd36-plus" aria-label={tr("Добавить доход")} onClick={addIncome}><Plus size={19}/></button>
      </div>
      <label className="pd36-pick">
        <span><b>{target.title}</b><small>{formatDate(target.date)} · {target.estimate && "≈ "}<Money value={target.left} currency={target.currency}/></small></span>
        <ChevronDown size={18}/>
        <select value={target.key} aria-label={tr("До какой выплаты")} onChange={e => choose(e.target.value)}>
          {choices.map(p => <option key={p.key} value={p.key}>{formatDate(p.date)} · {p.title} · {formatMoney(p.left,{currency:p.currency})}</option>)}
        </select>
      </label>
      {linked.length > 1 && <div className="pd36-series">
        {linked.map(p => <button key={p.key} type="button" aria-pressed={p.key === target.key}
          onClick={() => choose(p.key)}>{formatDate(p.date)}<small><Money value={p.left} currency={p.currency}/></small></button>)}
      </div>}
      <div className="pd36-actions">
        <button type="button" onClick={edit}>{tr("Изменить дату")}</button>
        {target.source === "plan" && <button type="button" onClick={() => nav.sheet("receive", {planId: target.id, slotId: target.slotId})}>{tr("Получено")}</button>}
      </div>
      {target.date < today && <p className="pd36-late">{tr("Срок прошёл. Подтвердите поступление или измените дату.")}</p>}
      <h3>{tr("Если зарплату задержат")}</h3>
      <div className="pd36-options">
        {[0,3,7,14].map((days,i) => <button key={days} type="button" aria-pressed={daysLate===days} onClick={() => {
          setPicked(target.key); setDelay(days);
        }}>{delayOptions[i]}</button>)}
      </div>
      {daysLate > 0 && <>
        {ready && before !== null && <div className="pd36-compare">
          {[[tr("В срок"), before], [formatDate(ready.until), limit]].map(([label, value], i) =>
            <div className="pd36-row" key={i}><span>{label}</span>
              <svg aria-hidden="true" viewBox="0 0 100 6" preserveAspectRatio="none"><rect width="100" height="6" rx="3" fill="var(--line-strong)"/>
                <rect width={Number(value)*100/Math.max(1,before,limit)} height="6" rx="3" fill={i ? "var(--accent-ink)" : "var(--ink-2)"}/></svg>
              {amount(Number(value))}</div>)}
        </div>}
        <p>{tr("Это проверка сценария. Дата выплаты в плане не изменится.")}</p>
      </>}
    </section>
    {result.status === "rates" && <section className="pd36-box"><h2>{tr("Нужен курс валюты")}</h2>
      <p>{tr("Без курса {0} лимит может быть завышен.", result.currencies.join(", "))}</p>
      <button type="button" className="pd36-main" onClick={() => nav.push("currencies")}>{tr("Настроить курсы")}</button></section>}
    {result.status === "distant" && <section className="pd36-box"><p>{tr("Выберите выплату в ближайшие 365 дней.")}</p></section>}
    {ready && <>
      {(ready.periods.length > 1 || !parts) && <section className="pd36-box">
        <h2>{tr("Зарплата по частям")}</h2>
        <label className="pd36-row pd36-toggle"><span>{tr("Учитывать аванс с даты выплаты")}</span>
          <input type="checkbox" checked={parts} onChange={e => setParts(e.target.checked)}/></label>
        {ready.periods.map(p => <div key={p.from} className="pd36-period">
          {p.income > 0 && <small>{tr("После поступления {0}", formatMoney(p.income,{currency}))}</small>}
          <div className="pd36-row"><span>{formatDate(p.from)}{p.through !== p.from && " – " + formatDate(p.through)}</span>
            <b>{amount(p.allowance)} {tr("в день")}</b></div></div>)}
        <p>{tr("Это темп по остаткам на счетах. Общий бюджет может дополнительно ограничить траты.")}</p>
      </section>}
      <Calendar key={target.key + ready.until + today} forecast={ready} currency={currency}/>
      <section className="pd36-box">
        <h2>{tr("Расчёт лимита")}</h2>
        <div className="pd36-row"><span>{tr("Сейчас на счетах для трат")}</span>{amount(ready.opening)}</div>
        <div className="pd36-row"><span>{tr("Все платежи до выплаты")}</span>{amount(ready.reserved)}</div>
        <div className="pd36-row"><span>{tr("Минимум на счетах · {0}", formatDate(ready.minimum.day))}</span>{amount(ready.minimum.balance)}</div>
        {ready.budgetBinds && <p>{tr("Сегодня лимит снижен из-за общего бюджета на месяц.")}</p>}
        <p>{tr("Остаток рассчитан при тратах по лимиту. Зарплата в него не входит. Платежи в день выплаты откладываем заранее.")}</p>
        <p>{tr("Учтены только счета для повседневных трат. Минимум пересчитывается после каждой операции и в начале дня.")}</p>
        <details><summary>{tr("Платежи")} · {ready.payments.length}</summary>
          {ready.payments.map((p,i) => <div className="pd36-row" key={i}><span>{p.title}<small>{formatDate(p.date)}</small></span>{amount(p.amount)}</div>)}
          {!ready.payments.length && <p>{tr("До выплаты платежей нет.")}</p>}
        </details>
        <button type="button" className="pd36-main" onClick={() => nav.sheet("plan", {date: today, kind:"expense"})}>{tr("Добавить платёж")}</button>
      </section>
    </>}
  </>;
}

function Calendar({ forecast, currency }: { forecast: PaydayProjection; currency: string }) {
  const [index, setIndex] = useState(0);
  const { rows } = forecast;
  const start = Math.floor(index / 7) * 7;
  const week = rows.slice(start, start + 7);
  const day = rows[index];
  const peak = Math.max(1, ...week.map(r => Math.abs(r.balance)));
  const weekday = new Intl.DateTimeFormat(locale(), { weekday: "short" });
  return <section className="pd36-box">
    <div className="pd36-row"><h2>{tr("Календарь трат")}</h2>
      <div className="pd36-pager">
        <button type="button" aria-label={tr("Предыдущая неделя")} disabled={!start} onClick={() => setIndex(start-7)}><ChevronLeft size={17}/></button>
        <button type="button" aria-label={tr("Следующая неделя")} disabled={start+7>=rows.length} onClick={() => setIndex(start+7)}><ChevronRight size={17}/></button>
      </div>
    </div>
    <div className="pd36-week">
      {week.map((r,i) => <button key={r.date} type="button" aria-label={formatDate(r.date)}
        aria-pressed={i+start===index} onClick={() => setIndex(start+i)}>
        <small>{weekday.format(parseDay(r.date))}</small><b>{Number(r.date.slice(-2))}</b>
        <svg viewBox="0 0 22 44" aria-hidden="true">
          <path d="M11 4V31" stroke="var(--line-strong)" strokeWidth="7" strokeLinecap="round"/>
          <path d={'M11 31 V'+(31-27*Math.abs(r.balance)/peak)} stroke={r.balance<0?"var(--negative)":"var(--positive)"} strokeWidth="7" strokeLinecap="round"/>
          {r.payments.length>0 && <circle cx="11" cy="41" r="2.3" fill="var(--accent-ink)"/>}
        </svg>
      </button>)}
    </div>
    <p>{tr("Столбцы показывают остаток, точки — платежи.")}</p>
    <div className="pd36-day" aria-live="polite">
      <h3>{formatDate(day.date)}{day.date===forecast.until && " · " + tr("День выплаты")}</h3>
      {day.payments.map((p,i) => <div key={i} className="pd36-row"><span>{p.title}</span><Money value={-p.amount} currency={currency}/></div>)}
      {day.income > 0 && <div className="pd36-row"><span>{tr("Аванс по плану")}</span><Money sign="always" tone="positive" value={day.income} currency={currency}/></div>}
      {(day.date !== forecast.until || !index) && <div className="pd36-row"><span>{tr("Можно потратить")}</span><Money value={day.limit} currency={currency}/></div>}
      <div className="pd36-row"><span>{day.date===forecast.until ? tr("До поступления") : tr("Остаток к вечеру")}</span><Money value={day.balance} currency={currency}/></div>
    </div>
  </section>;
}
