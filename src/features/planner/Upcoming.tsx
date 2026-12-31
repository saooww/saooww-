import { DateMark, Facet } from "../../ui/Facet";
import { useMemo, useState } from "react";
import { WEEKDAYS_SHORT, addDays, formatDate, formatDayHeading, parseDay, weekdayIndex } from "../../lib/dates";
import { useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import { nav } from "../../store/ui";
import { Plus } from "../../ui/glyphs";
import { Group, IconButton } from "../../ui/primitives";
import { EventRow, useEvents } from "../plans/Plans";
import { tr } from "../../i18n/i18n";
import { LifeScreen as Screen } from "./LifeScreen";
import { Heading, Invite, InviteButton } from "./bits";
import { useLingering } from "./actions";
import { TaskList } from "./TaskRow";
import { agenda, type AgendaFilter } from "./agenda";
import "./agenda.css";

export function Upcoming() {
  const today = useToday();
  const tomorrow = addDays(today,1);
  const tasks = useData(s=>s.tasks);
  const keep = useLingering();
  const [picked,pick] = useState<string>();
  const [filter,choose] = useState<AgendaFilter>("all");
  const events = useEvents(tomorrow, addDays(today,30));
  const {days,week} = useMemo(()=>agenda(tasks,events,today,keep,filter),[tasks,events,today,keep,filter]);
  const selected = week.find(row=>row.day === picked);
  const rows = selected ? [selected] : days;
  const count = week.reduce((n,d)=> n + d.tasks.filter(t=>!t.done).length + d.events.length,0);
  const add = (day:string) => {
    if (filter === "payments") nav.sheet("plan",{date:day});
    else if (filter === "goals") nav.sheet("goal");
    else nav.sheet("quickAdd",{due:day});
  };
  const action = filter === "payments" ? tr("Запланировать") : filter === "goals" ? tr("Новая цель") : tr("Новое дело");
  return <Screen title={tr("Скоро")} large actions={<IconButton icon={Plus} label={action} onClick={()=>add(selected?.day ?? tomorrow)} />}>
    <div className="agenda-cover mx-4">
      <div className="flex items-center gap-2 text-footnote font-medium"><Facet name="calendar" size={26} />{tr("Ближайшие 7 дней")}</div>
      <div className="mt-1 text-title-2 font-semibold">{formatDate(tomorrow, {year:"never"})} — {formatDate(week[6].day,{year:"auto"})}</div>
      <div className="mb-5 text-subhead">{tr("В расписании") + " · " + count}</div>
      <div className="agenda-strip">
        {week.map(({day,tasks,events})=>{
          const total = tasks.filter(t=>!t.done).length + events.length;
          return <button key={day} type="button" aria-label={formatDate(day,{long:true}) + " · " + total} aria-pressed={selected?.day===day}
            onClick={()=>pick(day===selected?.day ? undefined : day)}>
            <span>{WEEKDAYS_SHORT[weekdayIndex(day)]}</span>
            <b>{parseDay(day).getDate()}</b>
            <i>{total || "·"}</i>
          </button>;
        })}
      </div>
    </div>
    <div className="agenda-filters scroll-x my-3 flex gap-1 px-4">
      {([["all",tr("Всё")],["tasks",tr("Дела")],["payments",tr("Деньги")],["goals",tr("Цели")]] as const).map(([id,label])=>
        <button key={id} type="button" aria-pressed={filter===id} onClick={()=>choose(id)}>{label}</button>)}
    </div>
    {selected
      ? <button className="mx-5 mb-2 min-h-11 text-subhead font-medium text-accent-ink" onClick={()=>pick(undefined)}>{tr("Все даты")}</button>
      : filter!=="tasks" && <p className="mx-5 mb-5 text-footnote text-ink-2">{tr("Платежи и сроки целей на 30 дней. Дела без ограничения по сроку.")}</p>}
    <div className="flex flex-col gap-6 pb-12">
      {rows.map(d=><section key={d.day}>
        <Heading className="upcoming-title" title={<><DateMark date={d.day} size={36}/>{formatDayHeading(d.day)}</>} action={filter==="goals" ? undefined : {label:tr("Добавить"),onClick:()=>add(d.day)}} />
        <TaskList tasks={d.tasks} showDate={false} />
        {d.events.length>0 && <Group className={d.tasks.length ? "mt-2" : undefined}>{d.events.map(e=><EventRow key={e.key} e={e} hideDate/>)}</Group>}
        {!d.tasks.length && !d.events.length && <Invite text={filter==="all" ? tr("Свободно") : tr("Здесь пусто")} />}
      </section>)}
      {!rows.length && <Invite text={tr("Здесь пусто")} action={<InviteButton onClick={()=>add(tomorrow)}>{action}</InviteButton>}/>}
    </div>
  </Screen>;
}
