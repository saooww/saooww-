import { useMemo } from "react";
import { ArrowRight, Check, Eye, EyeOff, Plus, Sparkles } from "../../ui/glyphs";
import { LineChart } from "../../charts/LineChart";
import { capitalChange } from "../../lib/analytics";
import { cn } from "../../lib/cn";
import { MONTHS_GEN, WEEKDAYS_LONG, WEEKDAYS_SHORT, addDays, capitalize, endOfMonth, formatRelative, parseDay, pluralN, startOfMonth, startOfWeek, weekdayIndex } from "../../lib/dates";
import { balanceSeries, goalInfo, goalSaved, sumWallets, totalWallets } from "../../lib/finance";
import { haptic } from "../../lib/haptics";
import { formatCompact, formatMoney } from "../../lib/money";
import { planLeft, planReceived } from "../../lib/plans";
import { safeToSpend } from "../../lib/safeToSpend";
import { dayPlan } from "../../lib/tasks";
import { useAppData, useBalances, useEnvelopes, useLedger, useNetWorth, useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import { nav } from "../../store/ui";
import { Money } from "../../ui/Money";
import { ProgressRing } from "../../ui/primitives";
import { useEvents } from "../plans/Plans";
import { tr } from "../../i18n/i18n";

/**
 * Dedicated Desktop Personal Life OS overview (MacBook / Windows >= 1024px).
 * 12-column modular bento layout showing balance + curve, daily allowance,
 * primary goal, today's tasks, 7-day colored schedule, upcoming payments,
 * expected income, and active spaces on one cohesive workspace.
 */
export function DesktopHome() {
  const data = useAppData();
  const balances = useBalances();
  const { entries } = useLedger();
  const env = useEnvelopes();
  const today = useToday();
  const base = data.settings.baseCurrency;
  const hidden = data.settings.hideAmounts;

  const liveWallets = useMemo(() => totalWallets(data.wallets), [data.wallets]);
  const total = useMemo(() => sumWallets(liveWallets, balances, data.settings).total, [liveWallets, balances, data.settings]);
  const nw = useNetWorth();
  const change = useMemo(() => capitalChange(data, balances, today), [data, balances, today]);
  const spark = useMemo(
    () => balanceSeries(data, balances, new Set(liveWallets.map((w) => w.id)), addDays(today, -29), today),
    [data, balances, liveWallets, today]
  );
  const safe = useMemo(() => safeToSpend(data, balances, entries, today), [data, balances, entries, today]);

  const primaryGoal = useMemo(() => {
    const live = data.goals.filter((g) => !g.archived);
    return live.find((g) => g.primary) ?? live.sort((a, b) => ((a.deadline ?? "9999") < (b.deadline ?? "9999") ? -1 : 1))[0];
  }, [data.goals]);
  const goalStats = primaryGoal ? goalInfo(primaryGoal, goalSaved(primaryGoal, env, balances), today) : null;

  const plan = useMemo(() => dayPlan(data.tasks, today), [data.tasks, today]);
  const todayTasks = useMemo(() => [...plan.focus, ...plan.rest].filter((t) => !t.done), [plan]);
  const projectMap = useMemo(() => new Map(data.projects.map((p) => [p.id, p])), [data.projects]);
  const liveProjects = useMemo(() => data.projects.filter((p) => !p.archived).slice(0, 5), [data.projects]);

  const weekStart = startOfWeek(today);
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const weekTasksByDay = useMemo(() => {
    const m = new Map<string, typeof data.tasks>();
    for (const d of weekDays) m.set(d, []);
    for (const t of data.tasks) {
      if (t.done || !t.due) continue;
      const arr = m.get(t.due);
      if (arr) arr.push(t);
    }
    return m;
  }, [data.tasks, weekDays]);

  const upcomingEvents = useEvents(today, addDays(today, 14));
  const upcomingPayments = useMemo(
    () => upcomingEvents.filter((e) => !e.done && e.kind !== "task" && e.direction === "out").slice(0, 3),
    [upcomingEvents]
  );

  const monthFrom = startOfMonth(today);
  const monthTo = endOfMonth(today);
  const monthIncomes = useMemo(() => {
    const list = data.plans.filter((p) => p.kind === "income" && p.date >= monthFrom && p.date <= monthTo);
    const expected = list.reduce((s, p) => s + p.amount, 0);
    const received = list.reduce((s, p) => s + planReceived(p, data.transactions), 0);
    const left = list.reduce((s, p) => s + planLeft(p, data.transactions), 0);
    return { list, expected, received, left, title: list[0]?.title ?? tr("Ожидаемый доход") };
  }, [data.plans, data.transactions, monthFrom, monthTo]);

  const parsedToday = parseDay(today);
  const dateSubtitle = `${capitalize(WEEKDAYS_LONG[weekdayIndex(today)])}, ${parsedToday.getDate()} ${MONTHS_GEN[parsedToday.getMonth()]}`;

  const safeOver = Boolean(safe && safe.today < 0);
  const safeShare = safe && safe.allowance > 0 ? (safeOver ? 1 : Math.max(0, Math.min(1, safe.today / safe.allowance))) : 0;
  const incShare = monthIncomes.expected > 0 ? Math.min(1, monthIncomes.received / monthIncomes.expected) : 0;

  return (
    <div className="px-7 pb-10 pt-5">
      {/* Global top bar */}
      <header className="mb-5 flex items-end justify-between gap-4">
        <div>
          <div className="text-[12px] font-medium text-ink-3">{tr("Рабочий стол")} / {tr("Обзор")}</div>
          <h1 className="mt-0.5 font-display text-[26px] font-bold leading-tight tracking-[-0.025em] text-ink">
            {tr("Моя жизнь")}
          </h1>
          <div className="mt-0.5 text-[13px] text-ink-3">{dateSubtitle}</div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label={hidden ? tr("Показать баланс") : tr("Скрыть баланс")}
            onClick={() => {
              haptic();
              useData.getState().updateSettings({ hideAmounts: !hidden });
            }}
            className="tile grid h-9 w-9 place-items-center rounded-[10px] text-ink-2 transition-colors hover:text-ink"
          >
            {hidden ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
          <button
            type="button"
            aria-label={tr("Спросить Ardessa")}
            onClick={() => nav.push("assistant", {})}
            className="tile grid h-9 w-9 place-items-center rounded-[10px] text-ink-2 transition-colors hover:text-ink"
          >
            <Sparkles size={16} />
          </button>
          <button
            type="button"
            onClick={() => {
              haptic("medium");
              nav.sheet("create");
            }}
            className="flex h-9 items-center gap-1.5 rounded-[10px] bg-[var(--ink)] px-3.5 text-[13px] font-semibold text-[var(--bg)] transition-opacity hover:opacity-90 active:scale-[0.98]"
          >
            <Plus size={15} strokeWidth={2.4} />
            {tr("Создать")}
          </button>
        </div>
      </header>

      {/* 12-column Personal Life OS Grid */}
      <div className="grid grid-cols-12 gap-4">
        {/* ROW 1 — Cols 1..6: Total Balance + Sparkline */}
        <section
          role="region"
          aria-roledescription={tr("карусель")}
          aria-label={tr("Кошельки")}
          className="panel atmo-crimson col-span-6 flex flex-col justify-between rounded-[20px] p-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-[12.5px] font-medium text-ink-2">
                <span>{tr("Общий баланс")}</span>
                {!hidden && nw.total !== total && (
                  <button
                    type="button"
                    onClick={() => nav.tab("wallets")}
                    className="rounded-md bg-surface-2/80 px-1.5 py-0.5 text-[11px] font-medium text-ink-3 transition-colors hover:text-ink tnum"
                  >
                    {tr("Капитал")}: {formatCompact(nw.total, base)}
                  </button>
                )}
              </div>
              <button type="button" onClick={() => nav.tab("wallets")} className="mt-1 block text-left">
                <Money value={total} currency={base} variant="hero" privacy className="text-[36px] leading-none text-ink" />
              </button>
              {!hidden && change.delta !== 0 && (
                <div className={cn("mt-1.5 text-[12.5px] font-medium tnum", change.delta > 0 ? "text-positive" : "text-negative")} aria-label={tr("Капитал за месяц")}>
                  {change.delta > 0 ? "+" : "−"}
                  {formatMoney(Math.abs(change.delta), { currency: base })} <span className="font-normal text-ink-3">{tr("за этот месяц")}</span>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => nav.sheet("forecast")}
              className="tile flex h-8 items-center gap-1 rounded-full px-3 text-[12px] font-medium text-ink-2 hover:text-ink"
            >
              {tr("Прогноз")}
              <ArrowRight size={12} />
            </button>
          </div>
          <div className="-mx-1 mt-3">
            <LineChart
              points={spark.map((p) => ({ value: p.value }))}
              height={72}
              color="var(--ink-2)"
              formatValue={(v) => formatCompact(v, base)}
              ariaLabel={tr("Баланс счетов за 30 дней")}
              padY={8}
            />
          </div>
        </section>

        {/* ROW 1 — Cols 7..9: Safe to Spend Today */}
        <button
          type="button"
          onClick={() => {
            haptic();
            nav.sheet("day");
          }}
          className={cn("panel col-span-3 flex flex-col justify-between rounded-[20px] p-5 text-left transition-transform active:scale-[0.99]", safeOver ? "atmo-crimson" : "atmo-mint")}
        >
          <div>
            <div className="text-[12.5px] font-medium text-ink-2">{safeOver ? tr("Сегодня сверх нормы") : tr("Можно потратить сегодня")}</div>
            {safe && safe.allowance > 0 ? (
              <Money value={Math.abs(safe.today)} currency={base} variant="hero" privacy className={cn("mt-2 block text-[30px] leading-none", safeOver ? "text-negative" : "text-ink")} />
            ) : (
              <div className="mt-2 text-[14px] text-ink-3">{tr("Добавьте остатки")}</div>
            )}
          </div>
          {safe && safe.allowance > 0 && (
            <div className="mt-5">
              <div className="h-[6px] w-full overflow-hidden rounded-full bg-[var(--line)]">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${safeShare * 100}%`, background: safeOver ? "var(--negative)" : "var(--positive)" }}
                />
              </div>
              <div className="mt-2.5 text-[12px] text-ink-3">{tr("Лимит на день")}</div>
              <div className="num text-[14px] font-semibold text-ink">{formatMoney(safe.allowance, { currency: base })}</div>
            </div>
          )}
        </button>

        {/* ROW 1 — Cols 10..12: Primary Goal Ring */}
        <button
          type="button"
          onClick={() => (primaryGoal ? nav.push("goal", { id: primaryGoal.id }) : nav.push("goals"))}
          className="panel atmo-amber col-span-3 flex flex-col items-center justify-between rounded-[20px] p-5 text-center transition-transform active:scale-[0.99]"
        >
          <div className="w-full truncate text-left text-[12.5px] font-medium text-ink-2">
            {primaryGoal ? primaryGoal.name : tr("Цель")}
          </div>
          {primaryGoal && goalStats ? (
            <>
              <div className="relative my-1 grid place-items-center">
                <ProgressRing value={goalStats.progress} size={86} stroke={7} color={primaryGoal.color ?? "var(--saving)"} />
                <span className="num-display absolute text-[20px] font-bold text-ink">{Math.floor(goalStats.progress * 100)}%</span>
              </div>
              <div className="num text-[12px] text-ink-2">
                {formatCompact(goalStats.saved)} / {formatCompact(primaryGoal.target, primaryGoal.currency)}
              </div>
            </>
          ) : (
            <div className="my-auto text-[13px] text-ink-3">{tr("Создать цель")}</div>
          )}
        </button>

        {/* ROW 2 — Cols 1..6: Today's Tasks */}
        <section className="panel col-span-6 flex flex-col justify-between rounded-[20px] p-5">
          <div>
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="text-[15px] font-semibold text-ink">{tr("Сегодня")}</h2>
              <span className="text-[12px] text-ink-3">{pluralN(plan.total, ["дело", "дела", "дел"])}</span>
            </div>
            {todayTasks.length > 0 ? (
              <div className="flex flex-col divide-y divide-[var(--line)]">
                {todayTasks.slice(0, 4).map((t) => {
                  const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
                  const ringColor = proj?.color ?? (t.priority === 2 ? "var(--accent)" : "var(--ink-3)");
                  return (
                    <div key={t.id} className="flex items-center gap-3 py-2.5">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={t.done}
                        aria-label={tr("Сделано: {0}", t.title)}
                        onClick={() => {
                          haptic();
                          useData.getState().toggleTask(t.id);
                        }}
                        className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[5px] border-[1.5px] transition-colors hover:bg-[color-mix(in_srgb,var(--ink)_8%,transparent)]"
                        style={{ borderColor: ringColor }}
                      >
                        {t.done && <Check size={11} strokeWidth={3} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => nav.sheet("task", { editId: t.id })}
                        className="min-w-0 flex-1 truncate text-left text-[13.5px] text-ink hover:text-ink-2"
                      >
                        {t.title}
                      </button>
                      {t.time && <span className="num shrink-0 text-[12px] text-ink-3">{t.time}</span>}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-6 text-center text-[13px] text-ink-3">{tr("На сегодня больше ничего")}</div>
            )}
          </div>
          <div className="mt-3 flex items-center justify-between pt-2 hairline-t">
            <button
              type="button"
              onClick={() => nav.sheet("quickAdd", { due: today })}
              className="flex items-center gap-1.5 text-[12.5px] font-medium text-ink-2 hover:text-ink"
            >
              <Plus size={14} />
              {tr("Добавить дело")}
            </button>
            <button type="button" onClick={() => nav.planner("today")} className="text-[12px] text-ink-3 hover:text-ink">
              {tr("Все дела")} →
            </button>
          </div>
        </section>

        {/* ROW 2 — Cols 7..12: My Week Colored Mini-Schedule */}
        <section className="panel col-span-6 flex flex-col justify-between rounded-[20px] p-5">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-[15px] font-semibold text-ink">{tr("Неделя")}</h2>
            <button type="button" onClick={() => nav.planner("week")} className="text-[12px] text-ink-3 hover:text-ink">
              {tr("Календарь")} →
            </button>
          </div>
          <div className="grid flex-1 grid-cols-7 gap-2">
            {weekDays.map((d, idx) => {
              const items = weekTasksByDay.get(d) ?? [];
              const isToday = d === today;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => nav.planner("week")}
                  className={cn(
                    "flex flex-col items-center gap-1.5 rounded-[12px] p-1.5 transition-colors hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]",
                    isToday && "bg-[color-mix(in_srgb,var(--ink)_6%,transparent)]"
                  )}
                >
                  <span className={cn("text-[11px] font-medium", isToday ? "text-ink" : "text-ink-3")}>
                    {WEEKDAYS_SHORT[idx]}
                  </span>
                  <div className="flex w-full flex-1 flex-col gap-1.5 pt-1">
                    {items.slice(0, 3).map((t) => {
                      const col = (t.projectId && projectMap.get(t.projectId)?.color) || (t.priority === 2 ? "#fa0717" : "#5b8cff");
                      return (
                        <span
                          key={t.id}
                          title={t.title}
                          className="block h-7 w-full rounded-[7px] border px-1.5 py-1 text-left text-[10px] font-medium leading-tight text-ink truncate"
                          style={{
                            background: `color-mix(in srgb, ${col} 22%, var(--surface))`,
                            borderColor: `color-mix(in srgb, ${col} 42%, transparent)`
                          }}
                        >
                          {t.title}
                        </span>
                      );
                    })}
                    {items.length === 0 && <span className="mx-auto mt-3 h-1 w-4 rounded-full bg-[var(--line)]" />}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* ROW 3 — Cols 1..4: Upcoming Payments */}
        <section className="panel col-span-4 flex flex-col justify-between rounded-[20px] p-5">
          <div>
            <h2 className="mb-3 text-[14.5px] font-semibold text-ink">{tr("Ближайшие платежи")}</h2>
            {upcomingPayments.length > 0 ? (
              <div className="flex flex-col gap-2.5">
                {upcomingPayments.map((e) => (
                  <div key={e.key} className="flex items-center justify-between gap-2 text-[13px]">
                    <div className="min-w-0">
                      <div className="truncate font-medium text-ink">{e.title}</div>
                      <div className="text-[11.5px] text-ink-3">{capitalize(formatRelative(e.date))}</div>
                    </div>
                    {e.amount !== undefined && (
                      <Money value={e.amount} currency={e.currency ?? base} privacy className="shrink-0 font-semibold text-ink" />
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-3 text-[13px] text-ink-3">{tr("Ближайших платежей нет")}</div>
            )}
          </div>
          <button type="button" onClick={() => nav.push("plans")} className="mt-3 text-left text-[12px] font-medium text-ink-3 hover:text-ink">
            {tr("Все планы")} →
          </button>
        </section>

        {/* ROW 3 — Cols 5..8: Expected Income */}
        <button
          type="button"
          onClick={() => nav.sheet("incomes")}
          className="panel col-span-4 flex flex-col justify-between rounded-[20px] p-5 text-left transition-transform active:scale-[0.99]"
        >
          <div>
            <div className="text-[14.5px] font-semibold text-ink">{tr("Ожидаемый доход")}</div>
            <Money value={monthIncomes.received} currency={base} variant="hero" privacy className="mt-2 block text-[26px] leading-none text-ink" />
          </div>
          <div className="mt-4">
            <div className="h-[6px] w-full overflow-hidden rounded-full bg-[var(--line)]">
              <div className="h-full rounded-full bg-[var(--positive)]" style={{ width: `${incShare * 100}%` }} />
            </div>
            <div className="mt-2 truncate text-[12px] text-ink-3">
              {monthIncomes.expected > 0
                ? `${monthIncomes.title} · ${tr("из {0}", formatMoney(monthIncomes.expected, { currency: base }))}`
                : tr("Добавьте ожидаемый доход")}
            </div>
          </div>
        </button>

        {/* ROW 3 — Cols 9..12: Spaces */}
        <section className="panel col-span-4 flex flex-col justify-between rounded-[20px] p-5">
          <div>
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="text-[14.5px] font-semibold text-ink">{tr("Пространства")}</h2>
              <button type="button" onClick={() => nav.sheet("project")} className="text-[12px] text-ink-3 hover:text-ink">+ {tr("Список")}</button>
            </div>
            <div className="flex flex-col gap-2">
              {liveProjects.map((p) => {
                const cnt = data.tasks.filter((t) => !t.done && t.projectId === p.id).length;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => nav.push("project", { id: p.id }, "planner")}
                    className="flex items-center justify-between gap-2 rounded-[8px] px-1.5 py-1 text-left text-[13px] transition-colors hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: p.color }} />
                      <span className="truncate font-medium text-ink">{p.name}</span>
                    </span>
                    <span className="num text-[11.5px] text-ink-3">{cnt}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
