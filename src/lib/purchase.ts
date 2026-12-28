import type { AppData, ID, Transaction } from "../store/types";
import { capitalForecast } from "./analytics";
import type { DayKey } from "./dates";
import { buildLedger, computeBalances, goalInfo, goalSaved, toBase } from "./finance";
import { goalPace, goalWhatIf } from "./goals";
import type { Minor } from "./money";
import { safeToSpend } from "./safeToSpend";

/** Month-end here must match the forecast after booking an ordinary expense,
 * including its effect on the rolling spending rate. No store mutations. */
function snapshot(data: AppData, today: DayKey) {
  const balances = computeBalances(data.wallets, data.transactions);
  const { entries } = buildLedger(data);
  const limit = safeToSpend(data, balances, entries, today);
  const f = capitalForecast(data, balances, entries, today);
  const income = f.cashItems.find(i => i.kind === "income" && i.amount > 0)?.date;
  // Include the live starting balance, but not the receipt day's close.
  // An expected payment later today cannot fund the purchase right now.
  const beforeIncome = f.cashPath.filter((p, i) => !i || !income || p.day < income);
  const minimum = beforeIncome.reduce((low, p) => p.value < low.value ? p : low);
  const gap = beforeIncome.find(p => p.value < 0);
  return { balances, available: limit?.today, income, minimum, gap, end: f.cashEnd,
    until: f.until, rate: f.dailyRate, missing: f.missingRates };
}

export function previewPurchase(data: AppData, today: DayKey, walletId: ID, amount: Minor) {
  const wallet = data.wallets.find(w => w.id === walletId && !w.archived);
  if (!wallet || !Number.isSafeInteger(amount) || amount <= 0) return null;
  const cost = toBase(amount, wallet.currency, data.settings);
  if (cost === null || !Number.isSafeInteger(cost)) return null;
  const date = today + "T12:00";
  const item: Transaction = { id: "preview", kind: "expense", walletId, amount, date, createdAt: date, tags: [] };
  const before = snapshot(data, today);
  const after = snapshot({ ...data, transactions: [item, ...data.transactions] }, today);
  if (![after.balances[walletId], after.end, after.minimum.value, after.available].every(Number.isSafeInteger)) return null;

  // A separate envelope never changes. A linked goal follows its own wallet.
  // Hold the original pace constant to isolate the one-time withdrawal.
  const linked = data.goals.find(g => !g.archived && g.walletId === walletId && g.currency === wallet.currency);
  const pace = linked && goalPace(linked, data, before.balances, today);
  let goal;
  if (linked && pace && pace > 0 && after.balances[walletId] >= 0) {
    const eta = (balances: Record<ID, Minor>) => {
      const info = goalInfo(linked, goalSaved(linked, {}, balances), today);
      return goalWhatIf(linked, info, pace, 0, today).eta;
    };
    const from = eta(before.balances), to = eta(after.balances);
    if (from && to && from !== to) goal = { name: linked.name, from, to };
  }
  return { before, after, goal, cost };
}
