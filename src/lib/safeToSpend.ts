import { diffDays, endOfMonth, startOfMonth, type DayKey } from "./dates";
import { forecastMovements, spendableBalance, spendingWallets } from "./analytics";
import { type LedgerEntry } from "./finance";
import type { Minor } from "./money";
import type { AppData, ID } from "../store/types";

export interface SafeToSpend {
  /** What can still be spent today (negative — over the limit) */
  today: Minor;
  /** Today's allowance before today's spending */
  allowance: Minor;
  spentToday: Minor;
  /** Days left in the month, today included */
  daysLeft: number;
  /** Known payments and plans until the end of the month (incl. today) */
  obligations: Minor;
  /** Which limit is tighter: money in everyday wallets or the monthly budget */
  basis: "cash" | "budget";
  /** Reproducible calculation for the detail view. */
  pool: Minor;
  start: Minor;
  prior: Minor;
  planned: Minor;
  income: Minor;
  transfers: Minor;
}

/**
 * «Можно потратить сегодня»: money available for everyday spending until the
 * end of the month, spread evenly over the days left.
 *
 * cash   — everyday wallets (savings and investments excluded) plus expected
 *          income, minus known payments, plans and debts due this month;
 * budget — the overall monthly budget minus what was spent before today and
 *          what is already scheduled.
 * The tighter of the two wins. Today's spending is added back to get the
 * start-of-day pool, so spending X today lowers the figure by exactly X.
 * Transfers inside the spending pool don't change it.
 */
export function safeToSpend(data: AppData, balances: Record<ID, Minor>, entries: LedgerEntry[], today: DayKey): SafeToSpend | null {
  const everyday = spendingWallets(data);
  if (!everyday.length) return null;
  const everydayIds = new Set(everyday.map(w => w.id));
  const available = spendableBalance(data, balances).total;
  const mFrom = startOfMonth(today);
  const mTo = endOfMonth(today);
  const daysLeft = diffDays(mTo, today) + 1;

  let spentToday = 0;
  let spentTodayEveryday = 0;
  let spentBeforeToday = 0;
  for (const e of entries) {
    if (e.tx.kind !== "expense" || e.day < mFrom || e.day > today) continue;
    if (e.day === today) {
      spentToday += e.base;
      if (e.tx.walletId && everydayIds.has(e.tx.walletId)) spentTodayEveryday += e.base;
    } else spentBeforeToday += e.base;
  }

  const { cash, plannedSpend } = forecastMovements(data, today, mTo);
  const start = available + spentTodayEveryday;
  const cashPool = start + cash.income + cash.transferNet - cash.expense;
  const overall = data.budgets.find(b => b.categoryId === null);
  const budgetPool = overall ? overall.limit - spentBeforeToday - plannedSpend : Infinity;
  const budget = budgetPool < cashPool;
  const pool = Math.min(budgetPool, cashPool);
  const allowance = Math.max(0, Math.floor(pool / daysLeft / 100) * 100);
  const spent = budget ? spentToday : spentTodayEveryday;
  return {
    today: allowance - spent, allowance, spentToday: spent, daysLeft, obligations: cash.expense,
    basis: budget ? "budget" : "cash", pool,
    start: budget ? overall!.limit : start,
    prior: budget ? spentBeforeToday : 0,
    planned: budget ? plannedSpend : cash.expense,
    income: budget ? 0 : cash.income,
    transfers: budget ? 0 : cash.transferNet
  };
}
