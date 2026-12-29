import { dayOf, endOfMonth, startOfMonth, type DayKey } from "./dates";
import { toBase } from "./finance";
import { isIncomeDate } from "./incomeDraft";
import { planSchedule, type PlanSlot } from "./plans";
import type { Plan, Settings, Transaction, Wallet } from "../store/types";

export interface IncomeDue { plan: Plan; slot: PlanSlot; currency: string }

function linkedBy(tx: Transaction, today: DayKey): tx is Transaction & { planId: string } {
  if (tx.kind !== "income" || !tx.planId || typeof tx.date !== "string") return false;
  const day = dayOf(tx.date);
  return day <= today && isIncomeDate(day);
}

/** A plan's status and a future ledger row are not proof of receipt. */
export function postedPlanIncomes(transactions: Transaction[], today: DayKey): Transaction[] {
  return transactions.filter(t => linkedBy(t, today) && Number.isSafeInteger(t.amount) && t.amount > 0);
}

/** Month totals follow due dates, not a split plan's first date. Pending
 * earlier payments remain actionable, separately from this month's target.
 * covered and received are amounts in base minor units. Only covered counts
 * towards the progress bar. A manually closed shortfall is no longer due. */
export function monthIncomes(plans: Plan[], transactions: Transaction[], wallets: Wallet[], settings: Settings, month: DayKey, today: DayKey) {
  const from = startOfMonth(month);
  const to = endOfMonth(month);
  const current = from <= today && to >= today;
  const currencies = new Map(wallets.map(w => [w.id, w.currency]));
  type Receipts = { items: Transaction[]; total: number; invalid: boolean };
  const byPlan = new Map<string, Receipts>();
  for (const tx of transactions) {
    if (!linkedBy(tx, today) || tx.amount <= 0) continue;
    const group: Receipts = byPlan.get(tx.planId) ?? { items: [], total: 0, invalid: false };
    if (Number.isSafeInteger(tx.amount)) {
      group.items.push(tx);
      group.total += tx.amount;
    } else group.invalid = true;
    byPlan.set(tx.planId, group);
  }
  const due: IncomeDue[] = [];
  const missing = new Set<string>();
  let overflow = false;
  const all = new Set<Plan>();
  let received = 0, expected = 0, covered = 0, left = 0, estimate = false, carry = false;
  for (const plan of plans) {
    if (plan.kind !== "income" || plan.status === "skipped") continue;
    const receipts = byPlan.get(plan.id);
    // Deleting the original wallet can leave a receipt in a second account.
    const currency = currencies.get(plan.walletId ?? "") ??
      currencies.get(receipts?.items[0]?.walletId ?? "") ?? settings.baseCurrency;
    const total = receipts?.total ?? 0;
    const slots = planSchedule(plan, receipts?.items ?? []);
    const extra = Math.max(0, total - plan.amount);
    for (const slot of slots) {
      if (slot.date > to) continue;
      const pending = plan.status === "planned" && slot.left > 0;
      if (slot.date < from) {
        if (!current || !pending) continue;
        carry = true;
      } else {
        // planSchedule apportions up to the target, honouring explicitly
        // selected parts first. Only the last due part carries the excess,
        // once even when the schedule spans multiple months.
        const actual = slot.got + (slot === slots[slots.length - 1] ? extra : 0);
        const full = toBase(slot.amount, currency, settings);
        const matched = toBase(slot.got, currency, settings);
        const got = toBase(actual, currency, settings);
        if (full === null || matched === null || got === null) missing.add(currency);
        else if (receipts?.invalid || ![plan.amount, total, slot.amount, actual, full + expected,
          matched + covered, got + received].every(Number.isSafeInteger)) overflow = true;
        else {
          expected += full;
          covered += matched;
          received += got;
          // Convert before subtraction so FX rounding cannot invent a cent.
          if (pending) left += full - matched;
          estimate ||= !!plan.estimate && pending;
        }
      }
      all.add(plan);
      if (pending) due.push({ plan, slot, currency });
    }
  }
  due.sort((a, b) => a.slot.date.localeCompare(b.slot.date));
  const list = [...new Set([...due.map(x => x.plan), ...all])];
  return { list, overflow, expected, covered, received, surplus: received - covered, left,
    next: due[0] as IncomeDue | undefined, estimate, today, month, carry, missing: [...missing] };
}
