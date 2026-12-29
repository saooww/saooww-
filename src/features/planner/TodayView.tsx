import "./agenda.css";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Moon, Sunrise } from "../../ui/glyphs";
import { FoilMark } from "./LifeScreen";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { cn } from "../../lib/cn";
import { usePhone } from "../home/nightfall/City";
import { WEEKDAYS_LONG, formatDate, addDays, capitalize, pluralN, weekdayIndex } from "../../lib/dates";
import { dayPlan, isInbox } from "../../lib/tasks";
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
import { usePrivateText } from "../../ui/privateText";
import { tr } from "../../i18n/i18n";

export function TodayView() {
  const display = usePrivateText();
  const animate = useOpticalMotion();
  const tasks = useData((s) => s.tasks);
  const keep = useLingering();
  const today = useToday();
  const plan = useMemo(() => dayPlan(tasks, today, keep), [tasks, today, keep]);
  const inbox = useMemo(() => tasks.filter(isInbox).length, [tasks]);
  const mobile = usePhone();
  const events = useEvents(today, mobile ? addDays(today, 30) : today);
  const payment = mobile ? events.find(e => e.direction === "out" && !e.done) : undefined;
  const money = events.filter((e) => e.date === today && e !== payment && e.kind !== "task" && !e.done);
  const [now,setNow] = useState(()=>new Date().toTimeString().slice(0,5));
  useEffect(()=>{
    const tick = ()=>setNow(new Date().toTimeString().slice(0,5));
    const timer = window.setInterval(tick, 30_000);
    document.addEventListener("visibilitychange",tick);
    return ()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",tick);};
  },[]);
  const next = [...plan.focus, ...plan.rest].filter(t => !t.done && t.time && t.time >= now)
    .sort((a,b) => a.time!.localeCompare(b.time!))[0];
  const project = useData(s => next?.projectId ? s.projects.find(p => p.id === next.projectId) : undefined);
  const [showDone, setShowDone] = useState(false);
  const empty = !plan.focus.length && !plan.rest.length;

  return (
    <div className="planner36-today flex flex-col gap-6 lg:block lg:columns-2 lg:gap-x-2 [&>*]:lg:mb-6 [&>*]:lg:break-inside-avoid">
      {mobile ? <section className="personal-day mx-4">
        <div className="planner36-summary">
          <div className="planner36-date flex items-center justify-between gap-2">
            <h2 className="text-headline font-semibold">{capitalize(WEEKDAYS_LONG[weekdayIndex(today)])}, {formatDate(today, {long:true, year:"never"})}</h2>
            <span className="shrink-0 text-footnote text-ink-2">{tr("{0} из {1}",plan.completed, plan.total)}</span>
          </div>
          {!!plan.total && <div className="planner36-progress" aria-hidden="true">
            <div style={{width: 100 * plan.completed / plan.total + "%"}}/>
            {plan.total > 1 && plan.total <= 20 && <i style={{backgroundSize:100 / plan.total + "% 100%"}}/>}
          </div>}
          <div className="planner36-tools mt-3 flex flex-wrap items-center gap-2">
            <DayActions total={plan.total} />
            {!!inbox && <button type="button" className="tile min-h-11 rounded-[14px] px-3 text-footnote font-medium text-ink-2" onClick={()=>nav.sheet("planDay", {start:"inbox"})} aria-label={tr("Во входящих {0}", pluralN(inbox, ["дело", "дела", "дел"]))}>{tr("Входящие")} · {inbox}</button>}
          </div>
          {next && <button className="personal-next agenda-next" type="button" onClick={()=>nav.sheet("task",{editId:next.id})}>
            <span className="personal-kicker">{tr("Следующее дело")}</span>
            <span className="flex items-center gap-4">
              <b className="num text-title-1">{next.time}</b>
              <span className="min-w-0 border-l border-line-strong pl-4">
                <span className="line-clamp-2 text-callout font-semibold [overflow-wrap:anywhere]">{display(next.title)}</span>
                {project && <span className="mt-0.5 block truncate text-footnote text-ink-2">{display(project.name)}</span>}
              </span>
            </span>
          </button>}
        </div>
        {payment && <div className="planner36-event mt-2 border-b border-line"><EventRow e={payment} /></div>}
      </section> : <>
      <DayCard total={plan.total} completed={plan.completed} focus={plan.focus.length} inbox={inbox} /></>}

      <section className="planner36-focus">
        <Heading
          title={tr("Главное")}
          aside={plan.focus.length ? tr("{0} из {1}", plan.focus.filter((t) => t.done).length, plan.focus.length) : undefined}
          action={plan.focus.length ? { label: plan.focus.length < 3 ? tr("Добавить") : tr("Изменить"), onClick: () => nav.sheet("planDay", { start: "focus" }) } : undefined}
        />
        <TaskList
          tasks={plan.focus}
          seal
          showDate={false}
          empty={<Invite text={tr("Выберите до трёх дел, чтобы начать с главного")} action={<InviteButton onClick={() => nav.sheet("planDay", { start: "focus" })}>{tr("Выбрать")}</InviteButton>} />}
        />
      </section>

      {(plan.rest.length > 0 || empty) && (
        <section>
          <Heading title={plan.focus.length ? tr("Ещё сегодня") : tr("Сегодня")} aside={plan.rest.length || undefined} />
          <TaskList
            tasks={plan.rest}
            showDate={false}
            empty={<Invite text={tr("На сегодня больше ничего")} action={<InviteButton onClick={() => nav.sheet("quickAdd", { due: today })}>{tr("Записать дело")}</InviteButton>} />}
          />
        </section>
      )}

      <Schedule />
      <TravelLesson />
      <SleepPrompt />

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

      {plan.done.length > 0 && (
        <section>
          <button type="button" onClick={() => setShowDone((v) => !v)} className="planner36-done flex items-center gap-1.5 px-5 pb-2.5 text-subhead font-medium text-ink-2" aria-expanded={showDone}>{tr("Сделано сегодня")}<span className="num text-ink-3">{plan.done.length}</span>
            <ChevronDown size={15} className={cn("transition-transform duration-200", showDone && "rotate-180")} />
          </button>
          <AnimatePresence initial={false}>
            {showDone && (
              <motion.div initial={animate ? { opacity: 0, height: 0 } : false} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={animate ? spring.smooth : { duration: 0 }} className="overflow-hidden">
                <TaskList tasks={plan.done} showDate={false} />
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      )}
      <MonthCalendar />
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
  return <Button size="md" variant="secondary" icon={Sunrise} className="min-h-11 flex-1" onClick={() => nav.sheet("planDay", {})}>{planned ? tr("Изменить план") : tr("Спланировать день")}</Button>;
}

function DayCard({ total, completed, focus, inbox }: { total: number; completed: number; focus: number; inbox: number }) {
  const today = useToday();
  const name = useData((s) => s.settings.name);
  const allDone = total > 0 && completed === total;
  const left = total - completed;
  const first = name.trim().split(/\s+/)[0];
  const title = total === 0 ? tr("Дел на сегодня пока нет") : allDone ? tr("Всё сделано. Можно выдохнуть") : tr("{0} на сегодня", pluralN(left, ["дело", "дела", "дел"]));

  const animate = useOpticalMotion();
  const ratio = total ? completed / total : 0;
  const R = 30;
  const C = 2 * Math.PI * R;
  const chips: Array<{ n: number; label: string; aria?: string; onClick?: () => void }> = [
    { n: focus, label: tr("Главных"), onClick: () => nav.sheet("planDay", { start: "focus" }) },
    { n: inbox, label: tr("Во входящих"), aria: tr("Во входящих {0}", pluralN(inbox, ["дело", "дела", "дел"])), onClick: inbox ? () => nav.sheet("planDay", { start: "inbox" }) : undefined }
  ];

  return (
    <section className="px-4">
      <div className="af-life-folio panel relative overflow-hidden rounded-[22px] p-4">
        <FoilMark />
        <div className="relative flex items-center gap-4">
          <div className="af-life-dial relative h-[72px] w-[72px] shrink-0" role="img" aria-label={tr("{0} из {1}", completed, total)}>
            <svg viewBox="0 0 72 72" className="-rotate-90" aria-hidden="true">
              <circle cx="36" cy="36" r="34.5" fill="none" stroke="currentColor" opacity=".4" strokeDasharray=".6 3.9" />
              <circle cx="36" cy="36" r={R} fill="none" stroke="var(--line)" strokeWidth="3.5" />
              <motion.circle cx="36" cy="36" r={R} fill="none" stroke="var(--plan)" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={C} initial={animate ? { strokeDashoffset: C } : false} animate={{ strokeDashoffset: C * (1 - ratio) }} transition={animate ? spring.smooth : { duration: 0 }} />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center gap-px text-[17px] font-bold tabular-nums">
              {completed}<span className="text-[12px] font-medium text-ink-3">/{total}</span>
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-footnote text-ink-2">{first ? tr("Привет, {0}", first) : capitalize(WEEKDAYS_LONG[weekdayIndex(today)])}</div>
            <h2 className="font-display mt-0.5 text-[20px] leading-[26px] tracking-[-0.01em]">{title}</h2>
          </div>
        </div>
        <div className="relative mt-3.5 flex flex-wrap gap-2">
          {chips.map((t) => (
            <button key={t.label} type="button" disabled={!t.onClick} aria-label={t.aria} onClick={t.onClick} className="tile flex min-h-11 items-center gap-2 rounded-[12px] px-3 text-footnote text-ink-2 enabled:active:opacity-70">
              <span className="num text-[15px] font-semibold text-ink">{t.n}</span>
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-2.5 flex"><DayActions total={total} /></div>
    </section>
  );
}
