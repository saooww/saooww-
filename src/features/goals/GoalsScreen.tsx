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
import { goalPercent, travelGoal } from "./presentation";
import { formatMoney } from "../../lib/money";
import { useAppData, useBalances, useEnvelopes, useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import { nav } from "../../store/ui";
import { Screen } from "../../nav/Screen";
import { Money } from "../../ui/Money";
import { Button, EmptyState, IconButton } from "../../ui/primitives";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { tr } from "../../i18n/i18n";

export function GoalsScreen() {
  const animated = useOpticalMotion();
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
    <Screen title={tr("Цели")} className="optics-view fin-view fin-tone-gold" actions={<IconButton icon={Plus} label={tr("Новая цель")} onClick={() => nav.sheet("goal")} />}>
      {items.length === 0 ? (
        <EmptyState
          icon={Target}
          title={tr("Поставьте первую цель")}
          text={tr("Квартира, автомобиль, отпуск или финансовая подушка — посчитаем, сколько откладывать в месяц.")}
          action={<Button size="md" icon={Plus} onClick={() => nav.sheet("goal")}>{tr("Новая цель")}</Button>}
        />
      ) : (
        <div className="relative">
          <motion.div
            className="relative touch-pan-y"
            drag={items.length > 1 ? "x" : false}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={animated ? 0.28 : 0}
            onDragEnd={(_, info) => {
              if (info.offset.x < -50 || info.velocity.x < -400) go(at + 1);
              else if (info.offset.x > 50 || info.velocity.x > 400) go(at - 1);
            }}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div key={cur.g.id} initial={animated ? { opacity: 0, scale: 0.96 } : false} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: animated ? 0.3 : 0 }}>
                <GoalPage g={cur.g} info={cur.info} status={cur.status} />
              </motion.div>
            </AnimatePresence>
          </motion.div>

          {items.length > 1 && (
            <div className="scroll-x relative mt-2 flex gap-1 px-4 [justify-content:safe_center]" role="tablist" aria-label={tr("Цели")}>
              {items.map((x, k) => (
                <button key={x.g.id} type="button" role="tab" aria-selected={k === at} aria-label={x.g.name} onClick={() => go(k)} className="grid min-h-11 w-11 shrink-0 place-items-center">
                  <motion.span className={cn("block h-[6px] rounded-full", k === at ? "bg-ink" : "bg-line-strong")} animate={{ width: k === at ? 20 : 6 }} transition={{ duration: animated ? 0.2 : 0 }} />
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
                  <Money value={saved} currency={base} privacy /> {tr("из")} <Money value={target} currency={base} privacy />
                </span>
              </div>
              <div className="fin-group mx-4 overflow-hidden text-ink [&>*+*]:hairline-t">
                {items.map(({ g, info }, k) => (
                  <button key={g.id} type="button" onClick={() => go(k)} className={cn("flex w-full items-center gap-3 px-4 py-3 text-left", k === at && "bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]")}>
                    <MiniRing value={info.progress} color={info.done ? "var(--positive)" : g.color ?? "var(--accent-ink)"} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-callout font-medium">{g.name}</span>
                      <span className="block truncate text-caption text-ink-2">{info.done ? tr("Цель достигнута") : data.settings.hideAmounts ? "" : info.monthly ? tr("{0} в месяц", formatMoney(info.monthly, { currency: g.currency })) : tr("Без срока")}</span>
                    </span>
                    <span className="num text-callout font-semibold">{goalPercent(info.progress)}</span>
                  </button>
                ))}
              </div>
              <div className={cn("mt-2 px-5 text-footnote", late ? "text-warning" : "text-ink-2")}>
                {late ? `${pluralN(late, ["цель", "цели", "целей"])} ${late === 1 ? tr("отстаёт") : tr("отстают")}` : tr("Всё идёт по плану")}
                {monthly && !data.settings.hideAmounts ? ` · ${tr("откладывать {0} в месяц", formatMoney(monthly, { currency: base }))}` : ""}
              </div>
            </section>
          )}
        </div>
      )}
    </Screen>
  );
}

/** One goal: its name, the share saved, and what is left. */
function GoalPage({ g, info, status }: { g: Goal; info: GoalInfo; status: GoalStatus }) {
  const st = goalStatusText(status, g.currency);
  const animated = useOpticalMotion();
  const hidden = useData(s => s.settings.hideAmounts);
  const p = info.progress;
  const color = info.done ? "var(--positive)" : travelGoal(g) ? "#ffbf5b" : g.color ?? "var(--saving)";
  return (
    <div className="nf-goal on-dark mx-4 p-5" data-travel={travelGoal(g) || undefined}>
      <button type="button" onClick={() => nav.push("goal", { id: g.id })} aria-label={tr("Открыть цель «{0}»", g.name)} className="relative block w-full text-left active:opacity-90">
        <span className="flex items-center gap-1.5 pr-[18%] text-title-3 font-semibold [overflow-wrap:anywhere]">
          {g.name}
          {g.primary && <Star size={15} className="shrink-0 fill-current" />}
        </span>
        <span className="mt-1 block text-footnote text-ink-2">
          {g.deadline ? tr("до {0}", formatDate(g.deadline, { year: "auto" })) : tr("Без срока")} · {info.done ? tr("достигнута") : st.tone === "warning" ? tr("отстаёт") : st.tone === "positive" ? tr("по плану") : tr("в пути")}
        </span>
        <Money value={info.saved} currency={g.currency} privacy variant="hero" className="mt-6 block !whitespace-normal text-[clamp(24px,8vw,36px)] leading-tight [overflow-wrap:anywhere]" />
        <span className="mt-1 flex flex-wrap items-baseline justify-between gap-2 text-subhead">
          <span className="text-ink-2">{tr("из")} <Money value={g.target} currency={g.currency} privacy /></span>
          <strong className="num">{goalPercent(p)}</strong>
        </span>
        <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-white/15">
          <motion.span className="block h-full origin-left rounded-full" style={{ background: color }} initial={animated ? { scaleX: 0 } : false} animate={{ scaleX: Math.min(1, Math.max(0, p)) }} transition={{ duration: animated ? 0.62 : 0 }} />
        </span>
      </button>
      {!hidden && <div className="nf-pace mt-5 border-t border-white/10 pt-4 text-ink">
        <h2 className="mb-2 text-headline font-semibold">{tr("Темп накоплений")}</h2>
        <GoalPaceChart goal={g} info={info} />
      </div>}
    </div>
  );
}

/** What is left and the monthly amount, «Пополнить», and the next task of the goal's list. */
function GoalActions({ g, info }: { g: Goal; info: GoalInfo }) {
  const animated = useOpticalMotion();
  const tasks = useData((s) => s.tasks);
  const open = g.projectId ? tasks.filter((t) => t.projectId === g.projectId && !t.done) : [];
  return (
    <div className="relative mx-4 mt-4">
      <div className="grid grid-cols-2 gap-2.5">
        <div className="fin-rim fin-quiet min-w-0 rounded-[16px] px-4 py-3">
          <div className="text-caption text-ink-2">{tr("Осталось")}</div>
          <Money value={info.remaining} currency={g.currency} privacy variant="hero" className="mt-0.5 block text-[20px] !whitespace-normal [overflow-wrap:anywhere] leading-tight" />
        </div>
        <div className="fin-rim fin-quiet min-w-0 rounded-[16px] px-4 py-3">
          <div className="text-caption text-ink-2">{tr("В месяц")}</div>
          <div className="num-display mt-0.5 text-[20px] !whitespace-normal [overflow-wrap:anywhere] leading-tight">{info.monthly && !info.done ? <Money value={info.monthly} currency={g.currency} privacy /> : "—"}</div>
        </div>
      </div>
      {!info.done && (
        <motion.button
          type="button"
          whileTap={animated ? { scale: 0.98 } : undefined}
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
