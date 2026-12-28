import { endOfMonth, startOfMonth, type DayKey } from "./dates";
import { toBase } from "./finance";
import { planSchedule, type PlanSlot } from "./plans";
import type { Plan, Settings, Transaction, Wallet } from "../store/types";

export interface IncomeDue { plan: Plan; slot: PlanSlot; currency: string }

/** Month totals follow due dates, not a split plan's first date. Pending
 * earlier payments remain actionable, separately from this month's target. */
export function monthIncomes(plans: Plan[], transactions: Transaction[], wallets: Wallet[], settings: Settings, month: DayKey, today: DayKey) {
  const from = startOfMonth(month);
  const to = endOfMonth(month);
  const current = from <= today && to >= today;
  const currencies = new Map(wallets.map(w => [w.id, w.currency]));
  const byPlan = new Map<string, Transaction[]>();
  for (const tx of transactions) {
    if (!tx.planId) continue;
    const items = byPlan.get(tx.planId) ?? [];
    items.push(tx);
    byPlan.set(tx.planId, items);
  }
  const due: IncomeDue[] = [];
  const missing = new Set<string>();
  let overflow = false;
  const all = new Set<Plan>();
  let received = 0, expected = 0, estimate = false, carry = false;
  for (const plan of plans) {
    if (plan.kind !== "income" || plan.status === "skipped") continue;
    const currency = currencies.get(plan.walletId ?? "") ?? settings.baseCurrency;
    for (const slot of planSchedule(plan, byPlan.get(plan.id) ?? [])) {
      if (slot.date > to) continue;
      const pending = plan.status === "planned" && slot.left > 0;
      if (slot.date < from) {
        if (!current || !pending) continue;
        carry = true;
      } else {
        const full = toBase(slot.amount, currency, settings);
        const got = toBase(plan.status === "done" ? slot.amount : slot.got, currency, settings);
        if (full === null || got === null) missing.add(currency);
        else if (!Number.isSafeInteger(full + expected) || !Number.isSafeInteger(got + received)) overflow = true;
        else {
          expected += full;
          received += got;
          estimate ||= !!plan.estimate && pending;
        }
      }
      all.add(plan);
      if (pending) due.push({ plan, slot, currency });
    }
  }
  due.sort((a, b) => a.slot.date.localeCompare(b.slot.date));
  const list = [...new Set([...due.map(x => x.plan), ...all])];
  return { list, overflow, expected, received, left: expected - received, next: due[0] as IncomeDue | undefined, estimate, today, month, carry, missing: [...missing] };
}
