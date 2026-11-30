import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus, Star, Target } from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { goalPace, goalStatus, goalStatusText, type GoalStatus } from "../../lib/goals";
import { formatDate, pluralN } from "../../lib/dates";
import { goalInfo, goalSaved, type GoalInfo } from "../../lib/finance";
import { haptic } from "../../lib/haptics";
import type { Goal } from "../../store/types";
import { TaskCheck } from "../planner/TaskRow";
import { GoalPaceChart } from "./GoalPace";
import { formatMoney } from "../../lib/money";
import { useAppData, useBalances, useEnvelopes, useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import { nav } from "../../store/ui";
import { Screen } from "../../nav/Screen";
import { Money } from "../../ui/Money";
import { Button, EmptyState, IconButton } from "../../ui/primitives";
import { tr } from "../../i18n/i18n";

export function GoalsScreen() {
  const goals = useData((s) => s.goals);
  const data = useAppData();
  const balances = useBalances();
  const env = useEnvelopes();
  const today = useToday();
  const base = useData((s) => s.settings.baseCurrency);
  const items = useMemo(
    () =>
      goals
        .filter((g) => !g.archived)
        .map((g) => {
          const info = goalInfo(g, goalSaved(g, env, balances), today);
          return { g, info, status: goalStatus(g, info, goalPace(g, data, balances, today), today) };
        })
        .sort((a, b) => Number(!!b.g.primary) - Number(!!a.g.primary) || Number(a.info.done) - Number(b.info.done) || (a.g.deadline ?? "9").localeCompare(b.g.deadline ?? "9")),
    [goals, env, balances, data, today]
  );
  // totals in the base currency only — goals in other currencies are listed but not summed
  const inBase = items.filter((x) => x.g.currency === base);
  const saved = inBase.reduce((s, x) => s + x.info.saved, 0);
  const target = inBase.reduce((s, x) => s + x.g.target, 0);
  const monthly = inBase.reduce((s, x) => s + (!x.info.done && x.info.monthly ? x.info.monthly : 0), 0);
  const late = items.filter((x) => x.status.kind === "late").length;

  const [i, setI] = useState(0);
  const at = Math.min(i, Math.max(0, items.length - 1));
  const cur = items[at];
  const go = (n: number) => {
    const next = Math.max(0, Math.min(items.length - 1, n));
    if (next !== at) haptic();
    setI(next);
  };

  return (
    <Screen wide noDesktopHeader title={tr("Цели")} actions={<IconButton icon={Plus} label={tr("Новая цель")} onClick={() => nav.sheet("goal")} />}>
      {/* Desktop Header (>= 1024px) */}
      <header className="mb-6 hidden items-end justify-between gap-4 px-6 pt-6 lg:flex">
        <div>
          <div className="text-[12px] font-medium text-ink-3">
            {tr("Финансы")} <span className="mx-1 opacity-50">/</span> {tr("Цели")}
          </div>
          <h1 className="mt-1 font-display text-[28px] font-bold leading-tight tracking-[-0.03em] text-ink">
            {tr("Цели")}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => nav.sheet("goal")}
          className="flex h-9 items-center gap-1.5 rounded-[10px] bg-[var(--ink)] px-3.5 text-[13px] font-semibold text-[var(--bg)] transition-opacity hover:opacity-90 active:scale-[0.98]"
        >
          <Plus size={15} strokeWidth={2.4} />
          <span>{tr("Новая цель")}</span>
        </button>
      </header>

      {items.length === 0 ? (
        <EmptyState
          icon={Target}
          title={tr("Поставьте первую цель")}
          text={tr("Квартира, автомобиль, отпуск или финансовая подушка — посчитаем, сколько откладывать в месяц.")}
          action={<Button size="md" icon={Plus} onClick={() => nav.sheet("goal")}>{tr("Новая цель")}</Button>}
        />
      ) : (
        <>
          {/* Dedicated Desktop Master-Detail (>= 1024px) */}
          <div className="hidden px-6 pb-10 lg:block">
            {/* Summary KPI Strip */}
            <div className="mb-5 grid grid-cols-12 gap-4">
              <div className="panel atmo-amber col-span-4 rounded-[18px] p-4">
                <div className="text-[12px] font-medium text-ink-2">{tr("Накоплено по целям")}</div>
                <div className="mt-1.5 text-[24px] font-bold leading-none tracking-[-0.025em] text-ink tnum">
                  <Money value={saved} currency={base} privacy />
                </div>
                <div className="mt-1.5 text-[12px] text-ink-3 tnum">
                  {tr("из")} <Money value={target} currency={base} /> · {target > 0 ? Math.round((saved / target) * 100) : 0}%
                </div>
              </div>
              <div className="panel col-span-4 rounded-[18px] p-4">
                <div className="text-[12px] font-medium text-ink-2">{tr("Откладывать в месяц")}</div>
                <div className="mt-1.5 text-[24px] font-bold leading-none tracking-[-0.025em] text-ink tnum">
                  {monthly > 0 ? <Money value={monthly} currency={base} /> : "—"}
                </div>
                <div className="mt-1.5 text-[12px] text-ink-3">
                  {pluralN(items.length, ["активная цель", "активные цели", "активных целей"])}
                </div>
              </div>
              <div className="panel col-span-4 rounded-[18px] p-4">
                <div className="text-[12px] font-medium text-ink-2">{tr("Темп")}</div>
                <div className={cn("mt-1.5 text-[20px] font-bold leading-snug tracking-[-0.02em]", late ? "text-warning" : "text-positive")}>
                  {late ? `${pluralN(late, ["цель", "цели", "целей"])} ${late === 1 ? tr("отстаёт") : tr("отстают")}` : tr("Всё идёт по плану")}
                </div>
                <div className="mt-1 text-[12px] text-ink-3">{tr("Нажмите на цель для деталей")}</div>
              </div>
            </div>

            {/* 2-Zone Master-Detail */}
            <div className="grid grid-cols-12 items-start gap-5">
              <section className="panel col-span-5 rounded-[20px] p-3">
                <div className="mb-2 flex items-center justify-between px-2 pt-1">
                  <h2 className="text-[14px] font-semibold text-ink">{tr("Все цели")}</h2>
                  <span className="text-[12px] text-ink-3 tnum">{items.length}</span>
                </div>
                <div className="space-y-1">
                  {items.map(({ g, info }, k) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => go(k)}
                      onDoubleClick={() => nav.push("goal", { id: g.id })}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-[13px] px-3 py-2.5 text-left transition-colors",
                        k === at ? "bg-surface-press ring-1 ring-inset ring-[var(--line-strong)]" : "hover:bg-surface-2/70"
                      )}
                    >
                      <MiniRing value={info.progress} color={info.done ? "var(--positive)" : g.color ?? "var(--accent-ink)"} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 truncate text-[13.5px] font-semibold text-ink">
                          <span className="truncate">{g.name}</span>
                          {g.primary && <Star size={12} className="shrink-0 fill-current text-accent-ink" />}
                        </span>
                        <span className="block truncate text-[11.5px] text-ink-3">
                          <Money value={info.saved} currency={g.currency} privacy /> {tr("из")} <Money value={g.target} currency={g.currency} />
                        </span>
                      </span>
                      <span className="num text-[14px] font-semibold text-ink">{Math.floor(info.progress * 100)}%</span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="col-span-7 space-y-4">
                <GoalPage g={cur.g} info={cur.info} status={cur.status} />
                <GoalActions g={cur.g} info={cur.info} />
                {!cur.info.done && cur.info.remaining > 0 && (
                  <GoalSimulator remaining={cur.info.remaining} currency={cur.g.currency} suggestedMonthly={cur.info.monthly ?? Math.max(500_000, Math.round(cur.info.remaining / 12))} />
                )}
              </section>
            </div>
          </div>

          {/* Dedicated Mobile & Tablet layout (< 1024px) */}
          <div className="relative lg:hidden">
          <motion.div
            className="relative touch-pan-y"
            drag={items.length > 1 ? "x" : false}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.3}
            onDragEnd={(_, info) => {
              if (info.offset.x < -50 || info.velocity.x < -400) go(at + 1);
              else if (info.offset.x > 50 || info.velocity.x > 400) go(at - 1);
            }}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div key={cur.g.id} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.3 }}>
                <GoalPage g={cur.g} info={cur.info} status={cur.status} />
              </motion.div>
            </AnimatePresence>
          </motion.div>

          {items.length > 1 && (
            <div className="scroll-x relative mt-2 flex gap-1 px-4 [justify-content:safe_center]" role="tablist" aria-label={tr("Цели")}>
              {items.map((x, k) => (
                <button key={x.g.id} type="button" role="tab" aria-selected={k === at} aria-label={x.g.name} onClick={() => go(k)} className="grid min-h-11 w-11 shrink-0 place-items-center">
                  <motion.span className={cn("block h-[6px] rounded-full", k === at ? "bg-ink" : "bg-line-strong")} animate={{ width: k === at ? 20 : 6 }} />
                </button>
              ))}
            </div>
          )}

          <GoalActions g={cur.g} info={cur.info} />

          {/* every goal in one short list, with the total */}
          {items.length > 1 && (
            <section className="relative mt-8">
              <div className="flex items-baseline justify-between px-5 pb-2.5">
                <h2 className="text-title-3 font-semibold text-ink">{tr("Все цели")}</h2>
                <span className="text-footnote text-ink-2">
                  <Money value={saved} currency={base} privacy /> {tr("из")} <Money value={target} currency={base} />
                </span>
              </div>
              <div className="panel mx-4 overflow-hidden rounded-[22px] text-ink [&>*+*]:hairline-t">
                {items.map(({ g, info }, k) => (
                  <button key={g.id} type="button" onClick={() => go(k)} className={cn("flex w-full items-center gap-3 px-4 py-3 text-left", k === at && "bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]")}>
                    <MiniRing value={info.progress} color={info.done ? "var(--positive)" : g.color ?? "var(--accent-ink)"} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-callout font-medium">{g.name}</span>
                      <span className="block truncate text-caption text-ink-2">{info.done ? tr("Цель достигнута") : info.monthly ? tr("{0} в месяц", formatMoney(info.monthly, { currency: g.currency })) : tr("Без срока")}</span>
                    </span>
                    <span className="num text-callout font-semibold">{Math.floor(info.progress * 100)}%</span>
                  </button>
                ))}
              </div>
              <div className={cn("mt-2 px-5 text-footnote", late ? "text-warning" : "text-ink-2")}>
                {late ? `${pluralN(late, ["цель", "цели", "целей"])} ${late === 1 ? tr("отстаёт") : tr("отстают")}` : tr("Всё идёт по плану")}
                {monthly ? ` · ${tr("откладывать {0} в месяц", formatMoney(monthly, { currency: base }))}` : ""}
              </div>
            </section>
          )}
        </div>
        </>
      )}
    </Screen>
  );
}

