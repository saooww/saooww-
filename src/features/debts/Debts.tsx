import "./bridge.css";
import { useId, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowDownLeft, ArrowUpRight, CalendarCheck, ChevronRight, Pencil, Search, CircleCheck, HandCoins, Plus, RotateCcw, Trash2 } from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { addDays, addMonths, dayOf, formatDate, nowISO, pluralN, todayKey } from "../../lib/dates";
import { activeWallets, debtInfo } from "../../lib/finance";
import { maskMoneyText, usePrivateText } from "../../ui/privateText";
import { debtSummary, findPeople, validLoanDates, type DebtFilter, type DebtOrder, debtHistory, debtPeople, openBreakdown, personKey, splitRepayment, type DebtPerson } from "../../lib/debts";
import { haptic } from "../../lib/haptics";
import { amountToInput, formatMoney, formatPercent, parseBalance, CURRENCIES } from "../../lib/money";
import { useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import type { Debt, ID } from "../../store/types";
import { nav } from "../../store/ui";
import { confirmDelete, undoable } from "../../store/undo";
import { Screen } from "../../nav/Screen";
import { Money } from "../../ui/Money";
import { spring } from "../../ui/motion";
import { Button, Chip, EmptyState, FormRow, Group, IconButton, Row, Segmented, Toggle, inputCls } from "../../ui/primitives";
import { Sheet, SheetAction, useSheet } from "../../ui/Sheet";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { tr } from "../../i18n/i18n";

const directions = ["owed_to_me","i_owe"] as const;

/** A single scale for both directions. The hub resets the filter, and the
 * arcs and the two labelled amounts below select the same list of people. */
function DebtDial({ toMe, fromMe, selected, pick }: {
  toMe:number; fromMe:number; selected?:Debt["direction"]; pick:(d:DebtFilter) => void;
}) {
  const id = "loan" + useId().replace(/:/g,"");
  const sum = toMe + fromMe;
  if (!sum || !Number.isSafeInteger(sum)) return null;
  const incoming = toMe / sum;
  const gap = Math.min(1.5, 25 * Math.min(incoming,1-incoming));
  const focus = selected === "owed_to_me" ? incoming : 1-incoming;
  const Arrow = selected === "owed_to_me" ? ArrowDownLeft : ArrowUpRight;
  const choose = (d:Debt["direction"]) => pick(selected === d ? "all" : d);
  return <button type="button" className="loan-dial" data-side={selected}
    aria-label={tr("Все открытые займы")}
    title={tr("Вам должны")+" · "+formatPercent(incoming)+" / "+tr("Вы должны")+" · "+formatPercent(1-incoming)}
    onKeyDown={e => {
      if (e.key==="ArrowLeft" || e.key==="ArrowRight") {
        e.preventDefault();
        pick(e.key === "ArrowLeft" ? "owed_to_me" : "i_owe");
      }
    }}
    onClick={e => {
      const rect = e.currentTarget.getBoundingClientRect();
      const dx = (e.clientX-rect.left)/rect.width - .5;
      const dy = (e.clientY-rect.top)/rect.height - .5;
      if (!e.detail || Math.hypot(dx,dy) < .27) {
        pick(selected ? "all" : incoming >= .5 ? "owed_to_me" : "i_owe");
        return;
      }
      const turn = (Math.atan2(dx,-dy)/(Math.PI*2)+1)%1;
      choose(turn < incoming ? "owed_to_me" : "i_owe");
    }}>
    <svg viewBox="0 0 116 116" aria-hidden="true">
      <defs>
        <linearGradient id={id+"in"} x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="#31b798"/><stop offset=".58" stopColor="#85f0ca"/><stop offset="1" stopColor="#d0ffea"/>
        </linearGradient>
        <linearGradient id={id+"out"} x1="0" x2="1" y1="1" y2="0">
          <stop stopColor="#b0804d"/><stop offset=".5" stopColor="#ffd996"/><stop offset="1" stopColor="#fff0d6"/>
        </linearGradient>
      </defs>
      <g transform="translate(58 58)" fill="none">
        {Array.from({length:48},(_,i) => <path key={i} transform={"rotate("+i*7.5+")"}
          stroke={i%4 ? "#ffffff46" : "#ffffff9c"} d={i%4 ? "M0 -56v2" : "M0 -57v4"}/>)}
        <circle r="45" stroke="#070a0d" strokeWidth="12"/>
        <circle r="35.5" stroke="#ffffff25"/>
        <g transform="rotate(-90)">
          {directions.map((d,i) => {
            const fraction = i ? 1-incoming : incoming;
            if (!fraction) return null;
            return <circle key={d} r="45" pathLength="100" className="loan-arc"
              stroke={"url(#"+id+(i ? "out" : "in")+")"}
              strokeWidth={selected===d ? 11 : 9} opacity={selected && selected!==d ? .23 : 1}
              strokeDasharray={(100*fraction-gap)+" 100"} strokeDashoffset={-(i ? 100*incoming : 0)-gap/2}/>;
          })}
        </g>
      </g>
    </svg>
    <span aria-hidden="true">{selected ? <><Arrow size={16}/>{formatPercent(focus)}</> : <HandCoins size={27}/>}</span>
  </button>;
}

/** A task in «Дела» that reminds about the debt on its due day */
function remind(d: Debt) {
  const title = d.direction === "owed_to_me" ? tr("Напомнить про долг: {0}", d.counterparty) : tr("Вернуть долг: {0}", d.counterparty);
  const st = useData.getState();
  if (st.tasks.some((t) => !t.done && t.title === title)) {
    nav.toast(tr("Такое дело уже есть"), {});
    return;
  }
  const today = todayKey();
  const due = d.dueDate && d.dueDate >= today ? d.dueDate : today;
  st.addTask({ title, due, priority: 1, repeat: "none" });
  haptic("success");
  nav.toast(tr("Дело записано на {0}", formatDate(due)), { tone: "positive" });
}

const personColor = (p: DebtPerson) => p.closed ? "var(--ink-2)" :
  (p.daysToDue ?? 0)<0 ? "var(--negative)" : p.net < 0 ? "var(--loan-out)" : "var(--loan-in)";

function PersonAvatar({ p, size = 46 }: { p: DebtPerson; size?: number }) {
  const hidden = useData(s => s.settings.hideAmounts);
  const c = hidden ? "var(--ink-2)" : personColor(p);
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full font-semibold"
      style={{ width: size, height: size, fontSize: size * 0.4, color: c, background: `color-mix(in srgb, ${c} 15%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${c} 34%, transparent)` }}
    >
      {(hidden ? maskMoneyText(p.name) : p.name).slice(0, 1).toUpperCase()}
    </span>
  );
}

