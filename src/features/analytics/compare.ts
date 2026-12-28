import { addDays, diffDays, type DayKey } from "../../lib/dates";
import { periodRange, type Range, type PeriodStats } from "../../lib/finance";

export type Comparison = "calendar" | "equal";

/** Compare elapsed dates, never planned days. Equal windows are adjacent,
 * including when the preceding calendar month is shorter. */
export function comparisonRange(range: Range, today: DayKey, mode: Comparison): Range {
  const prior = periodRange(range.period, range.offset - 1, today);
  const elapsed = Math.min(range.days, diffDays(today, range.from) + 1);
  if (mode === "equal") return {
    ...prior, days:elapsed, from:addDays(range.from, -elapsed), to:addDays(range.from, -1)
  };
  if (elapsed === range.days || elapsed >= prior.days) return prior;
  return { ...prior, days:elapsed, to:addDays(prior.from, elapsed - 1) };
}

/** Include categories that disappeared. Changes reconcile to the total
 * difference, including entries without a category. */
export function drivers(now: PeriodStats, then: PeriodStats, kind: "income" | "expense") {
  const a = kind === "income" ? now.incomeByCategory : now.expenseByCategory;
  const b = kind === "income" ? then.incomeByCategory : then.expenseByCategory;
  return [...new Set([...a.keys(), ...b.keys()])].map(id=>{
    const current = a.get(id) ?? 0;
    const previous = b.get(id) ?? 0;
    return { id, current, previous, diff:current - previous };
  }).filter(x=>x.diff !== 0).sort((a,b)=>Math.abs(b.diff) - Math.abs(a.diff));
}
