import { DateMark, Facet } from "../../ui/Facet";
import { usePrivateText } from "../../ui/privateText";
import { useMemo, useRef, useState } from "react";
import { isIncomeDate, receiptAmounts } from "../../lib/incomeDraft";
import { IncomeStack } from "./IncomeStack";
import { IncomeTimeline } from "./IncomeTimeline";
import { CardThumb } from "../../ui/cardFace";
import { ReceiptEditor } from "./ReceiptEditor";
import { monthIncomes, type IncomeRow } from "../../lib/monthIncomes";
import "./allowance.css";
import "./income.css";
import { ChevronLeft, ChevronRight, Plus } from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { monthTitle, addMonths, addDays, dayOf, formatRelative, endOfMonth, formatDate, startOfMonth, todayKey } from "../../lib/dates";
import { haptic } from "../../lib/haptics";
import { planLeft, planSchedule } from "../../lib/plans";
import { amountToInput, formatMoney, parseBalance } from "../../lib/money";
import { activeWallets } from "../../lib/finance";
import { useData } from "../../store/store";
import { useAppData, useToday } from "../../store/hooks";
import { scheduledBetween } from "../../lib/analytics";
import type { ID, Plan } from "../../store/types";
import { nav, useUI } from "../../store/ui";
import { undoable } from "../../store/undo";
import { Money } from "../../ui/Money";
import { Chip, Group, Toggle, inputCls } from "../../ui/primitives";
import { DateField } from "../../ui/DateField";
import { uid } from "../../lib/id";
import { X, Pencil, Trash2, Repeat } from "../../ui/glyphs";
import { askRemovePlan } from "../plans/removePlan";
import { Sheet, SheetAction, useSheet } from "../../ui/Sheet";
import { tr } from "../../i18n/i18n";

export function useMonthIncomes() {
  const { plans, transactions, wallets, settings } = useAppData();
  const today = useToday();
  const month = useUI(s => s.incomeMonth) ?? startOfMonth(today);
  return useMemo(() => monthIncomes(plans, transactions, wallets, settings, month, today), [plans, transactions, wallets, settings, month, today]);
}

export function IncomeMonthNav({ compact = false, onChange }: { compact?: boolean; onChange?: () => void }) {
  const today = useToday();
  const current = startOfMonth(today);
  const selected = useUI(s => s.incomeMonth) ?? current;
  const go = (n: number) => {
    const target = n ? addMonths(selected, n, 1) : current;
    useUI.setState({ incomeMonth: target === current ? null : target });
    onChange?.();
    haptic();
  };
  return <div className={cn("income-month-nav", compact && "is-mini")}>
    <button type="button" aria-label={tr("Предыдущий месяц")} onClick={() => go(-1)}><ChevronLeft size={17} /></button>
    <button type="button" aria-label={tr("Текущий месяц")} disabled={selected === current} onClick={() => go(0)}>
      <span aria-live="polite">{monthTitle(selected)}</span>
      {!compact && selected !== current && <small>{tr("К текущему периоду")}</small>}
    </button>
    <button type="button" aria-label={tr("Следующий месяц")} onClick={() => go(1)}><ChevronRight size={17} /></button>
  </div>;
}

type IncomeMonth = ReturnType<typeof useMonthIncomes>;

function Settlement({ item, currency }: { item: Pick<IncomeRow, "advance" | "late" | "towardsFuture" | "towardsPast">; currency: string }) {
  const values = [
    [tr("Получено заранее"),item.advance],
    [tr("Получено позже"),item.late],
    [tr("В счёт будущих месяцев"),item.towardsFuture],
    [tr("За прошлые месяцы"),item.towardsPast]
  ] as const;
  return <>{values.map(([label,value]) => value > 0 && <div key={label} className="income-detail">
    <span>{label}</span><Money value={value} currency={currency} />
  </div>)}</>;
}

