import { useMemo, useState } from "react";
import { ChartColumn, ChevronLeft, ChevronRight, Sparkles } from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import {
  bucketSeries,
  bucketsFor,
  capitalSeries,
  categoryRows,
  donutSlices,
  monthForecast,
  monthlyTotals,
  type SeriesKind
} from "../../lib/analytics";
import { addDays, capitalize, formatDate } from "../../lib/dates";
import { pctChange, periodRange, periodStats, type Period } from "../../lib/finance";
import { analyticsTips } from "../../lib/insights";
import { formatCompact, formatMoney, formatPercent } from "../../lib/money";
import { useAppData, useBalances, useCategoryMap, useLedger, useToday } from "../../store/hooks";
import { nav, useUI } from "../../store/ui";
import { BarChart } from "../../charts/BarChart";
import { Donut } from "../../charts/Donut";
import { LineChart } from "../../charts/LineChart";
import { Money } from "../../ui/Money";
import { EmptyState } from "../../ui/primitives";
import { tr } from "../../i18n/i18n";

const PERIODS: Array<{ value: Period; label: string }> = [
  { value: "week", label: tr("Неделя") },
  { value: "month", label: tr("Месяц") },
  { value: "quarter", label: tr("Квартал") },
  { value: "year", label: tr("Год") }
];

const METRICS: Array<{ value: SeriesKind; label: string }> = [
  { value: "expense", label: tr("Расходы") },
  { value: "income", label: tr("Доходы") },
  { value: "net", label: tr("Итог") }
];

