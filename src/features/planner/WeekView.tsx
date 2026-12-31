import { DateMark, Facet } from "../../ui/Facet";
import "./agenda.css";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { ChevronLeft, ChevronRight, Plus } from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { MONTHS_GEN, formatDate, WEEKDAYS_LONG, WEEKDAYS_SHORT, addDays, capitalize, parseDay, startOfWeek, weekdayIndex, type DayKey } from "../../lib/dates";
import { haptic } from "../../lib/haptics";
import { compareTasks } from "../../lib/tasks";
import { useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import type { Task } from "../../store/types";
import { nav } from "../../store/ui";
import { Group, IconButton } from "../../ui/primitives";
import { EventRow, useEvents, type CalEvent } from "../plans/Plans";
import { useLingering } from "./actions";
import { TaskList } from "./TaskRow";
import { tr } from "../../i18n/i18n";

function rangeTitle(from: DayKey, to: DayKey): string {
  const a = parseDay(from);
  const b = parseDay(to);
  if (a.getMonth() === b.getMonth()) return `${a.getDate()} – ${b.getDate()} ${MONTHS_GEN[b.getMonth()]}`;
  return `${a.getDate()} ${MONTHS_GEN[a.getMonth()]} – ${b.getDate()} ${MONTHS_GEN[b.getMonth()]}`;
}

export function WeekView({offset, setOffset}:{offset:number; setOffset:Dispatch<SetStateAction<number>>}) {
  const today = useToday();
  const tasks = useData((s) => s.tasks);
  const keep = useLingering();
  const [selected, setSelected] = useState<DayKey>();
  const animate = useOpticalMotion();
  const from = addDays(startOfWeek(today), offset * 7);
  const to = addDays(from, 6);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(from, i)), [from]);
  const events = useEvents(from, to);

  const byDay = useMemo(() => {
    const m = new Map<DayKey, { open: Task[]; done: Task[]; money: CalEvent[] }>();
    for (const d of days) m.set(d, { open: [], done: [], money: [] });
    for (const t of tasks) {
      if (!t.due) continue;
      const slot = m.get(t.due);
      if (!slot) continue;
      if (!t.done || keep.has(t.id)) slot.open.push(t);
      else slot.done.push(t);
    }
    for (const e of events) if (e.kind !== "task") m.get(e.date)?.money.push(e);
    for (const v of m.values()) v.open.sort(compareTasks);
    return m;
  }, [tasks, keep, days, events]);

  const label = offset === 0 ? tr("Эта неделя") : offset === 1 ? tr("Следующая неделя") : offset === -1 ? tr("Прошлая неделя") : "";
  const openCount = days.reduce((n,d)=>n + byDay.get(d)!.open.filter(t=>!t.done).length,0);
  const planned = events.filter(e=>!e.done && e.kind!=="task").length;
  const max = Math.max(1, ...days.map((d) => byDay.get(d)!.open.length));

  const jump = (d: DayKey) => {
    haptic();
    setSelected(d);
    document.getElementById(`wk-${d}`)?.scrollIntoView({ behavior: animate ? "smooth" : "auto", block: "start" });
  };

  return (
    <div>
      <div className="agenda-cover agenda-week mx-4">
      <div className="flex items-center justify-between">
        <IconButton icon={ChevronLeft} label={tr("Предыдущая неделя")} variant="plain" onClick={() => {setSelected(undefined); setOffset((o) => o - 1);}} />
        <button type="button" onClick={() => { setSelected(undefined); setOffset(0); }} className="text-center" aria-label={tr("К этой неделе")}>
          <div className="text-headline font-semibold">{rangeTitle(from, to)}</div>
          <div className="text-caption text-ink-2">{label || from.slice(0,4)}</div>
        </button>
        <IconButton icon={ChevronRight} label={tr("Следующая неделя")} variant="plain" onClick={() => {setSelected(undefined); setOffset((o) => o + 1);}} />
      </div>

      <div className="mt-4 flex flex-wrap justify-between gap-1 text-footnote">
        <span>{tr("Открытые дела")} · {openCount}</span>
        <span>{tr("События")} · {planned}</span>
      </div>
      </div>
      {/* the week as a heat map: the busier the day, the deeper its colour */}
      <div className="af-life-week personal-week mt-3 grid grid-cols-7 gap-1.5 px-4">
        {days.map((d, i) => {
          const slot = byDay.get(d)!;
          const n = slot.open.length;
          const isToday = d === today;
          const heat = n ? 5 + 17 * (n / max) : 0;
          return (
            <button
              key={d}
              type="button"
              aria-current={isToday ? "date" : undefined}
              onClick={() => jump(d)}
              aria-label={[tr("{0}: {1} дел", capitalize(WEEKDAYS_LONG[i]) + ", " + formatDate(d), n), tr("События"), slot.money.length].join(" ")}
              aria-pressed={d === (selected ?? today)}
              className="flex flex-col items-center gap-1 rounded-[14px] pb-2 pt-2 transition-colors active:opacity-80"
              style={{
                background: `color-mix(in srgb, var(--transfer) ${heat}%, var(--surface))`,
                boxShadow: "inset 0 0 0 0.5px var(--line)"
              }}
            >
              <span className="text-caption font-medium text-ink-2">{WEEKDAYS_SHORT[i]}</span>
              <span className={cn("num text-headline", d < today ? "text-ink-3" : "text-ink")}>{parseDay(d).getDate()}</span>
              <span className="num text-[11px] font-semibold text-ink-2">{n || "·"}</span>
              <span aria-hidden className={cn("h-1.5 w-1.5 rounded-full",slot.money.length > 0 && "bg-warning")} />
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex items-center justify-end gap-1.5 px-5 text-[11px] text-ink-3">
        <span className="mr-auto flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-warning" />{tr("События")}</span>
        {tr("свободно")}
        {[0, 5, 12, 22].map((h) => (
          <span key={h} className="h-2.5 w-2.5 rounded-[3px]" style={{ background: h ? `color-mix(in srgb, var(--transfer) ${h}%, var(--surface))` : "var(--surface)", boxShadow: "inset 0 0 0 0.5px var(--line)" }} />
        ))}
        {tr("загружено")}
      </div>

      {/* past weeks and the one now ending can be looked back on */}
      {from <= today && (
        <div className="mt-3 px-4">
          <button type="button" onClick={() => nav.sheet("weekReview", { from })} className="tile flex h-11 w-full items-center justify-center gap-2 rounded-[14px] text-subhead font-semibold text-ink active:opacity-80">
            <Facet name="analytics" size={24} />{tr("Итоги недели")}</button>
        </div>
      )}

      <div className="mt-6 flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-2">
        {days.map((d) => {
          const slot = byDay.get(d)!;
          const past = d < today;
          const isToday = d === today;
          const dd = parseDay(d);
          const empty = slot.open.length + slot.done.length === 0 && slot.money.length === 0;
          if (empty)
            return (
              <section key={d} id={`wk-${d}`} className="red-week-empty flex items-center gap-3 px-4" style={{ scrollMarginTop: "calc(var(--safe-top) + 64px)" }}>
                <DateMark date={d} size={36} />
                <span className={cn("flex-1 text-subhead", past ? "text-ink-3" : "text-ink-2")}>
                  {isToday ? tr("Сегодня") : capitalize(WEEKDAYS_LONG[weekdayIndex(d)])} <span className="text-ink-3">{dd.getDate()} {MONTHS_GEN[dd.getMonth()]}</span>
                </span>
                {past ? (
                  <span className="text-footnote text-ink-3">{tr("Ничего не было")}</span>
                ) : (
                  <button type="button" onClick={() => nav.sheet("quickAdd", { due: d })} className="flex min-h-11 items-center gap-1 text-footnote font-medium text-[var(--plan)] active:opacity-60" aria-label={tr("Дело на {0} {1}", dd.getDate(), MONTHS_GEN[dd.getMonth()])}>
                    <Plus size={14} strokeWidth={2.4} />{tr("Свободно")}
                  </button>
                )}
              </section>
            );
          return (
            <section key={d} id={`wk-${d}`} style={{ scrollMarginTop: "calc(var(--safe-top) + 64px)" }}>
              <div className="flex items-center gap-3 px-4 pb-2.5">
                <DateMark date={d} size={36} />
                <h3 className={cn("flex-1 text-headline font-semibold", past && "text-ink-2")}>
                  {isToday ? tr("Сегодня") : capitalize(WEEKDAYS_LONG[weekdayIndex(d)])}
                  <span className="ml-1.5 font-normal text-ink-3">
                    {dd.getDate()} {MONTHS_GEN[dd.getMonth()]}
                  </span>
                </h3>
                {!past && (
                  <IconButton icon={Plus} label={tr("Дело на {0} {1}", dd.getDate(), MONTHS_GEN[dd.getMonth()])} size={44} onClick={() => nav.sheet("quickAdd", { due: d })} />
                )}
              </div>
              <TaskList tasks={[...slot.open, ...slot.done]} showDate={false} />
              {slot.money.length > 0 && (
                <Group className="mt-2">
                  {slot.money.map((e) => (
                    <EventRow key={e.key} e={e} hideDate />
                  ))}
                </Group>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