function IncomeSummary({ model, detail = false }: { model: IncomeMonth; detail?: boolean }) {
  const { received, expected, covered, surplus, left, next, estimate, missing, today, month, carry } = model;
  const { hideAmounts: hidden, baseCurrency: base } = useData(s => s.settings);
  const display = usePrivateText();
  const late = next && next.slot.date < today;
  const fmt = (n: number) => formatMoney(n, { currency: base });
  const upcoming = month > startOfMonth(today);
  const planned = model.rows.filter(row => row.slots.length);
  const pendingOnly = upcoming && !received;
  // Converted per-day amounts can round differently than the monthly ledger.
  // Show the exact coverage meter in those cases instead of recomputing totals.
  const chart = detail && !hidden && !model.overflow && expected > 0 && !missing.length &&
    model.rows.every(row => row.currency === base);
  return (
    <div className="income-summary">
      {!detail && <div className="text-headline font-semibold tracking-tight">{tr("Ожидаемый доход")}</div>}
      {model.overflow ? <p className="mt-2 text-warning">{tr("Сумма слишком велика для точного расчёта.")}</p> :
        (expected > 0 || received > 0) && <div className="income-target" data-curve={chart || undefined} data-planned={pendingOnly || undefined} data-advance={pendingOnly && model.advance > 0 || undefined}>
          <div className="income-numbers">
            <div className="min-w-0">
              <div className="income-accent text-subhead font-medium">{pendingOnly ? model.advance > 0 ? tr("Осталось получить") : tr("План на месяц") : tr("Получено за месяц")}</div>
              <Money key={month} value={pendingOnly ? model.advance > 0 ? left : expected : received} currency={base} variant="hero" className="income-amount cash-figure" />
            </div>
          </div>
          {!hidden && <>
            {chart && <IncomeTimeline model={model}/>}
            {(expected > 0 || surplus > 0) && <div className="income-progress">
              {expected > 0 && (left > 0 && covered > 0 && !surplus ? <span>
                {covered !== received && <>{tr("Зачтено {0}",fmt(covered))} </>}
                {estimate ? tr("из ≈ {0}",fmt(expected)) : tr("из {0}",fmt(expected))}
              </span> : !pendingOnly || model.advance > 0 ? <span>{tr("План")} · {estimate && "≈ "}{fmt(expected)}</span> : <span>{tr("Поступлений пока нет")}</span>)}
              {surplus > 0 && surplus === received - expected && <span className="income-extra">{tr("+{0} сверх", fmt(surplus))}</span>}
              {left > 0 && !pendingOnly && <strong>{tr("Осталось {0}",fmt(left))}</strong>}
            </div>}
            {!chart && expected > 0 && covered > 0 && left > 0 && <IncomeStack expected={expected} covered={covered} />}
            <Settlement item={model} currency={base} />
          </>}
        </div>}
      {detail && planned.length > 1 && !model.overflow &&
        <div className="income-breakdown">
          <h4>{tr("План на месяц")}</h4>
          {planned.map(({plan,slots,expected:amount,currency}) =>
            <div className="income-detail" key={plan.id}>
              <span>{display(plan.title)} · {formatDate(slots[0].date,{year:"never"})}
                {slots.length > 1 && " – " + formatDate(slots[slots.length - 1].date,{year:"never"})}</span>
              <Money value={amount} currency={currency}/>
            </div>)}
        </div>}
      {!planned.length && <p className="mt-2 text-subhead text-ink-2">{tr("Ничего не запланировано")}</p>}
      {!!missing.length && !hidden && <p className="mt-2 text-footnote text-warning">{tr("без {0} — нет курса", missing.join(", "))}</p>}
      {carry && <p className="mt-2 text-footnote text-warning">{tr("Прошлые месяцы не входят в итог")}</p>}
      {next && !detail && <div className="income-next">
        <DateMark date={next.slot.date} tone={late ? "amber" : "red"} size={42}/>
        <div className="min-w-0 flex-1">
          <div className="truncate text-subhead font-semibold">{display(next.plan.title)}{next.slot.label ? " · " + display(next.slot.label) : ""}</div>
          <div className={cn("mt-0.5 text-footnote", late ? "text-warning" : "text-ink-2")}>
            {formatDate(next.slot.date,{year:"auto"})} · {late ? tr("ещё не пришло") : formatRelative(next.slot.date)}
          </div>
        </div>
        <Money value={next.slot.left} currency={next.currency} className="max-w-[43%] text-right text-callout font-semibold" />
      </div>}
    </div>
  );
}

