import { DateMark, Facet } from "../../ui/Facet";
import "./agenda.css";
import { useMemo } from "react";
import { ChevronRight, Flag, Plus } from "../../ui/glyphs";
import { addDays, capitalize, formatRelative, pluralN } from "../../lib/dates";
import { useEvents, type CalEvent } from "../plans/Plans";
import { Money } from "../../ui/Money";
import { usePrivateText } from "../../ui/privateText";
import { compareByDue, compareTasks, dayPlan } from "../../lib/tasks";
import { useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import { nav } from "../../store/ui";
import { useLingering } from "./actions";
import { TaskCheck } from "./TaskRow";
import { tr } from "../../i18n/i18n";

/** Match the planner order. Keep the original day, direction and currency on each money event. */
export function HomeToday() {
  const display = usePrivateText();
  const tasks = useData(s => s.tasks);
  const planned = useData(s => s.settings.dayPlannedOn);
  const keep = useLingering();
  const today = useToday();
  const plan = useMemo(() => dayPlan(tasks, today, keep), [tasks, today, keep]);
  const next = useMemo(() => [...plan.focus.filter(t => !t.done || keep.has(t.id)), ...plan.rest]
    .sort(compareTasks).slice(0, 3), [plan, keep]);
  const more = plan.total - plan.completed - next.filter(t => !t.done).length;
  const until = addDays(today, 7);
  const events = useEvents(today, until);
  const soon = useMemo(() => {
    const money = events.filter(e => !e.done && e.kind !== "task");
    const later = tasks.filter(t => !t.done && t.focus !== today && t.due && t.due > today && t.due <= until)
      .sort(compareByDue).slice(0, 3)
      .map((t): CalEvent & { priority: number } => ({
        key: "t-" + t.id, kind: "task", date: t.due!, priority: t.priority,
        title: t.time ? t.title + " · " + t.time : t.title,
        onOpen: () => nav.sheet("task", { editId: t.id })
      }));
    return [...money, ...later].sort((a,b) => a.date.localeCompare(b.date)).slice(0, 3);
  }, [events, tasks, today, until]);

  return (
    <section className="agenda-home37 mt-5">
      <div className="flex items-center justify-between gap-2 px-5 pb-2">
        <h2 className="text-title-3 font-semibold">{tr("Сегодня и скоро")}</h2>
        <button type="button" onClick={() => nav.push("plans", {calendarFirst:true})} className="flex min-h-11 items-center gap-1.5 text-subhead text-ink-2 active:opacity-60">
          <Facet name="calendar" size={22}/>{tr("Календарь")}
        </button>
      </div>
      <div className="panel mx-4 overflow-hidden rounded-[22px]">
        <header className="flex items-center gap-3">
          <DateMark date={today} size={36} />
          <button type="button" onClick={() => nav.planner("today")} className="min-w-0 flex-1 text-left" aria-label={tr("Открыть дела на сегодня")}>
            <span className="flex items-center gap-1 text-callout font-semibold">{tr("Дела на сегодня")} <ChevronRight className="text-ink-2" size={15}/></span>
            <span className="mt-1 block text-footnote text-ink-2">{plan.total ? tr("Сделано {0} из {1}", plan.completed, plan.total) : tr("Пока ничего не запланировано")}</span>
          </button>
          <button type="button" className="agenda-plus" aria-label={tr("Записать дело")} onClick={() => nav.sheet("quickAdd", { due:today })}>
            <Plus size={20}/>
          </button>
        </header>
        {next.map(t => (
          <div className="agenda-today-row" key={t.id}>
            <TaskCheck task={t} seal={t.focus===today} size={21}/>
            <button type="button" onClick={() => nav.sheet("task", {editId:t.id})} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left">
              <span className={t.done ? "min-w-0 flex-1 truncate text-subhead text-ink-3 line-through" : "min-w-0 flex-1 truncate text-subhead text-ink"}>
                {(t.priority || t.focus===today) && !t.done ? <Flag size={14} className="mr-1.5 inline align-baseline text-accent-ink" aria-label={tr("Важно")}/> : null}
                {display(t.title)}
              </span>
              {t.time && !t.done && <span className="num text-footnote text-ink-2">{t.time}</span>}
            </button>
          </div>
        ))}
        {more > 0 ? <button className="block min-h-11 w-full px-4 text-left text-footnote font-medium text-accent-ink" type="button" onClick={()=>nav.planner("today")}>
          {tr("ещё {0}", pluralN(more, ["дело", "дела", "дел"]))}
        </button> : !next.length && planned !== today && <button type="button" className="min-h-11 px-4 text-subhead font-medium text-accent-ink" onClick={()=>nav.sheet("planDay", {})}>{tr("Спланировать день")}</button>}
        {soon.map(e => (
          <button key={e.key} type="button" onClick={e.onOpen} className="agenda-later-row">
            <DateMark date={e.date} size={36} />
            <span className="min-w-0 flex-1">
              <span className="block text-caption font-medium text-ink-2">{capitalize(formatRelative(e.date))}</span>
              <span className="mt-0.5 block truncate text-subhead text-ink">
                {"priority" in e && e.priority ? <Flag size={14} className="mr-1.5 inline align-baseline text-accent-ink" aria-label={tr("Важно")}/> : null}
                {display(e.title)}
              </span>
            </span>
            {e.amount !== undefined && <Money value={e.direction === "out" ? -e.amount : e.amount} privacy currency={e.currency} sign={e.direction ? "always" : "never"} tone={e.direction === "in" ? "positive" : "default"} className="max-w-[49%] !whitespace-normal text-right text-subhead font-semibold [overflow-wrap:anywhere]" />}
            <ChevronRight size={14} className="shrink-0 text-ink-3"/>
          </button>
        ))}
        <button type="button" className="agenda-all" onClick={()=>nav.push("taskList",{kind:"upcoming"})}>
          {tr("Ближайшие 7 дней")} <ChevronRight size={15}/>
        </button>
      </div>
    </section>
  );
}