function dueLabel(p: DebtPerson): { text: string; tone: string } | null {
  if (p.closed || p.daysToDue === null || !p.nextDue) return null;
  if (p.daysToDue < 0) return { text: tr("Просрочен на {0}", pluralN(-p.daysToDue, ["день", "дня", "дней"])), tone: "text-negative" };
  if (p.daysToDue === 0) return { text: tr("Срок сегодня"), tone: "text-warning" };
  if (p.daysToDue <= 3) return { text: tr("Через {0}", pluralN(p.daysToDue, ["день", "дня", "дней"])), tone: "text-warning" };
  return { text: tr("до {0}", formatDate(p.nextDue)), tone: "text-ink-2" };
}

/** Summary, urgency and filtering stay attached to the same person/currency grouping. */
export function DebtsScreen() {
  const debts = useData(s => s.debts);
  const transactions = useData(s => s.transactions);
  const settings = useData(s => s.settings);
  const base = settings.baseCurrency;
  const today = useToday();
  const [filter, setFilter] = useState<DebtFilter>("all");
  const [order, setOrder] = useState<DebtOrder>("due");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState(false);
  const people = useMemo(() => debtPeople(debts, transactions, today), [debts, transactions, today]);
  const open = people.filter(p => !p.closed);
  const {toMe, fromMe, converted, missing, overdue} = debtSummary(people, settings);
  const direction = filter === "owed_to_me" || filter === "i_owe" ? filter : undefined;
  const choose = (next:DebtFilter) => { if (next !== filter) haptic(); setFilter(next); };
  const due = open.flatMap(person => person.debts)
    .filter(({debt, info}) => debt.dueDate && info.status !== "closed" && (!direction || debt.direction === direction))
    .sort((a,b) => a.debt.dueDate!.localeCompare(b.debt.dueDate!))[0];
  const visible = findPeople(people, settings, filter, order, query);
  const filters: [DebtFilter,string][] = [
    ["all",tr("Активные")], ["overdue",tr("Просрочено") + (overdue ? " · " + overdue : "")],
    ["week",tr("На 7 дней")], ["partial",tr("Частично")], ["undated",tr("Без срока")], ["closed",tr("Закрытые")]
  ];
  return (
    <Screen title={tr("Долги")} className="optics-view fin-view loan-screen" large
      actions={<IconButton icon={Plus} label={tr("Новый долг")} onClick={() => nav.sheet("debt")} />}>
      {!open.length ? (
        <EmptyState icon={HandCoins} title={tr("Долгов нет")} text={tr("Запишите, кому вы одолжили или у кого заняли. Укажите дату возврата, чтобы следить за сроком.")} />
      ) : (
        <>
          <section className="loan-bridge mx-4" aria-label={tr("Долги")}>
            <div className="loan-overview">
              <div>
                <div className="loan-soft text-footnote">{missing.length ? tr("Итог по известным курсам") : tr("Разница")} · {base}</div>
                <Money value={toMe-fromMe} currency={base} sign="always" variant="hero" className="loan-net" />
                <span className="loan-gold text-caption">{converted ? tr("По вашим курсам") : tr("Все открытые займы")}</span>
              </div>
              {!settings.hideAmounts && <DebtDial toMe={toMe} fromMe={fromMe} selected={direction} pick={choose}/>}
            </div>
            <div className="loan-sides">
              {directions.map(d => {
                const incoming = d === "owed_to_me";
                const Arrow = incoming ? ArrowDownLeft : ArrowUpRight;
                return <button key={d} type="button" className="loan-half" data-side={d} aria-pressed={direction === d}
                  onClick={() => choose(direction === d ? "all" : d)}>
                  <span><Arrow size={16}/>{incoming ? tr("Вам должны") : tr("Вы должны")}</span>
                  <Money value={incoming ? toMe : fromMe} currency={base} variant="hero" />
                </button>;
              })}
            </div>
          </section>
          {!!missing.length && <p className="mx-5 mt-2 text-footnote text-warning">{tr("В итог не входят валюты без курса: {0}",missing.join(", "))}</p>}
          {due && <button type="button" className="nf-next loan-next" data-side={due.debt.direction} data-late={due.info.status==="overdue"} onClick={() => nav.push("debt", {id:due.debt.id})}>
            <span className="loan-calendar" aria-hidden="true"><CalendarCheck size={20}/></span>
            <span className="min-w-0 flex-1">
              <span className={cn("mb-1 block text-caption",due.info.status === "overdue" ? "text-negative" : "text-ink-2")}>
                {due.info.status === "overdue" ? tr("Срок прошёл") : tr("Ближайший срок")} · {formatDate(due.debt.dueDate!,{year:"auto"})}
              </span>
              <span className="block truncate text-callout font-semibold">{settings.hideAmounts ? maskMoneyText(due.debt.counterparty) : due.debt.counterparty}</span>
              <span className="text-caption text-ink-2">{due.debt.direction === "i_owe" ? tr("Нужно вернуть") : tr("Вам вернут")}</span>
            </span>
            <Money value={due.info.remaining} currency={due.debt.currency} className="text-callout font-semibold"/>
            <ChevronRight className="shrink-0 text-ink-2" size={15}/>
          </button>}
        </>
      )}
      <div className="loan-actions mt-3 grid grid-cols-2 gap-2 px-4">
        <Button className="loan-act" variant="secondary" size="md" icon={ArrowUpRight} onClick={() => nav.sheet("debt", { direction: "owed_to_me" })}>{tr("Дал в долг")}</Button>
        <Button className="loan-act" variant="secondary" size="md" icon={ArrowDownLeft} onClick={() => nav.sheet("debt", { direction: "i_owe" })}>{tr("Взял в долг")}</Button>
      </div>
      {!!people.length && <>
        <div className="flex items-center justify-between gap-2 px-5 pb-2 pt-5">
          <h2 className="text-title-3 font-semibold">{filter === "owed_to_me" ? tr("Вам должны") : filter === "i_owe" ? tr("Вы должны") : tr("Люди")}</h2>
          <select aria-label={tr("Сортировка")} className="ml-auto min-w-0 max-w-[43%] bg-transparent text-footnote text-ink-2" value={order} onChange={e => setOrder(e.target.value as DebtOrder)}>
            <option value="due">{tr("По сроку")}</option><option value="balance">{tr("По сумме")}</option><option value="name">{tr("По имени")}</option>
          </select>
          <IconButton icon={Search} label={tr("Поиск")} onClick={() => {setSearch(!search); setQuery("");}}/>
        </div>
        {search && <div className="mx-4 mb-3"><input autoFocus type="search" value={query} onChange={e => setQuery(e.target.value)}
          placeholder={tr("Имя или комментарий")} className={cn(inputCls,"rounded-xl bg-[var(--surface-2)] px-3 py-2")} /></div>}
        <div className="loan-filters scroll-x mb-3 flex gap-2 px-4">
          {filters.map(([id,label]) => <Chip key={id} selected={filter === id} onClick={() => setFilter(id)}>{label}</Chip>)}
        </div>
        <div className="flex flex-col gap-2.5 px-4">
          {visible.map((p,i) => <PersonRow key={p.key} p={p} delay={Math.min(i*.035,.16)}/>)}
          {!visible.length && <div className="fin-group p-5 text-center text-subhead text-ink-2">
            {tr("Подходящих долгов нет")}
            <button type="button" onClick={() => {setQuery(""); setFilter(open.length ? "all" : "closed");}} className="mx-auto mt-2 block py-2 text-accent-ink">
              {open.length ? tr("Сбросить фильтры") : tr("Закрытые")}
            </button>
          </div>}
        </div>
      </>}
    </Screen>
  );
}

