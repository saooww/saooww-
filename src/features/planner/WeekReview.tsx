import "./agenda.css";
import { useMemo, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { ArrowDownLeft, ArrowUpRight, BookOpen, CalendarRange, CheckCheck, Coffee, Flame, Sparkles, type LucideIcon } from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { WEEKDAYS_LONG, WEEKDAYS_SHORT, parseDay, dayOf, addDays, formatDate, startOfWeek, plural, pluralN } from "../../lib/dates";
import { haptic } from "../../lib/haptics";
import { weekSummary, type WeekSummary } from "../../lib/week";
import { balanceSeries, rateOf } from "../../lib/finance";
import { spendingWallets } from "../../lib/analytics";
import { entriesBetween, hm, sleepMinutes, sleepStats } from "../../lib/sleep";
import { usePrivateText } from "../../ui/privateText";
import { useAppData, useBalances, useCategoryMap, useLedger, useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import { nav } from "../../store/ui";
import { Money } from "../../ui/Money";
import { ease } from "../../ui/motion";
import { Button, IconChip, Toggle } from "../../ui/primitives";
import { Sheet, useSheet } from "../../ui/Sheet";
import { tr } from "../../i18n/i18n";

/** Computes the week from the store. */
export function useWeekSummary(from: string | null): WeekSummary | null {
  const { entries } = useLedger();
  const tasks = useData((s) => s.tasks);
  const notes = useData((s) => s.notes);
  const categories = useCategoryMap();
  const today = useToday();
  return useMemo(() => (from ? weekSummary(entries, tasks, notes, categories, from, today) : null), [entries, tasks, notes, categories, from, today]);
}

/**
 * «Итоги недели»: money and tasks of one week on a single screen — what
 * came in and went out, where it went, what got done, what's next.
 */
export function WeekReviewSheet({ from }: { from: string }) {
  const w = useWeekSummary(from);
  const data = useAppData();
  const balances = useBalances();
  const { entries, skipped } = useLedger();
  const [picked, pick] = useState<string>();
  const sleep = useData(s => s.sleep);
  const today = useToday();
  const display = usePrivateText();
  const { baseCurrency:base, weekSleep, hideAmounts } = data.settings;
  const changeInCash = useMemo(() => {
    if (!w || w.from > today) return null;
    const wallets = spendingWallets(data);
    if (!wallets.length || wallets.some(a => rateOf(a.currency, data.settings) === null)) return null;
    const path = balanceSeries(data, balances, new Set(wallets.map(a=>a.id)), addDays(w.from,-1), w.to < today ? w.to : today);
    return path[path.length-1].value - path[0].value;
  }, [w,today,data,balances]);
  const update = useData((s) => s.updateSettings);
  const { close } = useSheet();
  if (!w) return null;

  const days = Array.from({length:7},(_,i)=>addDays(w.from,i));
  const day = picked && days.includes(picked) ? picked : undefined;
  const dayEntries = day ? entries.filter(e=>e.day===day) : [];
  const completed = day ? data.tasks.filter(t=>t.done && t.doneAt && dayOf(t.doneAt)===day) : [];
  const done = () => {
    haptic("success");
    update({ weekSeen: w.from });
    close();
  };
  const change = skipped || hideAmounts || w.to > today ? null : w.expenseChange;
  const decisionDay = addDays(startOfWeek(today),7);
  const nights = weekSleep ? entriesBetween(sleep,w.from,w.to < today ? w.to : today).filter(n => sleepMinutes(n.bed,n.wake) > 0) : [];
  const {h,m} = hm(sleepStats(nights).avgMin);

  return (
    <Sheet title={tr("Итоги недели")} ariaLabel={tr("Итоги недели")} tall onClose={() => update({ weekSeen: w.from })}>
      <section className="agenda-cover agenda-week mx-4 mb-3">
        <div className="text-footnote font-medium">{w.label}</div>
        <h2 className="mt-1 max-w-[85%] text-title-2 font-semibold leading-tight text-balance">{headline(w,change)}</h2>
        <div className="agenda-strip mt-5">
          {days.map((d,i)=><button type="button" key={d} aria-pressed={day===d} disabled={d>today}
            aria-label={formatDate(d,{long:true})} onClick={()=>pick(day===d ? undefined : d)}>
            <span>{WEEKDAYS_SHORT[i]}</span><b>{parseDay(d).getDate()}</b>
          </button>)}
        </div>
        <div className="agenda-summary">
          <span>{day ? formatDate(day) : tr("Неделя")}<b>{pluralN(day ? completed.length : w.tasksDone,["дело","дела","дел"])} · {tr("Сделано")}</b></span>
          {skipped > 0 ? <span>{tr("Неполные данные")}</span> : <>
            <span>{tr("Потрачено")}<Money value={day ? dayEntries.reduce((n,e)=>n+(e.tx.kind==="expense" ? e.base : 0),0) : w.expense} currency={base} className="font-semibold" /></span>
            <span>{tr("Получено")}<Money value={day ? dayEntries.reduce((n,e)=>n+(e.tx.kind==="income" ? e.base : 0),0) : w.income} currency={base} className="font-semibold" /></span>
          </>}
        </div>
        {day && <div className="mt-2 border-t border-white/20 pt-2 text-subhead">
          {completed.map(t=><div key={t.id} className="truncate">✓ {display(t.title)}</div>)}
          <button type="button" className="min-h-11 font-semibold" onClick={()=>pick(undefined)}>{tr("Вся неделя")}</button>
        </div>}
      </section>

      <section className="panel mx-4 mb-4 rounded-lg p-4">
        <h3 className="text-subhead text-ink-2">{tr("Изменение на расходных счетах")}</h3>
        <div className="my-1 text-title-2 font-semibold">{changeInCash === null ? tr("Нет данных") : <Money value={changeInCash} currency={base} sign="always" />}</div>
        <p className="text-footnote text-ink-2">{tr("Все операции по текущим курсам, включая переводы.")}</p>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-subhead">
          <span>{tr("Главное дня")}</span>
          <strong>{tr("{0} из {1}", w.focusDone,w.focusTotal)}</strong>
        </div>
        <div className="flex min-h-14 items-center justify-between gap-3 text-subhead">
          {tr("Сон в итогах недели")}
          <Toggle label={tr("Сон в итогах недели")} checked={!!weekSleep} onChange={v=>update({weekSleep:v})} />
        </div>
        {weekSleep && <div className="mb-3 text-footnote text-ink-2">{nights.length ? tr("В среднем {0} ч {1} мин", h,m) + " · " + pluralN(nights.length,["ночь","ночи","ночей"]) : tr("Нет записей")}</div>}
        <Button block variant="secondary" onClick={() => nav.sheet("quickAdd",{due:decisionDay})}>{tr("Дело на понедельник · {0}", formatDate(decisionDay))}</Button>
      </section>

      <details>
      <summary className="mx-5 min-h-11 cursor-pointer py-3 text-subhead font-semibold">{tr("Подробности недели")}</summary>
      {!!skipped && <p className="mx-5 mb-2 text-subhead text-warning">{tr("Неполные данные")}</p>}
      {/* money */}
      {!skipped && <Block title={tr("Деньги")} delay={0}>
        <div className="grid gap-2 sm:grid-cols-2">
          <Stat icon={ArrowUpRight} label={tr("Потрачено")}>
            <Money value={w.expense} currency={base} className="text-title-3 font-semibold" />
            {change !== null && (
              <div className={cn("text-caption font-medium", change > 0.05 ? "text-warning" : change < -0.05 ? "text-positive" : "text-ink-2")}>
                {change > 0 ? "↑" : change < 0 ? "↓" : ""} {Math.abs(Math.round(change * 100))}{tr("% к прошлой неделе")}</div>
            )}
          </Stat>
          <Stat icon={ArrowDownLeft} label={tr("Получено")}>
            <Money value={w.income} currency={base} tone={w.income > 0 ? "positive" : "default"} className="text-title-3 font-semibold" />
            <div className="text-caption text-ink-2">{tr("итог")}{" "}<Money value={w.net} currency={base} sign="always" />
            </div>
          </Stat>
        </div>
        {!hideAmounts && w.top.length > 0 && (
          <div className="mt-4 flex flex-col gap-3">
            {w.top.map((c, i) => (
              <div key={c.id || i} className="flex items-center gap-3">
                <IconChip name={c.icon} color={c.color} size={32} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-subhead text-ink">{display(c.name)}</span>
                    <Money value={c.amount} currency={base} className="shrink-0 text-subhead font-medium" />
                  </div>
                  <div className="mt-1.5 h-[5px] overflow-hidden rounded-full bg-[var(--chart-grid)]">
                    <motion.div className="h-full rounded-full bg-ink" initial={{ width: 0 }} animate={{ width: `${Math.max(4, c.share * 100)}%` }} transition={{ duration: 0.8, ease: ease.out, delay: 0.2 + i * 0.08 }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="mt-4 flex flex-col gap-2 text-footnote text-ink-2">
          {!hideAmounts && w.biggest && (
            <Line icon={Flame}>{tr("Самая крупная трата —")}{" "}{display(w.biggest.title)}, <Money value={w.biggest.amount} currency={base} className="text-ink" /> ({formatDate(w.biggest.day)})
            </Line>
          )}
          <Line icon={Coffee}>
            {w.noSpendDays > 0 ? tr("{0} без трат из {1}", pluralN(w.noSpendDays, ["день", "дня", "дней"]), w.daysCounted) : tr("Без трат не обошлось ни дня")}
          </Line>
        </div>
      </Block>}

      {/* tasks */}
      <Block title={tr("Дела")} delay={0.08}>
        <div className="grid grid-cols-2 gap-2">
          <Stat icon={CheckCheck} label={tr("Сделано")}>
            <div className="text-title-3 font-semibold tnum text-ink">{w.tasksDone}</div>
            <div className="text-caption text-ink-2">{plural(w.tasksDone, ["дело", "дела", "дел"])}</div>
          </Stat>
          <Stat icon={Sparkles} label={tr("Главное дня")}>
            <div className="text-title-3 font-semibold tnum text-ink">
              {w.focusDone}{" "}
              <span className="text-subhead font-normal text-ink-3">{tr("из")}{" "}{w.focusTotal}</span>
            </div>
            <div className="text-caption text-ink-2">{w.focusTotal ? tr("{0}% выполнено", Math.round((w.focusDone / w.focusTotal) * 100)) : tr("не выбирали")}</div>
          </Stat>
        </div>
        <div className="mt-4 flex flex-col gap-2 text-footnote text-ink-2">
          {w.bestDay && (
            <Line icon={Flame}>{tr("Самый продуктивный день —")}{" "}{WEEKDAYS_LONG[w.bestDay.weekday]}: {pluralN(w.bestDay.done, ["дело", "дела", "дел"])}
            </Line>
          )}
          <Line icon={BookOpen}>{w.journalDays ? tr("В дневнике {0}", pluralN(w.journalDays, ["запись", "записи", "записей"])) : tr("В дневнике пока пусто — пара строк вечером помогает")}</Line>
          <Line icon={CalendarRange}>{w.nextWeekTasks ? tr("На следующую неделю уже {0}", pluralN(w.nextWeekTasks, ["дело", "дела", "дел"])) : tr("Следующая неделя пока пустая")}</Line>
        </div>
      </Block>

      </details>
      <div className="px-4 pt-2">
        <Button block onClick={done}>{tr("Готово")}</Button>
      </div>
    </Sheet>
  );
}

function headline(w: WeekSummary, change: number | null): string {
  if (w.empty) return tr("Тихая неделя");
  if (w.focusTotal && w.focusDone === w.focusTotal) return tr("Всё главное сделано");
  if (change !== null && change < -0.1) return tr("Потратили меньше, чем неделей раньше");
  if (w.tasksDone >= 10) return tr("Насыщенная неделя");
  return tr("Вот как прошла неделя");
}

function Block({ title, delay, children }: { title: string; delay: number; children: ReactNode }) {
  return (
    <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: ease.out, delay }} className="mb-4 px-4">
      <div className="section-label px-1 pb-2.5">{title}</div>
      <div className="panel rounded-lg p-4">{children}</div>
    </motion.section>
  );
}

function Stat({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <div className="tile rounded-[16px] px-3 py-3">
      <div className="flex items-center gap-1.5 text-caption font-medium text-ink-2">
        <Icon size={13} strokeWidth={2.2} />
        {label}
      </div>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

function Line({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <Icon size={15} strokeWidth={2} className="mt-[1px] shrink-0 text-ink-3" />
      <span>{children}</span>
    </div>
  );
}
