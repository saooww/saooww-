import type { AppData, Category, ID } from "../store/types";
import { OTHER_COLOR } from "../store/catalog";
import {
  addDays,
  addMonths,
  dayOf,
  diffDays,
  eachDay,
  endOfMonth,
  formatDate,
  MONTHS_SHORT,
  MONTHS_SHORT_NOM,
  monthTitle,
  parseDay,
  startOfMonth,
  WEEKDAYS_SHORT,
  weekdayIndex,
  type DayKey
} from "./dates";
import { availableBalances, balanceSeries, sumWallets, debtInfo, rateOf, toBase, totalWallets, type LedgerEntry, type Range } from "./finance";
import type { Minor } from "./money";
import { planItems } from "./plans";
import { occurrencesInRange } from "./recurrence";
import { tr } from "../i18n/i18n";

/* ------------------------------------------------------------------ */
/*  Buckets                                                            */
/* ------------------------------------------------------------------ */

export interface Bucket {
  from: DayKey;
  to: DayKey;
  /** Axis label */
  label: string;
  /** Tooltip label */
  tip: string;
}

export function bucketsFor(range: Range): Bucket[] {
  switch (range.period) {
    case "week":
      return eachDay(range.from, range.to).map((d) => ({ from: d, to: d, label: WEEKDAYS_SHORT[weekdayIndex(d)], tip: `${WEEKDAYS_SHORT[weekdayIndex(d)]}, ${formatDate(d)}` }));
    case "month":
      return eachDay(range.from, range.to).map((d) => ({ from: d, to: d, label: String(parseDay(d).getDate()), tip: formatDate(d) }));
    case "quarter": {
      const out: Bucket[] = [];
      let cur = range.from;
      while (cur <= range.to) {
        const dow = weekdayIndex(cur);
        let end = addDays(cur, 6 - dow);
        if (end > range.to) end = range.to;
        const a = parseDay(cur);
        const b = parseDay(end);
        out.push({
          from: cur,
          to: end,
          label: `${a.getDate()} ${MONTHS_SHORT[a.getMonth()]}`,
          tip: a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} ${MONTHS_SHORT[b.getMonth()]}` : `${formatDate(cur)} – ${formatDate(end)}`
        });
        cur = addDays(end, 1);
      }
      return out;
    }
    case "year": {
      const out: Bucket[] = [];
      for (let m = 0; m < 12; m++) {
        const from = addMonths(range.from, m, 1);
        out.push({ from, to: endOfMonth(from), label: MONTHS_SHORT_NOM[m], tip: monthTitle(from, "always") });
      }
      return out;
    }
  }
}

export type SeriesKind = "expense" | "income" | "net";

export function bucketSeries(entries: LedgerEntry[], buckets: Bucket[], kind: SeriesKind): Minor[] {
  const out = buckets.map(() => 0);
  if (!buckets.length) return out;
  const from = buckets[0].from;
  const to = buckets[buckets.length - 1].to;
  for (const e of entries) {
    if (e.day < from || e.day > to) continue;
    // buckets are contiguous and ordered — binary search
    let lo = 0;
    let hi = buckets.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (buckets[mid].to < e.day) lo = mid + 1;
      else hi = mid;
    }
    const sign = e.tx.kind === "income" ? 1 : -1;
    if (kind === "expense" && sign < 0) out[lo] += e.base;
    else if (kind === "income" && sign > 0) out[lo] += e.base;
    else if (kind === "net") out[lo] += sign * e.base;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/*  Categories                                                         */
/* ------------------------------------------------------------------ */

export interface CategoryRow {
  id: string;
  name: string;
  icon: string;
  color: string;
  amount: Minor;
  share: number;
  prev: Minor;
  delta: number | null;
}

export function categoryRows(cur: Map<string, Minor>, prev: Map<string, Minor>, categories: Map<ID, Category>): CategoryRow[] {
  const total = [...cur.values()].reduce((s, v) => s + v, 0);
  const rows: CategoryRow[] = [];
  for (const [id, amount] of cur) {
    const c = categories.get(id);
    const p = prev.get(id) ?? 0;
    rows.push({
      id,
      name: c?.name ?? tr("Без категории"),
      icon: c?.icon ?? "CircleDashed",
      color: c?.color ?? OTHER_COLOR,
      amount,
      share: total ? amount / total : 0,
      prev: p,
      delta: p ? (amount - p) / p : null
    });
  }
  return rows.sort((a, b) => b.amount - a.amount);
}

/** Top rows for a donut, the tail folded into «Остальное». */
export function donutSlices(rows: CategoryRow[], max = 6): CategoryRow[] {
  if (rows.length <= max) return rows;
  const head = rows.slice(0, max - 1);
  const tail = rows.slice(max - 1);
  const amount = tail.reduce((s, r) => s + r.amount, 0);
  const share = tail.reduce((s, r) => s + r.share, 0);
  return [...head, { id: "__rest", name: tr("Остальное"), icon: "Ellipsis", color: OTHER_COLOR, amount, share, prev: 0, delta: null }];
}

/* ------------------------------------------------------------------ */
/*  Habits                                                             */
/* ------------------------------------------------------------------ */

export interface Habits {
  /** Average spend per weekday (Mon..Sun) */
  weekday: Minor[];
  peakWeekday: number | null;
  avgTicket: Minor;
  noSpendDays: number;
  topNote: { label: string; count: number; total: Minor } | null;
  expenseCount: number;
}

export function habits(entries: LedgerEntry[], from: DayKey, to: DayKey): Habits {
  const sums = [0, 0, 0, 0, 0, 0, 0];
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const d of eachDay(from, to)) counts[weekdayIndex(d)]++;
  const spendDays = new Set<DayKey>();
  const notes = new Map<string, { label: string; count: number; total: Minor }>();
  let total = 0;
  let n = 0;
  for (const e of entries) {
    if (e.tx.kind !== "expense" || e.day < from || e.day > to) continue;
    sums[weekdayIndex(e.day)] += e.base;
    spendDays.add(e.day);
    total += e.base;
    n++;
    if (e.tx.recurringId) continue;
    const label = (e.tx.note ?? "").trim();
    if (!label) continue;
    const k = label.toLowerCase();
    const cur = notes.get(k) ?? { label, count: 0, total: 0 };
    cur.count++;
    cur.total += e.base;
    notes.set(k, cur);
  }
  const weekday = sums.map((s, i) => (counts[i] ? Math.round(s / counts[i]) : 0));
  let peak: number | null = null;
  weekday.forEach((v, i) => {
    if (v > 0 && (peak === null || v > weekday[peak])) peak = i;
  });
  const topNote = [...notes.values()].sort((a, b) => b.count - a.count)[0] ?? null;
  return {
    weekday,
    peakWeekday: peak,
    avgTicket: n ? Math.round(total / n / 100) * 100 : 0,
    noSpendDays: Math.max(0, eachDay(from, to).length - spendDays.size),
    topNote: topNote && topNote.count >= 3 ? topNote : null,
    expenseCount: n
  };
}

/* ------------------------------------------------------------------ */
/*  Forecasts                                                          */
/* ------------------------------------------------------------------ */

function walletCurrency(data: AppData, walletId?: ID): string {
  return data.wallets.find((w) => w.id === walletId)?.currency ?? data.settings.baseCurrency;
}

export interface Scheduled {
  income: Minor;
  expense: Minor;
  items: Array<{ date: DayKey; title: string; amount: Minor; kind: "income" | "expense"; source: "recurring" | "plan" | "debt"; walletId?: ID; categoryId?: ID }>;
}

/** Known future money movements between two days (inclusive). */
export function scheduledBetween(data: AppData, from: DayKey, to: DayKey, includeDebts = true): Scheduled {
  const items: Scheduled["items"] = [];
  for (const r of data.recurring) {
    if (!r.active || r.kind === "transfer") continue;
    const amt = toBase(r.amount, walletCurrency(data, r.walletId), data.settings);
    if (amt === null) continue;
    for (const d of occurrencesInRange(r, from, to)) items.push({ date: d, title: r.title, amount: amt, kind: r.kind, source: "recurring", walletId: r.walletId, categoryId: r.categoryId });
  }
  for (const p of data.plans) {
    for (const piece of planItems(p, data.transactions)) {
      if (piece.date < from || piece.date > to) continue;
      const amt = toBase(piece.amount, walletCurrency(data, p.walletId), data.settings);
      if (amt === null) continue;
      items.push({ date: piece.date, title: p.title, amount: amt, kind: p.kind, source: "plan", walletId: p.walletId, categoryId: p.categoryId });
    }
  }
  if (includeDebts) items.push(...debtPayments(data, from, to));
  items.sort((a, b) => (a.date < b.date ? -1 : 1));
  return {
    income: items.filter((i) => i.kind === "income").reduce((s, i) => s + i.amount, 0),
    expense: items.filter((i) => i.kind === "expense").reduce((s, i) => s + i.amount, 0),
    items
  };
}

/** In forecasts only, carry unpaid liabilities forward. An overdue receivable
 * is not a new promise of cash today. Calendar queries keep the original date. */
function debtPayments(data: AppData, from: DayKey, to: DayKey, carryOverdue = false): Scheduled["items"] {
  const items: Scheduled["items"] = [];
  for (const d of data.debts) {
    if (!d.dueDate || d.dueDate > to) continue;
    const outgoing = d.direction === "i_owe";
    if (d.dueDate < from && !(carryOverdue && outgoing)) continue;
    const { remaining } = debtInfo(d, data.transactions, from);
    const amount = toBase(remaining, d.currency, data.settings);
    if (!amount) continue;
    items.push({
      date: d.dueDate < from ? from : d.dueDate,
      title: outgoing ? tr("Вернуть: {0}", d.counterparty) : tr("Вернёт: {0}", d.counterparty),
      amount, kind: outgoing ? "expense" : "income", source: "debt"
    });
  }
  return items;
}

/** Carry late payments forward; keep late income separate until it is posted or rescheduled. */
export function pendingPlans(data: AppData, today: DayKey, lateIncome: Scheduled["items"] = []): Scheduled["items"] {
  const out: Scheduled["items"] = [];
  for (const p of data.plans) {
    for (const piece of planItems(p, data.transactions)) {
      if (piece.date > today) continue;
      const amt = toBase(piece.amount, walletCurrency(data, p.walletId), data.settings);
      if (!amt) continue;
      const late = piece.date < today && p.kind === "income";
      (late ? lateIncome : out).push({ date: late ? piece.date : today, title: p.title, amount: amt, kind: p.kind, source: "plan", walletId: p.walletId, categoryId: p.categoryId });
    }
  }
  return out;
}

/** Cash the user can spend without drawing on savings or investments. */
export function spendingWallets(data: AppData) {
  return totalWallets(data.wallets).filter(w => w.kind !== "savings" && w.kind !== "investment");
}
export function spendingBalances(data: AppData, balances: Record<ID, Minor>, today: DayKey) {
  return availableBalances(data, balances, today, new Set(spendingWallets(data).map(w => w.id)));
}
export function spendableBalance(data: AppData, balances: Record<ID, Minor>) {
  return sumWallets(spendingWallets(data), balances, data.settings);
}

type TransferEvent = { recurringId: ID; date: DayKey; title: string; cash: Minor; total: Minor; savings: Minor; investment: Minor };
/**
 * A transfer crossing a scope boundary changes its balance, never income or spending.
 * Inside a scope both legs cancel at the common base value (including FX).
 */
export function forecastMovements(data: AppData, today: DayKey, until: DayKey) {
  const allIds = new Set(totalWallets(data.wallets).map(w => w.id));
  const cashIds = new Set(spendingWallets(data).map(w => w.id));
  const savingsIds = new Set(totalWallets(data.wallets).filter(w => w.kind === "savings").map(w => w.id));
  const investmentIds = new Set(totalWallets(data.wallets).filter(w => w.kind === "investment").map(w => w.id));
  // Process today's unpaid instalments via pendingPlans only. Debt and recurring
  // events on the same date must remain visible until actually recorded.
  const due = scheduledBetween(data, today, until, false).items.filter(i => i.date !== today || i.source !== "plan");
  const lateIncome: Scheduled["items"] = [];
  const items = [...pendingPlans(data, today, lateIncome), ...due, ...debtPayments(data, today, until, true)]
    .sort((a, b) => a.date.localeCompare(b.date));
  const transfers: TransferEvent[] = [];
  const missing = new Set<string>();
  const missingCash = new Set<string>();
  // Wallet totals alone cannot report a debt with a different currency,
  // or a transfer across the boundary of the accounts in this view.
  for (const d of data.debts) {
    if (!d.dueDate || d.dueDate > until || (d.dueDate < today && d.direction !== "i_owe") ||
        rateOf(d.currency, data.settings) !== null || !debtInfo(d, data.transactions, today).remaining) continue;
    missing.add(d.currency);
    missingCash.add(d.currency);
  }
  for (const r of data.recurring) {
    if (!r.active || r.kind !== "transfer" || !r.toWalletId) continue;
    const source = data.wallets.find(w => w.id === r.walletId);
    const dest = data.wallets.find(w => w.id === r.toWalletId);
    if (!source || !dest) continue;
    const base = toBase(r.amount, source.currency, data.settings);
    if (base === null || rateOf(dest.currency, data.settings) === null) {
      if (!occurrencesInRange(r, today, until).length) continue;
      for (const w of [source,dest]) {
        if (rateOf(w.currency, data.settings) !== null) continue;
        if (allIds.has(source.id) !== allIds.has(dest.id)) missing.add(w.currency);
        if (cashIds.has(source.id) !== cashIds.has(dest.id)) missingCash.add(w.currency);
      }
      continue;
    }
    const effect = (ids: Set<ID>) => base * (Number(ids.has(dest.id)) - Number(ids.has(source.id)));
    const cash = effect(cashIds), total = effect(allIds);
    const savings = effect(savingsIds), investment = effect(investmentIds);
    if (!cash && !total && !savings && !investment) continue;
    for (const date of occurrencesInRange(r, today, until)) transfers.push({ recurringId: r.id, date, title: r.title, cash, total, savings, investment });
  }
  const scope = (ids: Set<ID>, key: "cash" | "total") => {
    const events = items.filter(i => !i.walletId || ids.has(i.walletId));
    const moves = transfers.filter(t => t[key]);
    const income = events.reduce((s, i) => s + (i.kind === "income" ? i.amount : 0), 0);
    const expense = events.reduce((s, i) => s + (i.kind === "expense" ? i.amount : 0), 0);
    const transferNet = moves.reduce((s, t) => s + t[key], 0);
    const overdueIncome = lateIncome.reduce((sum, i) => sum + (!i.walletId || ids.has(i.walletId) ? i.amount : 0), 0);
    const rates = key === "cash" ? missingCash : missing;
    for (const wallet of data.wallets) {
      if (ids.has(wallet.id) && rateOf(wallet.currency, data.settings) === null) rates.add(wallet.currency);
    }
    return { events, moves, income, expense, transferNet, overdueIncome, missingRates:[...rates] };
  };
  // The monthly spending limit follows all booked expenses, even when a wallet
  // is excluded from the total. Paying back debt does not consume that limit.
  const plannedExpenses = items.filter(i => i.kind === "expense" && i.source !== "debt");
  const plannedSpend = plannedExpenses.reduce((s, i) => s + i.amount, 0);
  return { cash: scope(cashIds, "cash"), total: scope(allIds, "total"), plannedSpend, plannedExpenses, transfers };
}

/** Daily totals for both the forecast path and the safe spending calculation. */
export function movementDays(scope: ReturnType<typeof forecastMovements>["cash"], key: "cash" | "total") {
  const byDay = new Map<DayKey, { income: Minor; expense: Minor; incoming: Minor; outgoing: Minor }>();
  function row(date: DayKey) {
    let day = byDay.get(date);
    if (!day) {
      day = { income: 0, expense: 0, incoming: 0, outgoing: 0 };
      byDay.set(date, day);
    }
    return day;
  }
  for (const e of scope.events) row(e.date)[e.kind] += e.amount;
  for (const t of scope.moves) {
    if (t[key] > 0) row(t.date).incoming += t[key];
    else row(t.date).outgoing -= t[key];
  }
  return byDay;
}

export function reservedExpense(e: LedgerEntry): boolean {
  return e.tx.kind === "expense" && !!(e.tx.recurringId || e.tx.planId);
}

export interface MonthForecast {
  spent: Minor;
  projected: Minor;
  /** Typical everyday spending per day (excludes regular payments and plans) */
  dailyRate: Minor;
  daysLeft: number;
  scheduled: Minor;
  lastMonth: Minor;
  /** Same point of last month, for pace comparison */
  lastMonthToDate: Minor;
}

export function monthForecast(data: AppData, entries: LedgerEntry[], today: DayKey, scheduled = forecastMovements(data, today, endOfMonth(today)).plannedSpend): MonthForecast {
  const mFrom = startOfMonth(today);
  const mTo = endOfMonth(today);
  const lmFrom = addMonths(mFrom, -1, 1);
  const lmTo = endOfMonth(lmFrom);
  const dom = parseDay(today).getDate();
  const lmSameDay = addDays(lmFrom, Math.min(dom, diffDays(lmTo, lmFrom) + 1) - 1);
  const winFrom = addDays(today, -59);
  let spent = 0;
  let variableThisMonth = 0;
  let variable60 = 0;
  let lastMonth = 0;
  let lastMonthToDate = 0;
  for (const e of entries) {
    if (e.tx.kind !== "expense") continue;
    const regular = reservedExpense(e);
    if (e.day >= mFrom && e.day <= today) {
      spent += e.base;
      if (!regular) variableThisMonth += e.base;
    }
    if (e.day >= winFrom && e.day <= today && !regular) variable60 += e.base;
    if (e.day >= lmFrom && e.day <= lmTo) {
      lastMonth += e.base;
      if (e.day <= lmSameDay) lastMonthToDate += e.base;
    }
  }
  const rate60 = variable60 / 60;
  const rateMonth = variableThisMonth / Math.max(1, dom);
  const dailyRate = Math.round((dom >= 10 ? 0.5 * rate60 + 0.5 * rateMonth : rate60) / 100) * 100;
  const daysLeft = diffDays(mTo, today);
  return {
    spent,
    projected: spent + dailyRate * daysLeft + scheduled,
    dailyRate,
    daysLeft,
    scheduled,
    lastMonth,
    lastMonthToDate
  };
}

export interface FreeCash {
  available: Minor;
  income: Minor;
  obligations: Minor;
  everyday: Minor;
  free: Minor;
  transferNet?: Minor;
  minimum?: Minor;
  until: DayKey;
}

/**
 * Money that will be left at the end of the month in everyday wallets
 * (savings and investments excluded) after known payments and typical spending.
 */
export function freeCash(data: AppData, balances: Record<ID, Minor>, entries: LedgerEntry[], today: DayKey): FreeCash {
  const f = capitalForecast(data, balances, entries, today);
  return {
    available: f.cashNow,
    income: f.cashIncome,
    obligations: f.cashObligations,
    transferNet: f.cashTransferNet,
    everyday: f.everyday,
    free: f.cashEnd,
    minimum: Math.min(...f.cashPath.map(p => p.value)),
    until: f.until
  };
}

/* ------------------------------------------------------------------ */
/*  Capital over time                                                  */
/* ------------------------------------------------------------------ */

/**
 * Per-day value in base currency.
 * capital — wallets + goal balances + money owed to me − money I owe
 * savings — savings & investment wallets + goal balances
 */
export function capitalSeries(data: AppData, balances: Record<ID, Minor>, from: DayKey, to: DayKey, mode: "capital" | "savings" = "capital"): Array<{ day: DayKey; value: Minor }> {
  const ids = new Set(totalWallets(data.wallets).filter((w) => mode === "capital" || w.kind === "savings" || w.kind === "investment").map((w) => w.id));
  const wallets = balanceSeries(data, balances, ids, from, to);
  const extra = new Map<DayKey, Minor>();
  let before = 0;
  const add = (day: DayKey, v: Minor) => {
    if (day < from) before += v;
    else extra.set(day, (extra.get(day) ?? 0) + v);
  };
  const goalCurrency = new Map(data.goals.map((g) => [g.id, g]));
  for (const t of data.transactions) {
    if (t.kind === "goal" && t.goalId) {
      const g = goalCurrency.get(t.goalId);
      if (!g || g.walletId || g.archived) continue;
      const v = toBase(t.amount, g.currency, data.settings);
      if (v !== null) add(dayOf(t.date), t.flow === "out" ? v : -v);
    }
  }
  for (const d of mode === "capital" ? data.debts : []) {
    const sign = d.direction === "owed_to_me" ? 1 : -1;
    const rate = rateOf(d.currency, data.settings);
    if (rate === null) continue;
    add(d.date, sign * Math.round(d.amount * rate));
    let paid = 0;
    for (const t of data.transactions) {
      if (t.kind !== "debt" || t.debtId !== d.id || t.debtRole !== "payment") continue;
      paid += t.amount;
      add(dayOf(t.date), -sign * Math.round(t.amount * rate));
    }
    if (d.closedAt && paid < d.amount) add(dayOf(d.closedAt), -sign * Math.round((d.amount - paid) * rate));
  }
  let acc = before;
  return wallets.map((p) => {
    acc += extra.get(p.day) ?? 0;
    return { day: p.day, value: p.value + acc };
  });
}

/* ------------------------------------------------------------------ */
/*  Monthly history                                                    */
/* ------------------------------------------------------------------ */

export function monthlyTotals(entries: LedgerEntry[], today: DayKey, months: number) {
  const out: Array<{ month: DayKey; label: string; income: Minor; expense: Minor }> = [];
  for (let i = months - 1; i >= 0; i--) {
    const from = addMonths(startOfMonth(today), -i, 1);
    out.push({ month: from, label: MONTHS_SHORT_NOM[parseDay(from).getMonth()], income: 0, expense: 0 });
  }
  const first = out[0].month;
  for (const e of entries) {
    if (e.day < first) continue;
    const idx = out.findIndex((m, j) => e.day >= m.month && (j === out.length - 1 || e.day < out[j + 1].month));
    if (idx < 0) continue;
    if (e.tx.kind === "income") out[idx].income += e.base;
    else out[idx].expense += e.base;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/*  Capital at the end of the month                                    */
/* ------------------------------------------------------------------ */

export type ForecastItem = Scheduled["items"][number];

export interface CapitalForecast {
  /** The last day the forecast covers */
  until: DayKey;
  /** On the accounts now, in the base currency */
  now: Minor;
  /** Expected income still to come: parts of salary and the like not yet received */
  incomeLeft: Minor;
  /** Regular payments, plans and debts due until the last day */
  obligations: Minor;
  /** Everyday spending at the usual pace for the days left */
  everyday: Minor;
  /** Everyday spending per day */
  dailyRate: Minor;
  daysLeft: number;
  /** Where the accounts will be on the last day */
  end: Minor;
  /** The way there, day by day from today: payments and income on their dates, everyday spending evenly */
  path: Array<{ day: DayKey; value: Minor }>;
  transferNet: Minor;
  transfers: TransferEvent[];
  savingsEnd: Minor;
  investmentEnd: Minor;
  missingRates: string[];
  cashMissingRates: string[];
  overdueIncome: Minor;
  cashOverdueIncome: Minor;
  cashTransferNet: Minor;
  cashEnd: Minor;
  cashIncome: Minor;
  cashObligations: Minor;
  cashItems: ForecastItem[];
  /** Identical scheduled payments but with no additional inflows. */
  withoutIncome: Array<{ day: DayKey; value: Minor }>;
  /** Every dated payment and income behind the path */
  items: ForecastItem[];
  /** Money in the everyday wallets (without savings and investments) and the way it goes: the one that can run out */
  cashNow: Minor;
  cashPath: Array<{ day: DayKey; value: Minor }>;
  /** The first day everyday money would go below zero, if it does */
  shortfall?: { day: DayKey; value: Minor; inDays: number };
}

/**
 * What will be on the accounts on a day ahead (the end of the month unless
 * said otherwise): what is there now, plus the income still expected (a
 * salary received in parts counts only for what is left of it), minus
 * payments and the usual everyday spending. The same engine serves the
 * month, 7/30/90 days and the year.
 */
export function capitalForecast(data: AppData, balances: Record<ID, Minor>, entries: LedgerEntry[], today: DayKey, until: DayKey = endOfMonth(today)): CapitalForecast {
  const included = totalWallets(data.wallets);
  const {total: now} = sumWallets(included, balances, data.settings);
  const cashNow = spendableBalance(data, balances).total;
  const dailyRate = monthForecast(data, entries, today).dailyRate;
  const daysLeft = Math.max(0, diffDays(until, today));
  const { total, cash, transfers } = forecastMovements(data, today, until);
  const everyday = dailyRate * daysLeft;
  const path = [{ day: today, value: now }];
  const cashPath = [{ day: today, value: cashNow }];
  const withoutIncome = [{ day: today, value: cashNow }];
  // Show the composition of all accounts at the horizon, not their current
  // balances. Internal transfers between savings and investments also count.
  const projected = (kind:"savings" | "investment") => {
    const wallets = included.filter(w => w.kind === kind);
    const ids = new Set(wallets.map(w=>w.id));
    let balance = sumWallets(wallets, balances, data.settings).total;
    for (const e of total.events) if (e.walletId && ids.has(e.walletId)) balance += e.kind === "income" ? e.amount : -e.amount;
    for (const t of transfers) balance += t[kind];
    return balance;
  };
  const totals = movementDays(total, "total"), spending = movementDays(cash, "cash");
  function change(day: ReturnType<typeof spending.get>) {
    return day ? day.income + day.incoming - day.expense - day.outgoing : 0;
  }
  let run = now, liquid = cashNow, cautious = cashNow;
  let shortfall: CapitalForecast["shortfall"] = cashNow < 0 ? { day:today, inDays:0, value:cashNow } : undefined;
  // Keep the live starting point. When there are unpaid events today add a
  // second point at the same date for tonight's expected closing balance.
  for (let d = today; d <= until; d = addDays(d, 1)) {
    if (d === today && !totals.has(d) && !spending.has(d)) continue;
    const rate = d === today ? 0 : dailyRate;
    const cashDelta = spending.get(d);
    run += change(totals.get(d)) - rate;
    liquid += change(cashDelta) - rate;
    cautious -= (cashDelta?.expense ?? 0) + (cashDelta?.outgoing ?? 0) + rate;
    path.push({ day: d, value: run });
    cashPath.push({ day: d, value: liquid });
    withoutIncome.push({ day: d, value: cautious });
    if (!shortfall && liquid < 0) shortfall = { day: d, value: liquid, inDays: diffDays(d, today) };
  }
  return {
    until, now, incomeLeft: total.income, obligations: total.expense, everyday, dailyRate, daysLeft,
    end: run, path, items: total.events, transfers, transferNet: total.transferNet,
    savingsEnd: projected("savings"), investmentEnd: projected("investment"),
    missingRates: total.missingRates, cashMissingRates: cash.missingRates,
    overdueIncome: total.overdueIncome, cashOverdueIncome: cash.overdueIncome,
    cashNow, cashPath, shortfall, cashEnd: liquid, cashIncome: cash.income, cashObligations: cash.expense,
    cashTransferNet: cash.transferNet, cashItems: cash.events, withoutIncome
  };
}

export interface CapitalChange {
  /** Capital at the end of the day before the month began, and now */
  from: Minor;
  to: Minor;
  delta: Minor;
  /** Change as a share of where the month began; null when it began at zero or below */
  pct: number | null;
}

/**
 * How capital (wallets + money set aside for goals + owed to you − what you
 * owe) changed this month. Transfers, goal deposits and loans move money
 * without changing it, so only real income and expense show here.
 */
export function capitalChange(data: AppData, balances: Record<ID, Minor>, today: DayKey): CapitalChange {
  const series = capitalSeries(data, balances, addDays(startOfMonth(today), -1), today);
  const from = series[0]?.value ?? 0;
  const to = series[series.length - 1]?.value ?? from;
  return { from, to, delta: to - from, pct: from > 0 ? (to - from) / from : null };
}

/* ------------------------------------------------------------------ */
/*  Capital curve: peak, low, drawdown                                  */
/* ------------------------------------------------------------------ */

export interface CapitalCurve {
  peak: { index: number; day: DayKey; value: Minor };
  low: { index: number; day: DayKey; value: Minor };
  /** Per point: how far below the highest value so far (0 or negative) */
  drawdown: Minor[];
  /** The deepest fall from a high to the lowest point after it */
  maxDrawdown: { depth: Minor; pct: number; peakDay: DayKey; troughDay: DayKey } | null;
  /** Last value minus the first one */
  change: Minor;
  /** How far the last value is below the peak (0 or negative) */
  fromPeak: Minor;
}

/** Peak, low and drawdown of a daily series. All integers; pct is a fraction of the high before the fall. */
export function capitalCurve(series: Array<{ day: DayKey; value: Minor }>): CapitalCurve | null {
  if (series.length < 2) return null;
  let peak = 0;
  let low = 0;
  const drawdown: Minor[] = [];
  let runMax = series[0].value;
  let runMaxIdx = 0;
  let worst: CapitalCurve["maxDrawdown"] = null;
  series.forEach((p, i) => {
    if (p.value > series[peak].value) peak = i;
    if (p.value < series[low].value) low = i;
    if (p.value > runMax) {
      runMax = p.value;
      runMaxIdx = i;
    }
    const dd = p.value - runMax;
    drawdown.push(dd);
    if (dd < 0 && (!worst || dd < worst.depth)) worst = { depth: dd, pct: runMax > 0 ? dd / runMax : 0, peakDay: series[runMaxIdx].day, troughDay: p.day };
  });
  const at = (i: number) => ({ index: i, day: series[i].day, value: series[i].value });
  return { peak: at(peak), low: at(low), drawdown, maxDrawdown: worst, change: series[series.length - 1].value - series[0].value, fromPeak: series[series.length - 1].value - series[peak].value };
}

export interface Share {
  id: string;
  name: string;
  value: Minor;
  /** Fraction of the total, 0..1 */
  share: number;
}

/** Top `limit` shares of a map, the rest folded into one «other» item. */
export function topShares(values: Map<string, Minor>, names: (id: string) => string, limit: number, otherLabel: string): Share[] {
  const all = [...values].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const total = all.reduce((s, [, v]) => s + v, 0);
  if (!total) return [];
  const head = all.slice(0, limit);
  const rest = all.slice(limit).reduce((s, [, v]) => s + v, 0);
  const out: Share[] = head.map(([id, value]) => ({ id, name: names(id), value, share: value / total }));
  if (rest > 0) out.push({ id: "__rest", name: otherLabel, value: rest, share: rest / total });
  return out;
}

/** Positive wallet balances in the base currency, by wallet. */
export function walletAllocation(data: AppData, balances: Record<ID, Minor>): Map<string, Minor> {
  const out = new Map<string, Minor>();
  for (const w of totalWallets(data.wallets)) {
    const v = toBase(balances[w.id] ?? 0, w.currency, data.settings);
    if (v !== null && v > 0) out.set(w.id, v);
  }
  return out;
}

export interface TreemapCell {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Slice-and-dice layout: items sorted by size are split into two groups of near-equal weight,
 * alternately across the longer side. Cell areas are proportional to values and tile the rectangle.
 */
export function treemap(items: Array<{ id: string; value: number }>, width: number, height: number): TreemapCell[] {
  const sorted = items.filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
  const out: TreemapCell[] = [];
  const place = (list: typeof sorted, x: number, y: number, w: number, h: number) => {
    if (!list.length) return;
    if (list.length === 1) {
      out.push({ id: list[0].id, x, y, w, h });
      return;
    }
    const total = list.reduce((s, i) => s + i.value, 0);
    // the first group takes items until it holds about half the weight
    let acc = 0;
    let k = 0;
    while (k < list.length - 1 && acc + list[k].value / 2 < total / 2) acc += list[k++].value;
    k = Math.max(1, k);
    const a = list.slice(0, k);
    const b = list.slice(k);
    const share = a.reduce((s, i) => s + i.value, 0) / total;
    if (w >= h) {
      place(a, x, y, w * share, h);
      place(b, x + w * share, y, w * (1 - share), h);
    } else {
      place(a, x, y, w, h * share);
      place(b, x, y + h * share, w, h * (1 - share));
    }
  };
  place(sorted, 0, 0, width, height);
  return out;
}

/** What-if only: amounts in base minor units. No posted transaction. */
export function taximeter(remaining: Minor, price: Minor) {
  const count = price > 0 && Number.isSafeInteger(price) ? Math.max(0, Math.floor(remaining / price)) : 0;
  const cost = count ? count * price : 0;
  return { count, cost, left: remaining - cost };
}

/** Journal totals, bars and day headings share the same complete filtered ledger,
 * independently of row sort order, pagination or transfer visibility. */
export function journalSummary(entries: LedgerEntry[], ids: Set<ID>, bounds: {from?: DayKey; to?: DayKey}, today: DayKey) {
  const rows = entries.filter(e => ids.has(e.tx.id) && e.day <= today && (!bounds.from || e.day >= bounds.from) && (!bounds.to || e.day <= bounds.to));
  const from = bounds.from ?? rows[0]?.day ?? today;
  const to = bounds.to && bounds.to < today ? bounds.to : today;
  const count = diffDays(to,from) + 1;
  const step = count > 31 ? Math.ceil(count / 15) : 1;
  const bars = Array.from({length: Math.max(0, Math.ceil(count / step))}, (_, i) => {
    const day = addDays(from, i * step);
    const last = i * step + step >= count ? to : addDays(day, step-1);
    const label = step === 1 ? String(Number(day.slice(-2))) : formatDate(day);
    return { day, last, label, tip: day === last ? formatDate(day) : formatDate(day) + " – " + formatDate(last), income: 0, expense: 0 };
  });
  const net = new Map<DayKey, Minor>();
  let income = 0, expense = 0;
  for (const e of rows) {
    const bar = bars[Math.floor(diffDays(e.day,from) / step)];
    if (e.tx.kind === "expense") {
      expense += e.base;
      bar.expense += e.base;
      net.set(e.day,(net.get(e.day) ?? 0) - e.base);
    } else {
      income += e.base;
      bar.income += e.base;
      net.set(e.day,(net.get(e.day) ?? 0) + e.base);
    }
  }
  return { income, expense, net, bars, step, count: rows.length };
}
