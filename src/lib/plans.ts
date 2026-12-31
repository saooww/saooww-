import type { DayKey } from "./dates";
import type { Plan, Transaction } from "../store/types";
import type { Minor } from "./money";
import { isIncomeDate } from "./incomeDraft";

/** What has already come in (or gone out) against a plan, part by part. */
export function planReceived(plan: Plan, transactions: Transaction[]): Minor {
  let sum = 0;
  for (const t of transactions) if (t.planId === plan.id) sum += t.amount;
  return sum;
}

/** What is still to come: the whole sum minus the parts received; nothing once the plan is closed. */
export function planLeft(plan: Plan, transactions: Transaction[]): Minor {
  if (plan.status !== "planned") return 0;
  return Math.max(0, plan.amount - planReceived(plan, transactions));
}

/** One dated piece of a plan with how much of it has already come in. */
export interface PlanSlot {
  id: string;
  date: DayKey;
  amount: Minor;
  label?: string;
  got: Minor;
  left: Minor;
  state: "done" | "partial" | "open";
}

/**
 * The plan as a schedule: its dated parts (or the single date) with the money
 * received. Money meant for a particular payment (an advance that came early)
 * goes to it first; the rest covers the payments oldest first. A salary of
 * 26 + 26 + 18 thousand where 20 thousand has arrived shows the first piece 20
 * of 26 in. Received money beyond the schedule is simply extra.
 */
export function planSchedule(plan: Plan, transactions: Transaction[],
  onCredit?: (tx: Transaction, due: DayKey, amount: Minor) => void
): PlanSlot[] {
  const raw = plan.parts?.length ? [...plan.parts].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)) : [{ id: "all", date: plan.date, amount: plan.amount, label: undefined as string | undefined }];
  const got = new Map<string, Minor>(raw.map((p) => [p.id, 0]));
  // When the month view asks for attribution, track the source of each
  // amount without changing which instalment is covered. No ledger writes.
  const sources: { tx: Transaction; amount: number }[] = [];
  let pool = 0, index = 0;
  for (const t of transactions) {
    if (t.planId !== plan.id) continue;
    const part = t.planPartId ? raw.find((p) => p.id === t.planPartId) : undefined;
    if (!part) {
      if (onCredit) sources.push({tx:t, amount:t.amount});
      pool += t.amount;
      continue;
    }
    const room = part.amount - (got.get(part.id) ?? 0);
    const take = Math.min(room, t.amount);
    got.set(part.id, (got.get(part.id) ?? 0) + take);
    if (take) onCredit?.(t, part.date, take);
    if (onCredit && t.amount > take) sources.push({tx:t, amount:t.amount - take});
    pool += t.amount - take;
  }
  return raw.map((p) => {
    const have = got.get(p.id) ?? 0;
    const extra = Math.min(p.amount - have, pool);
    pool -= extra;
    if (onCredit) {
      let remaining = extra;
      while (remaining > 0 && index < sources.length) {
        const source = sources[index];
        const amount = Math.min(remaining, source.amount);
        onCredit(source.tx, p.date, amount);
        remaining -= amount;
        source.amount -= amount;
        if (!source.amount) index++;
      }
    }
    const total = have + extra;
    const left = p.amount - total;
    return { id: p.id, date: p.date, amount: p.amount, label: p.label, got: total, left, state: left === 0 ? "done" : total > 0 ? "partial" : "open" };
  });
}

/** Money received beyond what the plan expected (a salary of 70 000 that came to 71 000). */
export function planSurplus(plan: Plan, transactions: Transaction[]): Minor {
  return Math.max(0, planReceived(plan, transactions) - plan.amount);
}

/** What the forecast still waits for, each piece on its own date; nothing for a closed plan. */
export function planItems(plan: Plan, transactions: Transaction[]): Array<{ date: DayKey; amount: Minor }> {
  if (plan.status !== "planned") return [];
  return planSchedule(plan, transactions)
    .filter((x) => x.left > 0)
    .map((x) => ({ date: x.date, amount: x.left }));
}

