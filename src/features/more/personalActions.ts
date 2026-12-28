import { addDays, type DayKey } from "../../lib/dates";
import { goalSaved } from "../../lib/finance";
import type { AppData, ID } from "../../store/types";

// Only the visibility flags are persisted. Suggestions are derived from the open ledger.
export const personalItems = ["expense", "payment", "goal"] as const;
export type PersonalItem = typeof personalItems[number];

export function readPersonal(value: string | null): PersonalItem[] {
  if (value === null) return [...personalItems];
  const saved = value.split(",");
  return personalItems.filter(item => saved.includes(item));
}

/** Rank complete category/account pairs by distinct shopping days. A large
 * shopping trip, a split receipt or a scheduled bill must not dominate. */
export function frequentExpense(data: AppData, today: DayKey) {
  if (data.settings.hideAmounts) return;
  const from = addDays(today, -29);
  const wallets = new Set(data.wallets.filter(w=>!w.archived).map(w=>w.id));
  const categories = new Map(data.categories.filter(c=>!c.archived && c.kind === "expense").map(c=>[c.id,c]));
  const pairs = new Map<string,{walletId:ID;categoryId:ID;days:Set<DayKey>;latest:string}>();
  for (const tx of data.transactions) {
    if (tx.kind !== "expense" || tx.amount <= 0 || !Number.isSafeInteger(tx.amount)
      || tx.splitId || tx.planId || tx.recurringId || tx.goalId || tx.debtId) continue;
    const {categoryId,walletId} = tx;
    if (!categoryId || !categories.has(categoryId) || !walletId || !wallets.has(walletId)) continue;
    const date = tx.date.slice(0,10);
    if (date < from || date > today) continue;
    const key = JSON.stringify([categoryId,walletId]);
    const entry = pairs.get(key) ?? {walletId,categoryId,days:new Set<DayKey>(),latest:tx.date};
    entry.days.add(date);
    if (entry.latest < tx.date) entry.latest = tx.date;
    pairs.set(key,entry);
  }
  const first = [...pairs.values()].filter(p=>p.days.size >= 2)
    .sort((a,b)=>b.days.size-a.days.size || b.latest.localeCompare(a.latest))[0];
  if (!first) return;
  return {name:categories.get(first.categoryId)!.name, walletId:first.walletId, categoryId:first.categoryId};
}

/** Compare fractions, never absolute balances across different currencies.
 * The goal sheet chooses the amount separately and checks the actual funds. */
export function closestGoal(data: AppData, balances:Record<ID,number>, env:Record<ID,number>) {
  if (data.settings.hideAmounts) return;
  const live = data.wallets.filter(w=>!w.archived);
  let best: {id: ID; name:string; fraction:number} | undefined;
  for (const g of data.goals) {
    if (g.archived || g.target <= 0 || !Number.isSafeInteger(g.target)) continue;
    if (g.walletId && !live.some(w=>w.id === g.walletId && w.currency === g.currency)) continue;
    if (!live.some(w=>w.id !== g.walletId && w.currency === g.currency && balances[w.id] > 0)) continue;
    const fraction = goalSaved(g,env,balances)/g.target;
    if (fraction < 1 && fraction > (best?.fraction ?? -1)) best = {id:g.id,name:g.name,fraction};
  }
  return best;
}