export function DesktopAnalytics() {
  const data = useAppData();
  const { entries } = useLedger();
  const balances = useBalances();
  const today = useToday();
  const cats = useCategoryMap();
  const base = data.settings.baseCurrency;

  const [period, setPeriod] = useState<Period>("month");
  const [offset, setOffset] = useState(0);
  const [metric, setMetric] = useState<SeriesKind>("expense");
  const [bar, setBar] = useState<number | null>(null);
  const [slice, setSlice] = useState<string | null>(null);
  const [capMode, setCapMode] = useState<"capital" | "savings">("capital");
  const [capScrub, setCapScrub] = useState<number | null>(null);
  const [monthSel, setMonthSel] = useState<number | null>(null);

  const range = useMemo(() => periodRange(period, offset, today), [period, offset, today]);
  const prevRange = useMemo(() => periodRange(period, offset - 1, today), [period, offset, today]);
  const stats = useMemo(() => periodStats(entries, range, today), [entries, range, today]);
  const prev = useMemo(() => {
    const partial = offset === 0 && stats.elapsedDays > 0 && stats.elapsedDays < range.days;
    const cmp = partial ? { ...prevRange, to: addDays(prevRange.from, stats.elapsedDays - 1) } : prevRange;
    return periodStats(entries, cmp, today);
  }, [entries, stats.elapsedDays, range.days, prevRange, today, offset]);

  const buckets = useMemo(() => bucketsFor(range), [range]);
  const series = useMemo(() => bucketSeries(entries, buckets, metric, today), [entries, buckets, metric, today]);
  const rows = useMemo(() => categoryRows(stats.expenseByCategory, prev.expenseByCategory, cats), [stats, prev, cats]);
  const slices = useMemo(() => donutSlices(rows), [rows]);
  const capital = useMemo(() => {
    const to = range.to < today ? range.to : today;
    return range.from > today ? [] : capitalSeries(data, balances, range.from, to, capMode);
  }, [data, balances, range, today, capMode]);
  const forecast = useMemo(
    () => (period === "month" && offset === 0 ? monthForecast(data, entries, today) : null),
    [data, entries, today, period, offset]
  );
  const tips = useMemo(() => analyticsTips(data, entries, balances, today), [data, entries, balances, today]);
  const months = useMemo(() => monthlyTotals(entries, today, 6), [entries, today]);

  const changePeriod = (p: Period) => {
    setPeriod(p);
    setOffset(0);
    setBar(null);
    setSlice(null);
  };
  const shift = (d: number) => {
    setOffset((o) => Math.min(0, o + d));
    setBar(null);
    setSlice(null);
  };

  const elapsed = Math.max(1, stats.elapsedDays);
  const avgDaily = Math.round(stats.expense / elapsed / 100) * 100;
  const expChange = pctChange(stats.expense, prev.expense);
  const incChange = pctChange(stats.income, prev.income);
  const savingsRate = stats.income > 0 ? Math.round(((stats.income - stats.expense) / stats.income) * 100) : null;

  const barValues = series.map((v) => (metric === "net" ? v : Math.max(0, v)));
  const selectedBucket = bar !== null ? buckets[bar] : null;
  const headline = selectedBucket
    ? series[bar!]
    : metric === "expense"
      ? stats.expense
      : metric === "income"
        ? stats.income
        : stats.net;
  const avgLine = metric === "expense" && (period === "week" || period === "month") ? avgDaily : undefined;

  const selectedSlice = slice ? slices.find((s) => s.id === slice) : null;
  const capShown = capScrub !== null ? capital[capScrub] : null;
  const capDelta = capital.length ? capital[capital.length - 1].value - capital[0].value : 0;
  const activeMonth = monthSel !== null ? months[monthSel] : null;

  const openCategoryOps = (catId: string) => {
    useUI.getState().setTxFilter({ period: "custom", from: range.from, to: range.to, categoryId: catId, kind: "expense" }, true);
    nav.tab("transactions");
  };

  return (
    <div className="px-6 pb-10 pt-6">
      {/* Header */}
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[12px] font-medium text-ink-3">
            {tr("Финансы")} <span className="mx-1 opacity-50">/</span> {tr("Аналитика")}
          </div>
          <h1 className="mt-1 font-display text-[28px] font-bold leading-tight tracking-[-0.03em] text-ink">
            {tr("Аналитика")}
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Period pills */}
          <div className="tile flex h-9 items-center rounded-[10px] p-0.5">
            {PERIODS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => changePeriod(p.value)}
                className={cn(
                  "h-8 rounded-[8px] px-3 text-[12.5px] font-medium transition-colors",
                  period === p.value ? "bg-surface-press text-ink shadow-sm" : "text-ink-3 hover:text-ink"
                )}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Range navigator */}
          <div className="tile flex h-9 items-center gap-1 rounded-[10px] px-1">
            <button
              type="button"
              aria-label={tr("Предыдущий период")}
              onClick={() => shift(-1)}
              className="grid h-7 w-7 place-items-center rounded-[7px] text-ink-2 hover:bg-surface-press hover:text-ink"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="min-w-[110px] px-2 text-center text-[12.5px] font-semibold text-ink">
              {range.label}
            </span>
            <button
              type="button"
              aria-label={tr("Следующий период")}
              disabled={offset >= 0}
              onClick={() => shift(1)}
              className="grid h-7 w-7 place-items-center rounded-[7px] text-ink-2 hover:bg-surface-press hover:text-ink disabled:opacity-30"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => nav.push("assistant", {})}
            className="flex h-9 items-center gap-1.5 rounded-[10px] bg-surface-2 px-3 text-[12.5px] font-medium text-ink transition-colors hover:bg-surface-press"
          >
            <Sparkles size={15} className="text-accent-ink" />
            <span>{tr("Спросить Ardessa")}</span>
          </button>
        </div>
      </header>

      {entries.length === 0 ? (
        <div className="panel rounded-[20px] py-14">
          <EmptyState
            icon={ChartColumn}
            title={tr("Пока нечего анализировать")}
            text={tr("Добавьте несколько доходов и расходов — графики построятся автоматически.")}
          />
        </div>
      ) : (
        <div className="space-y-5">
          {/* Row 1: 4 Executive KPI Cards */}
          <div className="grid grid-cols-12 gap-4">
            <div className="panel atmo-mint col-span-3 rounded-[18px] p-4">
              <div className="text-[12px] font-medium text-ink-2">{tr("Доходы")}</div>
              <div className="mt-1.5 text-[24px] font-bold leading-none tracking-[-0.025em] text-positive tnum">
                <Money value={stats.income} currency={base} privacy />
              </div>
              <div className="mt-2 text-[11.5px] text-ink-3 tnum">
                {incChange !== null && prev.income > 0 ? (
                  <span className={incChange >= 0 ? "text-positive" : "text-warning"}>
                    {incChange >= 0 ? "↑" : "↓"} {formatPercent(Math.abs(incChange))} {tr("к прошлому периоду")}
                  </span>
                ) : (
                  tr("За выбранный период")
                )}
              </div>
            </div>

            <div className="panel atmo-crimson col-span-3 rounded-[18px] p-4">
              <div className="text-[12px] font-medium text-ink-2">{tr("Расходы")}</div>
              <div className="mt-1.5 text-[24px] font-bold leading-none tracking-[-0.025em] text-ink tnum">
                <Money value={stats.expense} currency={base} privacy />
              </div>
              <div className="mt-2 text-[11.5px] text-ink-3 tnum">
                {expChange !== null && prev.expense > 0 ? (
                  <span className={expChange <= 0 ? "text-positive" : "text-warning"}>
                    {expChange >= 0 ? "↑" : "↓"} {formatPercent(Math.abs(expChange))} {tr("к прошлому периоду")}
                  </span>
                ) : (
                  tr("За выбранный период")
                )}
              </div>
            </div>

            <div className="panel atmo-indigo col-span-3 rounded-[18px] p-4">
              <div className="text-[12px] font-medium text-ink-2">{tr("Чистый итог")}</div>
              <div className="mt-1.5 text-[24px] font-bold leading-none tracking-[-0.025em] tnum">
                <Money
                  value={stats.net}
                  currency={base}
                  sign="always"
                  privacy
                  className={stats.net >= 0 ? "text-positive" : "text-negative"}
                />
              </div>
              <div className="mt-2 text-[11.5px] text-ink-3 tnum">
                {savingsRate !== null
                  ? tr("Норма сбережений: {0}%", String(savingsRate))
                  : tr("Баланс доходов и трат")}
              </div>
            </div>

            <div className="panel col-span-3 rounded-[18px] p-4">
              <div className="text-[12px] font-medium text-ink-2">{tr("В среднем в день")}</div>
              <div className="mt-1.5 text-[24px] font-bold leading-none tracking-[-0.025em] text-ink tnum">
                <Money value={avgDaily} currency={base} privacy />
              </div>
              <div className="mt-2 truncate text-[11.5px] text-ink-3 tnum">
                {forecast
                  ? tr("Прогноз месяца: {0}", formatCompact(forecast.projected, base))
                  : tr("За {0} дн.", String(elapsed))}
              </div>
            </div>
          </div>

          {/* Row 2: Dynamics Bar Chart (7 cols) + Spending Structure Donut & Categories (5 cols) */}
          <div className="grid grid-cols-12 gap-5">
            <section className="panel col-span-7 flex flex-col justify-between rounded-[20px] p-5">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <div className="text-[12px] font-medium text-ink-2">
                    {selectedBucket ? selectedBucket.label : tr("Динамика за период")}
                  </div>
                  <div className="mt-1 text-[26px] font-bold leading-none tracking-[-0.03em] tnum">
                    <Money
                      value={headline}
                      currency={base}
                      sign={metric === "net" ? "always" : "auto"}
                      privacy
                      className={
                        metric === "income"
                          ? "text-positive"
                          : metric === "net" && headline < 0
                            ? "text-negative"
                            : "text-ink"
                      }
                    />
                  </div>
                </div>

                <div className="tile flex h-8 items-center rounded-[9px] p-0.5">
                  {METRICS.map((m) => (
                    <button
                      key={m.value}
                      type="button"
                      onClick={() => {
                        setMetric(m.value);
                        setBar(null);
                      }}
                      className={cn(
                        "h-7 rounded-[7px] px-2.5 text-[12px] font-medium transition-colors",
                        metric === m.value ? "bg-surface-press text-ink" : "text-ink-3 hover:text-ink"
                      )}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <BarChart
                data={buckets.map((b, i) => ({ label: b.label, value: barValues[i] }))}
                selected={bar}
                onSelect={setBar}
                height={200}
                average={avgLine}
                color={metric === "income" ? "var(--positive)" : "var(--accent)"}
                formatAxis={(v) => formatCompact(v)}
                ariaLabel={tr("График динамики")}
              />
            </section>

            <section className="panel col-span-5 flex flex-col rounded-[20px] p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[14.5px] font-semibold text-ink">{tr("Структура расходов")}</h2>
                <span className="text-[12px] text-ink-3 tnum">{rows.length} {tr("категорий")}</span>
              </div>

              <div className="flex items-center gap-5">
                <div className="shrink-0">
                  <Donut
                    slices={slices.map((s) => ({ id: s.id, value: s.amount, color: s.color }))}
                    selected={slice}
                    onSelect={setSlice}
                    animKey={`${period}-${offset}`}
                    size={168}
                    thickness={18}
                    glow
                  >
                    <div className="max-w-[115px] text-center">
                      <div className="truncate text-[11px] font-medium text-ink-2">
                        {selectedSlice ? selectedSlice.name : tr("Потрачено")}
                      </div>
                      <div className="mt-0.5 text-[16px] font-bold leading-tight text-ink tnum">
                        {formatCompact(selectedSlice ? selectedSlice.amount : stats.expense, base)}
                      </div>
                      {selectedSlice && (
                        <div className="text-[11px] text-ink-3 tnum">{formatPercent(selectedSlice.share)}</div>
                      )}
                    </div>
                  </Donut>
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  {rows.slice(0, 6).map((r) => {
                    const inRing = slices.some((s) => s.id === r.id);
                    const share = stats.expense ? r.amount / stats.expense : 0;
                    const dimmed = slice && slice !== r.id && !(slice === "__rest" && !inRing);
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onMouseEnter={() => setSlice(inRing ? r.id : "__rest")}
                        onMouseLeave={() => setSlice(null)}
                        onClick={() => openCategoryOps(r.id)}
                        className={cn(
                          "flex w-full items-center gap-2 rounded-[8px] px-2 py-1 text-left transition-all hover:bg-surface-2",
                          dimmed && "opacity-45"
                        )}
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ background: inRing ? r.color : "var(--chart-muted)" }}
                        />
                        <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">{r.name}</span>
                        <span className="shrink-0 text-[11px] text-ink-3 tnum">{formatPercent(share)}</span>
                        <Money value={r.amount} currency={base} privacy className="shrink-0 text-[12.5px] font-semibold text-ink tnum" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>

          {/* Row 3: Capital Curve (6 cols) + 6-Month Comparison & Insights (6 cols) */}
          <div className="grid grid-cols-12 gap-5">
            <section className="panel col-span-6 rounded-[20px] p-5">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div>
                  <div className="text-[12px] font-medium text-ink-2">
                    {capShown ? formatDate(capShown.day, { year: "auto" }) : capMode === "capital" ? tr("Динамика капитала") : tr("Накопления")}
                  </div>
                  <div className="mt-1 flex items-baseline gap-2.5">
                    <span className="text-[22px] font-bold tracking-[-0.02em] text-ink tnum">
                      <Money value={capShown ? capShown.value : capital[capital.length - 1]?.value ?? 0} currency={base} privacy />
                    </span>
                    <span className={cn("text-[12px] font-medium tnum", capDelta >= 0 ? "text-positive" : "text-negative")}>
                      {capDelta >= 0 ? "+" : "−"}
                      {formatMoney(Math.abs(capDelta), { currency: base })}
                    </span>
                  </div>
                </div>

                <div className="tile flex h-8 items-center rounded-[9px] p-0.5">
                  <button
                    type="button"
                    onClick={() => setCapMode("capital")}
                    className={cn(
                      "h-7 rounded-[7px] px-2.5 text-[12px] font-medium",
                      capMode === "capital" ? "bg-surface-press text-ink" : "text-ink-3 hover:text-ink"
                    )}
                  >
                    {tr("Капитал")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCapMode("savings")}
                    className={cn(
                      "h-7 rounded-[7px] px-2.5 text-[12px] font-medium",
                      capMode === "savings" ? "bg-surface-press text-ink" : "text-ink-3 hover:text-ink"
                    )}
                  >
                    {tr("Накопления")}
                  </button>
                </div>
              </div>

              {capital.length > 1 ? (
                <LineChart
                  points={capital.map((p) => ({ value: p.value }))}
                  height={150}
                  onScrub={setCapScrub}
                  formatValue={(v) => formatCompact(v)}
                  ariaLabel={tr("Динамика капитала")}
                  padY={10}
                />
              ) : (
                <div className="py-12 text-center text-[13px] text-ink-3">{tr("Недостаточно данных за этот период")}</div>
              )}
            </section>

            <section className="panel col-span-6 rounded-[20px] p-5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="text-[14.5px] font-semibold text-ink">{tr("Доходы и расходы · 6 месяцев")}</h2>
                {activeMonth && (
                  <div className="flex items-center gap-3 text-[12px] tnum">
                    <span className="text-ink-2">{capitalize(activeMonth.label)}</span>
                    <span className="text-positive">+{formatCompact(activeMonth.income, base)}</span>
                    <span className="text-ink">−{formatCompact(activeMonth.expense, base)}</span>
                  </div>
                )}
              </div>

              <BarChart
                data={months.map((m) => ({ label: m.label, value: m.expense, value2: m.income }))}
                selected={monthSel}
                onSelect={setMonthSel}
                height={148}
                formatAxis={(v) => formatCompact(v)}
                ariaLabel={tr("Доходы и расходы по месяцам")}
              />

              {tips.length > 0 && (
                <div className="mt-3 border-t border-line pt-2.5">
                  <div className="truncate text-[12px] text-ink-2">{tips[0].text}</div>
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
