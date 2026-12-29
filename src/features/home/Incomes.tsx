import { usePrivateText } from "../../ui/privateText";
import { useMemo, useRef, useState } from "react";
import { isIncomeDate, receiptAmounts } from "../../lib/incomeDraft";
import { IncomeStack } from "./IncomeStack";
import { monthIncomes, postedPlanIncomes } from "../../lib/monthIncomes";
import "./allowance.css";
import "./income.css";
import { ArrowDownLeft, CalendarDays, Clock, Check, ChevronLeft, ChevronRight, Plus } from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { monthTitle, addMonths, addDays, dayOf, formatRelative, endOfMonth, formatDate, startOfMonth, todayKey } from "../../lib/dates";
import { haptic } from "../../lib/haptics";
import { nextSlot, planLeft, planReceived, planSchedule, planSurplus } from "../../lib/plans";
import { amountToInput, formatMoney, formatShare, parseBalance } from "../../lib/money";
import { activeWallets } from "../../lib/finance";
import { useData } from "../../store/store";
import { useAppData, useToday } from "../../store/hooks";
import { scheduledBetween } from "../../lib/analytics";
import type { ID, Plan } from "../../store/types";
import { nav, useUI } from "../../store/ui";
import { undoable } from "../../store/undo";
import { Money } from "../../ui/Money";
import { Chip, Group, ProgressBar, Toggle, inputCls } from "../../ui/primitives";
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
      {!compact && selected !== current && <small>{tr("Текущий месяц")}</small>}
    </button>
    <button type="button" aria-label={tr("Следующий месяц")} onClick={() => go(1)}><ChevronRight size={17} /></button>
  </div>;
}