export function IncomeCard() {
  const model = useMonthIncomes();
  const { next, list, today, month } = model;
  const later = month > startOfMonth(today);
  return (
    <section className="income-surface cash36-hero mx-4 mt-4" aria-label={tr("Доходы месяца")}>
      <IncomeMonthNav />
      {list.length ? <button type="button" onClick={() => nav.sheet("incomes")} className="block w-full text-left">
        <IncomeSummary model={model} />
      </button> : <button type="button" onClick={() => nav.sheet("plan", { kind: "income", date: month === startOfMonth(today) ? today : month })} className="flex min-h-11 w-full items-center gap-3 text-left text-callout font-semibold">
        <span className="income-date"><Plus size={18}/></span>{tr("Ожидаемый доход — зарплата, аванс")}
      </button>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {later && list.length === 1 && <button type="button" className="income-primary" onClick={() => nav.sheet("plan", {editId:list[0].id})}>
          <Pencil size={16}/>{tr("Изменить план")}
        </button>}
        {next && !later && <button type="button" onClick={() => { haptic(); nav.sheet("receive", { planId: next.plan.id, slotId: next.slot.id }); }} className="income-primary">
          <Plus size={16} />{tr("Получил часть")}
        </button>}
        <button type="button" onClick={() => nav.sheet("incomes")} className="tile flex min-h-11 flex-1 items-center justify-center gap-1 rounded-[14px] px-3 text-subhead font-semibold">
          {tr("Все доходы")}<ChevronRight size={14} className="text-ink-2" />
        </button>
      </div>
    </section>
  );
}

/** All income plans of the month: each as a schedule by date, what has come in and where, and what is still to come. */
export function IncomesSheet() {
  const { close } = useSheet();
  const [filter, setFilter] = useState<"all" | "planned" | "done">("all");
  const model = useMonthIncomes();
  const { list, rows, today, month } = model;
  const state = (row: IncomeRow) => row.left || row.overdue.length ? "planned" : "done";
  const shown = rows.filter(row => filter === "all" || state(row) === filter);
  const base = useData((s) => s.settings.baseCurrency);
  const display = usePrivateText();
  const data = useAppData();
  const regular = useMemo(() => scheduledBetween(data, month < today ? today : month, endOfMonth(month), false).items.filter((i) => i.kind === "income" && i.source === "recurring"), [data, today, month]);

  const makeMonthly = (p: Plan) => {
    const st = useData.getState();
    st.updatePlan(p.id, { repeat: "month", seriesId: p.seriesId ?? p.id });
    const made = st.rollPlans(today).filter(id => useData.getState().plans.some(other => other.id === id && other.seriesId === (p.seriesId ?? p.id)));
    haptic("success");
    nav.toast(made.length ? tr("«{0}» будет каждый месяц — следующий уже в плане", display(p.title)) : tr("«{0}» будет каждый месяц", display(p.title)), { tone: "positive" });
  };

  return (
    <Sheet tall tone="mint" className="pulse-month" title={tr("Доходы месяца")} ariaLabel={tr("Доходы месяца")} right={<SheetAction strong onClick={close}>{tr("Готово")}</SheetAction>}>
      <div className="mx-4 mb-2"><IncomeMonthNav onChange={() => setFilter("all")}/></div>
      <section className="income-surface cash36-hero mx-4">
        <IncomeSummary model={model} detail />
        {!list.length && <div className="mt-3 max-w-[85%] text-subhead text-ink-2">
          {tr("Добавьте ближайшую выплату. Дату и сумму можно изменить позже.")}
        </div>}
      </section>
      <div className="income-toolbar">
        <button type="button" className="income-primary" onClick={() => nav.sheet("plan", { kind: "income", date: month === startOfMonth(today) ? today : month })}>
          <Facet name="money" size={24} tone="mint"/>{tr("Ожидаемый доход")}<Plus size={17}/>
        </button>
      </div>
      {(list.length > 1 || filter !== "all") && <div className="income-shortcuts scroll-x">
        {([["all",tr("Все")],["planned",tr("Жду")],["done",tr("Закрыто")]] as const).map(([key,label]) =>
          <button type="button" key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label} · {key === "all" ? list.length : rows.filter(row => state(row) === key).length}</button>)}
      </div>}
      {!shown.length && !!list.length && <button type="button" className="mx-4 min-h-11 text-subhead text-ink-2" onClick={() => setFilter("all")}>{tr("Нет совпадений")} · {tr("Показать все")}</button>}
      <div className="mt-4 flex flex-col gap-3 px-4">
        {shown.map(row => <PlanIncome key={row.plan.id} row={row} solo={rows.length === 1 && base === row.currency} month={month} today={today} makeMonthly={makeMonthly}/>)}
      </div>
      {regular.length > 0 && (
        <div className="mt-5">
          <Group header={tr("Придут сами")} footer={tr("Регулярные поступления записываются в свой день и уже учтены в прогнозе.")}>
            {regular.map((r, i) => (
              <div key={`${r.title}-${i}`} className="flex items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-callout">{display(r.title)}</span>
                  <span className="block text-caption text-ink-2">{formatDate(r.date)}</span>
                </span>
                <Money value={r.amount} currency={base} sign="always" tone="positive" className="text-callout font-semibold" />
              </div>
            ))}
          </Group>
        </div>
      )}
    </Sheet>
  );
}

