import { useId, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, TriangleAlert } from "../../ui/glyphs";
import { capitalForecast, spendingWallets } from "../../lib/analytics";
import { addDays, diffDays, endOfMonth, formatDate, pluralN, startOfMonth } from "../../lib/dates";
import { balanceSeries, totalWallets } from "../../lib/finance";
import { formatMoney } from "../../lib/money";
import { haptic } from "../../lib/haptics";
import { useAppData, useBalances, useLedger, useToday } from "../../store/hooks";
import { nav } from "../../store/ui";
import { AnimatedMoney, Money } from "../../ui/Money";
import { spring } from "../../ui/motion";
import { Button, Chip } from "../../ui/primitives";
import { Sheet, useSheet } from "../../ui/Sheet";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { tr } from "../../i18n/i18n";

export function useCapitalForecast() {
  const data = useAppData();
  const balances = useBalances();
  const { entries } = useLedger();
  const today = useToday();
  return useMemo(() => ({ f: capitalForecast(data, balances, entries, today), today, data, balances }), [data, balances, entries, today]);
}

/** Compact link to the detailed month forecast. */
export function ForecastStrip() {
  const animate = useOpticalMotion();
  const { f, data } = useCapitalForecast();
  // Draw only the path produced by the same model as the full forecast.
  const fillId = useId();
  const values = f.cashPath.map((p) => p.value);
  const low = Math.min(...values);
  const span = Math.max(...values) - low;
  const y = values.map(v => span ? 16 - ((v-low)*14)/span : 9);
  // Horizontal tangents through every actual daily close. Never overshoot a
  // maximum or introduce amounts outside the model's daily range.
  const dx = 112 / Math.max(1, values.length - 1);
  const curve = y.slice(1).reduce((d, height, i) => d +
    ` C${(i+.34)*dx},${y[i]} ${(i+.66)*dx},${height} ${(i+1)*dx},${height}`, `M0,${y[0]}`);
  return (
    <motion.button
      type="button"
      aria-label={tr("Прогноз на конец месяца")}
      onClick={() => {
        haptic();
        nav.sheet("forecast");
      }}
      whileTap={animate ? { scale: 0.98 } : undefined}
      transition={spring.press}
      className="horizon-metric nf-forecast"
    >
      <span className="horizon-caption">{tr("К {0}", formatDate(f.until, { long: true }))}</span>
      {f.cashMissingRates.length ? <span className="text-footnote text-warning">{tr("Для расчёта нужен курс {0}", f.cashMissingRates.join(", "))}</span> : <Money value={f.cashEnd} currency={data.settings.baseCurrency} privacy variant="hero" className="horizon-value" />}
      {!data.settings.hideAmounts && !f.cashMissingRates.length && values.length > 1 && (
        <svg className="nf-chart flow-blue" viewBox="-3 -3 118 26" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id={fillId} x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="currentColor" stopOpacity=".35" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={curve + " L112,23 L0,23 Z"} fill={"url(#" + fillId + ")"} />
          <circle cx="112" cy={y[y.length-1]} r="4" fill="currentColor" opacity=".23"/>
          <circle cx="112" cy={y[y.length-1]} r="1.8" fill="currentColor" stroke="var(--ink)" strokeWidth=".6" />
          <path vectorEffect="non-scaling-stroke" d={curve} fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round" />
        </svg>
      )}
      {!data.settings.hideAmounts && !f.cashMissingRates.length && f.shortfall && (
        <span className="mt-1 flex items-center gap-1.5 text-caption font-medium text-warning">
          <TriangleAlert size={13} className="shrink-0" />
          {f.shortfall.inDays === 0 ? tr("Сегодня может не хватить денег") : tr("Через {0} может не хватить денег", pluralN(f.shortfall.inDays, ["день", "дня", "дней"]))}
        </span>
      )}
    </motion.button>
  );
}

type Horizon = "month" | 7 | 30 | 90 | 365;

const HORIZONS: Array<{ id: Horizon; label: string }> = [
  { id: "month", label: tr("Месяц") },
  { id: 7, label: tr("7 дней") },
  { id: 30, label: tr("30 дней") },
  { id: 90, label: tr("90 дней") },
  { id: 365, label: tr("Год") }
];

const W = 320;
const H = 150;

