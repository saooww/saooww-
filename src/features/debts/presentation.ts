import type { DebtFilter, DebtPerson } from "../../lib/debts";
import { walletEffects } from "../../lib/finance";
import type { Transaction } from "../../store/types";

/** The shortcut above the list should honour the active filter and search.
 * A person can have several loans, only some of which match the filter. */
export function nearestDebt(people: DebtPerson[], filter: DebtFilter) {
  if (filter === "closed" || filter === "undated") return;
  let next: DebtPerson["debts"][number] | undefined;
  for (const person of people) for (const item of person.debts) {
    const { debt, info } = item;
    if (!debt.dueDate || info.status === "closed") continue;
    if (filter === "overdue" && info.status !== "overdue") continue;
    if (filter === "week" && (info.daysToDue === null || info.daysToDue < 0 || info.daysToDue >= 7)) continue;
    if (filter === "partial" && !info.paid) continue;
    if ((filter === "owed_to_me" || filter === "i_owe") && debt.direction !== filter) continue;
    if (!next?.debt.dueDate || debt.dueDate < next.debt.dueDate) next = item;
  }
  return next;
}

/** Replace the old payment only if it was already booked to this account. */
export function afterRepayment(balance:number, walletId:string, change:number, original?:Transaction) {
  const prior = original ? walletEffects(original).find(([id]) => id === walletId)?.[1] : undefined;
  return balance - (prior ?? 0) + change;
}