function PlanIncome({row, solo, month, today, makeMonthly}: {
  row: IncomeRow; solo:boolean; month: string; today: string; makeMonthly: (plan: Plan) => void;
}) {
  const {plan:p, slots, receipts, overdue, received, expected, currency, surplus, left} = row;
  const display = usePrivateText();
  const wallets = useData(s => s.wallets);
  const hidden = useData(s => s.settings.hideAmounts);
  const wname = (id?: ID) => wallets.find(w => w.id === id)?.name;
  const fmt = (n: number) => formatMoney(n,{currency});
  const pending = p.status === "planned";
  const next = pending ? slots.find(slot => slot.left > 0) ?? overdue[0] : undefined;
  const crossMonth = p.parts?.some(part => startOfMonth(part.date) !== month);
  // Only fold exact duplicates. The local-currency amount, open arrears,
  // waived balances and cross-period allocations must stay explicit.
  const compact = solo && !hidden && !row.invalid && !overdue.length && !crossMonth &&
    expected > 0 && (pending || row.covered === expected) && !row.advance && !row.late &&
    !row.towardsFuture && !row.towardsPast;
  const actual = receipts.filter(t => startOfMonth(dayOf(t.date)) === month);
  const other = receipts.filter(t => startOfMonth(dayOf(t.date)) !== month);
  const payment = (t: (typeof receipts)[number]) => {
    const date = formatDate(dayOf(t.date),{year:"auto"});
    const account = wallets.find(w => w.id === t.walletId);
    const wallet = display(account?.name ?? "—");
    return <button key={t.id} type="button" className="income-post"
      onClick={() => nav.sheet("receive",{planId:p.id,editReceiptId:t.id})}>
      {account && !hidden && <CardThumb look={account}/>}
      <span className="min-w-0 flex-1">
        <span className="block text-subhead font-medium">{wallet}</span>
        <span className="block text-footnote text-ink-2">{date}</span>
        {t.note && t.note !== p.title && <span className="block truncate text-caption text-ink-2">{display(t.note)}</span>}
      </span>
      <Money value={t.amount} currency={currency} sign="always" tone="positive" className="text-subhead font-semibold"/>
      <span className="sr-only">{tr("Править зачисление")}</span><Pencil size={15} className="shrink-0 text-ink-2"/>
    </button>;
  };
  return <section className="panel income-plan rounded-[22px] p-4">
    <div className="red-salary-head flex items-center gap-3">
      <DateMark date={next?.date ?? slots[0]?.date ?? p.date} size={40}/>
      <div className="min-w-0 flex-1">
        <h3 className="text-headline font-semibold tracking-tight">{display(p.title)}</h3>
        <div className="mt-1 text-footnote text-ink-2">
          {display(wname(p.walletId) ?? currency)}
          {compact && slots.length === 1 && !p.parts?.length && <span className="inline-block"> · {tr("План")} {formatDate(slots[0].date,{year:"auto"})}</span>}
          {p.estimate && pending && <> · ≈ {tr("приблизительно")}</>}
          {p.repeat === "month" && <> · {tr("каждый месяц")}</>}
        </div>
      </div>
      <button type="button" onClick={() => nav.sheet("plan",{editId:p.id})}
        className="income-edit-plan" aria-label={tr("Изменить «{0}»",display(p.title))}>{tr("Изменить план")}</button>
    </div>
    {p.note && <p className="mt-2 text-footnote text-ink-2">{display(p.note)}</p>}
    {row.invalid ? <p role="status" className="mt-2 text-warning">{tr("Сумма слишком велика для точного расчёта.")}</p> :
      compact ? <span className="sr-only">{received ? tr("Получено {0}",fmt(received)) : tr("Поступлений пока нет")}</span> :
      <div className="income-total">
        <div className="flex flex-wrap items-baseline justify-between gap-1">
          <strong>{hidden ? tr("Сумма скрыта") : received ? tr("Получено {0}",fmt(received)) : tr("Поступлений пока нет")}</strong>
          {!hidden && surplus > 0 && <span className="text-footnote text-positive">{tr("+{0} сверх",fmt(surplus))}</span>}
        </div>
        {expected > 0 && <div className="income-detail">
          <span>{slots.length === 1 && !p.parts?.length ? <>{hidden ? tr("Выплаты") : tr("План")} · {formatDate(slots[0].date,{year:"auto"})}</> : tr("План на месяц")}</span>
          <Money value={expected} currency={currency}/>
        </div>}
        {!hidden && <>
          <Settlement item={row} currency={currency}/>
          {left > 0 && left !== expected && <div className="mt-2 text-subhead font-semibold">{tr("Осталось {0}",fmt(left))}</div>}
          {!pending && row.covered < expected && <p className="mt-1 text-footnote text-ink-2">{tr("План закрыт")}</p>}
        </>}
      </div>}
    {!!actual.length && <div className="income-ledger">
      <h4>{tr("Поступления за месяц")}</h4>
      {actual.map(payment)}
    </div>}
    {!!other.length && <details className="income-ledger income-other">
      <summary>{tr("Поступления в другие месяцы")} · {other.length}</summary>
      {other.map(payment)}
    </details>}
    {((p.parts?.length && slots.length > 0) || overdue.length > 0) && <div className="income-ledger">
      <h4>{tr("Выплаты")} · {tr("План")}</h4>
      {[...slots,...overdue].map(x => {
        const late = x.left > 0 && x.date < today && pending;
        const outside = x.date < month;
        return <button key={x.id} type="button" disabled={!x.left || !pending || row.invalid}
          className="income-portion" onClick={() => nav.sheet("receive",{planId:p.id,slotId:x.id})}>
          <span className="min-w-0 flex-1">
            <span className="block text-subhead">
              {x.label && <span className="font-semibold">{display(x.label)} · </span>}
              {formatDate(x.date,{year:"auto"})}
            </span>
            <span className={cn("block text-footnote",late ? "text-warning" : "text-ink-2")}>
              {outside ? tr("За прошлые месяцы") : !x.left ? tr("План выполнен") : !pending ? tr("План закрыт")
                : x.state === "partial" ? hidden ? tr("Часть записана") :
                  row.advance || row.late ? tr("Осталось {0}",fmt(x.left)) : tr("пришло {0}, ждём ещё {1}",fmt(x.got),fmt(x.left))
                : late ? tr("ещё не пришло") : tr("ожидается")}
            </span>
          </span>
          <Money value={x.amount} currency={currency} className="text-subhead font-semibold"/>
          {!!x.left && pending && <ChevronRight className="text-ink-2 shrink-0" size={14}/>}
        </button>;
      })}
    </div>}
    {!row.invalid && next && <div className="income-actions">
      <button type="button" className="income-primary" onClick={() => nav.sheet("receive",{planId:p.id,slotId:next.id})}>{tr("Получил часть")}</button>
      {!crossMonth && <button type="button" className="income-secondary" onClick={() => nav.sheet("receive",{planId:p.id,whole:true})}>{tr("Получил всё")}</button>}
    </div>}
    {!row.invalid && !pending && <div className="income-actions">
      <button type="button" className="income-secondary" onClick={() => nav.sheet("receive",{planId:p.id,extra:true})}>
        <Plus size={16}/>{tr("Добавить зачисление")}
      </button>
    </div>}
    <div className="income-tools">
      {p.repeat !== "month" && <button type="button" onClick={() => makeMonthly(p)}>
        <Repeat size={15}/>{tr("Повторять каждый месяц")}
      </button>}
      <button type="button" onClick={() => askRemovePlan(p)} aria-label={tr("Удалить «{0}»",display(p.title))}>
        <Trash2 size={16}/>{tr("Удалить")}
      </button>
    </div>
  </section>;
}

