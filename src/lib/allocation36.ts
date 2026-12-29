import { tr } from "../i18n/i18n";
import type { AppData, ID, Transaction } from "../store/types";
import { addDays, dayOf, type DayKey } from "./dates";
import { availableBalances, computeBalances, goalEnvelopes, goalSaved } from "./finance";
import { uid } from "./id";
import type { Minor } from "./money";
import { planItems } from "./plans";
import { occurrencesInRange } from "./recurrence";

export interface AllocationDraft {
  incomeId: ID;
  walletId: ID;
  currency: string;
  incomeAmount: Minor;
  total: Minor;
  payments: Minor;
  reserve: Minor;
  reserveId?: ID;
  goal: Minor;
  goalId?: ID;
  goalWalletId?: ID;
}

interface Receipt extends AllocationDraft {
  day: DayKey;
  reserveTxId?: ID;
  goalTxId?: ID;
}

// A receipt on the original income is a historical breakdown, not another
// income or a new payment. Keeping it here also covers a split with no transfers.
declare module "../store/types" {
  interface Transaction { allocation36?: Receipt }
}

const valid = (n: number) => Number.isSafeInteger(n) && n >= 0;

export function alreadyAllocated(tx: Transaction) {
  return tx.allocation36?.incomeId === tx.id;
}

export function allocationReceipt(tx: Transaction) {
  const r = tx.allocation36;
  if (!r || !alreadyAllocated(tx) || ![r.total, r.payments, r.reserve, r.goal].every(valid)
    || !r.total || r.payments + r.reserve + r.goal > r.total
    || typeof r.currency !== "string" || typeof r.day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(r.day)) return null;
  return r;
}

export function postedIncomes(data: AppData, today: DayKey) {
  const ids = new Set(data.wallets.filter(w => !w.archived).map(w => w.id));
  return data.transactions.filter(t => t.kind === "income" && t.walletId && ids.has(t.walletId)
    && valid(t.amount) && t.amount > 0 && dayOf(t.date) <= today)
    .sort((a, b) => b.date.localeCompare(a.date));
}

// Work entirely in the receiving wallet's native currency. A debt or a plan
// without a specified account cannot safely be assigned to this particular one.
function upcoming(data: AppData, walletId: ID, today: DayKey) {
  const end = addDays(today, 29);
  const items = data.plans.filter(p => p.walletId === walletId && p.kind === "expense")
    .flatMap(p => planItems(p, data.transactions)
      .filter(x => x.date >= today && x.date <= end)
      .map(x => ({ title: p.title, date: x.date, amount: x.amount })));
  for (const r of data.recurring) {
    if (r.walletId !== walletId || !r.active || r.kind !== "expense") continue;
    for (const date of occurrencesInRange(r, today, end)) items.push({ title: r.title, date, amount: r.amount });
  }
  return items.sort((a, b) => a.date.localeCompare(b.date));
}

export function allocationContext(data: AppData, incomeId: ID, today: DayKey) {
  const income = data.transactions.find(t => t.id === incomeId);
  if (!income || income.kind !== "income" || !valid(income.amount) || income.amount === 0
    || dayOf(income.date) > today || alreadyAllocated(income)) return null;
  const wallet = data.wallets.find(w => w.id === income.walletId && !w.archived);
  if (!wallet) return null;
  const balances = computeBalances(data.wallets, data.transactions);
  const envelopes = goalEnvelopes(data.transactions);
  const balance = availableBalances(data, balances, today)[wallet.id];
  const total = valid(balance) ? Math.min(balance, income.amount) : 0;
  const destinations = data.wallets.filter(w => w.id !== wallet.id && w.currency === wallet.currency
    && !w.archived && w.includeInTotal === wallet.includeInTotal && Number.isSafeInteger(balances[w.id]))
    .sort((a, b) => Number(b.kind === "savings") - Number(a.kind === "savings"));
  const goals = data.goals.filter(g => !g.archived && g.currency === wallet.currency
    && (g.walletId ? destinations.some(w => w.id === g.walletId) : wallet.includeInTotal))
    .map(g => ({ ...g, remaining: g.target - goalSaved(g, envelopes, balances) }))
    .filter(g => valid(g.remaining) && g.remaining > 0)
    .sort((a, b) => Number(!!b.primary) - Number(!!a.primary));
  const items = upcoming(data, wallet.id, today);
  const due = items.reduce((sum, item) => sum + item.amount, 0);
  const payments = Math.min(total, due);
  const room = total - payments;
  const goal = goals[0];
  const savings = destinations.find(w => w.kind === "savings" && w.id !== goal?.walletId);
  const suggestion: AllocationDraft = {
    incomeId, walletId: wallet.id, currency: wallet.currency, incomeAmount: income.amount, total,
    payments, reserveId: savings?.id, reserve: savings ? Math.floor(room / 10) : 0,
    goalId: goal?.id, goalWalletId: goal?.walletId,
    goal: goal ? Math.min(Math.floor(room / 10), goal.remaining) : 0
  };
  return { income, wallet, total, destinations, goals, items, due, suggestion };
}

