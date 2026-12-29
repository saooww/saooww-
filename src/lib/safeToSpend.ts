import { addDays, diffDays, endOfMonth, startOfMonth, type DayKey } from "./dates";
import { forecastMovements, movementDays, reservedExpense, spendableBalance, spendingBalances, spendingWallets } from "./analytics";
import { debtInfo, rateOf, type LedgerEntry } from "./finance";
import { planItems } from "./plans";
import { occurrencesInRange } from "./recurrence";
import type { Minor } from "./money";
import type { AppData, ID } from "../store/types";

/** One reproducible limit, in minor units. Positive planned and paid amounts are deducted. */
export interface SpendingLimit {
  start: Minor;
  prior: Minor;
  paidToday: Minor;
  planned: Minor;
  income: Minor;
  transfers: Minor;
  pool: Minor;
  until: DayKey;
  days: number;
  allowance: Minor;
  /** Discretionary spending only. Scheduled payments have already been reserved. */
  spentToday: Minor;
  today: Minor;
}

export interface SafeToSpend extends SpendingLimit {
  /** Days left in the month including today, even when the cash horizon is shorter. */
  daysLeft: number;
  /** Known payments and plans until the end of the month (incl. today). */
  obligations: Minor;
  basis: "cash" | "budget";
  /** Past due plan instalments are not a promise of money tomorrow. */
  overdueIncome: Minor;
  /** Incoming cash that has not been posted yet, including external transfers. */
  expected: Minor;
  cashLimit: SpendingLimit;
  budgetLimit?: SpendingLimit;
  /** First gap even if there is no more discretionary spending. */
  shortfall?: { day: DayKey; amount: Minor };
}

function limit(input: Omit<SpendingLimit, "pool" | "allowance" | "today">): SpendingLimit {
  const pool = input.start - input.prior - input.paidToday - input.planned + input.income + input.transfers;
  const allowance = Math.max(0, Math.floor(pool / input.days / 100) * 100);
  return { ...input, pool, allowance, today: allowance - input.spentToday };
}

/** A missing rate must not silently erase a liability or a budget expense.
 * Ignore unrelated savings unless they affect one of the two limits. */
export function missingDailyRates(data: AppData, today: DayKey): string[] {
  const end = endOfMonth(today);
  const missing = new Set<string>();
  const listed = new Map(data.wallets.filter(w => rateOf(w.currency, data.settings) === null).map(w => [w.id, w.currency]));
  const liquid = new Set(spendingWallets(data).map(w => w.id));
  const requireRate = (id?: ID) => {
    const code = id && listed.get(id);
    if (code) missing.add(code);
  };
  if (listed.size) {
    for (const id of liquid) requireRate(id);
    const budget = data.budgets.some(b => b.categoryId === null);
    if (budget) {
      const first = startOfMonth(today);
      for (const t of data.transactions) {
        if (t.kind === "expense" && t.date.slice(0, 10) >= first && t.date.slice(0, 10) <= today) requireRate(t.walletId);
      }
      for (const p of data.plans) {
        if (p.kind === "expense" && p.walletId && listed.has(p.walletId) &&
            planItems(p, data.transactions).some(i => i.date <= end)) requireRate(p.walletId);
      }
    }
    for (const r of data.recurring) {
      if (!r.active || r.nextDate > end) continue;
      const outgoing = r.kind === "transfer" && liquid.has(r.walletId) && r.toWalletId && !liquid.has(r.toWalletId);
      if ((outgoing || (budget && r.kind === "expense")) && occurrencesInRange(r, today, end).length) {
        requireRate(r.walletId);
        if (outgoing) requireRate(r.toWalletId);
      }
    }
  }
  for (const d of data.debts) {
    if (d.direction === "i_owe" && d.dueDate && d.dueDate <= end && rateOf(d.currency, data.settings) === null &&
        debtInfo(d, data.transactions, today).remaining > 0) missing.add(d.currency);
  }
  return [...missing];
}

