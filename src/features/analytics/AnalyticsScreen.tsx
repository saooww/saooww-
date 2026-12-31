import "./finance33.css";
import "./report.css";
import { Facet } from "../../ui/Facet";
import { MoneyMark } from "../../ui/MoneyMark";
import { ForecastHub } from "./ForecastHub";
import { ComparePeriods } from "./ComparePeriods";
import { comparisonRange, type Comparison } from "./compare";
import { usePrivateText } from "../../ui/privateText";
import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChartColumn, ChevronDown, ChevronLeft, ChevronRight, X } from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { forecastMovements, bucketSeries, bucketsFor, capitalCurve, capitalSeries, categoryRows, topShares, treemap, walletAllocation, donutSlices, habits, freeCash, monthForecast, monthlyTotals, type CategoryRow, type SeriesKind } from "../../lib/analytics";
import { capitalize, formatDate, pluralN, WEEKDAYS_ACC, WEEKDAYS_SHORT } from "../../lib/dates";
import { rateOf, pctChange, periodRange, periodStats, type LedgerEntry, type Period } from "../../lib/finance";
import { presentTx } from "../../lib/present";
import { usePresentCtx } from "../transactions/TxRow";
import { usePhone } from "../home/nightfall/City";
import { analyticsTips, budgetProjection, budgetStates } from "../../lib/insights";
import { formatCompact, formatMoney, formatPercent, formatShare } from "../../lib/money";
import { useAppData, useBalances, useCategoryMap, useLedger, useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import { nav, useUI } from "../../store/ui";
import { Screen } from "../../nav/Screen";
import { BarChart } from "../../charts/BarChart";
import { LineChart } from "../../charts/LineChart";
import { EquityChart } from "../../charts/EquityChart";
import { NamedIcon } from "../../ui/icons";
import { Money } from "../../ui/Money";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { dur, ease } from "../../ui/motion";
import { EmptyState, IconButton, IconChip, ProgressBar, Segmented } from "../../ui/primitives";
import { MoneyHeader } from "../../nav/MoneySwitch";
import { SpendingCalendar } from "./SpendingCalendar";
import { StoryRow } from "./StoryRow";
import { tr } from "../../i18n/i18n";

const PERIODS: Array<{ value: Period; label: string }> = [
  { value: "week", label: tr("Неделя") },
  { value: "month", label: tr("Месяц") },
  { value: "quarter", label: tr("Квартал") },
  { value: "year", label: tr("Год") }
];

const VIEWS: Array<{ value: "overview" | "categories" | "trends"; label: string }> = [
  { value: "overview", label: tr("Динамика") },
  { value: "categories", label: tr("Категории") },
  { value: "trends", label: tr("Тренды") }
];

export function AnalyticsScreen() {
  const animated = useOpticalMotion();
  const mobile = usePhone();
  const display = usePrivateText();
  const data = useAppData();
  const {entries: ledger,skipped: skippedTotal} = useLedger();
  const [future,setFuture] = useState(false);
  const [pickedWallet,setPickedWallet] = useState("");
  const wallet = data.wallets.find(w => w.id === pickedWallet);

  const balances = useBalances();
  const today = useToday();
  const entries = useMemo(() => ledger.filter(e => e.day <= today && (!wallet || e.tx.walletId === wallet.id)), [ledger,wallet,today]);
  const skipped = !wallet ? skippedTotal : rateOf(wallet.currency, data.settings) !== null ? 0 :
    data.transactions.filter(tx=>tx.walletId===wallet.id && (tx.kind==="income" || tx.kind==="expense")).length;
  const cats = useCategoryMap();
  const base = data.settings.baseCurrency;

  const [period, setPeriod] = useState<Period>("month");
  const [offset, setOffset] = useState(0);
  const [metric, setMetric] = useState<SeriesKind>("expense");
  const [bar, setBar] = useState<number | null>(null);
  const [slice, setSlice] = useState<string | null>(null);
  const [spendCursor, setSpendCursor] = useState<number | null>(null);
  const [capScrub, setCapScrub] = useState<number | null>(null);
  const [capMode, setCapMode] = useState<"capital" | "savings">("capital");
  const [view, setView] = useState<"overview" | "categories" | "trends">("overview");

  const range = useMemo(() => periodRange(period, offset, today), [period, offset, today]);
  const [mode,setMode] = useState<Comparison>("calendar");
  const prevRange = useMemo(() => comparisonRange(range,today,mode), [range,today,mode]);
  const stats = useMemo(() => periodStats(entries, range, today), [entries, range, today]);
  const prev = useMemo(() => periodStats(entries,prevRange,today),[entries,prevRange,today]);
  const prevEnd = prevRange.to;
  const compLabel = prevRange.from === prevEnd ? formatDate(prevEnd) : formatDate(prevRange.from) + " – " + formatDate(prevEnd);
  const visibleEnd = range.to < today ? range.to : today;
  const missing = useMemo(() => {
    if (wallet) return [];
    const scope = forecastMovements(data,today,periodRange("month",0,today).to);
    return [...new Set([...scope.total.missingRates,...scope.cash.missingRates])];
  }, [wallet,data,today]);
  const incomplete = skipped > 0 || missing.length > 0;
  const limits = useMemo(() => (wallet || incomplete || period !== "month" || offset) ? [] :
    budgetStates(data,ledger,today), [wallet,incomplete,period,offset,data,ledger,today]);

  const buckets = useMemo(() => bucketsFor(range).filter(b => b.from <= visibleEnd), [range, visibleEnd]);
  const series = useMemo(() => bucketSeries(entries, buckets, metric), [entries, buckets, metric]);
  const rows = useMemo(() => categoryRows(stats.expenseByCategory, prev.expenseByCategory, cats), [stats, prev, cats]);
  const slices = useMemo(() => donutSlices(rows, 4), [rows]);
  const capital = useMemo(() => {
    const to = range.to < today ? range.to : today;
    return view!=="trends" || future || data.settings.hideAmounts || wallet || incomplete || range.from > today ? [] : capitalSeries(data, balances, range.from, to, capMode);
  }, [wallet,incomplete,data, balances, range, today, capMode, view, future]);
  const curve = useMemo(() => capitalCurve(capital), [capital]);
  const allocation = useMemo(() => topShares(walletAllocation(data, balances), (id) => data.wallets.find((w) => w.id === id)?.name ?? "", 6, tr("Прочее")), [data, balances]);
  const incomeShares = useMemo(() => topShares(stats.incomeByCategory, (id) => cats.get(id)?.name ?? tr("Без категории"), 4, tr("Прочее")), [stats, cats]);
  const expenseShares = useMemo(() => topShares(stats.expenseByCategory, (id) => cats.get(id)?.name ?? tr("Без категории"), 5, tr("Прочее")), [stats, cats]);
  const hab = useMemo(() => habits(entries, range.from, range.to < today ? range.to : today), [entries, range, today]);
  const forecast = useMemo(() => (!wallet && !incomplete && period === "month" && offset === 0 ? monthForecast(data, entries, today) : null), [wallet,incomplete,data, entries, today, period, offset]);
  // Use exactly the default "Обычный темп" scenario from Plans. A historic
  // range or an incomplete currency conversion must not look like live cash.
  const cash = useMemo(() => !wallet && period === "month" && offset === 0 && !incomplete
    ? freeCash(data, balances, entries, today) : null, [wallet,data, balances, entries, today, period, offset, incomplete]);
  const tips = useMemo(() => !future && view==="overview" && !wallet && !incomplete && !offset ? analyticsTips(data, entries, balances, today) : [], [data, entries, balances, today, view, future, wallet, incomplete, offset]);
  const months = useMemo(() => monthlyTotals(entries.filter(e=>e.day<=visibleEnd), visibleEnd, 6), [entries, visibleEnd]);

  const animKey = `${period}-${offset}-${metric}`;
  const changePeriod = (p: Period) => {
    setCapScrub(null);
    setPeriod(p);
    setOffset(0);
    setBar(null);
    setSlice(null);
  };
  const shift = (d: number) => {
    setCapScrub(null);
    setOffset((o) => Math.min(0, o + d));
    setBar(null);
    setSlice(null);
  };

  const elapsed = Math.max(1, stats.elapsedDays);
  const avgDaily = Math.round(stats.expense / elapsed);
  const expChange = pctChange(stats.expense, prev.expense);
  const incChange = pctChange(stats.income, prev.income);
  const hasData = entries.length > 0;

  const barValues = series.map((v) => (metric === "net" ? v : Math.max(0, v)));
  const selectedBucket = bar !== null ? buckets[bar] : null;
  const headline = selectedBucket ? series[bar!] : metric === "expense" ? stats.expense : metric === "income" ? stats.income : stats.net;
  const avgLine = metric === "expense" && (period === "week" || period === "month") ? avgDaily : undefined;

  const selectedSlice = slice ? slices.find((s) => s.id === slice) : null;
  // Match the existing category drill-down, including the combined remainder.
  // Use the same signed base-currency ledger and bucket boundaries as Dynamics.
  const spending = useMemo(() => {
    if (data.settings.hideAmounts || !slices.length) return [];
    const scope = selectedSlice ? entries.filter(e => {
      const id=e.tx.categoryId ?? "none";
      return selectedSlice.id==="__rest" ? !slices.some(row => row.id===id) : selectedSlice.id===id;
    }) : entries;
    return bucketSeries(scope,buckets,"expense").map((value,i)=>({
      value, day:buckets[i].from===buckets[i].to ? buckets[i].from : undefined
    }));
  },[entries,buckets,slices,selectedSlice,data.settings.hideAmounts]);
  const delta = selectedSlice ? selectedSlice.amount - selectedSlice.prev : stats.expense - prev.expense;
  const selectedLimit = limits.find(b=>b.categoryId === selectedSlice?.id);
  const risk = limits.filter(b => b.categoryId && b.id !== selectedLimit?.id && (b.level === "over" || b.risk))
    .sort((a,b) => b.progress - a.progress)[0];
  const category = risk?.categoryId ? cats.get(risk.categoryId) : undefined;
  const canCreate = selectedSlice && cats.has(selectedSlice.id) && !cats.get(selectedSlice.id)?.archived &&
    !wallet && !incomplete && period === "month" && !offset && !selectedLimit;
  const viewsRef = useRef<HTMLDivElement>(null);
  const showCategories = () => {
    setView("categories");
    viewsRef.current?.scrollIntoView({ block: "start", behavior: animated ? "smooth" : "auto" });
  };
  const openExpenses = (id?: string) => {
    const ui = useUI.getState();
    ui.setTxFilter({ kind: "expense", period: "custom", from: range.from, to: visibleEnd, walletId: wallet?.id, categoryId: id }, true);
    ui.popToRoot("transactions");
    ui.setTab("transactions");
  };
  const capShown = capScrub !== null ? capital[capScrub] : null;
  const capDelta = capital.length ? capital[capital.length - 1].value - capital[0].value : 0;

  return (
    <Screen
      title={tr("Деньги")}
      header={<MoneyHeader current="analytics" />}
      className="optics-view fin-view fin-chart-grid a36"
    >
      <div className="a35-nav" role="tablist" aria-label={tr("Режим аналитики")}>
        <button type="button" role="tab" aria-selected={!future} onClick={()=>setFuture(false)}><Facet name="analytics" size={23} tone={future?"silver":"red"}/>{tr("Обзор")}</button>
        <button type="button" role="tab" aria-selected={future} onClick={()=>setFuture(true)}><Facet name="spark" size={23} tone={future?"red":"silver"}/>{tr("Прогноз")}</button>
      </div>
      {future ? <ForecastHub data={data} balances={balances} ledger={ledger} today={today} /> : <>
      <div className="flow-filters fin33-filters mt-1 flex items-center justify-between px-3">
        <IconButton icon={ChevronLeft} label={tr("Предыдущий период")} size={44} variant="plain" onClick={() => shift(-1)} />
        <AnimatePresence mode="wait" initial={false}>
          <motion.button
            key={range.label}
            type="button"
            aria-label={tr("Период: {0}", range.label)}
            onClick={() =>
              nav.sheet("picker", {
                title: tr("Период"),
                value: period,
                options: PERIODS.map((p) => ({ value: p.value, label: p.label })),
                onSelect: (v: string) => changePeriod(v as Period)
              })
            }
            initial={animated ? { opacity: 0, y: 4 } : false}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: animated ? 0.16 : 0 }}
            className="fin-control flex min-h-11 min-w-0 items-center gap-1.5 rounded-full px-4 text-headline font-semibold"
          >
            {period !== "month" || offset !== 0 ? range.label
              : visibleEnd === range.from ? formatDate(visibleEnd, { long: true })
              : tr("1–{0}", formatDate(visibleEnd, { long: true }))}
            <ChevronDown size={15} className="text-ink-3" />
          </motion.button>
        </AnimatePresence>
        <IconButton icon={ChevronRight} label={tr("Следующий период")} size={44} variant="plain" disabled={offset >= 0} className="disabled:opacity-25" onClick={() => shift(1)} />
        <button type="button" className="fin-control flow-wallet-filter" onClick={() => nav.sheet("picker",{
          title: tr("Счёт"),value:wallet?.id ?? "",options:[{label:tr("Все счета"),value:""},...data.wallets.map(w=>({label:display(w.name),value:w.id,sub:w.archived?tr("В архиве"):undefined}))],
          onSelect:(v:string) => {setPickedWallet(v);setSlice(null);setBar(null);setCapScrub(null);}
        })}><span className="truncate">{wallet ? display(wallet.name) : tr("Все счета")}</span><ChevronDown size={14} className="shrink-0"/></button>
      </div>

      {offset < 0 && <div className="flex justify-center"><button type="button" className="fin33-link" onClick={()=>changePeriod(period)}>{tr("Вернуться к текущему периоду")} ↗</button></div>}
      {skipped > 0 && !data.settings.hideAmounts && (
        <button type="button" onClick={() => nav.push("currencies")} className="mx-4 min-h-11 text-left text-footnote text-warning">
          {pluralN(skipped, ["операция не учтена", "операции не учтены", "операций не учтено"])}{" "}{tr("— нет курса валюты →")}</button>
      )}
      {missing.length>0 && !skipped && !data.settings.hideAmounts && <button type="button" className="mx-4 min-h-11 text-left text-footnote text-warning" onClick={()=>nav.push("currencies")}>
        {tr("Для расчёта нужен курс {0}",missing.join(", "))} ›
      </button>}
      {data.settings.hideAmounts ? <div className="flow-summary mt-5">
        <p className="flow-caption">{tr("Суммы и графики скрыты")}</p>
        <button type="button" className="flow-box mt-4 w-full text-center" onClick={() => useData.getState().updateSettings({hideAmounts:false})}>{tr("Показать суммы")}</button>
      </div> : !hasData && skipped ? null : !hasData ? (
        <EmptyState icon={ChartColumn} title={tr("Пока нечего анализировать")} text={tr("Добавьте несколько доходов и расходов — графики построятся автоматически.")} />
      ) : (
        <>
          <div className="mx-4 mb-5 grid gap-4 lg:grid-cols-2">
          <section className="nf-analysis fin33-analysis overview37 min-w-0" aria-label={tr("Куда ушло")}>
            <div className="spend37">
              <div className="spend37-heading">
                <h2 data-action-tone="expense"><MoneyMark kind="expense" />{tr("Расходы за период")}</h2>
                {!!rows.length && <button type="button" onClick={showCategories}><span>{tr("Все категории")} <ChevronRight size={14}/></span></button>}
              </div>
              <div className="spend37-total" aria-live="polite">
                {selectedSlice && <button type="button" onClick={() => setSlice(null)}>
                  <span>{display(selectedSlice.name)}</span><b>{formatShare(selectedSlice.share,1)}</b><X size={15}/>
                </button>}
                <Money key={selectedSlice?.id} value={selectedSlice?.amount ?? stats.expense} currency={base} variant="hero"
                  className="cash-figure spend37-value" />
              </div>
              {!skipped && selectedSlice?.id !== "__rest" && (prev.expense > 0 || stats.expense > 0) && <div className="spend37-delta">
                <strong className={delta > 0 ? "text-warning" : "text-positive"}>{delta ? tr("На {0} {1}",formatMoney(Math.abs(delta),{currency:base}),delta > 0 ? tr("больше") : tr("меньше")) : tr("Без изменений")}</strong>
                <span>{delta ? tr("чем за {0}", compLabel) : compLabel}</span>
              </div>}
            </div>
            {!!spending.length && !!slices.length && <div className="spend37-line">
              <LineChart points={spending} height={122} padY={19} strokeWidth={2.25} reference={0} onScrub={setSpendCursor}
                color={selectedSlice?.color ?? "var(--accent-ink)"}
                animKey={[range.from, period, wallet?.id, selectedSlice?.id].join("/")}
                formatValue={v => formatMoney(v,{currency:base})}
                ariaLabel={selectedSlice ? display(selectedSlice.name) : tr("Расходы за период")} />
              <div className="spend37-time" aria-live="polite">
                {spendCursor!==null && buckets[spendCursor] && !spending[spendCursor]?.day
                  ? <strong>{buckets[spendCursor].tip}</strong>
                  : buckets.map((bucket,i)=>{
                  const last = buckets.length-1;
                  // Use actual bucket coordinates, reserving room for both endpoints.
                  const step = Math.max(1,Math.ceil(last / (period==="quarter" || period==="year" ? 3 : 6)));
                  if (i!==last && (i%step || (i>0 && last-i<step*.65))) return null;
                  return <span key={bucket.from} style={{left:(last?100*i/last:50)+"%",transform:"translateX("+(last?(i===0?0:i===last?-100:-50):-50)+"%)"}}>{bucket.label}</span>;
                })}
              </div>
            </div>}
            {!skipped && <ComparePeriods stats={stats} prev={prev} range={range} previous={prevRange} visibleEnd={visibleEnd}
              mode={mode} setMode={setMode} walletId={wallet?.id} base={base} />}
            {slices.length ? <div className="red-shares" role="group" aria-label={tr("Распределение по категориям")}>
                {slices.map(s => (
                  <button type="button" key={s.id} aria-pressed={selectedSlice?.id === s.id} className="nf-legend"
                    onClick={() => setSlice(selectedSlice?.id === s.id ? null : s.id)}>
                    <IconChip className="spend37-icon" name={s.icon} color={s.color} size={38} />
                    <span className="red-share-name text-subhead">{display(s.name)}</span>
                    <Money value={s.amount} currency={base} privacy className="red-share-value min-w-0 !whitespace-normal break-words text-right text-subhead font-semibold" />
                    <span className="red-share-meter" aria-hidden="true">
                      <span style={{width:100*s.share+"%",backgroundColor:s.color}}/>
                    </span>
                    <span className="red-share-percent tabular-nums text-caption text-ink-2">{formatShare(s.share,1)}</span>
                  </button>
                ))}
            </div> : <div className="py-5 text-ink-2">{tr("Нет расходов")}</div>}
            {selectedLimit && <button type="button" className="fin33-remainder mb-2 w-full" onClick={()=>nav.push("budgets",{focusId:selectedLimit.id})}>
              <span>{selectedLimit.remaining < 0 ? tr("Сверх лимита") : tr("Осталось в бюджете")} ›</span>
              <Money currency={base} value={Math.abs(selectedLimit.remaining)} tone={selectedLimit.remaining < 0 ? "negative" : "inherit"} />
            </button>}
            {canCreate && <button type="button" className="fin33-link mb-1" onClick={()=>nav.sheet("budget",{categoryId:selectedSlice.id})}>{tr("Установить лимит")} ›</button>}
            {slices.length > 0 && <button type="button" className="nf-drill" onClick={() => selectedSlice?.id === "__rest" ? showCategories() : openExpenses(selectedSlice?.id)}>
              <span>{selectedSlice ? display(selectedSlice.name) : tr("Все расходы")}</span>
              <span className="ml-auto">{selectedSlice?.id === "__rest" ? tr("Категории") : tr("Операции")}</span><ChevronRight size={15} />
            </button>}
          </section>
          {!mobile && slices.length > 0 && (
            <RecentExpenses entries={entries} from={range.from} to={visibleEnd} slices={slices} selected={selectedSlice} />
          )}
          </div>

          {category && risk && <section className="flow-summary mt-6">
            <h3 className="flex items-center gap-2 text-headline font-semibold">
              <NamedIcon name={category.icon} size={20} className="text-warning" />
              {risk.remaining < 0 ? tr("{0} · лимит превышен", category.name) : tr("{0} · риск превысить лимит",category.name)}
            </h3>
            <p className="mb-4 mt-2 text-subhead text-ink-2">{tr("При таком темпе за месяц выйдет около {0}. Лимит — {1}.",budgetProjection(risk,base),formatMoney(risk.limit,{currency:base}))}</p>
            <button type="button" className="flow-box w-full text-center text-subhead font-semibold" onClick={() => nav.push("budgets",{focusId:risk.id})}>{tr("Открыть бюджет")} ›</button>
          </section>}
          {cash && <div className="mx-5 mb-3 mt-2">
            <button type="button" className="nf-cash-link" onClick={() => nav.push("plans")}>
              <span className="min-w-0">
                <span className="block text-subhead font-medium">{tr("Свободно к")} {formatDate(cash.until)}</span>
                <span className="block text-caption text-ink-2">{tr("Обычный темп")}</span>
              </span>
              <Money value={cash.free} currency={base} privacy
                tone={data.settings.hideAmounts || !cash.free ? "inherit" : cash.free < 0 ? "negative" : "positive"}
                className="!whitespace-normal text-right text-title-3 font-semibold" />
              <ChevronRight className="text-ink-2" size={16} />
            </button>
          </div>}
          {/* Summary */}
          <div className="mt-5 grid grid-cols-2 gap-3 px-4 min-[600px]:grid-cols-3">
            <SummaryTile label={tr("Доходы")} value={stats.income} change={skipped ? null : incChange} goodWhenUp currency={base} tone="positive" />
            <SummaryTile label={tr("Расходы")} value={stats.expense} change={skipped ? null : expChange} currency={base} />
            <SummaryTile label={tr("Итог")} value={stats.net} currency={base} signed className="col-span-2 flex flex-wrap items-baseline justify-between gap-x-3 min-[600px]:col-span-1 min-[600px]:block" />
          </div>
          {!skipped && (prev.income > 0 || prev.expense > 0) && <div className="mt-2 px-5 text-caption text-ink-3">{tr("Сравнение с периодом {0}",compLabel)}</div>}

          {!wallet && period === "month" && hab.expenseCount >= 5 && (
            <div className="mt-4 px-4">
              <motion.button
                type="button"
                whileTap={animated ? { scale: 0.98 } : undefined}
                onClick={() => nav.story(range.from)}
                className="panel relative flex w-full items-center gap-3 overflow-hidden rounded-[18px] px-4 py-3 text-left"
              >
                <Facet name="spark" size={26} />
                <span className="flex-1 text-callout font-semibold text-ink">{tr("Итоги:")}{" "}{range.label.toLowerCase()}</span>
                <ChevronRight size={16} className="text-ink-3" />
              </motion.button>
            </div>
          )}

          {!wallet && <div className="mt-5"><StoryRow /></div>}

          {/* Three short views instead of one endless scroll */}
          <div className="mt-8 px-4" ref={viewsRef}>
            <Segmented options={VIEWS} value={view} onChange={setView} size="sm" />
          </div>

          {view === "overview" && (
            <>
          {/* Flow chart */}
          <section className="mt-4 px-4">
            <div data-fin-kind={metric === "net" ? "adjustment" : metric} className="fin-kind fin-rim fin-chart-surface p-4">
              {/* The switch sits beside the amount; on small phones and large text it gets its own line */}
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 grow-[999] basis-[156px]">
                  <div className="text-footnote font-medium text-ink-2">{selectedBucket ? capitalize(selectedBucket.tip) : metric === "expense" ? tr("Расходы за период") : metric === "income" ? tr("Доходы за период") : tr("Итог: доходы минус расходы")}</div>
                  <Money value={headline} currency={base} sign={metric === "net" ? "always" : "auto"} tone={metric === "income" || (metric === "net" && headline > 0) ? "positive" : "default"} variant="hero" className="fin-money-display a36-figure" />
                  {avgLine ? (
                    <div className="mt-0.5 flex items-center gap-1.5 text-caption text-ink-3">
                      <span className="inline-block w-3.5 border-t border-dashed border-ink-2" />
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        {tr("в среднем")} {formatMoney(avgLine, { currency: base })} {tr("в день")}
                      </span>
                    </div>
                  ) : null}
                </div>
                <Segmented
                  size="sm"
                  className="min-w-0 grow basis-[calc(150px*var(--text-scale))]"
                  value={metric}
                  onChange={(m) => {
                    setMetric(m);
                    setBar(null);
                  }}
                  options={[
                    { value: "expense", label: tr("Расх.") },
                    { value: "income", label: tr("Дох.") },
                    { value: "net", label: tr("Итог") }
                  ]}
                />
              </div>
              <div className="a36-plot mt-4">
                <BarChart
                  data={buckets.map((b, i) => ({ label: b.label, value: barValues[i] }))}
                  signed={metric === "net"}
                  selected={bar}
                  onSelect={setBar}
                  emphasis={(() => {
                    const k = buckets.findIndex((b) => b.from <= today && today <= b.to);
                    return k >= 0 ? k : undefined;
                  })()}
                  color={metric === "income" ? "var(--positive)" : metric === "net" ? "var(--ink-2)" : "var(--a36-gold)"}
                  average={avgLine}
                  formatAxis={(v) => formatCompact(v)}
                  formatValue={(v) => formatMoney(v, { currency: base })}
                  animKey={animKey}
                  ariaLabel={tr("Динамика за период")}
                />
              </div>
              {selectedBucket && metric !== "net" && selectedBucket.from <= visibleEnd && headline > 0 &&
                <button type="button" className="fin33-link" onClick={()=>{
                  const ui = useUI.getState();
                  ui.setTxFilter({kind:metric, walletId:wallet?.id, period:"custom", from:selectedBucket.from,
                    to:selectedBucket.to < visibleEnd ? selectedBucket.to : visibleEnd},true);
                  ui.popToRoot("transactions");
                  ui.setTab("transactions");
                }}>{tr("Операции")} · {selectedBucket.tip} ›</button>}
              {metric === "net" && <div className="a36-net mt-2 text-caption"><span>{tr("Доходы")} &gt; {tr("Расходы")}</span><span>{tr("Расходы")} &gt; {tr("Доходы")}</span></div>}
            </div>
          </section>

          {/* Forecast */}
          {forecast && (
            <section className="mt-4 px-4">
              <div className="fin-rim fin-tone-transfer fin-chart-surface p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <div className="text-headline font-semibold">{tr("Расходы")} · {tr("Прогноз до конца месяца")}</div>
                  <div className="shrink-0 text-footnote text-ink-3">{pluralN(forecast.daysLeft, ["день", "дня", "дней"])}</div>
                </div>
                <div className="mt-3 flex flex-wrap items-baseline gap-2">
                  <Money value={forecast.projected} currency={base} privacy variant="hero" className="fin-money-display a36-figure a36-projected" />
                  {forecast.lastMonth > 0 && (
                    <span className={cn("text-footnote font-medium", forecast.projected > forecast.lastMonth ? "text-warning" : "text-positive")}>
                      {forecast.projected > forecast.lastMonth ? tr("больше") : tr("меньше")}{tr(", чем в прошлом месяце")}</span>
                  )}
                </div>
                <div className="mt-3">
                  <ProgressBar color="var(--a36-gold)" height={8} value={forecast.projected ? forecast.spent / forecast.projected : 0} marker={forecast.lastMonth && forecast.projected ? Math.min(0.999, forecast.lastMonth / Math.max(forecast.projected, forecast.lastMonth)) : undefined} />
                </div>
                <div className="a36-facts mt-3 grid gap-2 text-caption">
                  <Fact label={tr("Уже потрачено")} value={forecast.spent} currency={base} />
                  <Fact label={tr("Обычные траты")} value={forecast.dailyRate} currency={base} suffix={tr("в день")} />
                  <Fact label={tr("Запланировано")} value={forecast.scheduled} currency={base} />
                </div>
                <p className="mt-3 text-caption text-ink-3">{tr("Учитывает ваш обычный темп трат за 60 дней, регулярные платежи и планы на остаток месяца.")}</p>
              </div>
            </section>
          )}

          {/* Tips */}
          {!wallet && !incomplete && !offset && tips.length > 0 && (
            <section className="mt-4 px-4">
              <div className="fin-rim fin-quiet fin-chart-surface p-4">
                <div className="red-chart-title text-headline font-semibold"><Facet name="spark" size={24}/>{tr("Наблюдения")}</div>
                <div className="mt-2 flex flex-col">
                  {tips.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      disabled={!t.action}
                      onClick={() => {
                        if (!t.action) return;
                        if (t.action.route) nav.push(t.action.route, t.action.params);
                        else useUI.getState().setTab(t.action.tab);
                      }}
                      className="flex items-start gap-3 py-2.5 text-left [&+&]:hairline-t"
                    >
                      <NamedIcon name={t.icon} size={18} strokeWidth={2} className={cn("mt-0.5 shrink-0", { neutral: "text-ink-2", positive: "text-positive", warning: "text-warning", negative: "text-negative" }[t.tone])} />
                      <span className="text-subhead text-ink">{t.text}</span>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          )}
          <div className="mt-3 px-5 text-caption text-ink-3">{tr("Переводы между своими кошельками, долги и цели не считаются доходами и расходами.")}</div>
            </>
          )}

          {view === "categories" && (
            <>
          {/* Categories */}
          <section className="mt-4 px-4">
            <div className="fin-rim fin-quiet fin-chart-surface p-4">
              <div className="red-chart-title text-headline font-semibold"><Facet name="budget" size={24}/>{tr("Расходы по категориям")}</div>
              {rows.length === 0 ? (
                <div className="py-8 text-center text-callout text-ink-2">{tr("В этом периоде расходов нет")}</div>
              ) : (
                <>
                  <div className="mt-4 flex flex-col">
                    {rows.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => openExpenses(r.id)}
                        className="a34-category flex min-h-11 items-center gap-3 rounded-sm py-2 text-left"
                      >
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: slices.some((s) => s.id === r.id) ? r.color : "var(--chart-muted)" }} />
                        <NamedIcon name={r.icon} size={17} strokeWidth={1.9} className="shrink-0 text-ink-2" />
                        <span className="min-w-0 flex-1 text-callout [overflow-wrap:anywhere]">{r.name}</span>
                        {!skipped && r.delta !== null && Math.abs(r.delta) >= 0.05 && (
                          <span className={cn("text-caption font-medium tnum", r.delta > 0 ? "text-warning" : "text-positive")}>
                            {r.delta > 0 ? "↑" : "↓"} {formatPercent(Math.abs(r.delta))}
                          </span>
                        )}
                        <Money value={r.amount} currency={base} className="max-w-[42%] !whitespace-normal text-right text-callout font-medium [overflow-wrap:anywhere]" />
                      </button>
                    ))}
                  </div>
                  {!skipped && <div className="mt-2 text-caption text-ink-3">{tr("Сравнение с периодом {0}",compLabel)}</div>}
                </>
              )}
            </div>
          </section>

          {/* Calendar */}
          {period === "month" && (
            <section className="mt-4 px-4">
              <div className="fin-rim fin-quiet fin-chart-surface p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div className="red-chart-title text-headline font-semibold"><Facet name="calendar" size={24}/>{tr("Календарь трат")}</div>
                  {hab.noSpendDays > 0 && <div className="text-footnote text-ink-2">{pluralN(hab.noSpendDays, ["день", "дня", "дней"])}{" "}{tr("без трат")}</div>}
                </div>
                <SpendingCalendar key={range.from} entries={entries} from={range.from} to={range.to} today={today} categories={cats} currency={base} />
              </div>
            </section>
          )}

            </>
          )}

          {view === "trends" && (
            <>
          {/* Capital */}
          {capital.length > 1 && (
            <section className="mt-4 px-4">
              <div className="fin-rim fin-quiet fin-chart-surface p-4">
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 grow-[999] basis-[110px] text-footnote font-medium text-ink-2">{capShown ? formatDate(capShown.day, { year: "auto" }) : capMode === "capital" ? tr("Изменение капитала") : tr("Динамика накоплений")}</div>
                  <Segmented
                    size="sm"
                    className="min-w-0 grow basis-[calc(184px*var(--text-scale))]"
                    value={capMode}
                    onChange={(m) => {
                      setCapMode(m);
                      setCapScrub(null);
                    }}
                    options={[
                      { value: "capital", label: tr("Капитал") },
                      { value: "savings", label: tr("Накопления") }
                    ]}
                  />
                </div>
                <div className="flex flex-wrap items-baseline gap-2">
                  <Money value={capShown ? capShown.value : capital[capital.length - 1].value} currency={base} privacy variant="hero" className="fin-money-display a36-figure" />
                  {!capShown && (
                    <span className={cn("text-footnote font-medium tnum", capDelta >= 0 ? "text-positive" : "text-negative")}>
                      {capDelta >= 0 ? "+" : "−"}
                      {formatMoney(Math.abs(capDelta), { currency: base })}
                    </span>
                  )}
                </div>
                <div className="mt-3">
                  {curve ? (
                    <EquityChart series={capital} curve={curve} height={150} onScrub={setCapScrub} formatValue={(v) => formatCompact(v)} formatDay={(d) => formatDate(d, { year: "auto" })} color={capMode === "capital" ? "var(--ink)" : "var(--positive)"} ariaLabel={capMode === "capital" ? tr("Капитал") : tr("Накопления")} />
                  ) : (
                    <LineChart points={capital.map((p) => ({ value: p.value }))} height={130} onScrub={setCapScrub} formatValue={(v) => formatCompact(v)} animKey={`${animKey}-${capMode}`} color={capMode === "capital" ? "var(--ink)" : "var(--positive)"} ariaLabel={capMode === "capital" ? tr("Капитал") : tr("Накопления")} />
                  )}
                </div>
                {curve && (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {[
                      { label: tr("Пик"), value: formatCompact(curve.peak.value), sub: formatDate(curve.peak.day, { year: "auto" }), tp: "var(--pastel-mint)" },
                      { label: tr("Минимум"), value: formatCompact(curve.low.value), sub: formatDate(curve.low.day, { year: "auto" }), tp: "var(--pastel-peach)" },
                      { label: tr("От пика"), value: `${curve.fromPeak < 0 ? "−" : ""}${formatCompact(Math.abs(curve.fromPeak))}`, sub: curve.fromPeak === 0 ? tr("на максимуме") : tr("ниже максимума"), tp: "var(--pastel-lilac)" },
                      { label: tr("Макс. просадка"), value: curve.maxDrawdown?.pct ? (Math.abs(curve.maxDrawdown.pct) < 0.00005 ? "<" + formatPercent(.0001,2) : formatPercent(Math.abs(curve.maxDrawdown.pct),2)) : "—", sub: curve.maxDrawdown ? `${formatDate(curve.maxDrawdown.peakDay, { year: "auto" })} → ${formatDate(curve.maxDrawdown.troughDay, { year: "auto" })}` : tr("падений не было"), tp: "var(--pastel-butter)" }
                    ].map((t) => (
                      <div key={t.label} className="tile-pastel min-w-0 rounded-[16px] px-3 py-2.5" style={{ ["--tp" as string]: t.tp }}>
                        <div className="text-caption text-ink-2">{t.label}</div>
                        <div className="num truncate text-[17px] font-semibold leading-[22px]">{t.value}</div>
                        <div className="truncate text-caption text-ink-2">{t.sub}</div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="mt-2 text-caption text-ink-3">{capMode === "capital" ? tr("Счета, цели и долги в {0}", base) : tr("Накопительные и инвестиционные счета, деньги в целях — в {0}", base)}</div>
              </div>
            </section>
          )}

          {capital.length > 1 && (expenseShares.length > 0 || incomeShares.length > 0) && (
            <section className="mt-4 px-4">
              <div className="fin-rim fin-quiet fin-chart-surface p-4">
                <div className="text-footnote font-medium text-ink-2">{tr("Вклад категорий за период")}</div>
                {[{ title: tr("Пришло"), items: incomeShares, sign: "+", hues: ["#5fcfa0", "#6fb0ff", "#a58bfa", "#f0c85a", "#9aa0a6"] }, { title: tr("Ушло"), items: expenseShares, sign: "−", hues: ["#ff7a85", "#ff9a76", "#f0c85a", "#f08bd8", "#a58bfa", "#9aa0a6"] }].map((row) =>
                  row.items.length ? (
                    <div key={row.title} className="mt-3">
                      <div className="flex items-baseline justify-between text-caption text-ink-2">
                        <span>{row.title}</span>
                        <span className="num">{row.sign}{formatCompact(row.items.reduce((a, x) => a + x.value, 0))}</span>
                      </div>
                      <ShareStrip label={row.title} items={row.items.map((item,i) => ({...item,color:row.hues[i % row.hues.length]}))} />
                      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-caption">
                        {row.items.map((x, i) => (
                          <span key={x.id} className="flex items-center gap-1.5 text-ink-2">
                            <span className="h-2 w-2 rounded-full" style={{ background: row.hues[i % row.hues.length] }} />
                            {x.name} <span className="num text-ink-3">{formatShare(x.share)}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null
                )}
              </div>
            </section>
          )}

          {!wallet && !incomplete && !offset && allocation.length > 1 && (
            <section className="mt-4 px-4">
              <div className="fin-rim fin-quiet fin-chart-surface p-4">
                <div className="flex items-baseline justify-between text-footnote font-medium text-ink-2">
                  <span>{tr("Доли по счетам")}</span>
                  <span className="text-ink-3">{pluralN(allocation.length, ["счёт", "счёта", "счетов"])}</span>
                </div>
                <WalletMap allocation={allocation} base={base}/>
              </div>
            </section>
          )}

          {/* Six months */}
          <section className="mt-4 px-4">
            <div className="fin-rim fin-quiet fin-chart-surface p-4">
              <div className="flex items-baseline justify-between gap-3">
                <div className="text-headline font-semibold">{tr("Полгода")}</div>
                <div className="flex items-center gap-3 text-caption text-ink-2">
                  <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-positive" />{" "}{tr("Доходы")}</span>
                  <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[var(--a36-gold)]" />{" "}{tr("Расходы")}</span>
                </div>
              </div>
              <SixMonths months={months} base={base} />
            </div>
          </section>

          {/* Habits */}
          {hab.expenseCount > 0 && (
            <section className="mt-4 px-4">
              <div className="fin-rim fin-quiet fin-chart-surface p-4">
                <div className="red-chart-title text-headline font-semibold"><Facet name="repeat" size={24}/>{tr("Привычки")}</div>
                <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
                  <Fact label={tr("В среднем в день")} value={avgDaily} currency={base} />
                  <Fact label={tr("Средний чек")} value={hab.avgTicket} currency={base} />
                  <div>
                    <div className="text-caption text-ink-2">{tr("Дней без трат")}</div>
                    <div className="text-callout font-semibold tnum">{hab.noSpendDays}</div>
                  </div>
                  <div>
                    <div className="text-caption text-ink-2">{tr("Покупок")}</div>
                    <div className="text-callout font-semibold tnum">{hab.expenseCount}</div>
                  </div>
                </div>
                <WeekdayProfile base={base} values={hab.weekday} peak={hab.peakWeekday} />
                <div className="mt-3 flex flex-col gap-1.5 text-subhead text-ink-2">
                  {hab.peakWeekday !== null && <p>{tr("Больше всего тратите по")}{" "}{WEEKDAYS_ACC[hab.peakWeekday]}.</p>}
                  {hab.topNote && (
                    <p>{tr("Чаще всего — «")}{hab.topNote.label}»: {pluralN(hab.topNote.count, ["раз", "раза", "раз"])}{tr(", всего")}{" "}{formatMoney(hab.topNote.total, { currency: base })}.
                    </p>
                  )}
                </div>
              </div>
            </section>
          )}

            </>
          )}
        </>
      )}
      </>}
    </Screen>
  );
}

/** Preview exactly the expenses counted in the chart, including the folded tail.
 * The wallet-filtered ledger is already chronological and denominated in base. */
function RecentExpenses({ entries, from, to, slices, selected }: {
  entries: LedgerEntry[];
  from: string;
  to: string;
  slices: CategoryRow[];
  selected?: CategoryRow | null;
}) {
  const ctx = usePresentCtx();
  const recent = useMemo(() => {
    const result: LedgerEntry[] = [];
    for (let i = entries.length - 1; i >= 0 && result.length < 5; i--) {
      const entry = entries[i];
      if (entry.day < from) break;
      if (entry.day > to || entry.tx.kind !== "expense") continue;
      const id = entry.tx.categoryId ?? "none";
      if (selected && (selected.id === "__rest" ? slices.some(row => row.id === id) : selected.id !== id)) continue;
      result.push(entry);
    }
    return result;
  }, [entries, from, to, slices, selected]);

  return (
    <aside className="fin33-panel min-w-0" aria-label={tr("Последние операции")}>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3">
        <h3 className="red-chart-title text-subhead font-semibold"><Facet name="diary" size={24}/>{tr("Последние операции")}</h3>
        <span aria-live="polite" className="break-words text-footnote text-ink-2">{selected?.name ?? tr("Все расходы")}</span>
      </div>
      {recent.map(({ tx, day, base }) => {
        const view = presentTx(tx, ctx);
        const wallet = tx.walletId ? ctx.wallets.get(tx.walletId) : undefined;
        return (
          <button type="button" className="flex min-h-[60px] w-full items-center gap-2.5 border-t border-line py-2 text-left hover:bg-surface-press"
            key={tx.id} onClick={() => nav.sheet("tx", { id: tx.id })}>
            <IconChip name={view.icon} color={view.color} size={34} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-subhead font-medium">{view.title}</span>
              <span className="block truncate text-caption text-ink-2">{[formatDate(day), wallet?.name].filter(Boolean).join(" · ")}</span>
            </span>
            <Money value={-base} currency={ctx.baseCurrency} className="max-w-[46%] !whitespace-normal break-words text-right text-subhead font-semibold" />
          </button>
        );
      })}
    </aside>
  );
}

/** The segments always show the actual split, even while the highlight passes over them. */
function ShareStrip({ items, selected, label }: {
  items: Array<{ id: string; share: number; color: string }>;
  selected?: string;
  label?: string;
}) {
  const animated = useOpticalMotion();
  return (
    <div className="a36-strip" role={label ? "img" : undefined} aria-label={label} aria-hidden={!label}>
      {items.map(item => (
        <span key={item.id} style={{ flex: item.share, backgroundColor: item.color, opacity: !selected || selected === item.id ? 1 : .32 }} />
      ))}
      {animated && <motion.i initial={{ x: "-100%" }} animate={{ x: "100%" }} transition={{ duration: dur.nav, ease: ease.inOut }} />}
    </div>
  );
}

function SummaryTile({ label, value, change, currency, goodWhenUp, signed, tone, className }: { label: string; value: number; change?: number | null; currency: string; goodWhenUp?: boolean; signed?: boolean; tone?: "positive"; className?: string }) {
  const good = change == null ? null : goodWhenUp ? change >= 0 : change <= 0;
  return (
    <div className={cn("fin-rim fin-quiet fin-summary-tile min-w-0 rounded-[17px] px-3 py-3", tone === "positive" ? "fin-tone-income" : "fin-ruby", className)}>
      <div className="red-chart-title text-caption font-medium text-ink-2">
        {signed ? <Facet name="analytics" size={20}/> : <Facet name={tone==="positive"?"income":"expense"} size={20} tone={tone==="positive"?"mint":"red"}/>}
        {label}
      </div>
      <div className={cn("mt-1 min-w-0 [overflow-wrap:anywhere] text-[15px] font-semibold tracking-[-0.01em] tnum", tone === "positive" && value > 0 && "text-positive", signed && value < 0 && "text-negative")}>
        {formatMoney(value, { currency, sign: signed ? "always" : "auto" })}
      </div>
      {change != null && (
        <div className={cn("mt-0.5 text-caption font-medium tnum", good ? "text-positive" : "text-warning")}>
          {change >= 0 ? "↑" : "↓"} {formatPercent(Math.abs(change))}
        </div>
      )}
    </div>
  );
}

function Fact({ label, value, currency, suffix }: { label: string; value: number; currency: string; suffix?: string }) {
  return (
    <div>
      <div className="text-caption text-ink-2">{label}</div>
      <div className="text-callout font-semibold">
        <Money value={value} currency={currency} />
        {suffix && <span className="ml-1 text-caption font-normal text-ink-3">{suffix}</span>}
      </div>
    </div>
  );
}

function WalletMap({ allocation, base }: { allocation: ReturnType<typeof topShares>; base: string }) {
  const [picked, setPicked] = useState<string>();
  const current = allocation.find(x => x.id === picked) ?? allocation[0];
  const cells = useMemo(() => treemap(allocation.map(a => ({ id:a.id, value:a.value })), 100, 100), [allocation]);
  const palette = ["#6adfc8","#eab975","#7fbfff","#b8a1fe","#f49091","#aabbd4","#94a4b7"];
  const labels = (a: typeof current) => a.name + " · " + formatShare(a.share,1) + " · " + formatMoney(a.value,{ currency:base });
  return <>
    <div className="a36-map" role="group" aria-label={tr("Доли по счетам")}>
      {cells.map(c => {
        const a = allocation.find(x => x.id === c.id)!;
        return <button key={c.id} type="button" aria-pressed={c.id === current.id} aria-label={labels(a)}
          onClick={() => setPicked(a.id)} tabIndex={-1}
          style={{ left: c.x + "%", top: c.y + "%", width: c.w + "%", height:c.h + "%", ["--tile" as string]: palette[allocation.indexOf(a)] }}>
          {c.w > 26 && c.h > 30 && <span>{a.name}</span>}
          {c.w > 17 && c.h > 16 && <b>{formatShare(a.share)}</b>}
        </button>;
      })}
    </div>
    <div className="a36-map-values" aria-live="polite">
      <span>{current.name} · {formatShare(current.share,1)}</span>
      <Money value={current.value} currency={base} className="font-semibold"/>
    </div>
    <div className="a36-map-keys">
      {allocation.map((a,i) => <button key={a.id} onClick={() => setPicked(a.id)} aria-label={labels(a)} aria-pressed={a.id === current.id}>
        <i style={{background:palette[i]}}/>{a.name}
      </button>)}
    </div>
  </>;
}

function WeekdayProfile({ values, peak, base }: { values: number[]; peak: number | null; base: string }) {
  const [selected, setSelected] = useState<number | null>(null);
  return <div className="mt-4">
    <div className="flex items-center justify-between gap-2 text-subhead">
      <span>{tr("В среднем в день")}{selected !== null && " · " + WEEKDAYS_SHORT[selected]}</span>
      {selected !== null && <Money value={values[selected]} currency={base} className="font-semibold" />}
    </div>
    <BarChart data={values.map((value,i) => ({label:WEEKDAYS_SHORT[i],value}))} height={118}
      selected={selected} onSelect={setSelected} color="var(--a36-gold)" emphasis={peak ?? undefined}
      ariaLabel={tr("В среднем в день")} formatValue={v => formatMoney(v,{currency:base})}/>
  </div>;
}

function SixMonths({ months, base }: { months: Array<{ label: string; income: number; expense: number }>; base: string }) {
  const [sel, setSel] = useState<number | null>(null);
  const m = sel !== null ? months[sel] : null;
  return (
    <>
      <div className="mt-2 min-h-10">
        {m ? (
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-subhead tnum">
            <span className="text-ink-2">{capitalize(m.label)}</span>
            <span className="text-positive">+{formatCompact(m.income, base)}</span>
            <span>−{formatCompact(m.expense, base)}</span>
            <span className={m.income - m.expense >= 0 ? "text-positive" : "text-negative"}>= {formatCompact(m.income - m.expense, base)}</span>
          </div>
        ) : (
          <div className="text-subhead text-ink-3">{tr("Коснитесь месяца, чтобы увидеть детали")}</div>
        )}
      </div>
      <BarChart curves data={months.map((x) => ({ label: x.label, value: x.expense, value2: x.income }))} selected={sel} onSelect={setSel} height={150} color="var(--a36-gold)" color2="var(--positive)" formatAxis={(v) => formatCompact(v)} ariaLabel={tr("Доходы и расходы по месяцам")} />
    </>
  );
}
