import { tr } from "../../i18n/i18n";
import { bucketSeries, bucketsFor } from "../../lib/analytics";
import { dayOf, formatDate, type DayKey } from "../../lib/dates";
import { buildLedger, isFlow, periodRange, periodStats, type PeriodStats, type Range } from "../../lib/finance";
import type { AppData } from "../../store/types";
import { comparisonRange } from "../analytics/compare";

export type Period = "week" | "month" | "year";
export type Flow = "expense" | "income";

export function span(from:string,to:string) {
  const end = formatDate(to, {year:"always"});
  if (from === to) return end;
  return formatDate(from, {year:from.slice(0,4) === to.slice(0,4) ? "never" : "always"}) + " – " + end;
}

function totals(stats:PeriodStats) {
  return {income:stats.income, expense:stats.expense, net:stats.net};
}

// Reports contain aggregates only. Missing rates or an orphaned wallet make
// the relevant time window unusable, never silently a zero-valued transaction.
function windowStats(data:AppData, range:Range, day:DayKey) {
  const transactions = data.transactions.filter(t => {
    const d = dayOf(t.date);
    return isFlow(t) && d >= range.from && d <= range.to && d <= day;
  });
  const wallets = new Set(data.wallets.map(w=>w.id));
  if (transactions.some(t=>!t.walletId || !wallets.has(t.walletId))) return {state:"wallet"} as const;
  const {entries,skipped} = buildLedger({...data,transactions});
  if (skipped) return {state:"rates"} as const;
  if (!entries.length) return {state:"empty"} as const;
  const stats = periodStats(entries,range,day);
  // Excel represents at most 15 significant decimal digits.
  if ([stats.expense,stats.income].some(n=>!Number.isSafeInteger(n) || n>=1e15)) return {state:"overflow"} as const;
  return {state:"ready",entries,stats} as const;
}

export function makeReport(data:AppData,day:DayKey,period:Period,offset:number) {
  if (data.settings.hideAmounts) return {state:"private"} as const;
  const range = periodRange(period,Math.min(0,offset),day);
  const now = windowStats(data,range,day);
  if (now.state !== "ready") return now;
  const before = comparisonRange(range,day,"calendar");
  const prior = windowStats(data,before,day);
  // Both columns may fit in Excel while a swing from a large deficit to
  // a surplus loses cents. Keep the current report, omit only that comparison.
  const overflow = prior.state === "ready" && Math.abs(now.stats.net - prior.stats.net) >= 1e15;
  const old = prior.state === "ready" && !overflow ? prior.stats : undefined;
  const end = range.to > day ? day : range.to;
  const buckets = bucketsFor(range).filter(b=>b.from<=end);
  const income = bucketSeries(now.entries,buckets,"income");
  const expense = bucketSeries(now.entries,buckets,"expense");
  const series = buckets.map((b,i)=>({
    label:b.label, tip:b.tip, from:b.from, to:b.to>end ? end : b.to, income:income[i],expense:expense[i]
  }));
  const names = new Map(data.categories.map(c=>[c.id,c.name]));
  const rows = (kind:Flow) => {
    const group = kind === "expense" ? "expenseByCategory" : "incomeByCategory";
    const current = now.stats[group], history = old?.[group];
    return Array.from(new Set([...current.keys(), ...(history?.keys() ?? [])])).map(id=>({
      name:names.get(id) ?? tr("Без категории"), amount:current.get(id) ?? 0,
      previous:history ? history.get(id) ?? 0 : null
    })).sort((a,b)=>b.amount-a.amount || (b.previous??0)-(a.previous??0));
  };
  return {
    state:"ready", currency:data.settings.baseCurrency, period, start:range.from, end,
    label:span(range.from,end), compared:span(before.from,before.to),
    current:totals(now.stats), previous:old ? totals(old) : null,
    priorState:overflow ? "overflow" : prior.state, income:rows("income"), expense:rows("expense"), series
  } as const;
}

export type Report = Extract<ReturnType<typeof makeReport>,{state:"ready"}>;
