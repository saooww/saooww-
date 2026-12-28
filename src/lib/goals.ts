import { addDays, addMonths, dayOf, eachDay, monthsBetween, monthTitle, type DayKey } from "./dates";
import { goalPlan } from "./goalPlan";
export { goalPlan } from "./goalPlan";
import { walletEffects, type GoalInfo } from "./finance";
import { formatMoney, type Minor } from "./money";
import type { AppData, Goal, ID, Transaction } from "../store/types";
import { tr } from "../i18n/i18n";

/** Native-currency daily balance series for a single wallet (never mixed with baseCurrency). */
function walletNativeSeries(data: AppData, balances: Record<ID, Minor>, walletId: ID, from: DayKey, to: DayKey): Array<{ day: DayKey; value: Minor }> {
  const wallet = data.wallets.find((w) => w.id === walletId);
  if (!wallet) return [{ day: to, value: 0 }];
  const deltaByDay = new Map<DayKey, Minor>();
  let futureDelta = 0;
  for (const tx of data.transactions) {
    const d = dayOf(tx.date);
    for (const [id, delta] of walletEffects(tx)) {
      if (id !== walletId) continue;
      if (d > to) futureDelta += delta;
      else if (d > from) deltaByDay.set(d, (deltaByDay.get(d) ?? 0) + delta);
    }
  }
  const endVal = (balances[walletId] ?? 0) - futureDelta;
  const days = eachDay(from, to);
  const out: Array<{ day: DayKey; value: Minor }> = new Array(days.length);
  let cur = endVal;
  for (let i = days.length - 1; i >= 0; i--) {
    out[i] = { day: days[i], value: cur };
    cur -= deltaByDay.get(days[i]) ?? 0;
  }
  return out;
}

/** How much the goal grew per month over the last 90 days (can be ≤ 0), in the goal's currency. */
export function goalPace(goal: Goal, data: AppData, balances: Record<ID, Minor>, today: DayKey): Minor {
  const from = addDays(today, -90);
  if (goal.walletId) {
    const s = walletNativeSeries(data, balances, goal.walletId, from, today);
    return s.length > 1 ? Math.round((s[s.length - 1].value - s[0].value) / 3) : 0;
  }
  const net = data.transactions
    .filter((t: Transaction) => t.kind === "goal" && t.goalId === goal.id && dayOf(t.date) > from && dayOf(t.date) <= today)
    .reduce((acc, t) => acc + (t.flow === "out" ? t.amount : -t.amount), 0);
  return Math.round(net / 3);
}

function arrival(today: DayKey, months: number): DayKey | null {
  const last = (9999 - Number(today.slice(0, 4))) * 12 + 12 - Number(today.slice(5, 7));
  return Number.isSafeInteger(months) && months <= last ? addMonths(today, months) : null;
}

export type GoalStatus =
  | { kind: "done" }
  | { kind: "onTrack"; eta: DayKey | null }
  | { kind: "late"; eta: DayKey | null; needMonthly: Minor | null }
  | { kind: "stalled" }
  | { kind: "open"; eta: DayKey | null };

/**
 * Where the goal stands: reached, on track for its deadline, behind it,
 * not moving, or — without a deadline — just when it will be reached.
 */
export function goalStatus(goal: Goal, info: GoalInfo, pace: Minor, today: DayKey): GoalStatus {
  if (info.done) return { kind: "done" };
  const eta = pace > 0 ? arrival(today, Math.ceil(info.remaining / pace)) : null;
  if (!goal.deadline) return eta ? { kind: "open", eta } : { kind: "stalled" };
  if (goal.deadline < today) return { kind: "late", eta, needMonthly: null };
  if (!eta) return info.saved > 0 ? { kind: "late", eta: null, needMonthly: goalPlan(info.remaining, today, goal.deadline).monthly } : { kind: "stalled" };
  return eta <= goal.deadline || pace >= info.remaining ? { kind: "onTrack", eta } : { kind: "late", eta, needMonthly: goalPlan(info.remaining, today, goal.deadline).monthly };
}

/** One short line for the status, with a tone. */
export function goalStatusText(s: GoalStatus, currency: string): { text: string; tone: "positive" | "warning" | "muted" } {
  switch (s.kind) {
    case "done":
      return { text: tr("Цель достигнута"), tone: "positive" };
    case "onTrack":
      return { text: s.eta ? tr("В графике · к {0}", monthTitle(s.eta, "always")) : tr("В графике"), tone: "positive" };
    case "late":
      return {
        text: s.needMonthly ? tr("Отстаёт · нужно {0}/мес", formatMoney(s.needMonthly, { currency })) : s.eta ? tr("Отстаёт · при текущем темпе к {0}", monthTitle(s.eta, "always")) : tr("Отстаёт от срока"),
        tone: "warning"
      };
    case "open":
      return { text: s.eta ? tr("При текущем темпе — {0}", monthTitle(s.eta, "always")) : tr("Без срока"), tone: "muted" };
    case "stalled":
      return { text: tr("Пополнений не было 3 месяца"), tone: "muted" };
  }
}

