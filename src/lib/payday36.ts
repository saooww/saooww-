import type { AppData, ID } from "../store/types";
import { forecastMovements, reservedExpense, spendableBalance, spendingBalances, spendingWallets } from "./analytics";
import { addDays, diffDays, eachDay, endOfMonth, type DayKey } from "./dates";
import { toBase, type LedgerEntry } from "./finance";
import { planSchedule } from "./plans";
import { missingDailyRates, safeToSpend } from "./safeToSpend";
import type { Minor } from "./money";

export interface Payday {
  key: string;
  source: "plan" | "recurring";
  id: ID;
  slotId?: ID;
  categoryId?: ID;
  date: DayKey;
  title: string;
  left: Minor;
  currency: string;
  estimate?: boolean;
}

/** Each unpaid part has its own identity, even after a date change. */
export function paydayChoices(data: AppData): Payday[] {
  const wallets = new Map(spendingWallets(data).map(w => [w.id, w.currency]));
  const rows: Payday[] = [];
  for (const p of data.plans) {
    if (p.kind !== "income" || p.status !== "planned" || (p.walletId && !wallets.has(p.walletId))) continue;
    for (const part of planSchedule(p, data.transactions)) {
      if (!part.left) continue;
      rows.push({
        key: JSON.stringify(["plan", p.id, part.id]), source: "plan", id: p.id, slotId: part.id,
        categoryId: p.categoryId, date: part.date, left: part.left, estimate: p.estimate,
        title: part.label ? p.title + " · " + part.label : p.title,
        currency: p.walletId ? wallets.get(p.walletId)! : data.settings.baseCurrency
      });
    }
  }
  for (const r of data.recurring) {
    if (!r.active || r.kind !== "income" || !wallets.has(r.walletId) || r.amount <= 0) continue;
    rows.push({
      key: JSON.stringify(["recurring", r.id]), source: "recurring", id: r.id,
      categoryId: r.categoryId, date: r.nextDate, title: r.title, left: r.amount, currency: wallets.get(r.walletId)!
    });
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date) || Number(a.source === "plan") - Number(b.source === "plan"));
}

export function nearestPayday(rows: Payday[], today: DayKey) {
  const upcoming = rows.filter(p => p.date >= today);
  return upcoming.find(p => p.categoryId === "i-salary") ?? upcoming[0] ?? rows[rows.length - 1];
}

export function samePaySeries(target: Payday, other: Payday) {
  if (target.source !== other.source) return false;
  return target.source === "plan" ? target.id === other.id :
    target.categoryId === "i-salary" && other.categoryId === target.categoryId;
}

interface Charge { date: DayKey; title: string; amount: Minor }
export interface PayDayRow {
  date: DayKey;
  payments: Charge[];
  beforeIncome: Minor;
  income: Minor;
  limit: Minor;
  balance: Minor;
}

export interface PaydayPeriod {
  from: DayKey;
  through: DayKey;
  income: Minor;
  allowance: Minor;
  days: number;
}

export interface PaydayProjection {
  status: "ready";
  until: DayKey;
  opening: Minor;
  spent: Minor;
  reserved: Minor;
  payments: Charge[];
  periods: PaydayPeriod[];
  rows: PayDayRow[];
  minimum: { day: DayKey; balance: Minor };
  shortfall?: DayKey;
  budgetBinds: boolean;
}

export type PaydayResult = PaydayProjection | { status: "overdue" | "wallet" | "distant" } | { status: "rates"; currencies: string[] };

/** No part of the target payment can be spent before its arrival. For a split
 * salary, reserve every bill due on the advance day BEFORE crediting that part.
 * Work backwards to protect later bills even when the advance is too small. */