/** The forecast in full: pick how far ahead, touch a day to see what the balance will be and what moves it. */
export function ForecastSheet() {
  const uid = useId().replace(/:/g, "");
  const areaId = `fc-area-${uid}`;
  const { close } = useSheet();
  const [cash, setCash] = useState(true);
  const data = useAppData();
  const balances = useBalances();
  const { entries } = useLedger();
  const today = useToday();
  const base = data.settings.baseCurrency;
  const [horizon, setHorizon] = useState<Horizon>("month");
  const [pick, setPick] = useState<number | null>(null);
  const until = horizon === "month" ? endOfMonth(today) : addDays(today, horizon);
  const f = useMemo(() => capitalForecast(data, balances, entries, today, until), [data, balances, entries, today, until]);
  const now = cash ? f.cashNow : f.now;
  const end = cash ? f.cashEnd : f.end;
  const delta = end - now;
  const path = cash ? f.cashPath : f.path;
  const without = cash ? f.withoutIncome : [];
  const transfer = cash ? f.cashTransferNet : f.transferNet;
  const income = cash ? f.cashIncome : f.incomeLeft;
  const hidden = data.settings.hideAmounts;
  const missing = cash ? f.cashMissingRates : f.missingRates;
  const late = cash ? f.cashOverdueIncome : f.overdueIncome;
  const compare = cash && f.cashEnd !== without[without.length - 1].value;
  // the way back is shown too, so «now» sits inside the line
  const pastDays = horizon === "month" ? diffDays(today, startOfMonth(today)) : Math.min(90, Math.max(7, Math.round(horizon / 3)));
  const from = addDays(today, -pastDays);
  const ids = useMemo(() => new Set((cash ? spendingWallets(data) : totalWallets(data.wallets)).map((w) => w.id)), [data,cash]);
  const actual = useMemo(() => balanceSeries(data, balances, ids, from, today), [data, balances, ids, from, today]);

  const span = Math.max(1, diffDays(until, from));
  const all = [...actual.map((p) => p.value), ...path.map((p) => p.value), ...without.map(p => p.value)];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const x = (day: string) => (diffDays(day, from) / span) * W;
  const y = (v: number) => 12 + (1 - (v - lo) / Math.max(1, hi - lo)) * (H - 28);
  const line = (pts: Array<{ day: string; value: number }>) => pts.map((p, i) => `${i ? "L" : "M"}${x(p.day).toFixed(1)} ${y(p.value).toFixed(1)}`).join(" ");
  // If today has scheduled events there are two points for today (now and close).
  // Day selection always corresponds to the close, including at the minimum.
  const closes = path[1]?.day === today ? path.slice(1) : path;
  const low = closes.reduce((m, p) => (p.value < m.value ? p : m), closes[0]);

  const selectedDay = pick === null ? null : addDays(from, pick);
  const at = selectedDay ? (selectedDay < today ? actual.find((p) => p.day === selectedDay) : [...path].reverse().find((p) => p.day === selectedDay)) : null;
  const items = cash ? f.cashItems : f.items;
  const next = selectedDay && selectedDay >= today ? items.find(i=>i.kind==="income" && i.date>selectedDay) : undefined;
  const beforeNext = next && selectedDay ? items.filter(i=>i.kind==="expense" && i.date>selectedDay && i.date<next.date) : [];
  const dayItems = items.filter(i => i.date === selectedDay);
  const dayTransfers = f.transfers.filter(t => t.date === selectedDay && (cash ? t.cash : t.total));
  const pickAt = (clientX: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const k = Math.round(((clientX - r.left) / r.width) * span);
    setPick(Math.max(0, Math.min(span, k)));
  };

  const rows = [
    { label: cash ? tr("Сейчас на счетах для трат") : tr("Сейчас на счетах"), value: now },
    { label: tr("Поступления по плану"), value: income, plus: true },
    { label: tr("Платежи и долги"), value: -(cash ? f.cashObligations : f.obligations) },
    { label: tr("Обычные траты за {0}", pluralN(f.daysLeft, ["день","дня","дней"])), value: -f.everyday },
    ...(transfer ? [{ label: tr("Между счетами"), value: transfer, move: true }] : [])
  ];
  return (
    <Sheet tall title={tr("Прогноз")} ariaLabel={tr("Прогноз на конец месяца")}>
      <div className="flow-tabs">
        <button type="button" aria-pressed={cash} onClick={() => setCash(true)}>{tr("Для трат")}</button>
        <button type="button" aria-pressed={!cash} onClick={() => setCash(false)}>{tr("Все счета")}</button>
      </div>
      <div className="scroll-x flex gap-2 px-4 pb-3">
        {HORIZONS.map((h) => (
          <Chip
            key={String(h.id)}
            selected={horizon === h.id}
            onClick={() => {
              haptic();
              setHorizon(h.id);
              setPick(null);
            }}
          >
            {h.label}
          </Chip>
        ))}
      </div>

      {missing.length ? <div className="flow-summary rounded-[20px] bg-surface p-4">
        <h2 className="text-headline font-semibold">{tr("Для расчёта нужен курс {0}", missing.join(", "))}</h2>
        <Button block variant="secondary" className="mt-4" onClick={()=>{close();window.setTimeout(()=>nav.push("currencies"),120)}}>{tr("Курсы валют")}</Button>
      </div> : <>
      <div className="flow-summary !mb-1 rounded-[22px] border border-line p-4" style={{background:"linear-gradient(130deg,color-mix(in srgb,var(--ard-chart) 12%,transparent),var(--surface))"}}>
        <div className="flow-caption">{tr("К {0} · с поступлениями", formatDate(until, { long: true, year: "auto" }))}</div>
        <AnimatedMoney value={end} currency={base} variant="hero" privacy className="flow-value" />
        {cash ? <div className="flow-pair"><span>{tr("Без поступлений")}</span><Money value={without[without.length - 1].value} currency={base} /></div>
          : <div className="flow-caption"><Money value={delta} currency={base} sign="always" tone={delta >= 0 ? "positive" : "negative"} /> {tr("к сегодняшней сумме")}</div>}
        {!hidden && !!late && <p className="mt-2 text-footnote text-warning">{tr("Просроченные поступления {0} не включены",formatMoney(late,{currency:base}))}</p>}
      </div>
      {!hidden && !f.cashMissingRates.length && f.shortfall && (
        <button
          type="button"
          onClick={() => {setCash(true);setPick(diffDays(f.shortfall!.day, from));}}
          className="mx-4 mt-3 flex w-[calc(100%-32px)] items-start gap-3 rounded-[18px] px-3.5 py-3 text-left"
          style={{ background: "var(--warning-soft)", boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--warning) 40%, transparent)" }}
        >
          <TriangleAlert size={18} className="mt-0.5 shrink-0 text-warning" />
          <span className="text-subhead">
            <span className="font-semibold text-warning">{f.shortfall.inDays === 0 ? tr("Сегодня может не хватить денег") : tr("Через {0} может не хватить денег", pluralN(f.shortfall.inDays, ["день", "дня", "дней"]))}</span>
            <span className="mt-0.5 block text-footnote text-ink-2">{tr("{0}: на обычных счетах {1}", formatDate(f.shortfall.day), formatMoney(f.shortfall.value, { currency: base }))}</span>
          </span>
        </button>
      )}

      {!hidden && <div className="mx-5 mt-3 pb-2 pt-1 flow-blue">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-caption text-ink-2">
          <span className="inline-flex items-center gap-1.5"><i className="h-[3px] w-4 rounded" style={{background:"var(--ard-chart)"}}/>{tr("По плану")}</span>
          {compare && <span className="inline-flex items-center gap-1.5"><i className="w-4 border-t-2 border-dashed border-current"/>{tr("Без поступлений")}</span>}
        </div>
        <div
          className="relative touch-pan-y select-none"
          role="slider" tabIndex={0} aria-label={tr("Календарь трат")}
          aria-valuemin={0} aria-valuemax={span} aria-valuenow={pick ?? span}
          aria-valuetext={formatDate(selectedDay ?? until) + " · " + formatMoney(at?.value ?? end,{currency: data.settings.baseCurrency})}
          onKeyDown={e => {
            const delta = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 :
              e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
            if (delta) setPick(Math.min(span,Math.max(0,(pick ?? span) + delta)));
            else if (e.key === "Home") setPick(0);
            else if (e.key === "End") setPick(span);
            else if (e.key === "Escape") setPick(null);
            else return;
            e.preventDefault();
            e.stopPropagation();
          }}
          onPointerDown={e => {
            e.currentTarget.setPointerCapture(e.pointerId);
            pickAt(e.clientX, e.currentTarget);
          }}
          onPointerMove={(e) => (e.buttons || e.pointerType === "touch") && pickAt(e.clientX, e.currentTarget)}
        >
          <svg viewBox={`0 0 ${W} ${H}`} className="block h-[150px] w-full overflow-visible" aria-label={tr("Капитал до конца периода")} role="img" preserveAspectRatio="none">
            <defs>
              <linearGradient id={areaId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity="0.4" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[15, 70, 125].map(h => <line key={h} x1={0} x2={W} y1={h} y2={h} stroke="var(--line)" strokeDasharray="3 4" />)}
            <path d={`${line([...actual,...path])} L${x(until)} ${H} L0 ${H} Z`} fill={`url(#${areaId})`} />
            <path d={line(actual)} fill="none" stroke="var(--ink-2)" strokeWidth="1.8" />
            <path d={line(path)} fill="none" stroke="currentColor" strokeOpacity=".14" strokeWidth="7" strokeLinejoin="round" />
            <path d={line(path)} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
            {compare && <>
              <path d={line(without)} strokeDasharray="4 4" fill="none" stroke="var(--ink-2)" strokeWidth="1.8" />
              <circle cx={x(until)} cy={y(without[without.length - 1].value)} r="3.5" fill="var(--ink-2)" />
            </>}
            <line x1={x(today)} x2={x(today)} y1="0" y2={H} stroke="var(--ink-3)" strokeDasharray="1 3" />
            <circle cx={x(low.day)} cy={y(low.value)} r="5" stroke="var(--surface)" strokeWidth="2" fill={low.value<0?"var(--warning)":"var(--ard-chart)"} />
            <circle cx={x(today)} cy={y(now)} r="3" fill="var(--ink)" />
            <circle cx={x(until)} cy={y(end)} r="4" fill="currentColor" />
            {cash && f.shortfall && <circle cx={x(f.shortfall.day)} cy={y(f.shortfall.value)} r="4.5" fill="var(--warning)" />}
            {selectedDay && at && (
              <>
                <line x1={x(selectedDay)} x2={x(selectedDay)} y1="0" y2={H} stroke="var(--ink)" strokeOpacity="0.35" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
                <circle cx={x(selectedDay)} cy={y(at.value)} r="11" fill="currentColor" fillOpacity=".24" />
                <circle cx={x(selectedDay)} cy={y(at.value)} r="5" fill="var(--surface)" stroke="currentColor" strokeWidth="3" />
              </>
            )}
          </svg>
        </div>
        <div className="mt-1 flex justify-between px-1 text-caption text-ink-3">
          <span>{formatDate(from)}</span>
          <span>{tr("Сегодня")} · {formatDate(today)}</span>
          <span>{formatDate(until)}</span>
        </div>
        <div className="mt-2 flex items-center justify-between gap-1 text-ink">
          <button type="button" className="grid h-11 w-11 shrink-0 place-items-center rounded-full tile disabled:opacity-40" aria-label={tr("Предыдущий день")} disabled={(pick ?? pastDays)<=0} onClick={()=>setPick((pick ?? pastDays)-1)}><ChevronLeft size={17}/></button>
          <button type="button" className="min-h-11 min-w-0 text-center text-footnote" onClick={()=>setPick(diffDays(low.day,from))}>
            <span className="block text-ink-2">{tr("Минимум")} · {formatDate(low.day)}</span>
            <Money value={low.value} currency={base} className="font-semibold !whitespace-normal [overflow-wrap:anywhere]" />
          </button>
          <button type="button" className="grid h-11 w-11 shrink-0 place-items-center rounded-full tile disabled:opacity-40" aria-label={tr("Следующий день")} disabled={(pick ?? pastDays)>=span} onClick={()=>setPick((pick ?? pastDays)+1)}><ChevronRight size={17}/></button>
        </div>
      </div>}

      {!hidden && (selectedDay && at ? (
        <div className="panel mx-4 mt-3 rounded-[22px] px-4 py-3.5" aria-live="polite">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-callout font-semibold">{formatDate(selectedDay, { long: true, year: "auto" })}</span>
            <Money value={at.value} currency={base} privacy variant="hero" className="text-[20px]" />
          </div>
          <div className="mt-1 text-caption text-ink-2">{selectedDay < today ? tr("так было на этот день") : tr("ожидаемый баланс на конец дня")}</div>
          {selectedDay >= today && (
            <div className="mt-2 border-t border-[var(--line)] pt-1">
              {dayItems.map((i, k) => (
                <div key={`${i.title}-${k}`} className="flex items-center gap-2 py-1.5">
                  <span className="min-w-0 flex-1 truncate text-subhead">{i.title}</span>
                  <Money value={i.kind === "income" ? i.amount : -i.amount} currency={base} sign="always" tone={i.kind === "income" ? "positive" : "default"} className="text-subhead font-semibold" />
                </div>
              ))}
              {dayTransfers.map((t, i) => <div key={i} className="flow-pair"><span>{t.title}</span><Money value={cash ? t.cash : t.total} currency={base} sign="always" className="flow-blue" /></div>)}
              {selectedDay > today && <div className="flex items-center gap-2 py-1.5 text-ink-2">
                <span className="min-w-0 flex-1 truncate text-subhead">{tr("Обычные траты")}</span>
                <Money value={-f.dailyRate} currency={base} sign="always" className="text-subhead" />
              </div>}
              {compare && <div className="flow-pair"><span>{tr("Без поступлений")}</span><Money value={without[without.length-1-diffDays(until,selectedDay)].value} currency={base}/></div>}
              {next && <div className="mt-2 border-t border-line pt-2">
                <div className="flow-pair"><span>{tr("Следующее поступление")} · {formatDate(next.date)}</span><Money value={next.amount} currency={base} tone="positive" sign="always"/></div>
                {beforeNext.map((item,k)=><div key={k} className="flow-pair"><span>{formatDate(item.date)} · {item.title}</span><Money value={-item.amount} currency={base}/></div>)}
              </div>}
            </div>
          )}
        </div>
      ) : (
        <p className="px-6 pt-2 text-center text-caption text-ink-3">{tr("Коснитесь графика, чтобы увидеть баланс на любой день")}</p>
      ))}
      <section className="flow-summary mt-3">
        {!cash && <div className="mb-3 border-b border-[var(--line)] pb-2">
          <h2 className="flow-heading">{tr("Из чего складывается")}</h2>
          <div className="flow-pair"><span>{tr("Для трат")}</span><Money value={f.cashEnd} currency={base} /></div>
          <div className="flow-pair"><span>{tr("В накоплениях")}</span><Money value={f.savingsEnd} currency={base} /></div>
          <div className="flow-pair"><span>{tr("На инвестиционных счетах")}</span><Money value={f.investmentEnd} currency={base} /></div>
        </div>}
        {rows.map(r => <div className="flow-pair" key={r.label}>
          <span>{r.label}</span>
          <Money value={r.value} currency={base} sign={"plus" in r || "move" in r ? "always" : "auto"} className={"move" in r ? "flow-blue" : "plus" in r ? "text-positive" : ""} />
        </div>)}
        <div className="flow-pair flow-total">
          <span>{horizon === "month" ? tr("Итого к концу месяца") : tr("Итого к концу периода")}</span>
          <Money value={end} currency={base} variant="hero" className="text-[20px]" />
        </div>
        {!cash && f.transfers.some(t => t.cash && !t.total) && <p className="mt-2 text-footnote text-ink-2">{tr("Переводы между учтёнными счетами не меняют общую сумму.")}</p>}
        <div className="mt-4"><Button block variant="secondary" onClick={() => {close(); window.setTimeout(() => nav.push("plans",{calendarFirst:true}), 120);}}>{tr("Календарь платежей")}</Button></div>
      </section>
      <p className="px-6 pt-3 text-center text-caption text-ink-2">{tr("Сравниваем остатки на конец дня. Время операций внутри дня неизвестно.")}</p>
      {cash && <p className="px-6 pt-2 text-center text-caption text-ink-2">{tr("Без поступлений не учитываем и входящие переводы.")}</p>}
      <p className="px-6 pb-2 pt-3 text-center text-caption text-ink-3">{tr("Платежи учтены по датам. Для обычных трат берём среднее за 60 дней, с 10-го числа поровну учитываем и темп текущего месяца.")}</p>
      </>}
    </Sheet>
  );
}
