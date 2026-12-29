import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { locale, tr } from "../../i18n/i18n";
import { formatDate, parseDay } from "../../lib/dates";
import { formatMoney } from "../../lib/money";
import { nearestPayday, paydayChoices, paydayProjection, samePaySeries, type PaydayProjection } from "../../lib/payday36";
import { spendingWallets } from "../../lib/analytics";
import { Screen } from "../../nav/Screen";
import { useAppData, useBalances, useLedger, useSettings, useToday } from "../../store/hooks";
import { nav } from "../../store/ui";
import { CalendarClock, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, EyeOff, Plus } from "../../ui/glyphs";
import { CashRail } from "../../ui/CashRail";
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
      <Money key={ready.until+limit} className="pd36-figure cash-figure" value={limit} currency={currency} variant="hero"/>
      <CashRail values={[ready.spent, limit]} colors={["#f1bc72","#67e1bd"]}/>
      <div className="pd36-tally">
        <span>{tr("Уже потрачено")}<strong>{amount(ready.spent)}</strong></span>
        <span className="pd36-reserve">{tr("На платежи")} <strong>{amount(ready.reserved)}</strong></span>
      </div>
    </section>}
    {ready?.shortfall && <section className="pd36-box pd36-warning" role="status">
      <h2>{tr("Денег не хватит {0}", formatDate(ready.shortfall))}</h2>
      <p>{tr("Даже без новых трат нужно пополнить счёт минимум на {0}.", formatMoney(-ready.minimum.balance, {currency}))}</p>
      <button type="button" onClick={() => nav.push("plans")}>{tr("Проверить платежи")}</button>
    </section>}
    {ready && <Calendar key={target.key + ready.until + today} forecast={ready} currency={currency}/>}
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

const plotWidth = 350;
const plotHeight = 120;

/** Interpolate observed closes without overshooting a peak or crossing zero
 * between two positive days. The hit targets are centred on the same x values. */
function weeklyPlot(week: PaydayProjection["rows"]) {
  const values = week.map(r => r.balance);
  const low = Math.min(0, ...values, ...week.map(r => r.beforeIncome));
  const high = Math.max(0, ...values);
  const y = (value: number) => high === low ? plotHeight / 2 :
    13 + (plotHeight - 26) * (high - value) / (high - low);
  const width = plotWidth / week.length;
  const points = week.map((row, i) => ({
    x: (i + .5) * width, y: y(row.balance), before: y(row.beforeIncome),
    risk: row.beforeIncome < 0 || row.balance < 0, bill: row.payments.length > 0
  }));
  const slopes = points.map((p, i) => {
    const left = p.y - (points[i-1]?.y ?? p.y);
    const right = (points[i+1]?.y ?? p.y) - p.y;
    return left * right > 0 ? 2 * left * right / (left + right) : 0;
  });
  // Fade the two short end caps at the edges of the calendar.
  let line = "M 0 " + points[0].y + " H " + points[0].x;
  for (let i=1; i<points.length; i++) {
    const a=points[i-1], b=points[i];
    line += " C " + [a.x + width/3, a.y + slopes[i-1]/3, b.x - width/3, b.y - slopes[i]/3, b.x, b.y].join(" ");
  }
  line += " H " + plotWidth;
  const zero = y(0);
  return { points, line, zero, area: line + " V " + zero + " H 0 Z", negative: low < 0 };
}

type Scrub = { id: number; prior: number; originX: number; originY: number; horizontal: boolean };

