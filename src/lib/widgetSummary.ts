import type { AppData } from "../store/types";
import { addDays, todayKey, toDayKey } from "./dates";
import { forecastMovements } from "./analytics";
import { buildLedger, computeBalances } from "./finance";
import { safeToSpend } from "./safeToSpend";
import { lesson, usableCourse } from "./travelEnglish";

/** Only whitelisted, derived fields. No transaction, title, personal identifier
 * or wallet can be copied into an iOS widget, even by an imported backup. */
export function widgetSummary(data: AppData, includeAmounts = false, day = todayKey(), now = new Date()) {
  const {settings} = data;
  const balances = computeBalances(data.wallets,data.transactions);
  const {entries} = buildLedger(data);
  const show = includeAmounts && !settings.hideAmounts;
  const limit = show ? safeToSpend(data, balances, entries, day) : null;
  const cash = forecastMovements(data, day, addDays(day,90)).cash;
  const next = !cash.missingRates.length && cash.events.find(e => e.kind === "expense" && e.amount > 0);
  const course = settings.travelEnglish;
  const card = usableCourse(course) && data.goals.some(g => g.id === course.goalId && !g.archived)
    ? lesson(course,day).phrase : undefined;
  return {
    format:"ardessa-widgets", version:1, generatedAt:now.toISOString(), day, currency:settings.baseCurrency,
    today: limit ? { remaining:limit.today, allowance:limit.allowance, shortfall:!!limit.shortfall } : undefined,
    payment: next ? { day:next.date, amount:show ? next.amount : undefined } : undefined,
    english: card ? { phrase:card[1], translation:card[2] } : undefined
  };
}

/** A plan for the next six midnights. Never predict a future spendable amount
 * or mark a lesson complete. Replaced whenever the current data change. */
export function widgetWeek(data: AppData, include: boolean, now = new Date()) {
  const day = toDayKey(now);
  const first = widgetSummary(data, include, day, now);
  const cash = forecastMovements(data, day, addDays(day, 96)).cash;
  const payments = cash.missingRates.length ? [] : cash.events
    .filter(e => e.kind === "expense" && e.amount > 0);
  const course = data.settings.travelEnglish;
  const active = usableCourse(course) && data.goals.some(g => g.id === course.goalId && !g.archived);
  return [first, ...Array.from({ length: 6 }, (_, index) => {
    const date = addDays(day, index + 1);
    const due = payments.find(p => p.date >= date && p.date <= addDays(date, 90));
    const phrase = active ? lesson(course, date).phrase : undefined;
    return {
      format: first.format, version: 1, currency: first.currency,
      generatedAt: first.generatedAt, day: date,
      payment: due ? { day: due.date } : undefined,
      english: phrase ? { phrase: phrase[1], translation: phrase[2] } : undefined
    };
  })];
}