/**
 * «Можно потратить сегодня». A positive month-end balance can hide a gap before
 * payday. Check every daily closing balance against an equal allowance from
 * today through that date. Restore today's ordinary expenses to the starting
 * balance, then subtract them from the allowance exactly once. A booked plan
 * replaces its reservation instead of using up the day's ordinary allowance.
 */
export function safeToSpend(data: AppData, balances: Record<ID, Minor>, entries: LedgerEntry[], today: DayKey, scenario: "planned" | "no-receipts" = "planned"): SafeToSpend | null {
  const everyday = spendingWallets(data);
  if (!everyday.length || missingDailyRates(data, today).length) return null;
  const everydayIds = new Set(everyday.map(w => w.id));
  const available = spendableBalance(data, spendingBalances(data, balances, today)).total;
  const mFrom = startOfMonth(today);
  const mTo = endOfMonth(today);
  const daysLeft = diffDays(mTo, today) + 1;

  let prior = 0, spentToday = 0, paidToday = 0;
  let cashSpent = 0, cashPaid = 0;
  for (const e of entries) {
    if (e.tx.kind !== "expense" || e.day < mFrom || e.day > today) continue;
    if (e.day < today) {
      prior += e.base;
      continue;
    }
    const liquid = e.tx.walletId && everydayIds.has(e.tx.walletId);
    if (reservedExpense(e)) {
      paidToday += e.base;
      if (liquid) cashPaid += e.base;
    } else {
      spentToday += e.base;
      if (liquid) cashSpent += e.base;
    }
  }

  const { cash, plannedSpend } = forecastMovements(data, today, mTo);
  const movements = movementDays(cash, "cash");
  const overdueIncome = cash.overdueIncome;
  const expected = cash.income + cash.moves.reduce((n, move) => n + Math.max(0, move.cash), 0);
  const start = available + cashSpent + cashPaid;
  let income = 0, transfers = 0, planned = 0;
  let cashLimit: SpendingLimit | undefined;
  let shortfall: SafeToSpend["shortfall"];
  for (let day = today, days = 1; day <= mTo; day = addDays(day, 1), days++) {
    const row = movements.get(day);
    planned += row?.expense ?? 0;
    transfers -= row?.outgoing ?? 0;
    // Today's pending receipts are expectations, not money already on the card.
    // Future dates use the same end-of-day convention as the month forecast.
    if (scenario === "planned" && day !== today) {
      income += row?.income ?? 0;
      transfers += row?.incoming ?? 0;
    }
    const candidate = limit({
      start, prior: 0, paidToday: cashPaid, planned, income, transfers,
      spentToday: cashSpent, days, until: day
    });
    if (!shortfall && candidate.pool < cashSpent) shortfall = { day, amount: cashSpent - candidate.pool };
    // Compare before rounding. Prefer the whole month if the rates are equal.
    if (!cashLimit || candidate.pool / days <= cashLimit.pool / cashLimit.days) cashLimit = candidate;
    if (scenario === "planned" && day === today) {
      income += row?.income ?? 0;
      transfers += row?.incoming ?? 0;
    }
  }
  if (!cashLimit) return null;
  const overall = data.budgets.find(b => b.categoryId === null);
  const budgetLimit = overall && limit({
    start: overall.limit, prior, paidToday, planned: plannedSpend, income: 0,
    transfers: 0, spentToday, days: daysLeft, until: mTo
  });
  // The monthly budget also covers expenses paid from non-everyday accounts.
  // Compare what is actually left today, not just the two initial pools.
  const budget = budgetLimit && (budgetLimit.today < cashLimit.today ||
    (budgetLimit.today === cashLimit.today && budgetLimit.pool / daysLeft < cashLimit.pool / cashLimit.days));
  return {
    ...(budget ? budgetLimit : cashLimit), daysLeft, obligations: cash.expense, overdueIncome, expected,
    basis: budget ? "budget" : "cash", cashLimit, budgetLimit, shortfall
  };
}
