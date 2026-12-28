import type { Debt, ID, Settings, Transaction, Wallet } from "../store/types";
import type { DayKey } from "./dates";
import { dayOf } from "./dates";
import { debtInfo, toBase, type DebtInfo } from "./finance";
import type { Minor } from "./money";

/** One person with everything between you: several loans in one place. */
export interface DebtPerson {
  key: string;
  name: string;
  currency: string;
  debts: Array<{ debt: Debt; info: DebtInfo }>;
  /** What they still owe you */
  toMe: Minor;
  /** What you still owe them */
  fromMe: Minor;
  /** toMe − fromMe: positive — they owe you */
  net: Minor;
  /** How much of the open loans has come back, and how much was lent in all */
  paid: Minor;
  total: Minor;
  progress: number;
  /** The nearest due day among the open loans */
  nextDue?: DayKey;
  daysToDue: number | null;
  closed: boolean;
}

export const personKey = (name: string, currency: string) => `${name.trim().toLowerCase().replace(/\s+/g, " ")}|${currency}`;

/** Groups loans by person (and currency); the same name written differently in case still counts as one person. */
export function debtPeople(debts: Debt[], txs: Transaction[], today: DayKey): DebtPerson[] {
  const byLoan = new Map<ID, Transaction[]>();
  for (const tx of txs) {
    if (tx.kind !== "debt" || !tx.debtId || tx.debtRole !== "payment") continue;
    const items = byLoan.get(tx.debtId) ?? [];
    items.push(tx);
    byLoan.set(tx.debtId, items);
  }
  const map = new Map<string, DebtPerson>();
  for (const debt of debts) {
    const key = personKey(debt.counterparty, debt.currency);
    let p = map.get(key);
    if (!p) {
      p = { key, name: debt.counterparty.trim(), currency: debt.currency, debts: [], toMe: 0, fromMe: 0, net: 0, paid: 0, total: 0, progress: 0, daysToDue: null, closed: true };
      map.set(key, p);
    }
    const info = debtInfo(debt, byLoan.get(debt.id) ?? [], today);
    p.debts.push({ debt, info });
  }
  const out: DebtPerson[] = [];
  for (const p of map.values()) {
    p.debts.sort((a, b) => a.debt.date.localeCompare(b.debt.date) || a.debt.createdAt.localeCompare(b.debt.createdAt) || a.debt.id.localeCompare(b.debt.id));
    for (const { debt, info } of p.debts) {
      // returned and lent in all, closed loans included: «вернул 16 000 из 31 000»
      p.paid += info.paid;
      p.total += debt.amount;
      if (info.status === "closed") continue;
      p.closed = false;
      if (debt.direction === "owed_to_me") p.toMe += info.remaining;
      else p.fromMe += info.remaining;
      if (debt.dueDate && (!p.nextDue || debt.dueDate < p.nextDue)) {
        p.nextDue = debt.dueDate;
        p.daysToDue = info.daysToDue;
      }
    }
    p.net = p.toMe - p.fromMe;
    p.progress = p.total > 0 ? Math.min(1, p.paid / p.total) : 0;
    if (p.closed) p.progress = 1;
    out.push(p);
  }
  return out;
}

/**
 * Splits one repayment over the person's open loans of the given direction,
 * the oldest first; whatever is more than they owe is left over.
 */
export function splitRepayment(person: DebtPerson, direction: Debt["direction"], amount: Minor, loanId?: ID): { parts: Array<{ debtId: ID; amount: Minor }>; rest: Minor } {
  const parts: Array<{ debtId: ID; amount: Minor }> = [];
  if (!Number.isSafeInteger(amount) || amount <= 0) return {parts, rest: amount};
  let left = amount;
  for (const { debt, info } of person.debts) {
    if (left <= 0) break;
    if (loanId && debt.id !== loanId) continue;
    if (debt.direction !== direction || info.status === "closed" || info.remaining <= 0) continue;
    const take = Math.min(left, info.remaining);
    parts.push({ debtId: debt.id, amount: take });
    left -= take;
  }
  return { parts, rest: left };
}

export interface DebtEvent {
  id: string;
  date: string;
  day: DayKey;
  kind: "open" | "payment";
  /** Money going your way (+) or away from you (−), from your side */
  signed: Minor;
  amount: Minor;
  debtId: ID;
  walletName?: string;
  note?: string;
  txId?: ID;
}