function IncomeSummary({ model }: { model: ReturnType<typeof useMonthIncomes> }) {
  const { received, expected, covered, surplus, left, next, estimate, missing, today, month, carry } = model;
  const { hideAmounts: hidden, baseCurrency: base } = useData(s => s.settings);
  const display = usePrivateText();
  const late = next && next.slot.date < today;
  const amount = formatMoney(expected, { currency: base });
  return (
    <div className="income-summary">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="inline-flex items-center gap-2 text-headline font-semibold tracking-tight"><ArrowDownLeft size={19} className="income-accent" />{tr("Ожидаемый доход")}</span>
        {!hidden && !!surplus && <Check size={18} className="income-accent" />}
      </div>
      {model.overflow && <p className="mt-2 text-warning">{tr("Сумма слишком велика для точного расчёта.")}</p>}
      {!model.overflow && expected > 0 && <div className="income-target">
        <div className="income-numbers">
          <div className="min-w-0">
            <div className="income-accent text-footnote font-medium">{left ? tr("Осталось получить") : tr("Получено")}</div>
            <Money key={month} value={left || received} currency={base} variant="hero" privacy className="income-amount cash-figure" />
            {!hidden && surplus > 0 && <span className="income-extra">{tr("+{0} сверх", formatMoney(surplus, { currency:base }))}</span>}
          </div>
          {!hidden && <IncomeStack key={month} expected={expected} covered={covered} surplus={surplus} />}
        </div>
        {!hidden && <>
          <div className="income-progress text-footnote text-ink-2">
            {left > 0 && <span className="font-semibold text-positive">{tr("Получено {0}", formatMoney(received, { currency:base }))}</span>}
            {received > expected && !left
              ? <span>{tr("План")} · {amount}</span>
              : <span>{estimate ? tr("из ≈ {0}", amount) : tr("из {0}", amount)}</span>}
            <span className="num font-semibold text-positive">{formatShare(received / expected, received > expected ? 1 : 0)}</span>
          </div>
          <div className="income-meter" aria-hidden="true">
            <span style={{width:100 * covered / (expected + surplus) + "%"}} />
            {surplus > 0 && <i style={{width:100 * surplus / (expected + surplus) + "%"}}/>}
          </div>
        </>}
      </div>}
      {!!missing.length && !hidden && <p className="mt-2 text-footnote text-warning">{tr("без {0} — нет курса", missing.join(", "))}</p>}
      {carry && <p className="mt-2 text-footnote text-warning">{tr("Прошлые месяцы не входят в итог")}</p>}
      {next && <div className="income-next">
        <span className={cn("income-date", late && "income-late")}>{late ? <Clock size={17} /> : <CalendarDays size={17} />}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-subhead font-semibold">{display(next.plan.title)}{next.slot.label ? " · " + display(next.slot.label) : ""}</div>
          <div className={cn("mt-0.5 text-footnote", late ? "text-warning" : "text-ink-2")}>
            {formatDate(next.slot.date)} · {late ? tr("ещё не пришло") : formatRelative(next.slot.date)}
          </div>
        </div>
        <Money value={next.slot.left} currency={next.currency} privacy className="max-w-[43%] text-right text-callout font-semibold" />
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
          <Pencil size={16}/>{tr("Изменить")}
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
  const { list, today, month } = model;
  const shown = list.filter(plan => filter === "all" || plan.status === filter);
  const transactions = useData(s => s.transactions);
  const txs = useMemo(() => postedPlanIncomes(transactions, today), [transactions, today]);
  const wallets = useData((s) => s.wallets);
  const base = useData((s) => s.settings.baseCurrency);
  const hidden = useData((s) => s.settings.hideAmounts);
  const display = usePrivateText();
  const wname = (id?: ID) => wallets.find((w) => w.id === id)?.name;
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
    <Sheet tall tone="mint" title={tr("Доходы месяца")} ariaLabel={tr("Доходы месяца")} right={<SheetAction strong onClick={close}>{tr("Готово")}</SheetAction>}>
      <div className="mx-4 mb-2"><IncomeMonthNav onChange={() => setFilter("all")}/></div>
      <section className="income-surface cash36-hero mx-4">
        <IncomeSummary model={model} />
        {!list.length && <div className="mt-3 max-w-[85%] text-subhead text-ink-2">
          <strong className="mb-1 block">{tr("Ничего не запланировано")}</strong>
          {tr("Добавьте ближайшую выплату. Дату и сумму можно изменить позже.")}
        </div>}
      </section>
      <div className="income-toolbar">
        <button type="button" className="income-primary" onClick={() => nav.sheet("plan", { kind: "income", date: month === startOfMonth(today) ? today : month })}>
          <Plus size={17} />{tr("Ожидаемый доход")}
        </button>
      </div>
      {(list.length > 1 || filter !== "all") && <div className="income-shortcuts scroll-x">
        {([["all",tr("Все")],["planned",tr("Жду")],["done",tr("Получено")]] as const).map(([key,label]) =>
          <button type="button" key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label} · {key === "all" ? list.length : list.filter(p => p.status === key).length}</button>)}
      </div>}
      {!shown.length && !!list.length && <button type="button" className="mx-4 min-h-11 text-subhead text-ink-2" onClick={() => setFilter("all")}>{tr("Нет совпадений")} · {tr("Показать все")}</button>}
      {shown.some(p => p.parts?.some(part => startOfMonth(part.date) !== month)) && <p className="mt-3 px-5 text-footnote text-ink-2">{tr("Вверху только выплаты за месяц. Ниже весь график.")}</p>}

      <div className="mt-5 flex flex-col gap-3 px-4">
        {shown.map((p) => {
          const currency = wallets.find(w => w.id === p.walletId)?.currency ?? base;
          const got = planReceived(p, txs);
          const left = planLeft(p, txs);
          const slots = planSchedule(p, txs);
          const parts = txs.filter((t) => t.planId === p.id).sort((a, b) => (a.date < b.date ? -1 : 1));
          const next = nextSlot(p, txs);
          const surplus = planSurplus(p, txs);
          return (
            <section key={p.id} className="panel income-plan rounded-[22px] p-4">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-positive-soft text-positive">
                  {p.status === "done" ? <Check size={18} /> : <CalendarDays size={18} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-headline font-semibold">{display(p.title)}</span>
                  <span className="block truncate text-caption text-ink-2">{display(wname(p.walletId) ?? currency)}</span>
                  <span className="mt-0.5 flex flex-wrap gap-1">
                    {p.status === "done" && got >= p.amount && <span className="rounded-full bg-positive-soft px-2 py-0.5 text-caption font-semibold text-positive">{tr("получено")}</span>}
                    {p.estimate && p.status === "planned" && <span className="rounded-full bg-warning-soft px-2 py-0.5 text-caption font-semibold text-warning">≈ {tr("приблизительно")}</span>}
                    {p.repeat === "month" && <span className="tile rounded-full px-2 py-0.5 text-caption font-semibold text-ink-2">{tr("каждый месяц")}</span>}
                  </span>
                </span>
                <span className="max-w-[42%] text-right">
                  <Money value={p.amount} currency={currency} className="block text-callout font-semibold" />
                  {!hidden && surplus > 0 && <span className="block text-caption font-semibold text-positive">{tr("+{0} сверх", formatMoney(surplus, { currency }))}</span>}
                </span>
              </div>
              {p.note && <p className="mt-2 text-footnote text-ink-2">{display(p.note)}</p>}
              <div className="mt-2 flex flex-wrap gap-1.5">
                <button type="button" onClick={() => nav.sheet("plan", { editId: p.id })} className="tile flex h-8 items-center gap-1.5 rounded-full px-3 text-footnote font-semibold" aria-label={tr("Изменить «{0}»", display(p.title))}>
                  <Pencil size={13} />
                  {tr("Изменить")}
                </button>
                <button type="button" onClick={() => askRemovePlan(p)} className="tile flex h-8 items-center gap-1.5 rounded-full px-3 text-footnote font-semibold text-negative" aria-label={tr("Удалить «{0}»", display(p.title))}>
                  <Trash2 size={13} />
                  {tr("Удалить")}
                </button>
              </div>
              {!hidden && <>
                <ProgressBar className="mt-3" value={p.amount ? got / p.amount : 0} tone="positive" height={7} />
                <div className="mt-1.5 flex flex-wrap justify-between gap-x-2 text-caption text-ink-2">
                  <span>{tr("Получено {0}", formatMoney(got, { currency }))}</span>
                  <span>{p.status === "planned" ? tr("Осталось {0}", formatMoney(left, { currency })) : ""}</span>
                </div>
              </>}

              <div className="mt-2.5 border-t border-[var(--line)] pt-1">
                <div className="pb-0.5 pt-1.5 text-caption font-semibold uppercase tracking-[0.08em] text-ink-3">{tr("Выплаты")}</div>
                {slots.map((x) => {
                  const late = x.left > 0 && x.date < today && p.status === "planned";
                  return (
                    <button
                      key={x.id}
                      type="button"
                      disabled={x.left === 0 || p.status !== "planned"}
                      onClick={() => nav.sheet("receive", { planId: p.id, slotId: x.id })}
                      className="income-portion flex w-full items-center gap-2.5 py-2 text-left disabled:opacity-100"
                    >
                      <span className={cn("income-date font-semibold tnum", (late || x.state === "partial") && "income-late")}>{x.state === "done" ? <Check size={16}/> : x.date.slice(-2)}</span>
                      <span className="min-w-0 flex-1">
                        <span className={cn("block text-subhead", x.left === 0 && "text-ink-2")}>
                          {x.label ? <span className="font-semibold">{display(x.label)} · </span> : null}
                          {formatDate(x.date, { year: "auto" })}
                        </span>
                        <span className={cn("block text-caption", late ? "text-warning" : "text-ink-3")}>
                          {x.state === "done" ? tr("получено") : p.status === "done" ? tr("План") : x.state === "partial" ? hidden ? tr("Часть записана") : tr("пришло {0}, ждём ещё {1}", formatMoney(x.got, { currency }), formatMoney(x.left, { currency })) : late ? tr("ещё не пришло") : tr("ожидается")}
                        </span>
                      </span>
                      <Money value={x.amount} currency={currency} className={cn("text-subhead font-semibold", x.left === 0 ? "text-ink-3" : "text-ink")} />
                    </button>
                  );
                })}
              </div>

              {parts.length > 0 && (
                <div className="mt-1 border-t border-[var(--line)] pt-1">
                  <div className="pb-0.5 pt-1.5 text-caption font-semibold uppercase tracking-[0.08em] text-ink-3">{tr("Пришло")}</div>
                  {parts.map((t) => (
                    <button key={t.id} type="button" onClick={() => nav.sheet("tx", { id: t.id })} className="flex w-full items-center gap-2.5 py-2 text-left">
                      <span className="min-w-0 flex-1">
                        <span className="block text-subhead">{formatDate(dayOf(t.date), { year: "auto" })}</span>
                        <span className="block truncate text-caption text-ink-2">{display(wname(t.walletId) ?? "—")}</span>
                      </span>
                      <Money value={t.amount} currency={wallets.find(w => w.id === t.walletId)?.currency ?? currency} sign="always" tone="positive" className="text-subhead font-semibold" />
                    </button>
                  ))}
                </div>
              )}

              {p.status === "planned" && (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => nav.sheet("receive", { planId: p.id, slotId: next?.id })} className="income-primary">
                    {tr("Получил часть")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      nav.sheet("receive", { planId: p.id, whole: true });
                    }}
                    className="tile h-11 rounded-[14px] text-subhead font-semibold"
                  >
                    {tr("Получил всё")}
                  </button>
                </div>
              )}
              {p.repeat !== "month" && (
                <button type="button" onClick={() => makeMonthly(p)} className="mt-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-[12px] text-footnote font-semibold text-ink-2 active:bg-surface-3">
                  <Repeat size={14} />
                  {tr("Повторять каждый месяц")}
                </button>
              )}
            </section>
          );
        })}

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

/**
 * Money for an expected income came in: which payment it is (an advance can
 * come early), how much, when, and where — one account, or split across
 * several (388 ₽ on the card and 4 000 ₽ in cash).
 */
export function ReceiveSheet({ planId, slotId, whole }: { planId: ID; slotId?: string; whole?: boolean }) {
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
          <Money value={planRest} currency={cur} variant="hero" className="income-amount" />
          {slot && !whole && <div className="mt-1 text-footnote text-ink-2">{slot.label && display(slot.label) + " · "}{formatDate(slot.date)}</div>}
            </div>
            {!hidden && plan.amount > 0 && <IncomeStack expected={plan.amount} covered={Math.max(0,plan.amount - planRest)}
              surplus={0}/>}
          </div>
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
