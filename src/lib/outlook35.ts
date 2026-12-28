import type { AppData, ID } from "../store/types";
import { addDays, addMonths, dayOf, diffDays, startOfMonth, type DayKey } from "./dates";
import { capitalForecast, monthlyTotals, reservedExpense, type ForecastItem } from "./analytics";
import { debtInfo, netWorth, rateOf, sumWallets, totalWallets, type LedgerEntry } from "./finance";
import type { Minor } from "./money";

export type Horizon = 3 | 6 | 12;
export type Scenario = "usual" | "save" | "late";
export interface OutlookDay {
  day: DayKey;
  value: Minor; // net worth
  cash: Minor;
  accounts: Minor;
  incoming: Minor;
  outgoing: Minor;
  debtChange: Minor;
  transfers: Minor;
  routine: Minor;
  events: ForecastItem[];
}

// A monthly envelope, starting today. A payment due today or overdue is due in full.
// An undated debt affects net worth but never invents an outflow or a deadline.
function paymentSteps(today: DayKey, due: DayKey) {
  const count = (Number(due.slice(0,4)) - Number(today.slice(0,4))) * 12 +
    Number(due.slice(5,7)) - Number(today.slice(5,7));
  return count < 1 ? 1 : count + Number(addMonths(today,count) <= due);
}

/** Shared account and cash projections drive all three views. Apply only the
 * difference from the chosen scenario. Repayments move cash and the matching
 * liability/receivable together, hence their net effect on wealth is zero. */
export function outlook(data: AppData, balances: Record<ID,Minor>, ledger: LedgerEntry[],
  today: DayKey, months: Horizon, scenario: Scenario) {
  const until = addMonths(today, months);
  const worth = netWorth(data, balances, today);
  const base = capitalForecast(data, balances, ledger, today, until);
  const missing = new Set([...worth.missing, ...base.missingRates, ...base.cashMissingRates]);
  // Omitted ledger rows in a non-total account may still affect the blended
  // everyday rate or the three-month reserve calculation.
  // A stale expense in an excluded or archived wallet cannot affect either
  // window. In the current month only ordinary expenses drive the daily rate.
  const monthStart = startOfMonth(today);
  const historyStart = addMonths(monthStart,-3);
  const wallets = new Map(data.wallets.map(w=>[w.id,w]));
  for (const tx of data.transactions) {
    if (tx.kind !== "expense" || !tx.walletId) continue;
    const day = dayOf(tx.date);
    if (day < historyStart || day > today || (day >= monthStart && reservedExpense({tx, day, base:0}))) continue;
    const wallet = wallets.get(tx.walletId);
    if (wallet && rateOf(wallet.currency,data.settings) === null) missing.add(wallet.currency);
  }
  if (missing.size) return {missing:[...missing],result:undefined};
  const included = totalWallets(data.wallets);
  const cashEnabled = included.some(w=>w.kind !== "savings" && w.kind !== "investment");
  const history = monthlyTotals(ledger, today, 4).slice(0,3).filter(m=>m.expense>0);
  const spent = history.reduce((a,m)=>a+m.expense,0);
  const reserve = sumWallets(included.filter(w=>w.kind === "savings"),balances,data.settings).total;
  const reserveMonths = spent ? Math.round(Math.max(0,reserve) * history.length / spent * 10) / 10 : null;
  const daily = scenario === "save" ? Math.round(base.dailyRate * 9 / 10) : base.dailyRate;

  const events = new Map<DayKey,ForecastItem[]>();
  const delays = new Map<DayKey,{cash:number;accounts:number}>();
  const later = (day:DayKey) => addDays(day,14);
  function offset(day:DayKey, scope:"cash"|"accounts", change:number) {
    const row = delays.get(day) ?? {cash:0, accounts:0};
    row[scope] += change;
    delays.set(day,row);
  }
  const transfer = new Map<DayKey,Minor>();
  for (const t of base.transfers) transfer.set(t.date,(transfer.get(t.date) ?? 0)+t.total);
  const delayed = scenario === "late";
  if (delayed) {
    for (const [scope, list] of [["cash",base.cashItems],["accounts",base.items]] as const) {
      for (const e of list) {
        if (e.kind !== "income") continue;
        offset(e.date,scope,-e.amount);
        offset(later(e.date),scope,e.amount);
      }
    }
  }
  for (const e of base.items) {
    const date = delayed && e.kind === "income" ? later(e.date) : e.date;
    if (date > until) continue;
    const list = events.get(date) ?? [];
    list.push({...e,date});
    events.set(date,list);
  }

  let accountOffset = 0, cashOffset = 0, debt = 0, income = 0;
  let gap = cashEnabled && base.cashNow < 0 ? {day:today, amount:-base.cashNow} : undefined;
  let lowestCash = {day:today,value:base.cashNow};
  const days: OutlookDay[] = [];
  for (let i=0;i<base.path.length;i++) {
    // When today's pending payments exist the engine emits "now" and "tonight".
    // The calendar needs only the close, while live balances remain in the header.
    const {day, value} = base.path[i];
    if (base.path[i+1]?.day === day) continue;
    const shifts = delays.get(day);
    cashOffset += shifts?.cash ?? 0;
    accountOffset += shifts?.accounts ?? 0;
    const savings = (base.dailyRate-daily)*diffDays(day,today);
    const accounts = value + accountOffset + savings;
    const cash = base.cashPath[i].value + cashOffset + savings;
    let incoming = 0, outgoing = 0, debtChange = 0;
    const items = events.get(day) ?? [];
    for (const e of items) {
      if (e.kind === "income") incoming += e.amount;
      else outgoing += e.amount;
      if (e.source === "debt") debtChange += e.kind === "expense" ? e.amount : -e.amount;
    }
    debt += debtChange;
    income += incoming;
    if (cashEnabled && !gap && cash<0) gap = {day,amount:-cash};
    if (cash < lowestCash.value) lowestCash = {day,value:cash};
    days.push({day, value:worth.total + accounts - base.now + debt, cash, accounts, incoming, outgoing,
      debtChange, transfers:transfer.get(day) ?? 0, routine:day===today ? 0 : daily, events:items});
  }
  const debtRows = data.debts.filter(d=>d.direction==="i_owe").flatMap(d=>{
    const {remaining,status} = debtInfo(d,data.transactions,today);
    if (!remaining) return [];
    const steps = d.dueDate ? paymentSteps(today,d.dueDate) : null;
    return [{id:d.id, name:d.counterparty, date:d.dueDate, currency:d.currency,
      overdue:status==="overdue", remaining, steps,
      monthly:steps ? Math.ceil(remaining/steps) : null}];
  }).sort((a,b)=>(a.date ?? "9999-12-31").localeCompare(b.date ?? "9999-12-31"));
  const debtDue = base.items.reduce((a,e)=>e.kind==="expense" && e.source==="debt" ? a+e.amount : a,0);
  const end = days[days.length-1];
  return {missing:[],result:{
    until, worth, days, end, today, cashEnabled, gap, lowestCash, reserve, reserveMonths,
    avg:history.length ? Math.round(spent/history.length) : null, historyMonths:history.length,
    debtRows, debtDue, daily, income, everyday:daily*base.daysLeft, obligations:base.obligations,
    transferNet:base.transferNet, outstandingChange:debt, overdueIncome:base.overdueIncome,
    hasWallets:included.length > 0, hasRoutine:base.dailyRate>0
  }};
}

export type Outlook = NonNullable<ReturnType<typeof outlook>["result"]>;
