import "../../styles/nightfall-money.css";
import "../analytics/finance33.css";
import { usePrivateText } from "../../ui/privateText";
import { isFlow, neededGoalDeposit } from "../../lib/finance";
import { journalQuery, matchesSource, sortByAmount, type Source } from "./journal";
import { KIND_LABEL as TYPE } from "../../lib/present";
import "./journal.css";
import { journalSummary } from "../../lib/analytics";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpDown, CalendarRange, Plus, Search, SearchX, Shapes, Wallet as WalletIcon, X, ReceiptText, ListFilter } from "../../ui/glyphs";
import { WEEKDAYS_LONG, addDays, addMonths, capitalize, dayOf, diffDays, endOfMonth, formatDate, startOfMonth, startOfWeek, weekdayIndex } from "../../lib/dates";
import { haptic } from "../../lib/haptics";
import { pluralN } from "../../lib/dates";
import { useData } from "../../store/store";
import type { Transaction } from "../../store/types";
import { DEFAULT_FILTER, nav, useUI, type TxFilter } from "../../store/ui";
import { undoable } from "../../store/undo";
import { Screen } from "../../nav/Screen";
import { Money } from "../../ui/Money";
import { Button, Chip, EmptyState, IconButton } from "../../ui/primitives";
import { TxRow, usePresentCtx } from "./TxRow";
import { MoneyHeader } from "../../nav/MoneySwitch";
import { BarChart } from "../../charts/BarChart";
import { monotonePath } from "../../charts/util";
import { MoneyMark } from "../../ui/MoneyMark";
import { motion } from "framer-motion";
import { dur, ease } from "../../ui/motion";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { DateMark, Facet } from "../../ui/Facet";
import { formatMoney } from "../../lib/money";
import { useEnvelopes, useLedger, useToday } from "../../store/hooks";
import { tr } from "../../i18n/i18n";

const PAGE = 80;
const SOURCES: Record<Source,string> = {
  photo:tr("С фото чека"), split:tr("Разделённые чеки"), recurring:tr("Регулярные"), planned:tr("По плану"),
  debt:tr("Долги"), goal:tr("Цели"), adjustment:tr("Корректировки")
};

export function periodBounds(f: TxFilter, today: string): { from?: string; to?: string } {
  switch (f.period) {
    case "month":
      return { from: startOfMonth(today), to: today };
    case "prev": {
      const from = addMonths(startOfMonth(today), -1, 1);
      return { from, to: endOfMonth(from) };
    }
    case "30d":
      return { from: addDays(today, -29), to: today };
    case "custom":
      return { from: f.from, to: f.to };
    default:
      return {};
  }
}

const PERIOD_LABEL: Record<TxFilter["period"], string> = { all: tr("Всё время"), month: tr("Этот месяц"), prev: tr("Прошлый месяц"), "30d": tr("30 дней"), custom: tr("Период") };
const KIND_LABEL: Record<TxFilter["kind"], string> = { all: tr("Все типы"), expense: tr("Расходы"), income: tr("Доходы"), transfer: tr("Переводы") };
const SORT_LABEL: Record<TxFilter["sort"], string> = { "date-desc": tr("Сначала новые"), "date-asc": tr("Сначала старые"), "amount-desc": tr("Сначала крупные"), "amount-asc": tr("Сначала мелкие") };

