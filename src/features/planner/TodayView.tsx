import { DateMark, Facet } from "../../ui/Facet";
import "./agenda.css";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ChevronRight, Moon } from "../../ui/glyphs";
import { useRoute } from "../../nav/Screen";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { cn } from "../../lib/cn";
import { WEEKDAYS_LONG, formatDate, addDays, capitalize, pluralN, weekdayIndex } from "../../lib/dates";
import { compareTasks, dayPlan, doneByDay, isInbox } from "../../lib/tasks";
import { useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import { nav } from "../../store/ui";
import { spring } from "../../ui/motion";
import { Button, Group } from "../../ui/primitives";
import { EventRow, useEvents } from "../plans/Plans";
import { moveTasks, useLingering } from "./actions";
import { Heading, Invite, InviteButton } from "./bits";
import { Schedule } from "./Schedule";
import { MonthCalendar } from "./MonthCalendar";
import { TaskList } from "./TaskRow";
import { TravelLesson } from "../english/TravelLesson";
import { tr } from "../../i18n/i18n";
import { WeekMosaic } from "./WeekMosaic";

export function TodayView() {
  const { active } = useRoute();
  const animate = useOpticalMotion();
  const tasks = useData((s) => s.tasks);
  const keep = useLingering();
  const today = useToday();
  const plan = useMemo(() => dayPlan(tasks, today, keep), [tasks, today, keep]);
  // Some languages put the total first. Emphasise only the completed count.
  const [beforeDone, afterDone] = tr("{0} из {1}", "{done}", plan.total).split("{done}");
  const history = useMemo(() => doneByDay(tasks, today, 7), [tasks, today]);
  const weekDone = history.reduce((sum, d) => sum + d.count, 0);
  const inbox = useMemo(() => tasks.filter(isInbox).length, [tasks]);
  const events = useEvents(today, addDays(today, 7));
  const money = events.filter(e => e.date === today && e.kind !== "task" && !e.done);
  const ahead = events.find(e => e.date > today && e.kind !== "task" && !e.done);
  const ordered = useMemo(() => [...plan.focus.filter(t => !t.done || keep.has(t.id)), ...plan.rest].sort(compareTasks), [plan, keep]);
  const [now,setNow] = useState(()=>new Date().toTimeString().slice(0,5));
  useEffect(() => {
    if (!active || !ordered.some(t => !!t.time)) return;
    const tick = () => setNow(new Date().toTimeString().slice(0,5));
    let timer: number | undefined;
    function resume() {
      window.clearInterval(timer);
      if (document.hidden) return;
      tick();
      timer = window.setInterval(tick, 30_000);
    }
    resume();
    document.addEventListener("visibilitychange", resume);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", resume); };
  }, [active, ordered]);
  const next = ordered.find(t => !t.done && t.time && t.time >= now);
  const [showDone, setShowDone] = useState(() => plan.focus.some(t => t.done));
  const done = plan.done.filter(t => !keep.has(t.id));

  return (
    <div className="planner36-today flex flex-col gap-6 lg:block lg:columns-2 lg:gap-x-2 [&>*]:lg:mb-6 [&>*]:lg:break-inside-avoid">
      <section className="personal-day mx-4">
        <div className="planner36-summary">
          <div className="planner36-date flex items-center gap-3">
            <DateMark date={today} size={40} />
            <h2 className="text-headline font-semibold">{capitalize(WEEKDAYS_LONG[weekdayIndex(today)])}, {formatDate(today, {long:true, year:"never"})}</h2>
          </div>
          {!!plan.total && <div className="day-rhythm">
            <div className="day-count" aria-live="polite">
              <span className="text-footnote text-ink-2">{tr("Сделано сегодня")}</span>
              <div>
                {beforeDone && <span>{beforeDone}</span>}
                <strong className="num-display">{plan.completed}</strong>
                {afterDone && <span>{afterDone}</span>}
              </div>
            </div>
            {!!weekDone && <button className="day-history" type="button" onClick={() => nav.push("taskList", {kind:"done"})}
              aria-label={tr("За неделю сделано") + " " + pluralN(weekDone, ["дело", "дела", "дел"])}>
              <span>{tr("{0} за 7 дней", pluralN(weekDone, ["дело", "дела", "дел"]))}<ChevronRight size={14}/></span>
              <WeekMosaic days={history} compact />
            </button>}
          </div>}
          <div className="planner36-tools mt-3 flex flex-wrap items-center gap-2">
            <DayActions total={plan.total} />
            {!!inbox && <button type="button" className="tile min-h-11 rounded-[14px] px-3 text-footnote font-medium text-ink-2" onClick={()=>nav.sheet("planDay", {start:"inbox"})} aria-label={tr("Во входящих {0}", pluralN(inbox, ["дело", "дела", "дел"]))}>{tr("Входящие")} · {inbox}</button>}
          </div>
        </div>
      </section>

      <section className="planner36-focus">
        <Heading
          title={tr("План на день")}
          aside={plan.total - plan.completed || undefined}
          action={ordered.length ? { label: tr("Главное дня"), onClick: () => nav.sheet("planDay", { start: "focus" }) } : undefined}
        />
        <TaskList tasks={ordered} highlightDay={today} nextId={next?.id} showDate={false}
          empty={<Invite text={plan.total ? tr("Всё сделано") : tr("Дел на сегодня пока нет")} action={<InviteButton onClick={() => nav.sheet("quickAdd", { due: today })}>{tr("Записать дело")}</InviteButton>} />}
        />
      </section>

      {plan.overdue.length > 0 && (
        <section className="planner36-late">
          <Heading title={tr("С прошлых дней")} aside={plan.overdue.length} action={{ label: tr("Всё на сегодня"), onClick: () => moveTasks(plan.overdue.filter((t) => !t.done).map((t) => t.id), today, tr("Перенесено на сегодня")) }} />
          <TaskList tasks={plan.overdue} />
        </section>
      )}

      {money.length > 0 && (
        <section>
          <Heading title={tr("Деньги сегодня")} aside={money.length} />
          <Group>
            {money.map((e) => (
              <EventRow key={e.key} e={e} hideDate />
            ))}
          </Group>
        </section>
      )}

      <section className="planner37-next">
        <button type="button" className="agenda-all" onClick={()=>nav.push("taskList",{kind:"upcoming"})}>
          <span className="flex items-center gap-3"><Facet name="calendar" size={27}/>{tr("Ближайшие 7 дней")}</span><ChevronRight size={16}/>
        </button>
        {ahead && <EventRow e={ahead}/>}
      </section>

      <Schedule />
      {done.length > 0 && (
        <section>
          <button type="button" onClick={() => setShowDone((v) => !v)} className="planner36-done flex items-center gap-1.5 px-5 pb-2.5 text-subhead font-medium text-ink-2" aria-expanded={showDone}>{tr("Сделано сегодня")}<span className="num text-ink-3">{done.length}</span>
            <ChevronDown size={15} className={cn("transition-transform duration-200", showDone && "rotate-180")} />
          </button>
          <AnimatePresence initial={false}>
            {showDone && (
              <motion.div initial={animate ? { opacity: 0, height: 0 } : false} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={animate ? spring.smooth : { duration: 0 }} className="overflow-hidden">
                <TaskList tasks={done} showDate={false} />
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      )}
      <MonthCalendar />
      <TravelLesson />
      <SleepPrompt />
    </div>
  );
}

/** One quiet line in the morning: the night is not recorded yet. */
function SleepPrompt() {
  const today = useToday();
  const has = useData((s) => s.sleep.some((e) => e.day === today));
  const any = useData((s) => s.sleep.length > 0);
  const off = useData(s => s.settings.sleepPromptOff);
  if (off || has || new Date().getHours() >= 15) return null;
  return (
    <section className="panel mx-4 overflow-hidden rounded-[18px]">
    <button type="button" onClick={() => nav.sheet("sleep", { day: today })} className="flex w-full items-center gap-3 rounded-[18px] px-3.5 py-2.5 text-left active:opacity-80">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[12px] text-[var(--sleep)]" style={{ background: "color-mix(in srgb, var(--sleep) 15%, transparent)", boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--sleep) 32%, transparent)" }}>
        <Moon size={17} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-callout font-semibold">{tr("Как вы спали?")}</span>
        <span className="block truncate text-footnote text-ink-2">{any ? tr("Запишите ночь за минуту") : tr("Следите за сном и самочувствием")}</span>
      </span>
    </button>
    <button type="button" className="min-h-11 w-full border-t border-line text-footnote font-medium text-ink-2 active:bg-surface-3" onClick={() => useData.getState().updateSettings({sleepPromptOff:true})}>{tr("Больше не спрашивать")}</button>
    </section>
  );
}

function DayActions({total}: {total:number}) {
  const today = useToday();
  const reviewed = useData(s => s.settings.dayReviewedOn === today);
  const planned = useData(s => s.settings.dayPlannedOn === today);
  if (!reviewed && total > 0 && new Date().getHours() >= 17) {
    return <Button size="md" variant="secondary" icon={Moon} className="min-h-11 flex-1" onClick={() => nav.sheet("reviewDay", {})}>{tr("Подвести итоги")}</Button>;
  }
  return <Button size="md" variant="secondary" className="min-h-11 flex-1" onClick={() => nav.sheet("planDay", {})}><Facet name="tasks" size={22} />{planned ? tr("Изменить план") : tr("Спланировать день")}</Button>;
}