/** The next piece to wait for: the first one not fully in. */
export function nextSlot(plan: Plan, transactions: Transaction[]): PlanSlot | undefined {
  return plan.status === "planned" ? planSchedule(plan, transactions).find((x) => x.left > 0) : undefined;
}

/** Restore only the recurring fields. No transaction, status or receipt
 * links are read from a template, including templates from older backups. */
export function monthlySource(plan: Plan): Plan {
  const t = plan.seriesTemplate;
  if (!t || plan.kind !== "income" || plan.repeat !== "month") return plan;
  const parts = t.parts === undefined ? plan.parts : t.parts ?? undefined;
  const amount = t.amount ?? plan.amount;
  const date = t.date ?? plan.date;
  // An incomplete optional patch must never turn into a malformed payment.
  if (!Number.isSafeInteger(amount) || amount <= 0 || typeof date !== "string" || !isIncomeDate(date) ||
      (t.title !== undefined && typeof t.title !== "string") ||
      [t.walletId,t.categoryId,t.note].some(v=>v != null && typeof v !== "string") ||
      (parts !== undefined && (!Array.isArray(parts) || !parts.length ||
        parts.some(p=>!p || typeof p.date !== "string" || !isIncomeDate(p.date) || !Number.isSafeInteger(p.amount) || p.amount<=0 ||
          (p.label !== undefined && typeof p.label !== "string")) ||
        parts.reduce((sum,p)=>sum+p.amount,0) !== amount ||
        parts.map(p=>p.date).sort()[0] !== date))) return plan;
  return {
    ...plan, amount, date, parts, title:t.title ?? plan.title,
    walletId:t.walletId === undefined ? plan.walletId : t.walletId ?? undefined,
    categoryId:t.categoryId === undefined ? plan.categoryId : t.categoryId ?? undefined,
    note:t.note === undefined ? plan.note : t.note ?? undefined,
    seriesTemplate:undefined
  };
}

/** Repeated edits to one month compare against the original series, never
 * against an earlier exception. Store only differences, not another Plan. */
export function monthOnlyTemplate(plan: Plan,
  edited: Pick<Plan, "amount" | "date" | "title" | "parts" | "walletId" | "categoryId" | "note">
): Plan["seriesTemplate"] {
  const original = monthlySource(plan);
  const patch: NonNullable<Plan["seriesTemplate"]> = {};
  if (original.amount !== edited.amount) patch.amount = original.amount;
  if (original.date !== edited.date) patch.date = original.date;
  if (original.title !== edited.title) patch.title = original.title;
  for (const key of ["walletId","categoryId","note"] as const) {
    if (original[key] !== edited[key]) patch[key] = original[key] ?? null;
  }
  if (original.parts?.length !== edited.parts?.length || original.parts?.some((p,i)=>{
    const other = edited.parts?.[i];
    return !other || p.date !== other.date || p.amount !== other.amount || p.label !== other.label;
  })) patch.parts = original.parts?.map(p=>({...p})) ?? null;
  return Object.keys(patch).length ? patch : undefined;
}

/** The same schedule a month later (the 31st becomes the 28th in February), as an estimate until confirmed. */
export function nextMonthPlan(plan: Plan, shift: (day: DayKey) => DayKey): Omit<Plan, "id" | "createdAt" | "status" | "txId"> {
  const parts = plan.parts?.map((p, i) => ({ id: `${i}`, date: shift(p.date), amount: p.amount, label: p.label }));
  return {
    kind: plan.kind,
    title: plan.title,
    amount: plan.amount,
    date: parts ? parts.map((p) => p.date).sort()[0] : shift(plan.date),
    parts,
    estimate: true,
    repeat: plan.repeat,
    seriesId: plan.seriesId,
    walletId: plan.walletId,
    categoryId: plan.categoryId,
    note: plan.note
  };
}