function Calendar({ forecast, currency }: { forecast: PaydayProjection; currency: string }) {
  const [index, setIndex] = useState(0);
  const gesture = useRef<Scrub | null>(null);
  const slider = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const { rows } = forecast;
  const start = Math.floor(index / 7) * 7;
  const week = useMemo(() => rows.slice(start, start + 7), [rows, start]);
  const plot = useMemo(() => weeklyPlot(week), [week]);
  const active = plot.points[index-start];
  const day = rows[index];
  const dayLabel = day.date === forecast.until ? tr("До поступления") : tr("Остаток к вечеру");
  const shortfall = Math.min(day.beforeIncome,day.balance);
  const next = rows.findIndex((r,i) => i >= index && r.payments.length);
  const bill = rows[next]?.payments[0];
  const description = [formatDate(day.date), dayLabel, formatMoney(day.balance,{currency})];
  if (bill) description.push(tr("Ближайшее списание"),formatDate(bill.date),bill.title,formatMoney(bill.amount,{currency}));
  const id = "balance" + useId().replace(/:/g, "");
  const weekday = useMemo(() => new Intl.DateTimeFormat(locale(), { weekday: "short" }), []);
  const x = (n: number) => 100 * n / plotWidth + "%";
  const y = (n: number) => 100 * n / plotHeight + "%";
  const choose = (n: number) => setIndex(Math.max(0, Math.min(n, rows.length-1)));
  function point(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const cell = Math.floor((e.clientX - rect.left) * week.length / rect.width);
    choose(start + Math.max(0, Math.min(week.length - 1, cell)));
  }
  function begin(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0 || gesture.current) return;
    gesture.current = { id:e.pointerId, prior:index, originX:e.clientX, originY:e.clientY, horizontal:false };
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    point(e);
  }
  function finish(e: PointerEvent<HTMLDivElement>, cancel: boolean) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    gesture.current = null;
    setDragging(false);
    if (cancel) choose(g.prior);
    else point(e);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = Math.abs(e.clientX-g.originX), dy = Math.abs(e.clientY-g.originY);
    // Let the page retain native vertical scrolling. Undo a touch preview
    // on vertical intent, lost capture, or a browser interruption.
    if (!g.horizontal && dy > 7 && dy > dx) return finish(e,true);
    if (dx > 5) g.horizontal = true;
    if (g.horizontal) point(e);
  }
  function key(e: KeyboardEvent<HTMLDivElement>) {
    const keys: Record<string,number> = {
      ArrowLeft:index-1, ArrowDown:index-1, ArrowRight:index+1, ArrowUp:index+1,
      PageDown:index-7, PageUp:index+7, Home:0, End:rows.length-1
    };
    if (e.key === "Escape" && gesture.current) {
      const g = gesture.current;
      gesture.current = null;
      setDragging(false);
      choose(g.prior);
      if (e.currentTarget.hasPointerCapture(g.id)) e.currentTarget.releasePointerCapture(g.id);
    } else if (Object.prototype.hasOwnProperty.call(keys,e.key)) {
      e.preventDefault();
      // Keep focus when the current day button leaves the visible week.
      slider.current?.focus({preventScroll:true});
      choose(keys[e.key]);
    }
  }
  return <section className="pd36-box pd36-calendar">
    <div className="pd36-row"><h2>{tr("Календарь трат")}</h2>
      <div className="pd36-pager">
        <button type="button" aria-label={tr("Предыдущая неделя")} disabled={!start} onClick={() => choose(start-7)}><ChevronLeft size={17}/></button>
        <button type="button" aria-label={tr("Следующая неделя")} disabled={start+7>=rows.length} onClick={() => choose(start+7)}><ChevronRight size={17}/></button>
      </div>
    </div>
    <div className="pd36-day">
      <div className="pd36-summary" aria-live="polite" aria-atomic="true">
        <div><small>{dayLabel} · {formatDate(day.date)}</small>
          <Money className="pd36-balance" value={day.balance} currency={currency} variant="hero" tone={day.balance < 0 ? "negative" : "inherit"}/>
        </div>
        {day.date !== forecast.until || !index
          ? <div className="pd36-available"><small>{tr("Можно потратить")}</small><Money value={day.limit} currency={currency}/></div>
          : <div className="pd36-arrival"><CalendarDays size={15}/>{tr("День выплаты")}</div>}
      </div>
      <div className="pd36-track" data-dragging={dragging}
        onPointerDown={begin} onPointerMove={move} onPointerUp={e => finish(e,false)}
        onPointerCancel={e => finish(e,true)} onLostPointerCapture={e => {
          if (e.target === e.currentTarget) finish(e,true);
        }} onContextMenu={e => e.preventDefault()} onKeyDown={key}>
        <div ref={slider} className="pd36-plot" role="slider" tabIndex={0} aria-label={tr("Календарь трат")}
          aria-valuemin={1} aria-valuemax={rows.length} aria-valuenow={index+1}
          aria-valuetext={description.join(" · ")}>
          <svg key={start} viewBox={'0 0 '+plotWidth+' '+plotHeight} preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id={id+"stroke"} x1="0" x2="1" y1="0" y2="0">
                <stop stopColor="var(--pd-a)" stopOpacity="0"/>
                <stop offset=".07" stopColor="var(--pd-a)"/>
                <stop offset=".57" stopColor="var(--pd-b)"/>
                <stop offset=".93" stopColor="var(--pd-c)"/>
                <stop offset="1" stopColor="var(--pd-c)" stopOpacity="0"/>
              </linearGradient>
              <linearGradient id={id+"fill"} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={0} y2={plotHeight}>
                <stop stopColor="var(--pd-a)" stopOpacity=".4"/>
                <stop offset={plot.zero / plotHeight / 2} stopColor="var(--pd-b)" stopOpacity=".16"/>
                <stop offset={plot.zero / plotHeight} stopColor="var(--pd-c)" stopOpacity="0"/>
                <stop offset={plot.zero / plotHeight} stopColor="var(--negative)" stopOpacity=".02"/>
                <stop offset="1" stopColor="var(--negative)" stopOpacity=".33"/>
              </linearGradient>
              <clipPath id={id+"loss"}><rect x="0" y={plot.zero} width={plotWidth} height={plotHeight-plot.zero}/></clipPath>
            </defs>
            {[.25,.5,.75].map(n => <line key={n} x2={plotWidth} y1={n*plotHeight} y2={n*plotHeight}
              stroke="var(--line-strong)" strokeDasharray="2 5" strokeWidth=".7"/>)}
            <path fill={"url(#"+id+"fill)"} d={plot.area}/>
            {plot.negative && <line x2={plotWidth} y1={plot.zero} y2={plot.zero} stroke="var(--negative)" opacity=".55" strokeDasharray="4 4"/>}
            <path d={plot.line} stroke={"url(#"+id+"stroke)"} fill="none" strokeWidth="2.6" vectorEffect="non-scaling-stroke"/>
            {plot.negative && <path d={plot.line} stroke="var(--negative)" fill="none" strokeWidth="2.6"
              vectorEffect="non-scaling-stroke" clipPath={"url(#"+id+"loss)"}/>}
            {plot.points.map((p,i) => p.risk && p.before>p.y &&
              <line key={i} x1={p.x} x2={p.x} y1={p.y} y2={p.before} stroke="var(--negative)" strokeDasharray="2 3"/>)}
          </svg>
          <span className="pd36-guide" style={{left:x(active.x)}}/>
          {plot.points.map((p,i) => <span key={i} aria-hidden="true">
            {p.bill && <i className="pd36-bill-dot" style={{left:x(p.x),top:y(p.y)}}/>}
            {p.risk && <i className="pd36-risk" style={{left:x(p.x),top:y(Math.max(p.before,p.y))}}/>}
          </span>)}
          <span className="pd36-cursor" data-loss={day.balance<0} data-bill={active.bill} style={{left:x(active.x),top:y(active.y)}}/>
        </div>
        <div className="pd36-week" style={{gridTemplateColumns:"repeat("+week.length+",minmax(0,1fr))"}}>
          {week.map((r,i) => <button key={r.date} type="button" aria-label={formatDate(r.date)}
            aria-pressed={i+start===index} onClick={() => choose(start+i)} data-risk={plot.points[i].risk}>
            <small>{weekday.format(parseDay(r.date))}</small><b>{Number(r.date.slice(-2))}</b>
          </button>)}
        </div>
      </div>
      {shortfall < 0 && <div className="pd36-row pd36-gap"><span>{tr("Денег не хватит {0}",formatDate(day.date))}</span>
        <Money value={shortfall} currency={currency} tone="negative"/></div>}
      {day.income > 0 && <div className="pd36-row"><span>{tr("Аванс по плану")}</span><Money sign="always" tone="positive" value={day.income} currency={currency}/></div>}
      <div className="pd36-charges" aria-live="polite">
        {bill ? <>
          <button type="button" className="pd36-next" disabled={index===next} onClick={() => choose(next)}>
            <span className="pd36-bill-icon"><CalendarClock size={19}/></span>
            <span><small>{tr("Ближайшее списание")} · {formatDate(bill.date)}</small>{bill.title}</span>
            <Money value={-bill.amount} currency={currency}/>
            {index !== next && <ChevronRight size={14}/>}
          </button>
          {day.payments.slice(1).map((p,i) => <div key={i} className="pd36-row"><span>{p.title}</span><Money value={-p.amount} currency={currency}/></div>)}
        </> : <small>{tr("До выплаты платежей нет.")}</small>}
      </div>
    </div>
  </section>;
}
