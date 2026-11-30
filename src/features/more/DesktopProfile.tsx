import { useMemo } from "react";
import {
  CalendarDays,
  ChevronRight,
  Database,
  FlaskConical,
  Gauge,
  HandCoins,
  Moon,
  Repeat,
  Settings,
  Shapes,
  Sun,
  Target
} from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { entriesBetween, sleepStats } from "../../lib/sleep";
import { budgetStates } from "../../lib/insights";
import { goalInfo, goalSaved, toBase } from "../../lib/finance";
import { debtPeople } from "../../lib/debts";
import { formatMoney } from "../../lib/money";
import { monthlyEquivalent } from "../../lib/recurrence";
import { MONTHS_GEN, addDays, parseDay, pluralN } from "../../lib/dates";
import { useAppData, useBalances, useEnvelopes, useLedger, useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import { nav } from "../../store/ui";
import { Avatar } from "../../ui/primitives";
import { ProgressPanel } from "./ProgressPanel";
import { getLang, locale, tr } from "../../i18n/i18n";

export function DesktopProfile() {
  const data = useAppData();
  const { entries } = useLedger();
  const balances = useBalances();
  const env = useEnvelopes();
  const today = useToday();
  const demo = useData((s) => s.meta.demo);
  const sleep = useData((s) => s.sleep);
  const name = useData((s) => s.settings.name);
  const theme = useData((s) => s.settings.theme);
  const updateSettings = useData((s) => s.updateSettings);
  const createdAt = useData((s) => s.meta.createdAt);

  const since = !createdAt
    ? ""
    : getLang() === "ru"
      ? `${MONTHS_GEN[parseDay(createdAt.slice(0, 10)).getMonth()]} ${createdAt.slice(0, 4)}`
      : new Intl.DateTimeFormat(locale(), { month: "long", year: "numeric" }).format(
          parseDay(createdAt.slice(0, 10))
        );

  const s = useMemo(() => {
    const goals = data.goals.filter((g) => !g.archived);
    const goalProgress = goals.length
      ? goals.reduce((acc, g) => acc + goalInfo(g, goalSaved(g, env, balances), today).progress, 0) / goals.length
      : 0;
    const budgets = budgetStates(data, entries, today);
    const over = budgets.filter((b) => b.level === "over").length;
    const near = budgets.filter((b) => b.level === "near").length;
    const subs = data.recurring.filter((r) => r.active && r.kind === "expense");
    const base = data.settings.baseCurrency;
    const monthly = subs.reduce((acc, r) => {
      const cur = data.wallets.find((w) => w.id === r.walletId)?.currency ?? base;
      return acc + (toBase(monthlyEquivalent(r), cur, data.settings) ?? 0);
    }, 0);
    const people = debtPeople(data.debts, data.transactions, today).filter((p) => !p.closed);
    const owedToMe = people.reduce((a, p) => a + (toBase(p.toMe, p.currency, data.settings) ?? 0), 0);
    const iOwe = people.reduce((a, p) => a + (toBase(p.fromMe, p.currency, data.settings) ?? 0), 0);
    const plans = data.plans.filter((p) => p.status === "planned" && p.date >= today).length;
    return {
      goals: goals.length,
      goalProgress,
      budgets: budgets.length,
      over,
      near,
      monthly,
      subs: subs.length,
      owedToMe,
      iOwe,
      debtCount: people.length,
      plans
    };
  }, [data, entries, balances, env, today]);

  const sleepSub = useMemo(() => {
    const week = entriesBetween(sleep, addDays(today, -6), today);
    if (!week.length) return tr("Режим и самочувствие");
    const m = Math.round(sleepStats(week).avgMin);
    return tr("{0} ч {1} мин в среднем", Math.floor(m / 60), m % 60);
  }, [sleep, today]);

  const tools = [
    {
      icon: Target,
      title: tr("Цели"),
      sub: s.goals ? tr("{0} · {1}%", s.goals, Math.round(s.goalProgress * 100)) : tr("Квартира, отпуск"),
      tone: "",
      atmo: "atmo-amber",
      go: () => nav.push("goals")
    },
    {
      icon: HandCoins,
      title: tr("Долги"),
      sub: s.debtCount
        ? [
            s.owedToMe ? tr("вам {0}", formatMoney(s.owedToMe, { currency: data.settings.baseCurrency })) : "",
            s.iOwe ? tr("вы {0}", formatMoney(s.iOwe, { currency: data.settings.baseCurrency })) : ""
          ]
            .filter(Boolean)
            .join(" · ")
        : tr("Кто кому и сколько"),
      tone: "",
      atmo: "atmo-mint",
      go: () => nav.push("debts")
    },
    {
      icon: Gauge,
      title: tr("Бюджеты"),
      sub: s.budgets
        ? s.over
          ? tr("{0} превышен{1}", s.over, s.over > 1 ? "о" : "")
          : s.near
            ? tr("{0} близко к лимиту", s.near)
            : tr("всё в норме")
        : tr("Лимиты"),
      tone: s.over ? "text-negative" : s.near ? "text-warning" : "",
      atmo: s.over ? "atmo-crimson" : "",
      go: () => nav.push("budgets")
    },
    {
      icon: Repeat,
      title: tr("Подписки"),
      sub: s.subs ? tr("{0} в месяц", formatMoney(s.monthly, { currency: data.settings.baseCurrency })) : tr("Регулярные списания"),
      tone: "",
      atmo: "",
      go: () => nav.push("subscriptions")
    },
    {
      icon: CalendarDays,
      title: tr("Планы"),
      sub: s.plans ? pluralN(s.plans, ["операция", "операции", "операций"]) : tr("Покупки и прогноз"),
      tone: "",
      atmo: "",
      go: () => nav.push("plans")
    },
    {
      icon: Moon,
      title: tr("Сон"),
      sub: sleepSub,
      tone: "",
      atmo: "atmo-indigo",
      go: () => nav.push("sleep")
    },
    {
      icon: Shapes,
      title: tr("Категории"),
      sub: tr("{0} штук", data.categories.filter((c) => !c.archived).length),
      tone: "",
      atmo: "",
      go: () => nav.push("categories")
    },
    {
      icon: Database,
      title: tr("Данные и копии"),
      sub: tr("Экспорт, импорт, сброс"),
      tone: "",
      atmo: "",
      go: () => nav.push("data")
    }
  ];

  return (
    <div className="px-6 pb-10 pt-6">
      {/* Header */}
      <header className="mb-6 flex items-end justify-between gap-4">
        <div>
          <div className="text-[12px] font-medium text-ink-3">
            {tr("Профиль")} <span className="mx-1 opacity-50">/</span> {tr("Центр управления")}
          </div>
          <h1 className="mt-1 font-display text-[28px] font-bold leading-tight tracking-[-0.03em] text-ink">
            {tr("Мой профиль")}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => nav.push("settings")}
          className="flex h-9 items-center gap-1.5 rounded-[10px] bg-[var(--ink)] px-3.5 text-[13px] font-semibold text-[var(--bg)] transition-opacity hover:opacity-90"
        >
          <Settings size={15} />
          <span>{tr("Все настройки")}</span>
        </button>
      </header>

      {/* Row 1: Identity (4 cols) + 8-tool Bento Grid (8 cols) */}
      <div className="grid grid-cols-12 items-start gap-5">
        <section className="col-span-4 space-y-4">
          <div className="panel rounded-[20px] p-5">
            <div className="flex items-center gap-3.5">
              <Avatar name={name || tr("Я")} size={54} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[18px] font-bold tracking-[-0.02em] text-ink">
                  {name || tr("Ваш профиль")}
                </div>
                <div className="mt-0.5 text-[12.5px] text-ink-3">
                  {since ? tr("В Ardessa с {0}", since) : tr("Личная операционная система")}
                </div>
              </div>
            </div>

            {/* Quick Theme Switcher */}
            <div className="mt-5 border-t border-line pt-4">
              <div className="mb-2 text-[11.5px] font-medium text-ink-3">{tr("Оформление")}</div>
              <div className="tile grid grid-cols-3 gap-1 rounded-[11px] p-1">
                {(
                  [
                    { id: "dark", label: tr("Тёмная"), icon: Moon },
                    { id: "light", label: tr("Светлая"), icon: Sun },
                    { id: "system", label: tr("Авто"), icon: Settings }
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => updateSettings({ theme: m.id })}
                    className={cn(
                      "flex h-8 items-center justify-center gap-1.5 rounded-[8px] text-[12px] font-medium transition-colors",
                      theme === m.id ? "bg-surface-press text-ink shadow-sm" : "text-ink-3 hover:text-ink"
                    )}
                  >
                    <m.icon size={13} />
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => nav.push("settings")}
              className="mt-4 flex w-full items-center justify-between rounded-[12px] bg-surface-2/80 px-3.5 py-2.5 text-[13px] font-medium text-ink transition-colors hover:bg-surface-press"
            >
              <span>{tr("Валюта, язык, защита")}</span>
              <ChevronRight size={15} className="text-ink-3" />
            </button>
          </div>

          {demo && (
            <div className="panel rounded-[18px] border border-line-strong p-4">
              <div className="flex items-center gap-2 text-[13.5px] font-semibold text-ink">
                <FlaskConical size={15} className="text-accent-ink" />
                <span>{tr("Демонстрационные данные")}</span>
              </div>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-2">
                {tr("Всё уже работает — попробуйте. Когда будете готовы, начните с чистого листа.")}
              </p>
              <button
                type="button"
                onClick={() => nav.push("data")}
                className="mt-3 h-8 rounded-[9px] bg-surface-2 px-3 text-[12.5px] font-medium text-ink hover:bg-surface-press"
              >
                {tr("Начать со своих данных")}
              </button>
            </div>
          )}
        </section>

        <section className="col-span-8 space-y-5">
          <div className="grid grid-cols-4 gap-3.5">
            {tools.map((t) => (
              <button
                key={t.title}
                type="button"
                onClick={t.go}
                className={cn(
                  "panel flex min-h-[116px] flex-col justify-between rounded-[18px] p-4 text-left transition-colors hover:bg-surface-press",
                  t.atmo
                )}
              >
                <span className="tile grid h-9 w-9 place-items-center rounded-[11px] text-ink">
                  <t.icon size={18} />
                </span>
                <div>
                  <div className="text-[14px] font-semibold text-ink">{t.title}</div>
                  <div className={cn("mt-0.5 truncate text-[12px]", t.tone || "text-ink-2")}>{t.sub}</div>
                </div>
              </button>
            ))}
          </div>

          <div className="-mx-4">
            <ProgressPanel />
          </div>
        </section>
      </div>
    </div>
  );
}
