import type { AppData, ID } from "../store/types";
import type { RouteName, Tab } from "../store/ui";
import { addDays, endOfMonth, diffDays, plural, pluralN, startOfMonth, type DayKey, formatRelative } from "./dates";
import { debtInfo, toBase, totalWallets, type LedgerEntry } from "./finance";
import { formatMoney, formatPercent, type Minor } from "./money";
import { forecastMovements, monthForecast, monthlyTotals, reservedExpense, scheduledBetween } from "./analytics";
import { monthlyEquivalent } from "./recurrence";
import { tr } from "../i18n/i18n";

export interface Insight {
  id: string;
  icon: string;
  tone: "neutral" | "positive" | "warning" | "negative";
  text: string;
  action?: { tab: Tab; route?: RouteName; params?: Record<string, unknown> };
}

export interface BudgetState {
  id: ID;
  categoryId: ID | null;
  limit: Minor;
  spent: Minor;
  remaining: Minor;
  progress: number;
  /** Spend at the current pace by month end */
  projected: Minor;
  /** Forecast warning is separate from the share already spent. */
  risk: boolean;
  level: "ok" | "near" | "over";
}

/** Round forecasts for display only. Never round a warning back into the limit. */
export function budgetProjection(b: BudgetState, currency: string): string {
  const approx = Math.round(b.projected / 10_000) * 10_000;
  return formatMoney(approx > b.limit ? approx : b.projected, { currency });
}

export function budgetStates(data: AppData, entries: LedgerEntry[], today: DayKey): BudgetState[] {
  if (!data.budgets.length) return [];
  const from = startOfMonth(today);
  const elapsed = diffDays(today, from) + 1;
  const { plannedExpenses, plannedSpend } = forecastMovements(data, today, endOfMonth(today));
  const forecast = monthForecast(data, entries, today, plannedSpend);
  const byCat = new Map<ID, { spent: Minor; variable: Minor; planned: Minor }>();
  function category(id: ID) {
    let c = byCat.get(id);
    if (!c) {
      c = { spent: 0, variable: 0, planned: 0 };
      byCat.set(id, c);
    }
    return c;
  }
  for (const e of entries) {
    if (e.tx.kind !== "expense" || !e.tx.categoryId || e.day < from || e.day > today) continue;
    const c = category(e.tx.categoryId);
    c.spent += e.base;
    if (!reservedExpense(e)) c.variable += e.base;
  }
  for (const item of plannedExpenses) {
    if (item.categoryId) category(item.categoryId).planned += item.amount;
  }
  return data.budgets.map((b) => {
    const c = b.categoryId === null ? null : category(b.categoryId);
    const spent = c ? c.spent : forecast.spent;
    const progress = b.limit > 0 ? spent / b.limit : 0;
    // Categories show this month's pace. The overall limit follows the same
    // blended history as the main forecast. Both reserve each fixed cost once.
    const committed = spent + (c ? c.planned : plannedSpend);
    const projected = c ? committed + Math.round(c.variable * forecast.daysLeft / elapsed) : forecast.projected;
    const risk = spent <= b.limit && projected > b.limit && (progress >= 0.3 || committed > b.limit);
    return {
      id: b.id,
      categoryId: b.categoryId,
      limit: b.limit,
      spent,
      remaining: b.limit - spent,
      progress,
      projected,
      risk,
      level: progress > 1 ? "over" : progress >= 0.85 ? "near" : "ok"
    };
  });
}