export function TransactionsScreen() {
  const display = usePrivateText();
  const animated = useOpticalMotion();
  const filter = useUI((s) => s.txFilter);
  const setFilter = useUI((s) => s.setTxFilter);
  const transactions = useData((s) => s.transactions);
  const wallets = useData((s) => s.wallets);
  const categories = useData((s) => s.categories);
  const settings = useData((s) => s.settings);
  const today = useToday();
  const ctx = usePresentCtx();
  const [limit, setLimit] = useState(PAGE);
  const sentinel = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [searching, setSearching] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const query = useMemo(()=>journalQuery(filter.query,settings.hideAmounts),[filter.query,settings.hideAmounts]);
  const [compact, setCompact] = useState(true);
  const tags = useMemo(()=>[...new Set(transactions.flatMap(t=>t.tags))].slice(0,8),[transactions]);
  const reset = () => { setSearching(false); setFilter(DEFAULT_FILTER,true); };

  const filtered = useMemo(() => {
    const q = filter.query.trim().toLowerCase();
    const { from, to } = periodBounds(filter, today);
    const nativeCurrency = (t:Transaction) =>
      ctx.wallets.get(t.walletId ?? "")?.currency ?? ctx.debts?.get(t.debtId ?? "")?.currency ??
      ctx.goals?.get(t.goalId ?? "")?.currency ?? settings.baseCurrency;
    const list = transactions.filter((t) => {
      const day = dayOf(t.date);
      if (from && day < from) return false;
      if (to && day > to) return false;
      if (filter.kind !== "all" && t.kind !== filter.kind) return false;
      if (filter.walletId && t.walletId !== filter.walletId && t.toWalletId !== filter.walletId) return false;
      if (filter.categoryId && (t.categoryId ?? "none") !== filter.categoryId) return false;
      if (!matchesSource(t,filter.source)) return false;
      if (!q) return true;
      const destination = ctx.wallets.get(t.toWalletId ?? "");
      if (query.money) {
        const debit = !filter.walletId || t.walletId === filter.walletId;
        const credit = !filter.walletId || t.toWalletId === filter.walletId;
        return (debit && query.matches(t.amount,nativeCurrency(t))) ||
          (t.kind === "transfer" && credit && !!destination && query.matches(t.toAmount ?? t.amount,destination.currency));
      }
      return query.text([t.note,TYPE[t.kind],day,ctx.categories.get(t.categoryId ?? "")?.name,
        ctx.wallets.get(t.walletId ?? "")?.name,destination?.name,ctx.debts?.get(t.debtId ?? "")?.counterparty,
        ctx.goals?.get(t.goalId ?? "")?.name,nativeCurrency(t),destination?.currency,...t.tags.map(x=>"#"+x)]);
    });
    if (filter.sort.startsWith("amount")) return sortByAmount(list, wallets, settings, filter.sort === "amount-asc" ? 1 : -1, filter.walletId,nativeCurrency);
    const order = filter.sort === "date-asc" ? 1 : -1;
    return list.sort((a, b) => a.date === b.date ? 0 : a.date < b.date ? -order : order);
  }, [transactions, filter, ctx, wallets, settings, today, query]);

  const envelopes = useEnvelopes();
  const { entries } = useLedger();
  const totals = useMemo(() => journalSummary(entries, new Set(filtered.map(t => t.id)), periodBounds(filter,today),today), [filtered,filter,entries,today]);
  const missing = useMemo(() => filtered.reduce((total,t) => total + Number(isFlow(t) && dayOf(t.date) <= today),0) - totals.count, [filtered,today,totals.count]);
  const budget = useData(s => s.budgets.find(b => b.categoryId === (filter.categoryId ?? null)));
  const bounds = periodBounds(filter,today);
  const cap = !missing && budget && bounds.from === startOfMonth(today) && (bounds.to === today || bounds.to === endOfMonth(today)) &&
    !filter.source && !filter.walletId && !filter.query && filter.kind === "expense" ? budget.limit : undefined;
  const [picked,setPicked] = useState<number | null>(null);
  const shown = picked === null || compact || settings.hideAmounts ? null : totals.bars[picked];
  const base = settings.baseCurrency;
  const incomeOnly = filter.kind === "income" || (totals.income > 0 && !totals.expense);

  const period = shown ?? totals;
  const compare = filter.kind === "all" && !filter.categoryId && !incomeOnly && !settings.hideAmounts;

  // Animate proportions, never count through intermediate money values when filtering.
  const transition = { duration: animated && !searching ? dur.slow : 0, ease: ease.out };
  const seriesKey = [filter.period, bounds.from, bounds.to, filter.kind, filter.walletId, filter.source].join("|");

  useEffect(() => {
    setLimit(PAGE);
    setPicked(null);
    scrollRef.current?.scrollTo({ top: 0 });
  }, [filter]);

  useEffect(() => {
    if (!settings.hideAmounts) return;
    const value = useUI.getState().txFilter.query;
    if (journalQuery(value,false).money || display(value)!==value) setFilter({query:""});
  }, [settings.hideAmounts,display,setFilter]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || limit >= filtered.length) return;
    const io = new IntersectionObserver((entries) => entries[0]?.isIntersecting && setLimit((l) => l + PAGE), { root: scrollRef.current, rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [filtered.length,limit]);

  const byDate = filter.sort.startsWith("date");
  const visible = filtered.slice(0, limit);
  const groups = useMemo(() => {
    if (!byDate) return [{ day: "", items: visible }];
    const out: Array<{ day: string; items: Transaction[] }> = [];
    for (const t of visible) {
      const d = dayOf(t.date);
      const last = out[out.length - 1];
      if (last && last.day === d) last.items.push(t);
      else out.push({ day: d, items: [t] });
    }
    return out;
  }, [visible, byDate]);

  const active = !!filter.source || filter.period !== "all" || filter.kind !== "all" || !!filter.walletId || !!filter.categoryId || filter.sort !== "date-desc";
  const cat = filter.categoryId === "none" ? {name: tr("Без категории")} : filter.categoryId ? categories.find((c) => c.id === filter.categoryId) : undefined;
  const wal = filter.walletId ? wallets.find((w) => w.id === filter.walletId) : undefined;

  const remove = (t: Transaction) => undoable(tr("Операция удалена"), () => useData.getState().deleteTransaction(t.id));

  const pickPeriod = () =>
    nav.sheet("picker", {
      title: tr("Период"),
      value: filter.period,
      options: [
        { value: "all", label: tr("Всё время") },
        { value: "today", label: tr("Сегодня") },
        { value: "week", label: tr("Эта неделя") },
        { value: "last-week", label: tr("Прошлая неделя") },
        { value: "month", label: tr("Этот месяц") },
        { value: "prev", label: tr("Прошлый месяц") },
        { value: "30d", label: tr("Последние 30 дней") },
        { value: "custom", label: tr("Выбрать даты…"), sub: filter.period === "custom" && filter.from && filter.to ? `${formatDate(filter.from)} – ${formatDate(filter.to)}` : undefined }
      ],
      onSelect: (v: string) => {
        if (v === "today") return setFilter({ period: "custom", from: today, to: today });
        if (v === "week") return setFilter({ period: "custom", from: startOfWeek(today), to: today });
        if (v === "last-week") return setFilter({ period: "custom", from: addDays(startOfWeek(today),-7), to: addDays(startOfWeek(today),-1) });
        if (v === "custom") nav.sheet("range", { from: filter.from ?? startOfMonth(today), to: filter.to ?? today, onApply: (from: string, to: string) => setFilter({ period: "custom", from, to }) });
        else setFilter({ period: v as TxFilter["period"] });
      }
    });

  return (
    <Screen
      title={tr("Деньги")}
      header={<MoneyHeader current="transactions" />}
      actions={<>
        <IconButton icon={Search} label={tr("Поиск")} onClick={() => {
          scrollRef.current?.scrollTo({top:0});
          input.current?.focus({preventScroll:true});
          setSearching(true);
        }} />
        <IconButton icon={Plus} label={tr("Новая операция")} onClick={() => nav.sheet("composer", { kind: filter.kind === "all" ? "expense" : filter.kind, walletId: wallets.find(w => w.id === filter.walletId && !w.archived)?.id })} />
      </>}
      className="optics-view fin-view"
      scrollRef={scrollRef}
    >
      <div className="journal-search">
        <div className="journal-field">
          <Search size={18} className="shrink-0 text-ink-2" />
          <input ref={input} value={display(filter.query)} type="text"
            onChange={e=>setFilter({query:e.target.value})} onFocus={()=>setSearching(true)}
            onKeyDown={e=>{ if(e.key==="Enter" || e.key==="Escape") {e.currentTarget.blur();setSearching(false);} }}
            aria-label={tr("Поиск по названию, сумме, тегу")} placeholder={tr("Поиск")}
            enterKeyHint="search" autoComplete="off"
            className="h-11 min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-ink-3"/>
          {(filter.query || searching) && <button type="button" aria-label={tr("Очистить")} className="grid size-11 shrink-0 place-items-center text-ink-2"
            onClick={()=>{setFilter({query:""}); setSearching(false);}}><X size={17}/></button>}
        </div>
        <button type="button" aria-label={tr("Фильтры операций")} aria-pressed={!!filter.source}
          className="journal-source" onClick={()=>nav.sheet("picker",{
            title:tr("Фильтры операций"),value:filter.source ?? "",
            options:[{value:"",label:tr("Все операции")},...Object.entries(SOURCES).map(([value,label])=>({value,label}))],
            onSelect:(v:Source | "")=>setFilter({source:v || undefined})
          })}><ListFilter size={20}/></button>
      </div>
      {searching && <div className="px-4 pt-2">
        <p className="text-footnote text-ink-2">{settings.hideAmounts ? tr("Поиск по сумме отключён") : tr("Можно ввести «>500», «25 USD» или несколько слов.")}</p>
        <div className="scroll-x mt-1 flex gap-1.5">
          {(["photo","split","recurring","planned"] as const).map(s=><Chip className="!min-h-11" key={s} selected={filter.source===s}
            onClick={()=>setFilter({source:filter.source===s ? undefined : s})}>{SOURCES[s]}</Chip>)}
          {!settings.hideAmounts && tags.map(tag=><Chip key={"#"+tag} className="!min-h-11 max-w-[70%]" onClick={()=>setFilter({query:"#"+tag})}>#{tag}</Chip>)}
        </div>
      </div>}
      <div className="fin-filter-lane scroll-x mt-2 flex gap-2 px-4 pb-1">
        {filter.source && <Chip selected icon={X} onClick={()=>setFilter({source:undefined})}>{SOURCES[filter.source]}</Chip>}
        <Chip icon={CalendarRange} selected={filter.period !== "all"} onClick={pickPeriod}>
          {filter.period === "custom" && filter.from && filter.to ? filter.from === filter.to ? formatDate(filter.from) : `${formatDate(filter.from)} – ${formatDate(filter.to)}` : PERIOD_LABEL[filter.period]}
        </Chip>
        <Chip
          icon={WalletIcon}
          selected={!!wal}
          onClick={() =>
            nav.sheet("picker", {
              title: tr("Кошелёк"),
              value: filter.walletId ?? "",
              options: [{ value: "", label: tr("Все кошельки") }, ...wallets.map((w) => ({ value: w.id, label: display(w.name), sub: w.archived ? tr("В архиве") : undefined }))],
              onSelect: (v: string) => setFilter({ walletId: v || undefined })
            })
          }
        >
          {wal ? display(wal.name) : tr("Все счета")}
        </Chip>
        <Chip
          icon={ListFilter}
          selected={filter.kind !== "all"}
          onClick={() =>
            nav.sheet("picker", {
              title: tr("Тип операций"),
              value: filter.kind,
              options: (["all", "expense", "income", "transfer"] as const).map((k) => ({ value: k, label: KIND_LABEL[k] })),
              onSelect: (v: string) => setFilter({ kind: v as TxFilter["kind"] })
            })
          }
        >
          {KIND_LABEL[filter.kind]}
        </Chip>
        <Chip
          icon={Shapes}
          selected={!!cat}
          onClick={() =>
            nav.sheet("picker", {
              title: tr("Категория"),
              value: filter.categoryId ?? "",
              options: [
                { value: "", label: tr("Все категории") },
                { value: "none", label: tr("Без категории") },
                ...categories.filter((c) => !c.archived || c.id === filter.categoryId).map((c) => ({ value: c.id, label: display(c.name), iconName: c.icon, sub: c.kind === "income" ? tr("Доход") : undefined }))
              ],
              onSelect: (v: string) => setFilter({ categoryId: v || undefined })
            })
          }
        >
          {cat ? display(cat.name) : tr("Категория")}
        </Chip>
        <Chip
          icon={ArrowUpDown}
          selected={filter.sort !== "date-desc"}
          onClick={() =>
            nav.sheet("picker", {
              title: tr("Сортировка"),
              value: filter.sort,
              options: (Object.keys(SORT_LABEL) as TxFilter["sort"][]).map((k) => ({ value: k, label: SORT_LABEL[k] })),
              onSelect: (v: string) => setFilter({ sort: v as TxFilter["sort"] })
            })
          }
        >
          {SORT_LABEL[filter.sort]}
        </Chip>
      </div>

      {filtered.length > 0 && <section className="fin33-panel fin33-ledger journal-hero mx-4 mt-2" data-compact={compact} data-side={incomeOnly ? "income" : "expense"}>
        {missing > 0 && <button type="button" className="mb-1 min-h-11 text-left text-footnote text-warning" onClick={()=>nav.push("currencies")}>
          {pluralN(missing, ["операция не учтена", "операции не учтены", "операций не учтено"])} {tr("— нет курса валюты →")}
        </button>}
        {!totals.count && !missing && <p className="flow-caption">{filter.kind === "transfer" ? tr("Переводы между счетами не меняют итог доходов и расходов.") : tr("В итог входят только доходы и расходы.")}</p>}
        {totals.count > 0 && !missing && <>
          <div className="journal-head">
            <div className="flow-caption red-chart-title">
              <Facet name={compare ? "analytics" : incomeOnly ? "income" : "expense"} tone={!compare && incomeOnly ? "mint" : "red"} size={24}/>
              <span>{compare ? tr("Доходы минус расходы") : cat ? display(cat.name) : incomeOnly ? tr("Доходы за период") : tr("Расходы за период")}
              {shown && <span> · {shown.tip}</span>}</span>
            </div>
            <Money value={compare ? period.income - period.expense : incomeOnly ? period.income : period.expense}
              currency={base} sign={compare ? "always" : "auto"} variant={cat ? "plain" : "hero"} className="flow-value" />
          </div>
          {compare && <>
            <div className="journal-compare">
              <div>
                <span data-action-tone="expense"><MoneyMark kind="expense" />{tr("Расходы за период")}</span>
                <Money value={period.expense} currency={base} />
              </div>
              <div>
                <span data-action-tone="income"><MoneyMark kind="income" />{tr("Доходы")}</span>
                <Money value={period.income} currency={base} sign="always" tone="positive" />
              </div>
            </div>

          </>}
          {cap ? <button type="button" className="flow-main" onClick={() => nav.push("budgets",{focusId:budget?.id})}>
            {!settings.hideAmounts && <div className="flow-meter"><motion.span initial={animated && !searching ? { scaleX: 0 } : false}
              animate={{ scaleX: Math.min(1,totals.expense/cap) }} transition={transition}
              style={{ transformOrigin: "left", background:totals.expense > cap ? "var(--negative)" : totals.expense >= .85 * cap ? "var(--warning)" : "var(--ard-chart)" }} /></div>}
            <div className="flow-pair"><span>{settings.hideAmounts ? tr("Лимит") : tr("{0}% бюджета", Math.round(totals.expense/cap*100))}</span><Money value={cap} currency={base}/></div>
            <div className="flow-pair"><span>{!settings.hideAmounts && totals.expense > cap ? tr("Сверх лимита") : tr("Осталось в бюджете")} ›</span><Money value={Math.abs(cap-totals.expense)} currency={base} tone={!settings.hideAmounts && totals.expense > cap ? "negative" : "inherit"} /></div>
          </button> : !settings.hideAmounts && !compact && !cat && totals.bars.length > 1 && <BarChart curves
            data={totals.bars.map(bar => ({label: bar.label,value: incomeOnly ? bar.income : bar.expense,value2: !incomeOnly && filter.kind==="all" && totals.income>0 ? bar.income : undefined}))}
            animKey={seriesKey} height={137} selected={picked} onSelect={setPicked}
            emphasis={totals.bars.length-1} color={incomeOnly ? "var(--positive)" : "var(--ard-chart)"}
            formatValue={v => formatMoney(v,{currency:base})} ariaLabel={compare ? tr("Доходы и расходы") : incomeOnly ? tr("Доходы за период") : tr("Расходы за период")}
          />}
          {shown && !settings.hideAmounts && <button className="fin33-link" type="button" onClick={()=>setFilter({period:"custom",from:shown.day,to:shown.last})}>
            {tr("Операции за {0}",shown.tip)} ›
          </button>}
          {filter.kind === "all" && !cat && !settings.hideAmounts && !compare && <div className="flow-pair">
            <span>{tr("Доходы минус расходы")}</span>
            <Money value={period.income - period.expense} currency={base} sign="always" />
          </div>}
        </>}
        <div className="flow-pair flow-total">
          <span aria-live="polite">{pluralN(filtered.length, ["операция", "операции", "операций"])}</span>
          {!settings.hideAmounts && !missing && !cap && !cat && totals.bars.length>1 && totals.count>0 &&
            <button type="button" className="flow-peek min-h-11" aria-expanded={!compact} onClick={()=>{setPicked(null); setCompact(!compact);}}>
              {compact && <FlowPreview bars={totals.bars} income={incomeOnly || (compare && totals.income>0)} expense={!incomeOnly} />}
              <span>{compact ? tr("Показать график") : tr("Скрыть график")}</span>
            </button>}
          {(active || filter.query) && <button className="min-h-11 text-accent-ink" type="button" onClick={reset}>{tr("Сбросить фильтры")}</button>}
        </div>
      </section>}

      {transactions.length === 0 ? (
        <EmptyState
          icon={ReceiptText}
          title={tr("Пока нет операций")}
          text={tr("Записывайте доходы и расходы — здесь появится вся история с поиском и фильтрами.")}
          action={<Button size="md" icon={Plus} onClick={() => nav.sheet("composer", { kind: "expense" })}>{tr("Добавить операцию")}</Button>}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title={tr("Ничего не найдено")}
          text={tr("Попробуйте изменить запрос или фильтры.")}
          action={
            active || filter.query ? (
              <Button size="md" variant="secondary" onClick={reset}>{tr("Сбросить фильтры")}</Button>
            ) : undefined
          }
        />
      ) : (
        <div className="journal-days pt-1">
          {groups.map((g) => (
            <section key={g.day || "all"} className="mt-5">
              {g.day && <DayHeader day={g.day} net={missing ? undefined : totals.net.get(g.day)} today={today} currency={settings.baseCurrency} />}
              <div className="fin-group mx-4 overflow-hidden [&>*+*]:hairline-t">
                {g.items.map((t) => (
                  <TxRow key={t.id} tx={t} ctx={ctx} walletId={filter.walletId} onOpen={(x) => { haptic(); nav.sheet("tx", { id: x.id }); }} onDelete={t.kind === "debt" || neededGoalDeposit(t, envelopes) ? undefined : remove} />
                ))}
              </div>
            </section>
          ))}
          <div ref={sentinel} className="h-px" />
          {limit < filtered.length && <div className="py-6 text-center text-footnote text-ink-3">{tr("Загружаем…")}</div>}
        </div>
      )}
    </Screen>
  );
}

/** A small preview on the chart toggle. Both series use the same zero,
 * scale and date buckets as the full chart. Never mounted in private mode. */
function FlowPreview({bars, income, expense}: {
  bars: ReturnType<typeof journalSummary>["bars"];
  income: boolean;
  expense: boolean;
}) {
  const values = useMemo(() => {
    const keys = (["expense", "income"] as const).filter(k => k === "income" ? income : expense);
    const max = Math.max(1, ...keys.flatMap(k => bars.map(b => b[k])));
    return keys.map(k => ({
      key: k,
      path: monotonePath(bars.map((bar,i) => [2 + 72 * i / (bars.length - 1), 27 - 24 * bar[k] / max]))
    }));
  }, [bars, income, expense]);

  return <svg className="flow-preview" viewBox="0 0 76 30" aria-hidden="true" focusable="false" fill="none">
    {values.map(({key, path}) =>
      <path key={key} d={path} stroke={key === "income" ? "var(--positive)" : "var(--ard-chart)"}
        strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    )}
  </svg>;
}

/** The day as a large figure, its name beside it and what it brought in or took. */
function DayHeader({ day, net, today, currency }: { day: string; net?: number; today: string; currency: string }) {
  const delta = diffDays(day, today);
  const wd = capitalize(WEEKDAYS_LONG[weekdayIndex(day)]);
  const title = delta === 0 ? tr("Сегодня") : delta === -1 ? tr("Вчера") : wd;
  const sub = delta === 0 || delta === -1 ? WEEKDAYS_LONG[weekdayIndex(day)] : formatDate(day, { year: "auto" });
  return (
    <div className="journal-date flex items-center gap-2.5 px-5 pb-2.5" data-today={delta===0}>
      <DateMark date={day} size={40}/>
      {(delta===0 || delta===-1) && <span className="sr-only">{formatDate(day)}</span>}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-headline font-semibold">{title}</span>
        <span className="block truncate text-caption text-ink-2">{sub}</span>
      </span>
      {net !== undefined && <Money value={net} sign="always" currency={currency} tone={net > 0 ? "positive" : "muted"} className="max-w-[52%] !whitespace-normal break-words text-right text-subhead font-semibold" />}
    </div>
  );
}