/** One goal: its name, a progress ring with the share saved, and what is left. */
function GoalPage({ g, info, status }: { g: Goal; info: GoalInfo; status: GoalStatus }) {
  const st = goalStatusText(status, g.currency);
  const R = 116;
  const C = 2 * Math.PI * R;
  const p = info.progress;
  const color = info.done ? "var(--positive)" : g.color ?? "var(--accent-ink)";
  return (
    <div className="panel mx-4 rounded-[22px] px-4 pb-4 pt-5 text-center">
      <div className="flex items-center justify-center gap-1.5 text-title-3 font-semibold">
        <span className="truncate">{g.name}</span>
        {g.primary && <Star size={15} className="shrink-0 fill-current" />}
      </div>
      <div className="mt-0.5 text-footnote text-ink-2">
        {g.deadline ? tr("до {0}", formatDate(g.deadline, { year: "auto" })) : tr("Без срока")} · {info.done ? tr("достигнута") : st.tone === "warning" ? tr("отстаёт") : st.tone === "positive" ? tr("по плану") : tr("в пути")}
      </div>
      <button type="button" onClick={() => nav.push("goal", { id: g.id })} aria-label={tr("Открыть цель «{0}»", g.name)} className="relative mx-auto mt-4 block aspect-square w-full max-w-[210px] active:opacity-90">
        <svg viewBox="0 0 264 264" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="132" cy="132" r={R} fill="none" stroke="var(--line-strong)" strokeWidth="12" />
          {p > 0 && <motion.circle cx="132" cy="132" r={R} fill="none" stroke={color} strokeWidth="12" strokeLinecap="round" strokeDasharray={C} initial={{ strokeDashoffset: C }} animate={{ strokeDashoffset: C * (1 - p) }} transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }} />}
        </svg>
        <span className="absolute inset-0 grid place-items-center">
          <span>
            <span className="num-display block text-[48px] leading-none">{info.done ? "✓" : `${Math.floor(info.progress * 100)}%`}</span>
            <Money value={info.saved} currency={g.currency} privacy className="mt-2 block text-callout font-semibold" />
            <span className="block text-caption text-ink-2">
              {tr("из")} <Money value={g.target} currency={g.currency} />
            </span>
          </span>
        </span>
      </button>
      <div className="mx-auto mt-5 max-w-[340px] text-left text-ink">
        <GoalPaceChart goal={g} info={info} />
      </div>
    </div>
  );
}

