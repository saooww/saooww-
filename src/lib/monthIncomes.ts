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

/** Plan rows stay in their own currency. Dates determine two independent
 * totals: the actual posting month and the scheduled instalment month. */
export interface IncomeRow {
  plan: Plan;
  currency: string;
  slots: PlanSlot[];
  overdue: PlanSlot[];
  receipts: Transaction[];
  expected: number;
  received: number;
  covered: number;
  left: number;
  advance: number;
  late: number;
  towardsFuture: number;
  towardsPast: number;
  surplus: number;
  invalid: boolean;
}

export function monthIncomes(plans: Plan[], transactions: Transaction[], wallets: Wallet[], settings: Settings, month: DayKey, today: DayKey) {
  const from = startOfMonth(month);
  const to = endOfMonth(month);
  const current = from <= today && to >= today;
  const inPeriod = (day: DayKey) => day >= from && day <= to;
  const currencies = new Map(wallets.map(w => [w.id, w.currency]));
  const byPlan = new Map<string, Transaction[]>();
  const invalid = new Set<string>();
  for (const tx of transactions) {
    if (!linkedBy(tx, today) || tx.amount <= 0) continue;
    if (!Number.isSafeInteger(tx.amount)) { invalid.add(tx.planId); continue; }
    const group = byPlan.get(tx.planId) ?? [];
    group.push(tx);
    byPlan.set(tx.planId, group);
  }
  const due: IncomeDue[] = [];
  const rows: IncomeRow[] = [];
  const missing = new Set<string>();
  let overflow = false, estimate = false, carry = false;
  let received = 0, expected = 0, covered = 0, left = 0, surplus = 0, advance = 0, late = 0;
  let towardsFuture = 0, towardsPast = 0;
  for (const plan of plans) {
    if (plan.kind !== "income" || plan.status === "skipped") continue;
    // The groups are new arrays. Never reorder stored transactions.
    const receipts = (byPlan.get(plan.id) ?? []).sort((a,b) => a.date.localeCompare(b.date));
    const currency = currencies.get(plan.walletId ?? "") ??
      currencies.get(receipts[0]?.walletId ?? "") ?? settings.baseCurrency;
    let posted = 0, total = 0, extra = 0;
    const credits: Transaction[] = [];
    for (const tx of receipts) {
      // Split extra money at the time it arrives, before a later explicit
      // part match can reassign earlier payments. Only the funded portion
      // belongs to the schedule, the ledger keeps the full receipt.
      const amount = Math.min(tx.amount, Math.max(0, plan.amount - total));
      if (amount > 0) credits.push(amount === tx.amount ? tx : {...tx, amount});
      total += tx.amount;
      if (inPeriod(dayOf(tx.date))) {
        posted += tx.amount;
        extra += tx.amount - amount;
      }
    }
    let prepaid = 0, later = 0, future = 0, past = 0;
    const schedule = planSchedule(plan, credits, (tx, date, amount) => {
      const paid = dayOf(tx.date);
      if (inPeriod(date)) {
        if (paid < from) prepaid += amount;
        if (paid > to) later += amount;
      } else if (inPeriod(paid)) {
        if (date > to) future += amount;
        else past += amount;
      }
    });
    const slots = schedule.filter(slot => inPeriod(slot.date));
    const open = plan.status === "planned";
    const overdue = current && open ? schedule.filter(slot => slot.date < from && slot.left > 0) : [];
    if (!slots.length && !overdue.length && !posted) continue;
    carry ||= !!overdue.length;
    const target = slots.reduce((sum,s) => sum + s.amount, 0);
    const matched = slots.reduce((sum,s) => sum + s.got, 0);
    const rest = open ? Math.max(0, target - matched) : 0;
    const unsafe = invalid.has(plan.id) || ![plan.amount,total,target,matched,posted,extra].every(Number.isSafeInteger);
    rows.push({plan, currency, slots, overdue, receipts, expected:target, received:posted,
      covered:matched, left:rest, advance:prepaid, late:later, towardsFuture:future,
      towardsPast:past, surplus:extra, invalid:unsafe});
    if (unsafe) { overflow = true; continue; }
    if (open) for (const slot of [...overdue, ...slots]) {
      if (slot.left > 0) due.push({plan,slot,currency});
    }
    const convert = (value: number) => toBase(value, currency, settings);
    const full = convert(target);
    if (full === null) { missing.add(currency); continue; }
    const paid = convert(posted), credited = convert(matched), regular = convert(posted - extra);
    const before = convert(prepaid), after = convert(later), ahead = convert(future), behind = convert(past);
    if (paid === null || credited === null || regular === null || before === null || after === null ||
        ahead === null || behind === null) { missing.add(currency); continue; }
    // Subtract after conversion to avoid manufacturing fractions of a cent.
    if (![full + expected, paid + received, credited + covered, regular, before + advance, after + late,
      ahead + towardsFuture, behind + towardsPast].every(Number.isSafeInteger)) { overflow = true; continue; }
    expected += full;
    received += paid;
    covered += credited;
    if (open) left += full - credited;
    surplus += paid - regular;
    advance += before;
    late += after;
    towardsFuture += ahead;
    towardsPast += behind;
    estimate ||= !!plan.estimate && rest > 0;
  }
  due.sort((a,b) => a.slot.date.localeCompare(b.slot.date));
  const order = new Map([...new Set(due.map(x=>x.plan.id))].map((id,i) => [id,i]));
  rows.sort((a,b) => (order.get(a.plan.id) ?? order.size) - (order.get(b.plan.id) ?? order.size));
  return { list: rows.map(r => r.plan), rows, overflow, expected, covered, received, surplus, left,
    advance, late, towardsFuture, towardsPast, next: due[0] as IncomeDue | undefined,
    estimate, today, month:from, carry, missing: [...missing] };
}
