import type { Category, Transaction, Wallet } from "../../store/types";

/** Recent, ordinary entries for the selected account. Never duplicate external IDs,
 * receipts, scheduled operations, goals, split items or plan bindings. */
export function recentDrafts(wallet: Wallet, transactions: Transaction[], categories: Category[]) {
  const available = new Map(categories.filter(c => !c.archived).map(c => [c.id, c]));
  const seen = new Set<string>();
  const drafts = [];
  if (wallet.archived) return [];
  for (const t of transactions.filter(t => t.walletId === wallet.id && !t.splitId && !t.planId && !t.recurringId && !t.goalId && !t.debtId)
    .sort((a,b) => b.date.localeCompare(a.date))) {
    if ((t.kind !== "income" && t.kind !== "expense") || !Number.isSafeInteger(t.amount) || t.amount <= 0) continue;
    const c = t.categoryId && available.get(t.categoryId);
    if (!c || c.kind !== t.kind) continue;
    const key = JSON.stringify([c.id, t.note?.trim().toLowerCase()]);
    if (seen.has(key)) continue;
    seen.add(key);
    drafts.push({ kind: t.kind, amount: t.amount, note: t.note, categoryId: c.id, walletId: wallet.id });
    if (drafts.length === 8) break;
  }
  return drafts;
}
