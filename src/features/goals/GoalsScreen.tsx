import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus, Star, Pencil, Target } from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { goalPace, goalStatus, goalPlan } from "../../lib/goals";
import { pluralN } from "../../lib/dates";
import { goalInfo, goalSaved, type GoalInfo } from "../../lib/finance";
import { haptic } from "../../lib/haptics";
import type { Goal } from "../../store/types";
import { TaskCheck } from "../planner/TaskRow";
import { GoalPaceChart } from "./GoalPace";
import { goalPercent, coverImage, goalCover } from "./presentation";
import { GoalVisual } from "./GoalVisual";
import { usePrivateText } from "../../ui/privateText";
import { compareTasks } from "../../lib/tasks";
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
  const display = usePrivateText();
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
  const summedWallets = new Set<string>();
  const saved = inBase.reduce((s, x) => {
    if (x.g.walletId && summedWallets.has(x.g.walletId)) return s;
    if (x.g.walletId) summedWallets.add(x.g.walletId);
    return s + x.info.saved;
  }, 0);
  const target = inBase.reduce((s, x) => s + x.g.target, 0);
  const monthly = inBase.reduce((s, x) => s + (!x.info.done && x.info.monthly ? x.info.monthly : 0), 0);
  const late = items.filter((x) => x.status.kind === "late").length;

  const [selection, select] = useState<string>();
  const at = Math.max(0, items.findIndex(x => x.g.id === selection));
  const cur = items[at];
  const go = (n: number) => {
    const next = Math.max(0, Math.min(items.length - 1, n));
    if (next !== at) haptic();
    select(items[next].g.id);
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
                <div className="mx-4">
                  <GoalVisual goal={cur.g} info={cur.info} status={cur.status} onOpen={() => nav.push("goal", { id: cur.g.id })} />
                </div>
              </motion.div>
            </AnimatePresence>
          </motion.div>

          {items.length > 1 && (
            <div className="scroll-x relative mt-2 flex gap-1 px-4 [justify-content:safe_center]" role="tablist" aria-label={tr("Цели")}>
              {items.map((x, k) => (
                <button key={x.g.id} type="button" role="tab" aria-selected={k === at} aria-label={display(x.g.name)} onClick={() => go(k)} className="grid min-h-11 w-11 shrink-0 place-items-center">
                  <motion.span className={cn("block h-[6px] rounded-full", k === at ? "bg-ink" : "bg-line-strong")} animate={{ width: k === at ? 20 : 6 }} transition={{ duration: animated ? 0.2 : 0 }} />
                </button>
              ))}
            </div>
          )}

          <GoalActions key={cur.g.id} g={cur.g} info={cur.info} />

          {/* every goal in one short list, with the total */}
          {items.length > 1 && (
            <section className="relative mt-8">
              <div className="flex flex-wrap items-baseline justify-between gap-1 px-5 pb-2.5">
                <h2 className="text-title-3 font-semibold text-ink">{tr("Все цели")}</h2>
                {inBase.length > 0 && <span className="text-footnote text-ink-2">
                  <Money value={saved} currency={base} privacy /> {tr("из")} <Money value={target} currency={base} privacy />
                </span>}
              </div>
              <div className="fin-group mx-4 overflow-hidden text-ink [&>*+*]:hairline-t">
                {items.map(({ g, info }, k) => (
                  <button key={g.id} type="button" onClick={() => nav.push("goal", {id:g.id})} className={cn("flex w-full items-center gap-3 px-4 py-3 text-left", k === at && "bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]")}>
                    <span className="h-11 w-14 shrink-0 rounded-xl bg-[#10141b] bg-cover bg-[position:80%_center]" style={{backgroundImage:coverImage(goalCover(g), g.color ?? "#6458ab")}}/>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-callout font-medium">{g.primary && <Star size={13} className="mr-1 inline fill-current text-accent-ink"/>}{display(g.name)}</span>
                      <span className="block truncate text-caption text-ink-2">{info.done ? tr("Цель достигнута") : data.settings.hideAmounts ? "" : info.monthly ? tr("{0} в месяц", formatMoney(info.monthly, { currency: g.currency })) : g.deadline ? tr("Срок прошёл") : tr("Без срока")}</span>
                    </span>
                    {!data.settings.hideAmounts && <span className="num text-callout font-semibold">{goalPercent(info.progress)}</span>}
                  </button>
                ))}
              </div>
              <div className={cn("mt-2 px-5 text-footnote", late ? "text-warning" : "text-ink-2")}>
                {inBase.length !== items.length && <div>{tr("В итогах только цели в {0}", base)}</div>}
                {late ? tr("Отстают от плана · {0}", late) : pluralN(items.filter(x => x.info.done).length, ["цель достигнута", "цели достигнуты", "целей достигнуто"])}
                {monthly && !data.settings.hideAmounts ? ` · ${tr("откладывать {0} в месяц", formatMoney(monthly, { currency: base }))}` : ""}
              </div>
            </section>
          )}
        </div>
      )}
    </Screen>
  );
}

