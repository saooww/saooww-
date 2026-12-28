import type { CalEvent } from "../plans/Plans";
import type { Task } from "../../store/types";
import { addDays, type DayKey } from "../../lib/dates";
import { compareTasks } from "../../lib/tasks";

export type AgendaFilter = "all" | "tasks" | "payments" | "goals";
export interface AgendaDay { day: DayKey; tasks: Task[]; events: CalEvent[] }

/** Keep ledger amounts in the original event currency. A scheduled transfer
 * has no direction and still belongs in the list. Never add amounts here. */
export function agenda(tasks: Task[], events: CalEvent[], today: DayKey, keep: ReadonlySet<string>,
    filter: AgendaFilter = "all") {
  const byDay = new Map<DayKey, AgendaDay>();
  function slot(day: DayKey) {
    if (!byDay.has(day)) byDay.set(day, { day, tasks: [], events: [] });
    return byDay.get(day)!;
  }
  if (filter === "tasks" || filter === "all") {
    for (const task of tasks) {
      if (task.due && task.due > today && (!task.done || keep.has(task.id))) slot(task.due).tasks.push(task);
    }
  }
  if (filter !== "tasks") {
    for (const e of events) {
      if (e.done || e.date <= today || e.kind === "task") continue;
      if (filter === "goals" && e.kind !== "goal") continue;
      if (filter === "payments" && e.kind === "goal") continue;
      slot(e.date).events.push(e);
    }
  }
  const days = [...byDay.values()].sort((a,b) => a.day.localeCompare(b.day));
  for (const day of days) day.tasks.sort(compareTasks);
  const week = Array.from({length:7}, (_,i) => slot(addDays(today, i+1)));
  return { days, week };
}

export function minuteOfDay(time?: string) {
  if (!time || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return undefined;
  return Number(time.slice(0,2)) * 60 + Number(time.slice(3));
}

/** Intervals sharing a column must stay at least one visual block apart.
 * A chain of half-overlapping tasks must not turn into one tiny column each. */
export function timeColumns(timed: Task[], duration: number) {
  const slots = new Map<string,{ col:number; of:number }>();
  const ends: number[] = [];
  let active: { col:number; of:number }[] = [];
  for (const t of timed) {
    const start = minuteOfDay(t.time);
    if (start === undefined) continue;
    if (ends.every(end => start >= end)) {
      ends.length = 0;
      active = [];
    }
    const available = ends.findIndex(end => start >= end);
    const col = available < 0 ? ends.length : available;
    if (available < 0) for (const slot of active) slot.of++;
    ends[col] = start + duration;
    const slot = { col, of:ends.length };
    slots.set(t.id,slot);
    active.push(slot);
  }
  return slots;
}