type ReceiptProps = { planId: ID; slotId?: string; whole?: boolean; editReceiptId?: ID; extra?: boolean };

export function ReceiveSheet(props: ReceiptProps) {
  if (props.editReceiptId || props.extra) return <ReceiptEditor {...props} />;
  return <RecordReceipt {...props}/>;
}

function RecordReceipt({ planId, slotId, whole }: ReceiptProps) {
  const { close } = useSheet();
  const [distribute, setDistribute] = useState(false);
  const plan = useData((s) => s.plans.find((p) => p.id === planId));
  const txs = useData((s) => s.transactions);
  const wallets = useData((s) => s.wallets);
  const hidden = useData((s) => s.settings.hideAmounts);
  const display = usePrivateText();
  const defaultWalletId = useData((s) => s.settings.defaultWalletId);
  const base = useData(s => s.settings.baseCurrency);
  const cur = wallets.find(w => w.id === plan?.walletId)?.currency ?? base;
  const live = activeWallets(wallets).filter(w => w.currency === cur);
  const busy = useRef(false);
  const slots = plan ? planSchedule(plan, txs) : [];
  const open = slots.filter((x) => x.left > 0);
  const first = open.find((x) => x.id === slotId) ?? open[0];
  const [partId, setPartId] = useState<string | undefined>(first?.id);
  const initialPlan = useRef(plan);
  const slot = slots.find((x) => x.id === partId);
  const planRest = plan ? planLeft(plan, txs) : 0;
  const startWallet = live.find(w => w.id === plan?.walletId)?.id ?? live.find(w => w.id === defaultWalletId)?.id ?? live[0]?.id ?? "";
  const toBuf = (v: number) => (v ? amountToInput(v).replace(/\s/g, "").replace(",", ".") : "");
  const [lines, setLines] = useState<Array<{ key: string; walletId: ID; buf: string }>>([{ key: "l0", walletId: startWallet, buf: hidden ? "" : toBuf(whole ? planRest : first?.left ?? planRest) }]);
  const [date, setDate] = useState(todayKey());
  if (!plan) return <Sheet title={tr("Доходы месяца")} right={<SheetAction onClick={close}>{tr("Готово")}</SheetAction>}><p className="px-5">{tr("План недоступен")}</p></Sheet>;
  const read = (buf: string) => parseBalance(buf) ?? 0;
  const checked = receiptAmounts(lines, live, cur, plan.amount - planRest);
  const total = checked ?? 0;
  const goal = whole ? planRest : slot?.left ?? planRest;
  const remaining = goal - lines.slice(0,-1).reduce((sum,line) => sum + read(line.buf), 0);
  const fmt = (v: number) => formatMoney(v, { currency: cur });
  const valid = plan.status === "planned" && planRest > 0 && isIncomeDate(date) && date <= todayKey() && checked !== null && (whole || !!slot?.left);
  const over = total > planRest;
  const setLine = (key: string, patch: Partial<{ walletId: ID; buf: string }>) => setLines((l) => l.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const pick = (id: string) => {
    setPartId(id);
    const x = slots.find((y) => y.id === id);
    if (x && lines.length === 1) setLine(lines[0].key, { buf: hidden ? "" : toBuf(x.left) });
  };
  const splitAccounts = () => {
    const other = live.find(w => !lines.some(l => l.walletId === w.id))?.id;
    if (!other) return;
    setLines((l) => [...l, { key: uid("l"), walletId: other, buf: "" }]);
  };

  const save = () => {
    if (!valid || busy.current) return;
    const fresh = useData.getState();
    if (initialPlan.current !== plan || fresh.plans.find(x => x.id === planId) !== plan || fresh.transactions !== txs || fresh.wallets !== wallets) {
      nav.toast(tr("План изменился. Откройте его заново."));
      return;
    }
    busy.current = true;
    const when = date === todayKey() ? undefined : `${date}T12:00`;
    let saved: string | undefined;
    undoable(total >= planRest ? tr("Доход получен") : tr("Часть записана"), () => {
      saved = useData.getState().receivePlan(plan.id, read(lines[0].buf), {
        walletId: lines[0].walletId, date: when, partId: !whole && plan.parts?.length ? partId : undefined,
        additional: lines.slice(1).map(l => ({ walletId: l.walletId, amount: read(l.buf) }))
      });
    });
    if (!saved) {
      busy.current = false;
      nav.toast(tr("Поступление не записано. Проверьте сумму и счёт."));
      return;
    }
    haptic("success");
    if (distribute && !hidden && lines.length === 1) nav.allocation(saved);
    else close();
  };

  return (
    <Sheet tall tone="mint" className="income-receipt" title={display(plan.title)} ariaLabel={tr("Получил часть")} left={<SheetAction onClick={close}>{tr("Отмена")}</SheetAction>} right={<SheetAction strong disabled={!valid} onClick={save}>{tr("Готово")}</SheetAction>}>
      <div className="flex flex-col gap-4 pt-1">
        <div className="income-surface cash36-hero mx-4">
          <div className="income-numbers">
            <div className="min-w-0">
          <div className="income-accent text-subhead font-medium">{tr("Осталось получить")}</div>
          <Money value={goal} currency={cur} variant="hero" className="income-amount" />
          {slot && !whole && <div className="mt-1 text-footnote text-ink-2">{slot.label && display(slot.label) + " · "}{formatDate(slot.date)}</div>}
            </div>

          </div>
          {!hidden && <IncomeStack expected={plan.amount} covered={Math.max(0,plan.amount - planRest)} />}
          {!live.length && <p className="mt-2 text-footnote text-warning">{tr("Нет доступного счёта в {0}", cur)}</p>}
        </div>
        {!whole && plan.parts?.length && open.length > 1 ? (
          <div>
            <div className="section-label px-5 pb-2">{tr("Какая выплата")}</div>
            <div className="scroll-x flex gap-2 px-4" role="radiogroup" aria-label={tr("Какая выплата")}>
              {open.map((x) => (
                <Chip key={x.id} selected={partId === x.id} onClick={() => pick(x.id)}>
                  {x.label ? `${display(x.label)} · ` : ""}
                  {formatDate(x.date)}
                </Chip>
              ))}
            </div>
            {!hidden && slot && <div className="px-5 pt-1.5 text-caption text-ink-3">{tr("Ждали {0}, осталось {1}", fmt(slot.amount), fmt(slot.left))}</div>}
          </div>
        ) : null}

        <div>
          <div className="section-label px-5 pb-2">{lines.length > 1 ? tr("Сколько и куда") : tr("Сколько пришло")}</div>
          <div className="flex flex-col gap-2 px-4">
            {lines.map((l, i) => (
              <div key={l.key} className="panel rounded-[18px] p-3" role="group" aria-label={tr("Приход {0}", i + 1)}>
                <div className="flex items-center gap-2">
                  <span className="tile flex h-11 min-w-0 flex-1 items-center rounded-[14px] px-3">
                    <input autoFocus={i === 0} inputMode="decimal" aria-label={tr("Сумма прихода {0}", i + 1)} value={l.buf} onChange={(e) => setLine(l.key, { buf: e.target.value })} placeholder="0" className={cn(inputCls, "text-right text-title-3 font-bold tnum")} />
                  </span>
                  {lines.length > 1 && (
                    <button type="button" aria-label={tr("Убрать приход {0}", i + 1)} onClick={() => setLines((x) => x.filter((y) => y.key !== l.key))} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-3 active:bg-surface-3">
                      <X size={16} />
                    </button>
                  )}
                </div>
                {i === lines.length - 1 && !hidden && remaining > 0 && remaining !== read(l.buf) && lines.slice(0,-1).every(line => read(line.buf) > 0) && <button type="button" onClick={() => setLine(l.key,{buf:toBuf(remaining)})} className="flex min-h-11 flex-wrap items-center gap-2 text-subhead font-semibold text-positive">
                  {tr("Подставить остаток")} <Money value={remaining} currency={cur} />
                </button>}
                <div className="scroll-x mt-2 flex gap-1.5" role="radiogroup" aria-label={i === 0 ? tr("Куда пришли деньги") : tr("Куда пришли деньги {0}", i + 1)}>
                  {live.filter(w => w.id === l.walletId || !lines.some(line => line.walletId === w.id)).map((w) => (
                    <Chip key={w.id} selected={l.walletId === w.id} onClick={() => setLine(l.key, { walletId: w.id })}>
                      {display(w.name)}
                    </Chip>
                  ))}
                </div>
              </div>
            ))}
            {live.length > lines.length && <button type="button" onClick={splitAccounts} className="flex min-h-11 items-center px-2 py-2 justify-center gap-2 rounded-[14px] border border-dashed border-line-strong text-subhead font-semibold text-ink-2 active:bg-surface-press">
              <Plus size={15} className="shrink-0" strokeWidth={2.4} />
              {lines.length > 1 ? tr("Ещё счёт") : tr("Разделить по счетам — часть на карту, часть наличными")}
            </button>}
          </div>
        </div>

        <div className="px-4">
          <div className="section-label px-1 pb-2">{tr("Когда")}</div>
          <div className="flex flex-wrap items-center gap-2">
            <Chip selected={date === todayKey()} onClick={() => setDate(todayKey())}>{tr("Сегодня")}</Chip>
            <Chip selected={date === addDays(todayKey(), -1)} onClick={() => setDate(addDays(todayKey(), -1))}>{tr("Вчера")}</Chip>
            <DateField label={tr("Дата прихода")} value={date} max={todayKey()} onChange={setDate} />
          </div>
        </div>

        {!hidden && lines.length === 1 && <div className="mx-5 flex min-h-11 items-center justify-between gap-3 text-subhead">
          {tr("Распределить после добавления")}
          <Toggle checked={distribute} onChange={setDistribute} label={tr("Распределить после добавления")} />
        </div>}
        {!valid && !!live.length && <p role="status" className="mx-5 text-footnote text-warning">
          {plan.status !== "planned" ? tr("Доход получен") : date > todayKey() || !isIncomeDate(date) ? tr("Укажите дату не позднее сегодняшней.") : tr("Введите положительную сумму для каждого счёта.")}
        </p>}
        {valid && <div className="mx-4 flex flex-wrap items-center justify-between rounded-[16px] px-4 py-3" style={{ background: "color-mix(in srgb, var(--positive) 12%, transparent)" }}>
          <span className="text-subhead text-ink-2">{tr("Итого придёт")}</span>
          <Money value={total} currency={cur} sign="always" tone="positive" className="text-headline font-bold" />
        </div>}
        {valid && !hidden && <p className="-mt-1 px-6 text-center text-footnote text-ink-3">
          {over ? tr("Сверх плана поступит {0}. Ожидание закроется.", fmt(total - planRest)) : !whole && total > goal && total < planRest ? tr("Ещё {0} зачтётся в другие выплаты.", fmt(total - goal)) : total >= planRest && total > 0 ? tr("Это весь остаток — доход будет отмечен полученным.") : tr("Остальное ({0}) останется в ожидании: прогноз учтёт только его.", fmt(Math.max(0, planRest - total)))}
        </p>}
      </div>
    </Sheet>
  );
}

export type { Plan };