/** What is left and the monthly amount, «Пополнить», and the next task of the goal's list. */
function GoalActions({ g, info }: { g: Goal; info: GoalInfo }) {
  const animated = useOpticalMotion();
  const display = usePrivateText();
  const hidden = useData(s => s.settings.hideAmounts);
  const today = useToday();
  const { weekly, monthly } = goalPlan(info.remaining, today, g.deadline);
  const tasks = useData((s) => s.tasks);
  const open = g.projectId ? tasks.filter((t) => t.projectId === g.projectId && !t.done).sort(compareTasks) : [];
  return (
    <div className="relative mx-4 mt-4">
      <div className="panel rounded-[22px] p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-headline font-semibold">{info.done ? tr("Цель достигнута") : tr("План накоплений")}</h2>
          <button type="button" className="flex min-h-11 items-center gap-1 text-footnote text-accent-ink" onClick={()=>nav.sheet("goal",{editId:g.id})}>
            <Pencil size={14}/>{tr("Изменить")}
          </button>
        </div>
        {!info.done && <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-1 text-subhead text-ink-2">
            {tr("Осталось")} <Money value={info.remaining} currency={g.currency} className="font-semibold text-ink !whitespace-normal [overflow-wrap:anywhere]"/>
          </div>
          {monthly && weekly && !hidden ? (
            <div className="mb-3 grid grid-cols-2 gap-2">
              {[{title:tr("В неделю"), value:weekly},{title:tr("В месяц"),value:monthly}].map(({title,value})=>
                <button key={title} type="button" className="tile min-w-0 rounded-[15px] p-3 text-left" onClick={()=>nav.sheet("goalMoney",{goalId:g.id,direction:"deposit",amount:value})}>
                  <span className="flex items-center justify-between gap-1 text-caption text-ink-2">{title}<Plus size={14} /></span>
                  <Money value={value} currency={g.currency} variant="hero" className="mt-1 block !whitespace-normal text-[19px] leading-tight [overflow-wrap:anywhere]"/>
                </button>)}
            </div>
          ) : !monthly && <button type="button" className="mb-3 min-h-11 w-full rounded-[14px] tile px-3 text-subhead" onClick={()=>nav.sheet("goal",{editId:g.id})}>
            {g.deadline ? tr("Перенести срок") : tr("Указать срок для расчёта")}
          </button>}
        </>}
        <motion.button type="button" whileTap={animated ? { scale: 0.98 } : undefined}
          onClick={() => {
            haptic();
            nav.sheet("goalMoney", {goalId:g.id, direction:info.done ? "withdraw" : "deposit"});
          }}
          className="flex min-h-[50px] w-full items-center justify-center gap-1.5 rounded-[16px] fill-accent text-headline font-semibold text-[var(--accent-on)]">
          {!info.done && <Plus size={18} strokeWidth={2.6}/>}
          {info.done ? tr("Снять") : tr("Пополнить")}
        </motion.button>
      </div>
      {open.length > 0 && (
        <div className="panel mt-2.5 flex items-center gap-3 rounded-[16px] px-4 py-3">
          <TaskCheck task={open[0]} size={22} />
          <button type="button" onClick={() => nav.sheet("task", { editId: open[0].id })} className="min-w-0 flex-1 truncate text-left text-callout">
            {display(open[0].title)}
          </button>
          {open.length > 1 && (
            <button type="button" onClick={() => nav.push("project", { id: g.projectId! }, "planner")} className="shrink-0 text-footnote text-ink-2">
              {tr("ещё {0}", open.length - 1)} ›
            </button>
          )}
        </div>
      )}
      {!hidden && !info.done && <div className="panel mt-3 rounded-[22px] p-4">
        <h2 className="mb-2 text-headline font-semibold">{tr("Темп накоплений")}</h2>
        <GoalPaceChart goal={g} info={info} />
      </div>}
    </div>
  );
}