/** Everything that happened between you, newest first: loans given or taken, and each part returned — when and through which account. */
export function debtHistory(person: DebtPerson, txs: Transaction[], wallets: Wallet[]): DebtEvent[] {
  const ids = new Set(person.debts.map((x) => x.debt.id));
  const dir = new Map(person.debts.map((x) => [x.debt.id, x.debt.direction]));
  const wname = new Map(wallets.map((w) => [w.id, w.name]));
  const events: DebtEvent[] = [];
  const opened = new Set<ID>();
  for (const t of txs) {
    if (t.kind !== "debt" || !t.debtId || !ids.has(t.debtId)) continue;
    const mine = dir.get(t.debtId) === "owed_to_me";
    if (t.debtRole === "open") opened.add(t.debtId);
    // a loan I gave: money goes out (−); a repayment of it: comes back (+). A loan I took is the other way round.
    const sign = t.debtRole === "open" ? (mine ? -1 : 1) : mine ? 1 : -1;
    events.push({ id: t.id, date: t.date, day: dayOf(t.date), kind: t.debtRole === "open" ? "open" : "payment", signed: sign * t.amount, amount: t.amount, debtId: t.debtId, walletName: t.walletId ? wname.get(t.walletId) : undefined, note: t.note, txId: t.id });
  }
  // loans written down without moving money through an account have no transaction of their own
  for (const { debt } of person.debts) {
    if (opened.has(debt.id)) continue;
    const mine = debt.direction === "owed_to_me";
    events.push({ id: `open-${debt.id}`, date: `${debt.date}T00:00`, day: debt.date, kind: "open", signed: (mine ? -1 : 1) * debt.amount, amount: debt.amount, debtId: debt.id, note: debt.note });
  }
  return events.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** A repayment bar must describe exactly the loans behind the outstanding amount. */
export function openBreakdown(person: DebtPerson) {
  return (["owed_to_me", "i_owe"] as const).map(direction => {
    const loans = person.debts.filter(({ debt, info }) => debt.direction === direction && info.status !== "closed");
    return {
      direction, count: loans.length,
      total: loans.reduce((n, { debt }) => n + debt.amount, 0),
      paid: loans.reduce((n, { info }) => n + info.paid, 0),
      remaining: direction === "owed_to_me" ? person.toMe : person.fromMe,
    };
  }).filter(part => part.count > 0);
}

export type DebtFilter = "all" | Debt["direction"] | "overdue" | "week" | "partial" | "undated" | "closed";
export type DebtOrder = "due" | "balance" | "name";

/** Filter people, not individual rows, so no outstanding loans disappear from a person's totals. */
export function findPeople(people: DebtPerson[], settings: Settings, filter: DebtFilter, order: DebtOrder, query: string) {
  const needle = query.trim().toLowerCase().replace(/\s+/g, " ");
  const amount = (p: DebtPerson) => toBase(p.toMe + p.fromMe, p.currency, settings) ?? -1;
  return people.filter(p => {
    if (needle && !p.key.includes(needle) && !p.debts.some(({debt}) => debt.note?.toLowerCase().includes(needle))) return false;
    return p.debts.some(({debt,info}) => {
      if (filter === "closed") return info.status === "closed";
      if (info.status === "closed") return false;
      switch (filter) {
        case "overdue": return info.status === "overdue";
        case "week": return info.daysToDue !== null && info.daysToDue >= 0 && info.daysToDue < 7;
        case "partial": return info.paid > 0;
        case "undated": return !debt.dueDate;
        default: return filter === "all" || filter === debt.direction;
      }
    });
  }).sort((a,b) => {
    const byName = a.name.localeCompare(b.name) || a.currency.localeCompare(b.currency);
    if (order === "name") return byName;
    if (order === "balance") return amount(b) - amount(a) || byName;
    return (a.nextDue ?? "z").localeCompare(b.nextDue ?? "z") || byName;
  });
}

/** Match the net-worth ledger: convert and round each outstanding loan exactly once. */
export function debtSummary(people: DebtPerson[], settings: Settings) {
  let toMe = 0, fromMe = 0, overdue = 0, converted = false;
  const missing = new Set<string>();
  for (const p of people) for (const {debt, info} of p.debts) {
    if (info.status === "closed") continue;
    if (info.status === "overdue") overdue++;
    const amount = toBase(info.remaining, debt.currency, settings);
    if (amount === null) { missing.add(debt.currency); continue; }
    if (debt.currency !== settings.baseCurrency) converted = true;
    if (debt.direction === "owed_to_me") toMe += amount;
    else fromMe += amount;
  }
  return { toMe, fromMe, overdue, converted, missing: [...missing] };
}

export function validLoanDates(date: DayKey, dueDate: DayKey | undefined, today: DayKey, firstPayment?: DayKey) {
  const valid = (day: DayKey) => /^\d{4}-\d{2}-\d{2}$/.test(day)
    && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10) === day;
  return valid(date) && date <= today && (!firstPayment || date <= firstPayment)
    && (dueDate === undefined || (valid(dueDate) && dueDate >= date));
}
