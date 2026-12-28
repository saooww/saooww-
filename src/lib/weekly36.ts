import type { AppData, ID } from "../store/types";
import { addDays, dayOf, diffDays, eachDay, startOfWeek, type DayKey } from "./dates";
import { debtInfo, isFlow, periodStats, rateOf, type LedgerEntry, type Range } from "./finance";
import { planSchedule } from "./plans";
import type { Minor } from "./money";

export function weekWindow(today: DayKey, offset = 0) {
  const from = addDays(startOfWeek(today), Math.min(0, Math.trunc(offset)) * 7);
  const end = addDays(from, 6);
  const to = end < today ? end : today;
  return { from, to, end };
}

/** The ledger keeps booked history even when an account was subsequently
 * archived. Suggestions only use active categories and accounts. */
export function weeklyReview(data: AppData, entries: LedgerEntry[], today: DayKey, offset = 0) {
  if (data.settings.hideAmounts) return;
  const { from, to } = weekWindow(today, offset);
  const wallets = new Map(data.wallets.map(w => [w.id, w]));
  const excluded = new Set<ID>();
  function summarize(start: DayKey, end: DayKey) {
    const range: Range = { period: "week", from: start, to: end, days: diffDays(end, start) + 1,
      offset: diffDays(start, startOfWeek(today)) / 7, label: "" };
    const missing = new Set<string>();
    const rows = entries.filter(e => e.day >= start && e.day <= end);
    const days = eachDay(start, end).map(date => ({ date, income: 0, expense: 0 }));
    const byDate = new Map(days.map(d => [d.date, d]));
    for (const tx of data.transactions) {
      if (!isFlow(tx) || !byDate.has(dayOf(tx.date))) continue;
      const wallet = tx.walletId ? wallets.get(tx.walletId) : undefined;
      if (wallet && rateOf(wallet.currency, data.settings) === null) missing.add(wallet.currency);
      if (tx.categoryId && (!wallet || wallet.archived)) excluded.add(tx.categoryId);
    }
    // A partial total, even for the baseline, could invert the comparison.
    if (missing.size) return { start, end, missing:[...missing], totals:undefined };
    for (const {tx, day, base} of rows) {
      if (isFlow(tx)) byDate.get(day)![tx.kind] += base;
    }
    return { start, end, missing:[], totals:{ ...periodStats(rows, range, today), days } };
  }
  const current = summarize(from, to);
  const previous = summarize(addDays(from, -7), addDays(to, -7));
  const categories = data.categories.filter(c => !c.archived && c.kind === "expense" && !excluded.has(c.id));
  const candidates = categories.map(c => ({
    id:c.id, name:c.name, amount:current.totals?.expenseByCategory.get(c.id) ?? 0,
    previous:previous.totals?.count ? previous.totals.expenseByCategory.get(c.id) ?? 0 : null
  })).filter(c => c.amount > 0);
  // Prefer the largest increase. Without a positive change, review the
  // largest eligible expense category instead of inferring savings.
  const increase = (c:typeof candidates[number]) => Math.max(0, c.amount - (c.previous ?? c.amount));
  const category = candidates.sort((a,b) => increase(b)-increase(a) || b.amount-a.amount)[0];
  return { current, previous, category };
}

export type WeeklyReview = NonNullable<ReturnType<typeof weeklyReview>>;

interface Payment {
  source:"plan" | "recurring" | "debt";
  id:ID;
  slotId?:ID;
  title:string;
  date:DayKey;
  amount:Minor;
  currency:string;
  estimate?:boolean;
}

/** One unpaid item over the next seven dates, in its original currency.
 * This is a link to the source entry, never a forecast or a posting. */
export function nextWeeklyPayment(data:AppData, today:DayKey):Payment | undefined {
  if (data.settings.hideAmounts) return;
  const until = addDays(today, 6);
  const currencies = new Map(data.wallets.filter(w=>!w.archived).map(w=>[w.id,w.currency]));
  const candidates:Payment[] = [];
  function add(p:Payment) {
    if (p.date >= today && p.date <= until && p.amount > 0 && Number.isSafeInteger(p.amount)) candidates.push(p);
  }
  for (const p of data.plans) {
    const currency = p.walletId && currencies.get(p.walletId);
    if (!currency || p.status !== "planned" || p.kind !== "expense" || p.date > until) continue;
    for (const part of planSchedule(p, data.transactions)) {
      add({ source:"plan", id:p.id, slotId:p.parts?.length ? part.id : undefined, date:part.date,
        amount:part.left, currency, title:p.title, estimate:p.estimate });
    }
  }
  for (const r of data.recurring) {
    const currency = currencies.get(r.walletId);
    if (!currency || !r.active || r.kind !== "expense" || r.nextDate < today || r.nextDate > until) continue;
    if (data.transactions.some(t=>t.recurringId === r.id && t.kind === "expense" && dayOf(t.date) === r.nextDate)) continue;
    add({ source:"recurring", id:r.id, date:r.nextDate, title:r.title, amount:r.amount, currency });
  }
  for (const d of data.debts) {
    if (d.direction !== "i_owe" || !d.dueDate || d.dueDate < today || d.dueDate > until) continue;
    add({ source:"debt", id:d.id, date:d.dueDate, title:d.counterparty,
      amount:debtInfo(d, data.transactions, today).remaining, currency:d.currency });
  }
  return candidates.sort((a,b) => a.date.localeCompare(b.date))[0];
}
