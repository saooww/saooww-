import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  X
} from "../../ui/glyphs";
import { LineChart } from "../../charts/LineChart";
import { capitalChange } from "../../lib/analytics";
import { cn } from "../../lib/cn";
import {
  MONTHS_GEN,
  WEEKDAYS_LONG,
  WEEKDAYS_SHORT,
  addDays,
  capitalize,
  endOfMonth,
  formatRelative,
  parseDay,
  pluralN,
  startOfMonth,
  startOfWeek,
  weekdayIndex
} from "../../lib/dates";
import { balanceSeries, goalInfo, goalSaved, sumWallets, totalWallets } from "../../lib/finance";
import { haptic } from "../../lib/haptics";
import { formatCompact, formatMoney } from "../../lib/money";
import { planLeft, planReceived } from "../../lib/plans";
import { safeToSpend } from "../../lib/safeToSpend";
import { dayPlan } from "../../lib/tasks";
import { useAppData, useBalances, useEnvelopes, useLedger, useNetWorth, useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import type { DesktopPresetId, DesktopWidgetId, DesktopWidgetItem } from "../../store/types";
import { nav } from "../../store/ui";
import { Money } from "../../ui/Money";
import { ProgressRing } from "../../ui/primitives";
import { TxRow, usePresentCtx } from "../transactions/TxRow";
import { useEvents } from "../plans/Plans";
import { tr } from "../../i18n/i18n";

const PRESETS: Record<DesktopPresetId, { label: string; title: string; widgets: DesktopWidgetItem[] }> = {
  life: {
    label: tr("Моя жизнь"),
    title: tr("Моя жизнь"),
    widgets: [
      { id: "balance", span: 6 },
      { id: "safe", span: 3 },
      { id: "goal", span: 3 },
      { id: "today", span: 6 },
      { id: "week", span: 6 },
      { id: "payments", span: 4 },
      { id: "income", span: 4 },
      { id: "spaces", span: 4 }
    ]
  },
  finance: {
    label: tr("Финансы"),
    title: tr("Финансы"),
    widgets: [
      { id: "balance", span: 6 },
      { id: "safe", span: 3 },
      { id: "goal", span: 3 },
      { id: "recent", span: 6 },
      { id: "payments", span: 3 },
      { id: "income", span: 3 }
    ]
  },
  work: {
    label: tr("Работа"),
    title: tr("Рабочий день"),
    widgets: [
      { id: "today", span: 6 },
      { id: "week", span: 6 },
      { id: "focus", span: 4 },
      { id: "quickNote", span: 4 },
      { id: "spaces", span: 4 }
    ]
  },
  minimal: {
    label: tr("Минимализм"),
    title: tr("Фокус"),
    widgets: [
      { id: "balance", span: 6 },
      { id: "safe", span: 6 },
      { id: "today", span: 12 }
    ]
  }
};

const WIDGET_META: Record<DesktopWidgetId, { label: string; defaultSpan: DesktopWidgetItem["span"] }> = {
  balance: { label: tr("Общий баланс"), defaultSpan: 6 },
  safe: { label: tr("Доступно сегодня"), defaultSpan: 3 },
  goal: { label: tr("Главная цель"), defaultSpan: 3 },
  today: { label: tr("Сегодня"), defaultSpan: 6 },
  week: { label: tr("Неделя"), defaultSpan: 6 },
  payments: { label: tr("Ближайшие платежи"), defaultSpan: 4 },
  income: { label: tr("Ожидаемый доход"), defaultSpan: 4 },
  spaces: { label: tr("Пространства"), defaultSpan: 4 },
  focus: { label: tr("Фокус-таймер"), defaultSpan: 4 },
  quickNote: { label: tr("Быстрая заметка"), defaultSpan: 4 },
  recent: { label: tr("Последние операции"), defaultSpan: 6 }
};

const SPAN_CLS: Record<DesktopWidgetItem["span"], string> = {
  3: "col-span-3",
  4: "col-span-4",
  6: "col-span-6",
  12: "col-span-12"
};

const SPANS: DesktopWidgetItem["span"][] = [3, 4, 6, 12];

export function DesktopHome() {
  const data = useAppData();
  const balances = useBalances();
  const { entries } = useLedger();
  const env = useEnvelopes();
  const nw = useNetWorth();
  const today = useToday();
  const txCtx = usePresentCtx();
  const base = data.settings.baseCurrency;
  const hidden = data.settings.hideAmounts;

  const savedLayout = data.settings.desktopLayout;
  const preset: DesktopPresetId = savedLayout?.preset ?? "life";
  const widgets: DesktopWidgetItem[] = savedLayout?.widgets ?? PRESETS[preset].widgets;

  const [editing, setEditing] = useState(false);

  // Focus timer state (25 min Pomodoro)
  const [focusSec, setFocusSec] = useState(25 * 60);
  const [focusRunning, setFocusRunning] = useState(false);

  useEffect(() => {
    if (!focusRunning) return;
    const t = window.setInterval(() => {
      setFocusSec((s) => {
        if (s <= 1) {
          setFocusRunning(false);
          nav.toast(tr("Фокус-сессия завершена!"), { tone: "positive" });
          return 25 * 60;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [focusRunning]);

  // Quick note widget state
  const [quickNoteText, setQuickNoteText] = useState("");

  const setLayout = (nextPreset: DesktopPresetId, nextWidgets: DesktopWidgetItem[]) => {
    useData.getState().updateSettings({ desktopLayout: { preset: nextPreset, widgets: nextWidgets } });
  };

  const selectPreset = (p: DesktopPresetId) => {
    setLayout(p, PRESETS[p].widgets);
  };

  const moveWidget = (idx: number, dir: -1 | 1) => {
    const next = idx + dir;
    if (next < 0 || next >= widgets.length) return;
    const copy = [...widgets];
    [copy[idx], copy[next]] = [copy[next], copy[idx]];
    setLayout(preset, copy);
  };

  const cycleSpan = (idx: number) => {
    const copy = [...widgets];
    const cur = SPANS.indexOf(copy[idx].span);
    copy[idx] = { ...copy[idx], span: SPANS[(cur + 1) % SPANS.length] };
    setLayout(preset, copy);
  };

  const removeWidget = (idx: number) => {
    if (widgets.length <= 1) return;
    setLayout(
      preset,
      widgets.filter((_, i) => i !== idx)
    );
  };

  const addWidget = (id: DesktopWidgetId) => {
    if (widgets.some((w) => w.id === id)) return;
    setLayout(preset, [...widgets, { id, span: WIDGET_META[id].defaultSpan }]);
  };

  const liveWallets = useMemo(() => totalWallets(data.wallets), [data.wallets]);
  const total = useMemo(() => sumWallets(liveWallets, balances, data.settings).total, [liveWallets, balances, data.settings]);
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

  const recentTxs = useMemo(
    () => [...data.transactions].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 4),
    [data.transactions]
  );

  const parsedToday = parseDay(today);
  const dateSubtitle = `${capitalize(WEEKDAYS_LONG[weekdayIndex(today)])}, ${parsedToday.getDate()} ${MONTHS_GEN[parsedToday.getMonth()]}`;

  const safeOver = Boolean(safe && safe.today < 0);
  const safeShare = safe && safe.allowance > 0 ? (safeOver ? 1 : Math.max(0, Math.min(1, safe.today / safe.allowance))) : 0;
  const incShare = monthIncomes.expected > 0 ? Math.min(1, monthIncomes.received / monthIncomes.expected) : 0;

  const missingWidgets = (Object.keys(WIDGET_META) as DesktopWidgetId[]).filter((id) => !widgets.some((w) => w.id === id));

  const saveQuickNote = () => {
    const body = quickNoteText.trim();
    if (!body) return;
    const firstLine = body.split("\n")[0].slice(0, 50);
    useData.getState().addNote({ title: firstLine, body });
    setQuickNoteText("");
    nav.toast(tr("Заметка сохранена"), { tone: "positive" });
  };

  const renderWidget = (w: DesktopWidgetItem) => {
    switch (w.id) {
      case "balance":
        return (
          <section
            role="region"
            aria-roledescription={tr("карусель")}
            aria-label={tr("Кошельки")}
            className="panel atmo-crimson flex h-full flex-col justify-between rounded-[20px] p-5"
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
        );

      case "safe":
        return (
          <button
            type="button"
            onClick={() => {
              haptic();
              nav.sheet("day");
            }}
            className={cn(
              "panel flex h-full w-full flex-col justify-between rounded-[20px] p-5 text-left transition-colors hover:brightness-105",
              safeOver ? "atmo-crimson" : "atmo-mint"
            )}
          >
            <div>
              <div className="text-[12.5px] font-medium text-ink-2">
                {safeOver ? tr("Сегодня сверх нормы") : tr("Можно потратить сегодня")}
              </div>
              <div className="mt-1.5">
                {safe && safe.allowance > 0 ? (
                  <Money
                    value={Math.abs(safe.today)}
                    currency={base}
                    variant="hero"
                    privacy
                    className={cn("text-[30px] leading-none", safeOver ? "text-negative" : "text-ink")}
                  />
                ) : (
                  <span className="text-[22px] font-semibold text-ink-3">—</span>
                )}
              </div>
            </div>
            <div>
              <div className="h-[6px] w-full overflow-hidden rounded-full bg-[var(--line)]">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${safeShare * 100}%`, background: safeOver ? "var(--negative)" : "var(--positive)" }}
                />
              </div>
              <div className="mt-3 text-[12px] text-ink-3">{tr("Лимит на день")}</div>
              <div className="mt-0.5 text-[14px] font-semibold text-ink tnum">
                {safe && safe.allowance > 0 ? formatMoney(safe.allowance, { currency: base }) : tr("Нет данных")}
              </div>
            </div>
          </button>
        );

      case "goal":
        return (
          <button
            type="button"
            onClick={() => (primaryGoal ? nav.push("goal", { id: primaryGoal.id }) : nav.push("goals"))}
            className="panel atmo-amber flex h-full w-full flex-col items-center justify-between rounded-[20px] p-5 text-center transition-colors hover:brightness-105"
          >
            <div className="w-full truncate text-left text-[13px] font-medium text-ink-2">
              {primaryGoal ? primaryGoal.name : tr("Главная цель")}
            </div>
            {primaryGoal && goalStats ? (
              <>
                <div className="my-2">
                  <ProgressRing
                    value={goalStats.progress}
                    size={96}
                    stroke={8}
                    color={goalStats.done ? "var(--positive)" : primaryGoal.color ?? "var(--accent)"}
                  >
                    <span className="text-[20px] font-bold tracking-[-0.02em] text-ink tnum">
                      {Math.floor(goalStats.progress * 100)}%
                    </span>
                  </ProgressRing>
                </div>
                <div className="text-[12px] text-ink-2 tnum">
                  {formatCompact(goalStats.saved, base)} / {formatCompact(primaryGoal.target, base)}
                </div>
              </>
            ) : (
              <div className="my-auto text-[13px] text-ink-3">{tr("Создайте цель")} →</div>
            )}
          </button>
        );

      case "today":
        return (
          <section className="panel flex h-full flex-col justify-between rounded-[20px] p-5">
            <div>
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="text-[15px] font-semibold text-ink">{tr("Сегодня")}</h2>
                <span className="text-[12px] text-ink-3 tnum">
                  {pluralN(plan.total, ["дело", "дела", "дел"])}
                </span>
              </div>

              {todayTasks.length > 0 ? (
                <div className="divide-y divide-[var(--line)]">
                  {todayTasks.slice(0, 4).map((t) => {
                    const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
                    return (
                      <div key={t.id} className="flex items-center gap-3 py-2.5">
                        <button
                          type="button"
                          aria-label={t.title}
                          onClick={() => {
                            haptic("light");
                            useData.getState().toggleTask(t.id);
                          }}
                          className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[5px] border transition-colors hover:bg-[color-mix(in_srgb,var(--ink)_8%,transparent)]"
                          style={{ borderColor: proj?.color ?? "var(--ink-3)" }}
                        >
                          {t.done && <Check size={12} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => nav.sheet("task", { id: t.id })}
                          className="min-w-0 flex-1 truncate text-left text-[13.5px] font-medium text-ink hover:opacity-80"
                        >
                          {t.title}
                        </button>
                        {t.time && <span className="shrink-0 text-[12px] text-ink-3 tnum">{t.time}</span>}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="py-6 text-center text-[13px] text-ink-3">{tr("На сегодня всё сделано")}</div>
              )}
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-[var(--line)] pt-3">
              <button
                type="button"
                onClick={() => nav.sheet("quickAdd", { due: today })}
                className="flex items-center gap-1.5 text-[12.5px] font-medium text-ink-2 transition-colors hover:text-ink"
              >
                <Plus size={14} />
                {tr("Добавить дело")}
              </button>
              <button
                type="button"
                onClick={() => nav.planner("today")}
                className="text-[12px] font-medium text-ink-3 hover:text-ink"
              >
                {tr("Все дела")} →
              </button>
            </div>
          </section>
        );

      case "week":
        return (
          <section className="panel flex h-full flex-col justify-between rounded-[20px] p-5">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="text-[15px] font-semibold text-ink">{tr("Неделя")}</h2>
              <button
                type="button"
                onClick={() => nav.planner("week")}
                className="text-[12px] font-medium text-ink-3 hover:text-ink"
              >
                {tr("Календарь")} →
              </button>
            </div>
            <div className="grid flex-1 grid-cols-7 gap-2">
              {weekDays.map((d, idx) => {
                const isToday = d === today;
                const dayTasks = weekTasksByDay.get(d) ?? [];
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => nav.planner("week")}
                    className={cn(
                      "flex min-h-[150px] flex-col gap-1.5 rounded-[12px] p-1.5 text-left transition-colors hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)]",
                      isToday && "bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]"
                    )}
                  >
                    <div className={cn("text-center text-[11px] font-semibold", isToday ? "text-ink" : "text-ink-3")}>
                      {WEEKDAYS_SHORT[idx]}
                    </div>
                    <div className="flex flex-1 flex-col gap-1.5 pt-1">
                      {dayTasks.slice(0, 3).map((t) => {
                        const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
                        const col = proj?.color ?? "#6366f1";
                        return (
                          <div
                            key={t.id}
                            className="truncate rounded-[7px] px-1.5 py-1.5 text-[10.5px] font-medium leading-tight text-ink"
                            style={{
                              background: `color-mix(in srgb, ${col} 22%, transparent)`,
                              border: `1px solid color-mix(in srgb, ${col} 36%, transparent)`
                            }}
                            title={t.title}
                          >
                            {t.title}
                          </div>
                        );
                      })}
                      {dayTasks.length === 0 && (
                        <div className="mt-4 text-center text-[10px] text-ink-3 opacity-35">—</div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );

      case "payments":
        return (
          <section className="panel flex h-full flex-col justify-between rounded-[20px] p-5">
            <div>
              <h2 className="mb-3 text-[14.5px] font-semibold text-ink">{tr("Ближайшие платежи")}</h2>
              {upcomingPayments.length > 0 ? (
                <div className="space-y-2.5">
                  {upcomingPayments.map((e) => (
                    <div key={e.key} className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-medium text-ink">{e.title}</div>
                        <div className="text-[11.5px] text-ink-3">{capitalize(formatRelative(e.date))}</div>
                      </div>
                      <Money value={e.amount ?? 0} currency={e.currency ?? base} privacy className="shrink-0 text-[13px] font-semibold text-ink" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-4 text-[12.5px] text-ink-3">{tr("Ближайших списаний нет")}</div>
              )}
            </div>
            <button
              type="button"
              onClick={() => nav.push("plans")}
              className="mt-4 text-left text-[12px] font-medium text-ink-2 hover:text-ink"
            >
              {tr("Все планы")} →
            </button>
          </section>
        );

      case "income":
        return (
          <button
            type="button"
            onClick={() => nav.sheet("incomes")}
            className="panel flex h-full w-full flex-col justify-between rounded-[20px] p-5 text-left transition-colors hover:brightness-105"
          >
            <div>
              <h2 className="text-[14.5px] font-semibold text-ink">{tr("Ожидаемый доход")}</h2>
              <div className="mt-2">
                <Money
                  value={monthIncomes.expected > 0 ? monthIncomes.received : 0}
                  currency={base}
                  variant="hero"
                  privacy
                  className="text-[26px] leading-none text-ink"
                />
              </div>
            </div>
            <div className="mt-4">
              <div className="h-[5px] w-full overflow-hidden rounded-full bg-[var(--line)]">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${incShare * 100}%`, background: "var(--positive)" }}
                />
              </div>
              <div className="mt-2 truncate text-[12px] text-ink-3 tnum">
                {monthIncomes.expected > 0
                  ? `${monthIncomes.title} · ${tr("из {0}", formatMoney(monthIncomes.expected, { currency: base, kopecks: "never" }))}`
                  : tr("Нажмите, чтобы добавить план дохода")}
              </div>
            </div>
          </button>
        );

      case "spaces":
        return (
          <section className="panel flex h-full flex-col justify-between rounded-[20px] p-5">
            <div>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[14.5px] font-semibold text-ink">{tr("Пространства")}</h2>
                <button
                  type="button"
                  onClick={() => nav.sheet("project")}
                  className="text-[12px] font-medium text-ink-3 hover:text-ink"
                >
                  + {tr("Список")}
                </button>
              </div>
              <div className="space-y-2">
                {liveProjects.map((p) => {
                  const openCount = data.tasks.filter((t) => !t.done && t.projectId === p.id).length;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => nav.push("project", { id: p.id }, "planner")}
                      className="flex w-full items-center gap-2.5 rounded-[8px] py-1 text-left transition-colors hover:opacity-80"
                    >
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: p.color }} />
                      <span className="flex-1 truncate text-[13px] font-medium text-ink">{p.name}</span>
                      {openCount > 0 && <span className="text-[11.5px] text-ink-3 tnum">{openCount}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        );

      case "focus": {
        const mm = String(Math.floor(focusSec / 60)).padStart(2, "0");
        const ss = String(focusSec % 60).padStart(2, "0");
        return (
          <section className="panel flex h-full flex-col justify-between rounded-[20px] p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[14.5px] font-semibold text-ink">{tr("Фокус-таймер")}</h2>
              <span className="text-[11.5px] text-ink-3">Pomodoro</span>
            </div>
            <div className="my-3 text-center font-display text-[38px] font-bold leading-none tracking-[-0.03em] text-ink tnum">
              {mm}:{ss}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFocusRunning((r) => !r)}
                className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[10px] bg-[var(--ink)] text-[12.5px] font-semibold text-[var(--bg)] hover:opacity-90"
              >
                {focusRunning ? <Pause size={14} /> : <Play size={14} />}
                <span>{focusRunning ? tr("Пауза") : tr("Старт")}</span>
              </button>
              <button
                type="button"
                aria-label={tr("Сбросить")}
                onClick={() => {
                  setFocusRunning(false);
                  setFocusSec(25 * 60);
                }}
                className="grid h-9 w-9 place-items-center rounded-[10px] bg-surface-2 text-ink-2 hover:bg-surface-press hover:text-ink"
              >
                <RotateCcw size={14} />
              </button>
            </div>
          </section>
        );
      }

      case "quickNote":
        return (
          <section className="panel flex h-full flex-col justify-between rounded-[20px] p-5">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-[14.5px] font-semibold text-ink">{tr("Быстрая заметка")}</h2>
              <button
                type="button"
                onClick={() => nav.planner("notes")}
                className="text-[12px] text-ink-3 hover:text-ink"
              >
                {tr("Все")} →
              </button>
            </div>
            <textarea
              value={quickNoteText}
              onChange={(e) => setQuickNoteText(e.target.value)}
              placeholder={tr("Запишите мысль или идею...")}
              rows={3}
              className="tile w-full resize-none rounded-[12px] p-2.5 text-[13px] text-ink outline-none placeholder:text-ink-3"
            />
            <button
              type="button"
              onClick={saveQuickNote}
              disabled={!quickNoteText.trim()}
              className="mt-2.5 h-8 w-full rounded-[9px] bg-surface-2 text-[12.5px] font-semibold text-ink transition-colors hover:bg-surface-press disabled:opacity-40"
            >
              {tr("Сохранить в Заметки")}
            </button>
          </section>
        );

      case "recent":
        return (
          <section className="panel flex h-full flex-col justify-between rounded-[20px] p-4">
            <div className="mb-2 flex items-center justify-between px-1">
              <h2 className="text-[14.5px] font-semibold text-ink">{tr("Последние операции")}</h2>
              <button type="button" onClick={() => nav.tab("transactions")} className="text-[12px] text-ink-3 hover:text-ink">
                {tr("Все")} →
              </button>
            </div>
            <div className="divide-y divide-line">
              {recentTxs.map((tx) => (
                <TxRow key={tx.id} tx={tx} ctx={txCtx} onOpen={(t) => nav.sheet("tx", { id: t.id })} />
              ))}
            </div>
          </section>
        );
    }
  };

  return (
    <div className="px-7 pb-10 pt-5">
      {/* Global top bar */}
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[12px] font-medium text-ink-3">{tr("Рабочий стол")} / {tr("Обзор")}</div>
          <h1 className="mt-0.5 font-display text-[26px] font-bold leading-tight tracking-[-0.025em] text-ink">
            {PRESETS[preset].title}
          </h1>
          <div className="mt-0.5 text-[13px] text-ink-3">{dateSubtitle}</div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Preset Layout Switcher */}
          <div className="tile flex h-9 items-center rounded-[10px] p-0.5">
            {(Object.keys(PRESETS) as DesktopPresetId[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => selectPreset(p)}
                className={cn(
                  "h-8 rounded-[8px] px-2.5 text-[12px] font-medium transition-colors",
                  preset === p ? "bg-surface-press text-ink shadow-sm" : "text-ink-3 hover:text-ink"
                )}
              >
                {PRESETS[p].label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className={cn(
              "tile flex h-9 items-center gap-1.5 rounded-[10px] px-3 text-[12.5px] font-medium transition-colors",
              editing ? "bg-surface-press text-ink ring-1 ring-inset ring-[var(--accent)]" : "text-ink-2 hover:text-ink"
            )}
          >
            <SlidersHorizontal size={14} />
            <span>{editing ? tr("Готово") : tr("Настроить")}</span>
          </button>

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

      {/* Widget Library Bar (visible when editing layout) */}
      {editing && (
        <div className="panel mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[var(--line-strong)] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] font-semibold text-ink">{tr("Добавить виджет")}:</span>
            {missingWidgets.length > 0 ? (
              missingWidgets.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => addWidget(id)}
                  className="flex h-7 items-center gap-1 rounded-[8px] bg-surface-2 px-2.5 text-[12px] font-medium text-ink transition-colors hover:bg-surface-press"
                >
                  <Plus size={12} />
                  <span>{WIDGET_META[id].label}</span>
                </button>
              ))
            ) : (
              <span className="text-[12px] text-ink-3">{tr("Все виджеты на экране")}</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => selectPreset(preset)}
            className="text-[12px] font-medium text-ink-2 hover:text-ink"
          >
            {tr("Сбросить раскладку")}
          </button>
        </div>
      )}

      {/* 12-column Personal Life OS Grid */}
      <div className="grid grid-cols-12 gap-4">
        {widgets.map((w, idx) => (
          <div key={w.id} className={cn("relative", SPAN_CLS[w.span])}>
            {editing && (
              <div className="absolute right-2.5 top-2.5 z-20 flex items-center gap-1 rounded-[9px] bg-[var(--bg)]/90 p-1 shadow-md ring-1 ring-[var(--line-strong)] backdrop-blur-sm">
                <button
                  type="button"
                  aria-label={tr("Переместить влево")}
                  disabled={idx === 0}
                  onClick={() => moveWidget(idx, -1)}
                  className="grid h-6 w-6 place-items-center rounded text-ink-2 hover:bg-surface-2 hover:text-ink disabled:opacity-30"
                >
                  <ChevronLeft size={13} />
                </button>
                <button
                  type="button"
                  aria-label={tr("Переместить вправо")}
                  disabled={idx === widgets.length - 1}
                  onClick={() => moveWidget(idx, 1)}
                  className="grid h-6 w-6 place-items-center rounded text-ink-2 hover:bg-surface-2 hover:text-ink disabled:opacity-30"
                >
                  <ChevronRight size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => cycleSpan(idx)}
                  className="h-6 rounded px-1.5 text-[10.5px] font-semibold text-ink-2 hover:bg-surface-2 hover:text-ink tnum"
                  title={tr("Изменить ширину")}
                >
                  {w.span}/12
                </button>
                <button
                  type="button"
                  aria-label={tr("Скрыть виджет")}
                  onClick={() => removeWidget(idx)}
                  className="grid h-6 w-6 place-items-center rounded text-negative hover:bg-[var(--accent-soft)]"
                >
                  <X size={13} />
                </button>
              </div>
            )}
            {renderWidget(w)}
          </div>
        ))}
      </div>
    </div>
  );
}