export function paydayProjection(
  data: AppData, balances: Record<ID, Minor>, entries: LedgerEntry[], today: DayKey,
  target: Payday, choices: Payday[], delay = 0, includeParts = true
): PaydayResult {
  const until = addDays(target.date, delay);
  if (until < today) return {status: "overdue"};
  // Stay within the recurrence engine's daily enumeration horizon.
  if (diffDays(until, today) > 365) return {status: "distant"};
  const wallets = new Set(spendingWallets(data).map(w => w.id));
  if (!wallets.size) return {status: "wallet"};
  const { cash } = forecastMovements(data, today, until);
  const overall = data.budgets.some(b => b.categoryId === null);
  const missing = new Set([...cash.missingRates, ...(overall ? missingDailyRates(data, today) : [])]);
  if (missing.size) return { status: "rates", currencies: [...missing] };
  const budget = overall ? safeToSpend(data, balances, entries, today)?.budgetLimit : undefined;
  const opening = spendableBalance(data, spendingBalances(data, balances, today)).total;
  const spent = entries.reduce((sum, e) => sum + (e.day === today && e.tx.kind === "expense" &&
    e.tx.walletId && wallets.has(e.tx.walletId) && !reservedExpense(e) ? e.base : 0), 0);
  const payments: Charge[] = [
    ...cash.events.filter(e => e.kind === "expense"),
    ...cash.moves.filter(m => m.cash < 0).map(m => ({ date: m.date, title: m.title, amount: -m.cash }))
  ].sort((a, b) => a.date.localeCompare(b.date));
  const charges = new Map<DayKey, Charge[]>();
  for (const p of payments) {
    const list = charges.get(p.date) ?? [];
    list.push(p);
    charges.set(p.date, list);
  }
  const advances = new Map<DayKey, Minor>();
  if (includeParts) for (const p of choices) {
    if (!samePaySeries(target, p) || p.estimate || p.date <= today || p.date >= target.date || p.key === target.key) continue;
    const value = toBase(p.left, p.currency, data.settings);
    if (value !== null) advances.set(p.date, (advances.get(p.date) ?? 0) + value);
  }

  const rows: PayDayRow[] = eachDay(today, until).map(date => ({
    date, income: advances.get(date) ?? 0, payments: charges.get(date) ?? [],
    beforeIncome: 0, limit: 0, balance: 0
  }));
  // required[i] is the minimum cash needed before that morning's bills.
  const required = new Array<number>(rows.length + 1).fill(0);
  for (let i = rows.length - 1; i >= 0; i--) {
    const r = rows[i];
    required[i] = r.payments.reduce((sum, p) => sum + p.amount, 0) + Math.max(0, required[i+1] - r.income);
  }
  const periods: PaydayPeriod[] = [];
  let balance = opening;
  let minimum = {day: today, balance};
  let shortfall: DayKey | undefined = balance < 0 ? today : undefined;
  let budgetBinds = false;
  const monthEnd = endOfMonth(today);
  rows.forEach((row, i) => {
    const bills = row.payments.reduce((sum, p) => sum + p.amount, 0);
    row.beforeIncome = balance - bills;
    balance = row.beforeIncome + row.income;
    if (!i || row.income) {
      let next = i + 1;
      while (next < rows.length - 1 && !rows[next].income) next++;
      const days = next - i;
      const pool = balance - required[i+1] + (i ? 0 : spent);
      const pace = Math.max(0, Math.floor(pool / days));
      // Today's overspend must not create a deficit on the following days.
      const allowance = !i && spent > pace && days > 1 ?
        Math.max(0, Math.floor((pool - spent) / (days - 1))) : pace;
      periods.push({from: row.date, through: rows[next-1].date, days, income: row.income, allowance});
    }
    if (row.date !== until || !i) {
      const rate = periods[periods.length - 1].allowance;
      row.limit = Math.max(0, rate - (i ? 0 : spent));
      if (budget && row.date <= monthEnd) {
        const cap = Math.max(0, i ? budget.allowance : budget.today);
        if (!i && cap < row.limit) budgetBinds = true;
        row.limit = Math.min(row.limit, cap);
      }
    }
    balance -= row.limit;
    row.balance = balance;
    const low = Math.min(row.beforeIncome, balance);
    if (low < minimum.balance) minimum = { day: row.date, balance: low };
    if (!shortfall && low < 0) shortfall = row.date;
  });
  return { status: "ready", until, opening, spent, reserved: payments.reduce((s,p) => s+p.amount, 0),
    payments, periods, rows, minimum, shortfall, budgetBinds };
}