export type AllocationContext = NonNullable<ReturnType<typeof allocationContext>>;

export function checkAllocation(ctx: AllocationContext, d: AllocationDraft): string | null {
  if (d.incomeId !== ctx.income.id || d.walletId !== ctx.wallet.id || d.currency !== ctx.wallet.currency
    || d.incomeAmount !== ctx.income.amount || d.total !== ctx.total) return tr("Поступление или остаток изменились. Обновите расчёт.");
  if (!ctx.total) return tr("На счёте нет доступного остатка.");
  if (![d.payments, d.reserve, d.goal].every(valid)) return tr("Введите сумму с точностью до двух знаков после запятой.");
  if (d.payments + d.reserve + d.goal > ctx.total) return tr("Сумма превышает доступный остаток.");
  if (d.reserve && !ctx.destinations.some(w => w.id === d.reserveId)) return tr("Выберите отдельный счёт для резерва.");
  if (d.goal) {
    const goal = ctx.goals.find(g => g.id === d.goalId);
    if (!goal || d.goalWalletId !== goal.walletId) return tr("Снова выберите цель.");
    if (d.goal > goal.remaining) return tr("Взнос превышает остаток до цели.");
    if (d.reserve && goal.walletId === d.reserveId) return tr("Резерв и цель не могут пополнять один и тот же счёт.");
  }
  return null;
}

/** Recheck the live snapshot and commit every entry together, or none. */
export function applyAllocation(data: AppData, draft: AllocationDraft, now: string): Transaction[] | null {
  if (data.settings.hideAmounts) return null;
  const ctx = allocationContext(data, draft.incomeId, dayOf(now));
  if (!ctx || checkAllocation(ctx, draft)) return null;
  const { reserve, reserveId, goal, goalId, goalWalletId, walletId } = draft;
  const entries: Transaction[] = [];
  const common = { walletId, date: now, createdAt: now, tags: [] };
  const receipt: Receipt = { ...draft, day: dayOf(now) };
  if (reserve) {
    receipt.reserveTxId = uid("t-");
    entries.push({ ...common, id: receipt.reserveTxId, kind: "transfer", toWalletId: reserveId,
      amount: reserve, note: tr("Резерв из поступления") });
  }
  if (goal) {
    receipt.goalTxId = uid("t-");
    entries.push({ ...common, id: receipt.goalTxId, goalId, amount: goal,
      note: ctx.goals.find(g => g.id === goalId)?.name,
      ...(goalWalletId ? { kind: "transfer", toWalletId: goalWalletId } : { kind: "goal", flow: "out" }) });
  }
  const transactions = [...entries, ...data.transactions.map(t =>
    t.id === draft.incomeId ? { ...t, updatedAt: now, allocation36: receipt } : t)];
  const balances = computeBalances(data.wallets, transactions);
  if (entries.some(tx => tx.toWalletId && !Number.isSafeInteger(balances[tx.toWalletId]))) return null;
  return transactions;
}