/** What is left and the monthly amount, «Пополнить», and the next task of the goal's list. */
function GoalActions({ g, info }: { g: Goal; info: GoalInfo }) {
  const tasks = useData((s) => s.tasks);
  const open = g.projectId ? tasks.filter((t) => t.projectId === g.projectId && !t.done) : [];
  return (
    <div className="relative mx-4 mt-4">
      <div className="grid grid-cols-2 gap-2.5">
        <div className="panel min-w-0 rounded-[16px] px-4 py-3">
          <div className="text-caption text-ink-2">{tr("Осталось")}</div>
          <Money value={info.remaining} currency={g.currency} privacy variant="hero" className="mt-0.5 block text-[20px] !whitespace-normal [overflow-wrap:anywhere] leading-tight" />
        </div>
        <div className="panel min-w-0 rounded-[16px] px-4 py-3">
          <div className="text-caption text-ink-2">{tr("В месяц")}</div>
          <div className="num-display mt-0.5 text-[20px] !whitespace-normal [overflow-wrap:anywhere] leading-tight">{info.monthly && !info.done ? formatMoney(info.monthly, { currency: g.currency }) : "—"}</div>
        </div>
      </div>
      {!info.done && (
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={() => {
            haptic();
            nav.sheet("goalMoney", { goalId: g.id, direction: "deposit" });
          }}
          className="mt-2.5 flex h-[54px] w-full items-center justify-center gap-1.5 rounded-[16px] fill-accent text-headline font-semibold text-[var(--accent-on)]"
        >
          <Plus size={18} strokeWidth={2.6} />
          {tr("Пополнить")}
        </motion.button>
      )}
      {open.length > 0 && (
        <div className="panel mt-2.5 flex items-center gap-3 rounded-[16px] px-4 py-3">
          <TaskCheck task={open[0]} size={22} />
          <button type="button" onClick={() => nav.sheet("task", { editId: open[0].id })} className="min-w-0 flex-1 truncate text-left text-callout">
            {open[0].title}
          </button>
          {open.length > 1 && (
            <button type="button" onClick={() => nav.push("project", { id: g.projectId! }, "planner")} className="shrink-0 text-footnote text-ink-2">
              {tr("ещё {0}", open.length - 1)} ›
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function MiniRing({ value, color }: { value: number; color: string }) {
  const r = 14;
  const c = 2 * Math.PI * r;
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" className="shrink-0 -rotate-90" aria-hidden="true">
      <circle cx="18" cy="18" r={r} fill="none" stroke="var(--line)" strokeWidth="4" />
      {value > 0 && <circle cx="18" cy="18" r={r} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${c * value} ${c}`} />}
    </svg>
  );
}

/** Interactive desktop simulator: adjust monthly deposit to see estimated completion horizon. */
function GoalSimulator({ remaining, currency, suggestedMonthly }: { remaining: number; currency: string; suggestedMonthly: number }) {
  const step = Math.max(100_000, Math.round(suggestedMonthly / 10 / 100_000) * 100_000);
  const min = Math.max(100_000, Math.round(suggestedMonthly * 0.25 / 100_000) * 100_000);
  const max = Math.max(min + step * 4, Math.round(suggestedMonthly * 3 / 100_000) * 100_000);
  const [monthly, setMonthly] = useState(Math.min(max, Math.max(min, suggestedMonthly)));
  const months = Math.max(1, Math.ceil(remaining / Math.max(1, monthly)));
  const years = Math.floor(months / 12);
  const remMonths = months % 12;
  const horizon =
    years > 0
      ? `${years} ${years === 1 ? tr("год") : years < 5 ? tr("года") : tr("лет")}${remMonths > 0 ? ` ${remMonths} ${tr("мес.")}` : ""}`
      : `${months} ${tr("мес.")}`;

  return (
    <div className="panel mx-4 rounded-[20px] p-4 lg:mx-0">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-[13px] font-semibold text-ink">{tr("Симулятор достижения")}</div>
          <div className="text-[11.5px] text-ink-3">{tr("Меняйте ежемесячный взнос — срок пересчитается мгновенно")}</div>
        </div>
        <div className="text-right">
          <div className="text-[16px] font-bold text-ink tnum">{horizon}</div>
          <div className="text-[11px] text-ink-3 tnum">{formatMoney(monthly, { currency, kopecks: "never" })} / {tr("мес.")}</div>
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={monthly}
        onChange={(e) => setMonthly(Number(e.target.value))}
        aria-label={tr("Ежемесячный взнос")}
        className="mt-3 w-full accent-[var(--accent)]"
      />
      <div className="mt-1 flex justify-between text-[11px] text-ink-3 tnum">
        <span>{formatMoney(min, { currency, kopecks: "never" })}</span>
        <span>{formatMoney(max, { currency, kopecks: "never" })}</span>
      </div>
    </div>
  );
}