function RepaymentBars({ p }: { p: DebtPerson }) {
  const hidden = useData(s => s.settings.hideAmounts);
  const parts = openBreakdown(p);
  if (hidden && parts.length < 2) return null;
  return <>{parts.map(({ direction, total, paid, remaining }) => {
    const incoming = direction === "owed_to_me";
    return <div key={direction} className="mt-3 w-full text-left text-caption text-ink-2">
      {parts.length > 1 && <div className="mb-1.5 flex justify-between text-footnote">
        {incoming ? tr("Вам должны") : tr("Вы должны")}
        <Money value={remaining} currency={p.currency} privacy />
      </div>}
      {!hidden && <div className="loan-progress mb-1.5" aria-hidden data-side={direction}>
        <div style={{ width: String(total ? 100 * paid / total : 0) + "%" }} />
      </div>}
      {!hidden && tr(incoming ? "Вернули {0} из {1}" : "Вы вернули {0} из {1}", formatMoney(paid, {currency:p.currency}), formatMoney(total, {currency:p.currency}))}
    </div>;
  })}</>;
}

function PersonRow({ p, delay = 0 }: { p: DebtPerson; delay?: number }) {
  const animate = useOpticalMotion();
  const display = usePrivateText();
  const due = dueLabel(p);
  const hidden = useData(s => s.settings.hideAmounts);
  const mine = p.net >= 0;
  return (
    <motion.button
      type="button"
      aria-label={display(p.name)}
      initial={animate ? { opacity: 0, y: 10 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...spring.smooth, delay }}
      whileTap={animate ? { scale: 0.985 } : undefined}
      onClick={() => nav.push("debt", { id: p.debts[p.debts.length - 1].debt.id })}
      className={cn("fin-group loan-person p-3.5 text-left", (p.daysToDue ?? 0)<0 && "loan-alarm")}
    >
      <div className="flex items-center gap-3">
        <PersonAvatar p={p} size={40} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-headline font-semibold">{display(p.name)}</div>
          <div className="truncate text-footnote text-ink-2">
            {p.closed ? tr("закрыт") : pluralN(p.debts.filter(x => x.info.status !== "closed").length, ["долг", "долга", "долгов"])} {due && <span className={due.tone}>· {due.text}</span>}
          </div>
        </div>
        <div className="loan-side text-right">
          <Money value={p.closed ? 0 : p.net} currency={p.currency} sign={p.closed ? "never" : "always"} privacy className={cn("text-callout font-bold", p.closed || hidden ? "text-ink-2" : mine ? "loan-in" : "loan-out")} />
          <div className="text-caption text-ink-3">{p.closed ? "" : p.toMe && p.fromMe ? tr("Разница") : mine ? tr("Вам должны") : tr("Вы должны")}</div>
        </div>
      </div>
      <RepaymentBars p={p} />
    </motion.button>
  );
}