/** The single most useful observation for the home screen, or nothing. */
export function homeInsight(data: AppData, entries: LedgerEntry[], today: DayKey): Insight | null {
  const money = (value: Minor, currency = data.settings.baseCurrency) =>
    data.settings.hideAmounts ? tr("Сумма скрыта") : formatMoney(value, { currency });
  const cats = new Map(data.categories.map((c) => [c.id, c]));
  const daysLeft = diffDays(endOfMonth(today), today);

  // 1. Budgets that are over or about to run out
  const budgets = budgetStates(data, entries, today)
    .filter((b) => b.level !== "ok")
    .sort((a, b) => b.progress - a.progress);
  const b = budgets[0];
  if (b) {
    const name = b.categoryId ? cats.get(b.categoryId)?.name ?? tr("Категория") : tr("Общий бюджет");
    if (b.level === "over") {
      return { id: `budget-${b.id}`, icon: "TriangleAlert", tone: "negative", text: tr("{0}: бюджет превышен на {1}", name, money(-b.remaining)), action: { tab: "more", route: "budgets" } };
    }
    if (daysLeft >= 2) {
      return {
        id: `budget-${b.id}`,
        icon: "Gauge",
        tone: "warning",
        text: tr("{0}: осталось {1} на {2}", name, money(b.remaining), pluralN(daysLeft, ["день", "дня", "дней"])),
        action: { tab: "more", route: "budgets" }
      };
    }
  }

  // 2. Debts I have to return soon
  for (const d of data.debts) {
    if (d.direction !== "i_owe") continue;
    const info = debtInfo(d, data.transactions, today);
    if (info.status === "closed" || info.daysToDue === null || info.daysToDue > 3) continue;
    const when = info.daysToDue < 0 ? tr("{0} как истёк", pluralN(-info.daysToDue, ["день", "дня", "дней"])) : formatRelative(d.dueDate!);
    return {
      id: `debt-${d.id}`,
      icon: "HandCoins",
      tone: info.daysToDue < 0 ? "negative" : "warning",
      text: tr("{0} срок возврата долга: {1}, {2}", capitalizeFirst(when), d.counterparty, money(info.remaining, d.currency)),
      action: { tab: "more", route: "debt", params: { id: d.id } }
    };
  }

  // 3. Payments in the next two days
  const soon = scheduledBetween(data, today, addDays(today, 2), false).items.filter((i) => i.kind === "expense");
  if (soon.length) {
    const first = soon[0];
    const when = formatRelative(first.date);
    const more = soon.length > 1 ? tr(" и ещё {0}", soon.length - 1) : "";
    return { id: `soon-${first.date}-${first.title}`, icon: "CalendarClock", tone: "neutral", text: `${capitalizeFirst(when)} — ${first.title}, ${money(first.amount)}${more}`, action: { tab: "more", route: "plans" } };
  }

  // 4. Spending pace against last month
  const fc = monthForecast(data, entries, today);
  const dom = Number(today.slice(8, 10));
  if (dom >= 7 && fc.lastMonthToDate > 0) {
    const delta = fc.spent / fc.lastMonthToDate - 1;
    if (delta <= -0.1) {
      return { id: "pace", icon: "TrendingDown", tone: "positive", text: tr("Расходы на {0} ниже, чем к этому дню прошлого месяца", formatPercent(-delta)), action: { tab: "analytics" } };
    }
    if (delta >= 0.15) {
      return { id: "pace", icon: "TrendingUp", tone: "warning", text: tr("Расходы на {0} выше, чем к этому дню прошлого месяца", formatPercent(delta)), action: { tab: "analytics" } };
    }
  }
  return null;
}

function capitalizeFirst(s: string) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** Up to three observations for the analytics screen, each backed by the user's data. */
export function analyticsTips(data: AppData, entries: LedgerEntry[], balances: Record<ID, Minor>, today: DayKey): Insight[] {
  const tips: Insight[] = [];
  const months = monthlyTotals(entries, today, 4).slice(0, 3); // three full months before this one
  const avgExpense = months.reduce((s, m) => s + m.expense, 0) / Math.max(1, months.filter((m) => m.expense > 0).length);
  const avgIncome = months.reduce((s, m) => s + m.income, 0) / Math.max(1, months.filter((m) => m.income > 0).length);

  // Safety cushion
  let reserve = 0;
  for (const w of totalWallets(data.wallets)) {
    if (w.kind !== "savings") continue;
    reserve += toBase(balances[w.id] ?? 0, w.currency, data.settings) ?? 0;
  }
  if (avgExpense > 0 && reserve > 0) {
    const m = reserve / avgExpense;
    const months1 = Math.round(m * 10) / 10;
    tips.push({
      id: "cushion",
      icon: "LifeBuoy",
      tone: m >= 6 ? "positive" : m >= 3 ? "neutral" : "warning",
      text: tr("Накоплений хватит на {0} {1} обычных расходов{2}", String(months1).replace(".", ","), plural(Math.floor(months1), ["месяц", "месяца", "месяцев"]), m < 3 ? ". Рекомендуемый минимум — 3" : m < 6 ? ". Хорошая цель — 6 месяцев" : ""),
      action: { tab: "wallets" }
    });
  }

  // Savings rate
  if (avgIncome > 0) {
    const rate = (avgIncome - avgExpense) / avgIncome;
    tips.push({
      id: "rate",
      icon: "PiggyBank",
      tone: rate >= 0.2 ? "positive" : rate >= 0 ? "neutral" : "negative",
      text:
        rate >= 0
          ? tr("В среднем вы сохраняете {0} дохода{1}", formatPercent(rate), rate < 0.1 ? " — меньше рекомендуемых 10–20%" : "")
          : tr("Последние месяцы расходы превышают доходы на {0}", formatPercent(-rate))
    });
  }

  // Subscriptions marked as unused
  const unused = data.recurring.filter((r) => r.active && r.isSubscription && (r.usage === "never" || r.usage === "rarely"));
  if (unused.length) {
    const values = unused.map(r => toBase(monthlyEquivalent(r)*12, data.wallets.find(w => w.id === r.walletId)?.currency ?? data.settings.baseCurrency, data.settings));
    if (values.some(v=>v === null)) return tips.slice(0,3);
    const yearly = values.reduce<number>((s,v)=>s+(v ?? 0),0);
    tips.push({
      id: "subs",
      icon: "Repeat",
      tone: "warning",
      text: tr("{0} почти не используются — это {1} в год", unused.length === 1 ? `«${unused[0].title}»` : `${unused.length} подписки`, formatMoney(yearly,{currency:data.settings.baseCurrency})),
      action: { tab: "more", route: "subscriptions" }
    });
  }
  return tips.slice(0, 3);
}
