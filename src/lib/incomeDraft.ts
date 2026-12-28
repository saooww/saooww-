import { addDays, addMonths, type DayKey } from "./dates";
import { uid } from "./id";
import { amountToInput, parseBalance } from "./money";
import type { Plan, Wallet } from "../store/types";

/** Recent examples are taken from the user's live data. Never copy ledger or series links. */
export function incomeExamples(plans: Plan[], wallets: Wallet[]) {
  const active = new Set(wallets.filter(w => !w.archived).map(w => w.id));
  const names = new Set<string>();
  return plans.filter(p => p.kind === "income" && p.status !== "skipped" && p.walletId && active.has(p.walletId))
    .sort((a,b) => b.createdAt.localeCompare(a.createdAt) || b.date.localeCompare(a.date))
    .filter(p => {
      const key = p.title.trim().toLowerCase() + "\0" + p.walletId;
      if (names.has(key)) return false;
      names.add(key);
      return true;
    }).slice(0, 6);
}

export function incomeDraft(plan: Plan, target: DayKey) {
  const delta = (Number(target.slice(0,4)) - Number(plan.date.slice(0,4))) * 12 + Number(target.slice(5,7)) - Number(plan.date.slice(5,7));
  return {
    title: plan.title, walletId: plan.walletId, categoryId: plan.categoryId,
    date: addMonths(plan.date, delta), amount: amountToInput(plan.amount),
    parts: plan.parts?.map(p => ({ id: uid("pp-"), label: p.label ?? "", date: addMonths(p.date, delta), buf: amountToInput(p.amount) })) ?? []
  };
}

export function isIncomeDate(value: DayKey) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && addDays(value, 0) === value;
}

export function shareIncome(total: number, count: number) {
  if (!Number.isSafeInteger(total) || !Number.isSafeInteger(count) || count < 2 || total < count) return [];
  const each = Math.floor(total / count);
  return Array.from({length: count}, (_, i) => each + (i < total % count ? 1 : 0));
}

export function receiptAmounts(lines: Array<{ walletId: string; buf: string }>, wallets: Wallet[], currency: string, received: number) {
  const used = new Set<string>();
  let total = 0;
  for (const line of lines) {
    const value = parseBalance(line.buf);
    if (!value || value < 0 || used.has(line.walletId) || !wallets.some(w => !w.archived && w.id === line.walletId && w.currency === currency)) return null;
    used.add(line.walletId);
    total += value;
  }
  return total && Number.isSafeInteger(total + received) ? total : null;
}