/** What was saved for the goal, day by day: the line the pace chart draws. */
export function goalHistory(goal: Goal, data: AppData, balances: Record<ID, Minor>, today: DayKey): Array<{ day: DayKey; value: Minor }> {
  const floor = addDays(today, -150);
  if (goal.walletId) return walletNativeSeries(data, balances, goal.walletId, floor, today);
  const txs = data.transactions.filter((t: Transaction) => t.kind === "goal" && t.goalId === goal.id && dayOf(t.date) <= today).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!txs.length) return [{ day: today, value: 0 }];
  let run = 0;
  const pts: Array<{ day: DayKey; value: Minor }> = [];
  for (const t of txs) {
    run += t.flow === "out" ? t.amount : -t.amount;
    const day = dayOf(t.date);
    const last = pts[pts.length - 1];
    if (last && last.day === day) last.value = run;
    else pts.push({ day, value: run });
  }
  // the line starts from nothing a few days before the first deposit and runs on to today
  const first = pts[0].day;
  const out = [{ day: addDays(first, -3), value: 0 }, ...pts];
  if (out[out.length - 1].day < today) out.push({ day: today, value: run });
  return out;
}

export interface GoalWhatIf {
  /** Monthly saving after the extra, in minor units (never below zero) */
  monthly: Minor;
  months: number | null;
  eta: DayKey | null;
  /** How many months sooner than at the current pace; null when either has no end in sight */
  earlierBy: number | null;
  /** Whether the new date is within the deadline; null for goals without a deadline or without a date */
  meetsDeadline: boolean | null;
  /** How many months past the deadline the new date falls (0 when in time) */
  lateBy: number;
}

/**
 * «What if I save more every month»: the date the goal is reached at the
 * current pace plus an extra monthly amount. Pure arithmetic — nothing is
 * saved or changed.
 */
export function goalWhatIf(goal: Goal, info: GoalInfo, pace: Minor, extra: Minor, today: DayKey): GoalWhatIf {
  const now = Math.max(0, pace);
  const monthly = now + Math.max(0, extra);
  const monthsAt = (p: Minor) => (info.remaining > 0 && p > 0 ? Math.ceil(info.remaining / p) : null);
  const months = monthsAt(monthly);
  const base = monthsAt(now);
  const eta = months === null ? null : arrival(today, months);
  const meetsDeadline = goal.deadline && eta ? eta <= goal.deadline : null;
  const lateBy = goal.deadline && eta && eta > goal.deadline ? Math.max(1, Math.round(monthsBetween(goal.deadline, eta))) : 0;
  return { monthly, months, eta, earlierBy: months !== null && base !== null ? base - months : null, meetsDeadline, lateBy };
}

/** Three round extra amounts that fit the size of the goal (about ½ %, 1 % and 2 % of the target, rounded to 1-2-5). */
export function whatIfSteps(target: Minor): Minor[] {
  const nice = (n: number) => {
    const pow = Math.pow(10, Math.floor(Math.log10(Math.max(1, n))));
    const m = n / pow;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * pow;
  };
  const out = [0.005, 0.01, 0.02].map((k) => Math.max(10_000, nice(target * k)));
  return [...new Set(out)];
}



/** A transfer must be possible in the original currency on both sides.
 * Never borrow by silently making the source account negative. */
export function goalMoveIssue(goal: Goal, wallets: AppData["wallets"], balances: Record<ID, Minor>, saved: Minor,
  walletId: ID | undefined, direction: "deposit" | "withdraw", amount: Minor) {
  const available = (id?: ID) => wallets.some(w => w.id === id && !w.archived && w.currency === goal.currency);
  if (goal.archived || !walletId || walletId === goal.walletId || !available(walletId) ||
      (goal.walletId && !available(goal.walletId))) return "wallet";
  if (!Number.isSafeInteger(amount) || amount <= 0) return "amount";
  const balance = balances[walletId] ?? 0;
  if (direction === "withdraw" && amount > saved) return "goal";
  if (direction === "deposit" && amount > balance) return "funds";
  const delta = direction === "deposit" ? amount : -amount;
  return Number.isSafeInteger(balance - delta) && Number.isSafeInteger(saved + delta) ? null : "amount";
}