/** One person in full: what is left, the loans behind it, and every part returned — when, and through which account. */
export function DebtDetail({ id }: { id: ID }) {
  const hidden = useData(s => s.settings.hideAmounts);
  const debts = useData((s) => s.debts);
  const transactions = useData((s) => s.transactions);
  const wallets = useData((s) => s.wallets);
  const today = useToday();
  const person = useMemo(() => {
    const d = debts.find((x) => x.id === id);
    if (!d) return undefined;
    const key = personKey(d.counterparty, d.currency);
    return debtPeople(debts, transactions, today).find((p) => p.key === key);
  }, [debts, transactions, today, id]);

  if (!person) {
    return (
      <Screen title={tr("Долг")}>
        <EmptyState icon={HandCoins} title={tr("Долг удалён")} />
      </Screen>
    );
  }
  const p = hidden ? {...person, name:maskMoneyText(person.name)} : person;
  const dir: Debt["direction"] = p.fromMe > p.toMe ? "i_owe" : "owed_to_me";
  const history = debtHistory(p, transactions, wallets).map(e => hidden && e.walletName ? {...e, walletName:maskMoneyText(e.walletName)} : e);
  const mine = p.net >= 0;
  const loans = [...p.debts].sort((a,b) =>
    Number(a.info.status === "closed") - Number(b.info.status === "closed")
    || (a.debt.dueDate ?? "z").localeCompare(b.debt.dueDate ?? "z"));
  const due = dueLabel(p);
  return (
    <Screen title={p.name} className="optics-view fin-view loan-screen" actions={<button type="button" className="h-9 px-1 text-body text-accent-ink" onClick={() => nav.sheet("debt", { direction: dir, counterparty: person.name, currency: p.currency })}>{tr("Ещё займ")}</button>}>
      <div className="fin-rim loan-detail mx-4 px-4 py-4">
        <div className="flex items-center gap-3">
          <PersonAvatar p={p} size={56} />
          <div className="min-w-0">
            <div className="text-footnote text-ink-2">{p.closed ? tr("Закрытые") : p.fromMe && p.toMe ? tr("Разница") : mine ? tr("Вам должны") : tr("Вы должны")} · {p.currency}</div>
            <Money value={p.closed ? 0 : p.net} sign={p.fromMe && p.toMe ? "always" : "never"} currency={p.currency} variant="hero" className="block text-[clamp(26px,8vw,40px)] leading-tight" />
            {due && <span className={cn("text-footnote",due.tone)}>{due.text}</span>}
          </div>
        </div>
        <RepaymentBars p={p}/>
        {!p.closed && <div className="mt-4 flex gap-2">
          {openBreakdown(p).map(part => <Button className="loan-act min-w-0 flex-1" key={part.direction} icon={HandCoins} onClick={() => nav.sheet("debtPay", {personKey:p.key,direction:part.direction})}>
            {part.direction === "owed_to_me" ? tr("Вернул часть") : tr("Вернуть часть")}
          </Button>)}
        </div>}
      </div>
      <section className="mx-4 mt-6 space-y-2.5">
        <h2 className="px-1 text-title-3 font-semibold">{tr("Займы")} · {loans.length}</h2>
        {loans.map(({debt:d,info}) => {
          const closed = info.status === "closed";
          const manual = closed && info.paid < d.amount;
          const outgoing = d.direction === "i_owe";
          return <div key={d.id} className={cn("fin-group p-3.5",info.status === "overdue" && "loan-alarm")}>
            <button type="button" onClick={() => nav.sheet("debt",{editId:d.id})} className="flex w-full items-center gap-2 text-left">
              <span className="min-w-0 flex-1">
                <span className="block text-caption text-ink-2">{loanTypeName(d.loanType)} · {formatDate(d.date,{year:"auto"})}</span>
                <span className="block text-callout font-semibold">{outgoing ? tr("Взял") : tr("Дал")} <Money value={d.amount} currency={d.currency}/></span>
                {d.note && <span className="loan-wide block text-footnote text-ink-2">{hidden ? maskMoneyText(d.note) : d.note}</span>}
              </span>
              <Pencil size={17} className="mr-1 text-ink-2" aria-label={tr("Изменить")}/>
            </button>
            <div className="mt-3 flex flex-wrap items-baseline justify-between gap-1 text-footnote">
              <span className={info.status === "overdue" ? "text-negative" : "text-ink-2"}>
                {manual ? tr("Закрыт без доплаты") : closed ? tr("Погашен") : d.dueDate ? tr("до {0}", formatDate(d.dueDate,{year:"auto"})) : tr("Без срока")}
              </span>
              {!closed && <span>{tr("осталось")} <Money value={info.remaining} currency={d.currency} className="font-semibold"/></span>}
            </div>
            {!hidden && <div className="loan-progress mt-2" data-side={d.direction} aria-hidden>
              <div style={{width:info.progress*100+"%"}}/>
            </div>}
            {!closed && <div className="mt-3 flex flex-wrap gap-2">
              {loans.length>1 && <Chip icon={HandCoins} onClick={() => nav.sheet("debtPay",{personKey:p.key,direction:d.direction,loanId:d.id})}>{tr("Платёж")}</Chip>}
              <Chip icon={CalendarCheck} onClick={() => remind(d)}>{tr("Напомнить")}</Chip>
              <Chip icon={CircleCheck} onClick={() => confirmDelete({title:tr("Закрыть без платежа?"),message:tr("Остаток этого займа перестанет учитываться. Баланс счёта сохранится."),confirmLabel:tr("Закрыть"),onConfirm:() => undoable(tr("Долг закрыт"),()=>useData.getState().setDebtClosed(d.id,true))})}>{tr("Закрыть")}</Chip>
            </div>}
            {manual && <div className="mt-3"><Chip icon={RotateCcw} onClick={() => undoable(tr("Открыть снова"),()=>useData.getState().setDebtClosed(d.id,false))}>{tr("Открыть снова")}</Chip></div>}
          </div>;
        })}
      </section>

      <section className="mt-7">
        <h2 className="px-5 pb-2.5 text-title-3 font-semibold">{tr("История")}</h2>
        {!hidden && p.paid > 0 && <p className="px-5 pb-4 text-footnote text-ink-2">
          {tr("За всё время")} · {tr("вернули {0} из {1}", formatMoney(p.paid, {currency:p.currency}), formatMoney(p.total, {currency:p.currency}))}
        </p>}
        <div className="relative mx-4 pl-7">
          <div className="absolute bottom-3 left-[7px] top-3 w-px bg-[var(--line-strong)]" />
          {history.map((e) => {
            const back = e.kind === "payment";
            const loan = p.debts.find((x) => x.debt.id === e.debtId)?.debt;
            const title =
              e.kind === "open"
                ? loan?.direction === "owed_to_me"
                  ? tr("Дал в долг")
                  : tr("Взял в долг")
                : loan?.direction === "owed_to_me"
                  ? tr("Возврат долга")
                  : tr("Платёж по долгу");
            return (
              <div key={e.id} className="relative mb-2.5">
                <span className="absolute -left-7 top-[18px] h-[14px] w-[14px] rounded-full" style={{ background: back ? "var(--loan-in)" : "var(--loan-out)", boxShadow: "0 0 0 4px var(--bg)" }} />
                <button type="button" onClick={() => back && e.txId ? nav.sheet("debtPay", {personKey:p.key, direction:loan?.direction, loanId:e.debtId, txId:e.txId}) : nav.sheet("debt", {editId:e.debtId})} className="panel flex w-full items-center gap-3 rounded-[18px] px-3.5 py-3 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-callout font-semibold">{title}{e.kind === "open" && loan?.note ? ` · ${hidden ? maskMoneyText(loan.note) : loan.note}` : ""}</span>
                    <span className="block truncate text-caption text-ink-2">
                      {formatDate(e.day, { year: "auto" })} · {e.walletName ? (back ? (loan?.direction === "owed_to_me" ? tr("на «{0}»", e.walletName) : tr("с «{0}»", e.walletName)) : (loan?.direction === "owed_to_me" ? tr("с «{0}»", e.walletName) : tr("на «{0}»", e.walletName))) : tr("без движения по счёту")}
                    </span>
                  </span>
                  <Money value={e.signed} currency={p.currency} sign="always" privacy tone={e.signed > 0 ? "positive" : "default"} className="loan-side text-right text-callout font-semibold" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

    </Screen>
  );
}

type LoanType = NonNullable<Debt["loanType"]>;
const loanKinds: LoanType[] = ["personal","credit","installments","other"];
const loanTypeName = (type?:LoanType) => type === "credit" ? tr("Кредит") : type === "installments" ? tr("Рассрочка") : type === "other" ? tr("Другое") : tr("Личный заём");
const parseLoanAmount = (text:string) => Math.max(0,parseBalance(text) ?? 0);

export function DebtSheet({ editId, direction: d0, counterparty: c0, currency: preferred, draft }: {
  editId?: ID; direction?: Debt["direction"]; counterparty?: string; currency?:string;
  draft?: { amount:number; dueDate?:string; walletId?:ID }
}) {
  const { close } = useSheet();
  const existing = useData((s) => (editId ? s.debts.find((d) => d.id === editId) : undefined));
  const wallets = useData((s) => s.wallets);
  const base = useData((s) => s.settings.baseCurrency);
  const defaultWalletId = useData((s) => s.settings.defaultWalletId);
  const transactions = useData(s => s.transactions);
  const people = useData(s => s.debts);
  const hidden = useData(s => s.settings.hideAmounts);
  const today = useToday();
  const live = activeWallets(wallets);
  const initialWallet = live.find(w => w.id === (draft?.walletId ?? defaultWalletId) && (!preferred || w.currency === preferred)) ?? live.find(w => !preferred || w.currency === preferred);
  const [loanType,setLoanType] = useState<LoanType>(existing?.loanType ?? "personal");
  const [recordCurrency,setRecordCurrency] = useState(preferred ?? initialWallet?.currency ?? base);
  const [reveal,setReveal] = useState(false);
  const lock = useRef(false);
  const [direction, setDirection] = useState<Debt["direction"]>(existing?.direction ?? d0 ?? "owed_to_me");
  const [counterparty, setCounterparty] = useState(existing?.counterparty ?? c0 ?? "");
  const [amount, setAmount] = useState(amountToInput(existing?.amount ?? draft?.amount ?? 0).replace(",", "."));
  const [date, setDate] = useState(existing?.date ?? todayKey());
  const [hasDue, setHasDue] = useState(!!(existing?.dueDate ?? draft?.dueDate));
  const [dueDate, setDueDate] = useState(existing?.dueDate ?? draft?.dueDate ?? todayKey());
  const [note, setNote] = useState(existing?.note ?? "");
  const [moveMoney, setMoveMoney] = useState(!existing && !draft && !!initialWallet);
  const [walletId, setWalletId] = useState(initialWallet?.id ?? "");
  const selected = live.find(w => w.id === walletId);
  const currency = existing?.currency ?? (moveMoney ? selected?.currency : recordCurrency) ?? base;
  const value = parseLoanAmount(amount);
  const info = existing ? debtInfo(existing,transactions,today) : undefined;
  const paid = info?.paid ?? 0;
  const firstPayment = info?.payments.length ? dayOf(info.payments[info.payments.length-1].date) : undefined;
  const validDate = validLoanDates(date,hasDue ? dueDate : undefined,today,firstPayment);
  const warning = !validDate ? tr("Проверьте дату займа, первого платежа и срок возврата.") :
    value < paid ? tr("Сумма меньше уже возвращённой.") : amount && !value ? tr("Введите положительную сумму с точностью до сотых.") :
    moveMoney && !selected ? tr("Выберите счёт.") : "";
  const valid = !!counterparty.trim() && value > 0 && !warning && (!editId || !!existing);
  const suggestions = [...new Set(people.map(d => d.counterparty))].filter(name => name.toLowerCase().includes(counterparty.toLowerCase()) && name !== counterparty).slice(0,6);

  const save = () => {
    if (!valid || lock.current) return;
    lock.current = true;
    const st = useData.getState();
    const fields = { loanType, direction, counterparty: counterparty.trim(), amount: value, currency, date, dueDate: hasDue ? dueDate : undefined, note: note.trim() || undefined };
    if (existing) {
      st.updateDebt(existing.id, { ...fields, closedAt: paid === existing.amount && value > paid ? undefined : existing.closedAt });
      // keep the opening record in step with the new amount / date
      const opening = st.transactions.find((t) => t.debtId === existing.id && t.debtRole === "open");
      if (opening) st.updateTransaction(opening.id, { note:fields.counterparty, amount: value, flow: direction === "i_owe" ? "in" : "out", date: `${date}T${opening.date.slice(11, 16) || "12:00"}` });
    } else {
      st.addDebt(fields, moveMoney ? walletId : undefined);
    }
    haptic("success");
    nav.toast(existing ? tr("Долг сохранён") : tr("Долг записан"), { tone: "positive" });
    close();
  };

  return (
    <Sheet tall tone="amber" title={existing ? tr("Долг") : tr("Новый долг")} left={<SheetAction onClick={close}>{tr("Отмена")}</SheetAction>} right={<SheetAction strong disabled={!valid} onClick={save}>{tr("Готово")}</SheetAction>}>
      <div className="loan-form flex flex-col gap-4 pt-1">
        <div className="px-4">
          {paid ? <div className="text-footnote text-ink-2">{direction === "owed_to_me" ? tr("Дал в долг") : tr("Взял в долг")} · {tr("Есть платежи")}</div> : <Segmented value={direction} onChange={setDirection} options={[{ value: "owed_to_me", label: tr("Дать в долг") }, { value: "i_owe", label: tr("Взять в долг") }]} />}
        </div>
        <Group>
          <FormRow label={tr("Тип займа")}>
            <select className={cn(inputCls,"text-right")} value={loanType} onChange={e => setLoanType(e.target.value as LoanType)}>{loanKinds.map(kind => <option key={kind} value={kind}>{loanTypeName(kind)}</option>)}</select>
          </FormRow>
          <FormRow label={direction === "owed_to_me" ? tr("Кому") : tr("У кого")}>
            <input autoFocus={!existing} value={counterparty} onChange={(e) => setCounterparty(e.target.value)} placeholder={tr("Имя")} maxLength={40} className={cn(inputCls, "text-right")} />
          </FormRow>
          {!existing && !!suggestions.length && <div className="scroll-x flex gap-2 p-2">{suggestions.map(name => <Chip key={name} onClick={() => setCounterparty(name)}>{hidden ? maskMoneyText(name) : name}</Chip>)}</div>}
          <div className="px-4 py-3">
            <div className="text-footnote text-ink-2">{tr("Сумма")} · {currency}</div>
            {existing && hidden && !reveal ? <button type="button" className="py-2 text-accent-ink" onClick={()=>setReveal(true)}>{tr("Показать сумму")}</button> :
              <input aria-label={tr("Сумма")} inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0" className="loan-balance-input"/>}
            {loanType === "credit" && <div className="text-caption text-ink-2">{tr("Введите итоговую сумму по договору. Проценты автоматически не начисляются.")}</div>}
          </div>
          <FormRow label={tr("Дата")}>
            <input type="date" value={date} max={todayKey()} onChange={(e) => e.target.value && setDate(e.target.value)} className={cn(inputCls, "text-right")} />
          </FormRow>
        </Group>
        <Group>
          <FormRow label={tr("Срок возврата")}>
            <Toggle checked={hasDue} onChange={setHasDue} label={tr("Срок возврата")} />
          </FormRow>
          {hasDue && (
            <FormRow label={tr("Вернуть до")}>
              <input type="date" value={dueDate} min={date} onChange={(e) => e.target.value && setDueDate(e.target.value)} className={cn(inputCls, "text-right")} />
            </FormRow>
          )}
        </Group>
        {hasDue && <div className="scroll-x -mt-2 flex gap-2 px-4">
          {[{date:addDays(today,7),label:tr("Через неделю")},{date:addMonths(today,1),label:tr("Через месяц")},{date:addMonths(today,3),label:tr("Через 3 месяца")}].map(x => <Chip key={x.date} selected={dueDate===x.date} onClick={()=>setDueDate(x.date)}>{x.label}</Chip>)}
        </div>}
        {warning && <p role="alert" className="px-5 text-footnote text-negative">{warning}</p>}
        {!existing && (
          <Group footer={moveMoney ? (direction === "owed_to_me" ? tr("Сумма спишется с кошелька — это не расход, а деньги, которые к вам вернутся.") : tr("Сумма поступит в кошелёк — это не доход, а деньги, которые нужно вернуть.")) : tr("Только учёт: балансы кошельков не изменятся.")}>
            <FormRow label={tr("Деньги прошли через кошелёк")}>
              <Toggle checked={moveMoney} onChange={v=>{if (!v) setRecordCurrency(currency); setMoveMoney(v);}} label={tr("Деньги прошли через кошелёк")} />
            </FormRow>
            {!moveMoney && <FormRow label={tr("Валюта")}><select className={cn(inputCls,"text-right")} value={recordCurrency} onChange={e => setRecordCurrency(e.target.value)}>{CURRENCIES.map(c=><option key={c.code}>{c.code}</option>)}</select></FormRow>}
            {moveMoney && (
              <FormRow label={tr("Кошелёк")}>
                <select value={walletId} onChange={(e) => setWalletId(e.target.value)} className={cn(inputCls, "appearance-none text-right")} dir="rtl">
                  {live.map((w) => <option key={w.id} value={w.id}>{w.name} · {w.currency}</option>)}
                </select>
              </FormRow>
            )}
          </Group>
        )}
        <Group>
          <div className="px-4 py-3">
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr("Комментарий")} maxLength={120} className={inputCls} />
          </div>
        </Group>
        {existing && (
          <Group>
            <Row
              icon={Trash2}
              iconTone="negative"
              destructive
              title={tr("Удалить долг")}
              onClick={() =>
                confirmDelete({
                  title: tr("Удалить долг?"),
                  message: tr("Все связанные записи будут удалены, а балансы кошельков пересчитаны."),
                  onConfirm: () => {
                    close();
                    setTimeout(() => undoable(tr("Долг удалён"), () => useData.getState().deleteDebt(existing.id)), 300);
                  }
                })
              }
            />
          </Group>
        )}
      </div>
    </Sheet>
  );
}

/** A payment can target one loan or split oldest-first within one direction and currency. */
export function DebtPaySheet({ personKey:key, direction, loanId, txId }: {
  personKey:string; direction:Debt["direction"]; loanId?:ID; txId?:ID;
}) {
  const { close } = useSheet();
  const debts = useData(s => s.debts);
  const transactions = useData(s => s.transactions);
  const wallets = useData(s => s.wallets);
  const settings = useData(s => s.settings);
  const today = useToday();
  const person = useMemo(() => debtPeople(debts,transactions,today).find(p => p.key === key),[debts,transactions,today,key]);
  const editing = txId ? transactions.find(t => t.id === txId && t.debtId === loanId && t.debtRole === "payment") : undefined;
  const live = wallets.filter(w => w.currency === person?.currency && (!w.archived || w.id === editing?.walletId));
  const [target,setTarget] = useState(loanId ?? "");
  const [move,setMove] = useState(editing ? !!editing.walletId : live.length > 0);
  const [walletId,setWallet] = useState(editing?.walletId ?? live.find(w => w.id === settings.defaultWalletId)?.id ?? live[0]?.id ?? "");
  const [date,setDate] = useState(editing ? dayOf(editing.date) : today);
  const [note,setNote] = useState(editing?.note ?? "");
  const [reveal,setReveal] = useState(false);
  const lock = useRef(false);
  const loans = person?.debts.filter(x => x.debt.direction === direction && (editing ? x.debt.id === loanId : x.info.status !== "closed")) ?? [];
  const selected = loans.find(x => x.debt.id === target);
  const remaining = editing && selected ? selected.debt.amount - selected.info.paid + editing.amount :
    target ? selected?.info.remaining ?? 0 : loans.reduce((total,x) => total + x.info.remaining,0);
  const [amount,setAmount] = useState(amountToInput(editing?.amount ?? (settings.hideAmounts ? 0 : remaining)));
  if (!person || !loans.length || (txId && !editing)) return <Sheet title={tr("Платёж")}><div className="p-5">{tr("Нет доступных займов")}</div></Sheet>;
  const mine = direction === "owed_to_me";
  const value = parseLoanAmount(amount);
  const fmt = (v:number) => settings.hideAmounts ? "••••" : formatMoney(v,{currency:person.currency});
  const {parts,rest} = splitRepayment(person,direction,value,target);
  const included = new Set(parts.map(part => part.debtId));
  const earliest = selected?.debt.date ?? loans.filter(x=>included.has(x.debt.id)).slice(-1)[0]?.debt.date ?? loans[0].debt.date;
  const warning = value>remaining ? tr("Больше остатка ({0})",fmt(remaining)) :
    !validLoanDates(date,undefined,today) || date < earliest ? tr("Дата платежа не может быть раньше займа или позже сегодняшнего дня.") :
    move && !live.some(w => w.id === walletId) ? tr("Выберите счёт.") :
    amount && !value ? tr("Введите положительную сумму с точностью до сотых.") : "";
  const valid = value > 0 && !warning && (!!editing || (!rest && !!parts.length));
  const reopen = () => {
    if (selected && selected.info.paid === selected.debt.amount && selected.debt.closedAt)
      useData.getState().setDebtClosed(selected.debt.id,false);
  };
  const save = () => {
    if (!valid || lock.current) return;
    lock.current = true;
    const when = editing ? date + "T" + (editing.date.slice(11,16) || "12:00") : date === today ? nowISO() : date+"T12:00";
    const wallet = move ? walletId : undefined;
    undoable(editing ? tr("Платёж изменён") : value === remaining ? tr("Долг закрыт") : tr("Платёж записан"), () => {
      const st = useData.getState();
      if (editing) {
        st.updateTransaction(editing.id,{amount:value,walletId:wallet,date:when,note:note.trim() || person.name});
        if (value < editing.amount) reopen();
      } else {
        for (const part of parts) st.payDebt(part.debtId,part.amount,wallet,when,note.trim());
      }
    });
    haptic("success");
    close();
  };
  return <Sheet tone="amber" title={editing ? tr("Изменить платёж") : settings.hideAmounts ? maskMoneyText(person.name) : person.name} ariaLabel={mine ? tr("Возврат долга") : tr("Платёж по долгу")}
    left={<SheetAction onClick={close}>{tr("Отмена")}</SheetAction>} right={<SheetAction strong disabled={!valid} onClick={save}>{tr("Готово")}</SheetAction>}>
    <div className="loan-form flex flex-col gap-4 pt-1">
      {!editing && loans.length>1 && <Group><FormRow label={tr("Заём")}>
        <select className={cn(inputCls,"text-right")} value={target} onChange={e => {setTarget(e.target.value); setAmount("");}}>
          <option value="">{tr("Сначала старые")}</option>
          {loans.map(({debt,info},i) => <option key={debt.id} value={debt.id}>{i+1} · {formatDate(debt.date)} · {fmt(info.remaining)} {settings.hideAmounts ? maskMoneyText(debt.note ?? "") : debt.note}</option>)}
        </select>
      </FormRow></Group>}
      <Group>
        <div className="px-4 py-3">
          <div className="text-footnote text-ink-2">{mine ? tr("Вам вернули") : tr("Вы вернули")} · {person.currency}</div>
          {settings.hideAmounts && !reveal && editing ? <button type="button" className="py-2 text-accent-ink" onClick={()=>setReveal(true)}>{tr("Показать сумму")}</button> :
            <input autoFocus aria-label={tr("Сумма")} inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0" className="loan-balance-input"/>}
          {warning ? <p role="alert" className="text-footnote text-negative">{warning}</p> :
            <p className="text-footnote text-ink-2">{tr("После возврата останется {0}",fmt(remaining-value))}</p>}
        </div>
        <FormRow label={tr("Когда")}>
          <input type="date" min={earliest} max={today} value={date} onChange={e=>setDate(e.target.value)} className={cn(inputCls,"text-right")}/>
        </FormRow>
      </Group>
      {!settings.hideAmounts && <div className="scroll-x flex gap-2 px-4">
        {[1,2,4].filter(f=>remaining>=f).map(f=>{
          const v = Math.round(remaining/f);
          return <Chip key={f} selected={value===v} onClick={()=>setAmount(amountToInput(v))}>
            {f===1 ? tr("Всё · {0}",fmt(v)) : f===2 ? tr("Половину · {0}",fmt(v)) : tr("Четверть · {0}",fmt(v))}
          </Chip>;
        })}
      </div>}
      {!editing && parts.length>1 && <div className="mx-5 text-footnote text-ink-2">
        <p className="mb-2">{tr("Распределится по займам")}</p>
        {parts.map(part=><div key={part.debtId} className="flex justify-between gap-2 py-1"><span>{formatDate(loans.find(x=>x.debt.id===part.debtId)!.debt.date,{year:"auto"})}</span><span>{fmt(part.amount)}</span></div>)}
      </div>}
      <Group footer={!live.length ? tr("Нет счёта в {0}. Платёж будет записан без движения денег.",person.currency) :
        move ? mine ? tr("Деньги поступят на выбранный счёт.") : tr("Деньги спишутся с выбранного счёта.") : tr("Только учёт: балансы кошельков не изменятся.")}>
        {!!live.length && <FormRow label={tr("Через кошелёк")}><Toggle label={tr("Через кошелёк")} checked={move} onChange={setMove}/></FormRow>}
        {move && <FormRow label={tr("Счёт")}><select className={cn(inputCls,"text-right")} value={walletId} onChange={e=>setWallet(e.target.value)}>
          {live.map(w=><option key={w.id} value={w.id}>{w.name} · {w.currency}</option>)}
        </select></FormRow>}
        <div className="px-4 py-3"><input placeholder={tr("Комментарий")} value={note} onChange={e=>setNote(e.target.value)} maxLength={120} className={inputCls}/></div>
      </Group>
      {editing && <Group><Row icon={Trash2} destructive title={tr("Удалить платёж")} onClick={()=>confirmDelete({
        title:tr("Удалить платёж?"),message:tr("Остаток долга и баланс счёта будут пересчитаны."),
        onConfirm:()=>{close();undoable(tr("Платёж удалён"),()=>{useData.getState().deleteTransaction(editing.id);reopen();});}
      })}/></Group>}
    </div>
  </Sheet>;
}
