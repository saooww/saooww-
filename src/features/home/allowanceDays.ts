import { forecastMovements, reservedExpense, spendingWallets } from "../../lib/analytics";
import { endOfMonth } from "../../lib/dates";
import { crossAmount, toBase, type LedgerEntry } from "../../lib/finance";
import { monthDots } from "../../lib/monthRing";
import type { SafeToSpend } from "../../lib/safeToSpend";
import type { AppData, Settings } from "../../store/types";

/** The historical dots use the same scope as the *binding* daily limit.
 * Upcoming movements are independent, always for spending accounts. */
export function allowanceDays(data: AppData, entries: LedgerEntry[], today: string, limit: SafeToSpend) {
  const ids = limit.basis === "cash" ? new Set(spendingWallets(data).map(w => w.id)) : null;
  const everyday = entries.filter(e => e.tx.kind === "expense" && !reservedExpense(e) &&
    (!ids || (e.tx.walletId && ids.has(e.tx.walletId))));
  const { cash } = forecastMovements(data, today, endOfMonth(today));
  const pending = [
    ...cash.events.map(e => ({day:e.date, title:e.title, value:e.kind === "income" ? e.amount : -e.amount})),
    ...cash.moves.map(t => ({day:t.date, title:t.title, value:t.cash}))
  ];
  return {
    days: monthDots(everyday, today, limit.allowance).map(dot => ({
      ...dot, scheduled: pending.filter(row => row.day === dot.day)
    })),
    everyday,
    missing: cash.missingRates
  };
}

/** A rounded FX conversion must never bump a shortcut above its target. */
export function purchaseSteps(remaining: number, currency: string, settings: Settings) {
  const amounts = new Set<number>();
  for (const divisor of [4, 2, 1]) {
    const target = Math.floor(remaining / divisor);
    if (target < 1) continue;
    const value = crossAmount(target, settings.baseCurrency, currency, settings);
    if (value === null || !Number.isSafeInteger(value)) continue;
    const cost = toBase(value, currency, settings);
    const proposed = cost !== null && cost > target ? value - 1 : value;
    const base = toBase(proposed, currency, settings);
    if (base !== null && base > 0 && base <= target && proposed > 0) amounts.add(proposed);
  }
  return [...amounts];
}
