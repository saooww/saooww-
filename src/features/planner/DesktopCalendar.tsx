import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { MONTHS_GEN, WEEKDAYS_SHORT, addDays, parseDay, startOfWeek, type DayKey } from "../../lib/dates";
import { formatMoney } from "../../lib/money";
import { useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import type { ID } from "../../store/types";
import { nav, useUI } from "../../store/ui";
import { useEvents } from "../plans/Plans";
import { tr } from "../../i18n/i18n";

const START_HOUR = 8;
const END_HOUR = 22;
const HOURS = Array.from({ length: END_HOUR - START_HOUR }, (_, i) => START_HOUR + i);
const ROW_H = 54; // px per hour

function rangeTitle(from: DayKey, to: DayKey): string {
  const a = parseDay(from);
  const b = parseDay(to);
  if (a.getMonth() === b.getMonth()) return `${a.getDate()} – ${b.getDate()} ${MONTHS_GEN[b.getMonth()]}`;
  return `${a.getDate()} ${MONTHS_GEN[a.getMonth()]} – ${b.getDate()} ${MONTHS_GEN[b.getMonth()]}`;
}

function parseHourMin(t?: string): number | null {
  if (!t) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim());
  if (!m) return null;
  return Number(m[1]) + Number(m[2]) / 60;
}

interface PositionedBlock {
  id: string;
  title: string;
  timeLabel: string;
  startHour: number;
  durationHours: number;
  color: string;
  done: boolean;
  col: number;
  cols: number;
  onClick: () => void;
}

function layoutDayBlocks(items: Omit<PositionedBlock, "col" | "cols">[]): PositionedBlock[] {
  const sorted = [...items].sort((a, b) => a.startHour - b.startHour || b.durationHours - a.durationHours);
  const placed: PositionedBlock[] = [];
  for (const item of sorted) {
    const overlapping = placed.filter(
      (p) => p.startHour < item.startHour + item.durationHours && p.startHour + p.durationHours > item.startHour
    );
    const usedCols = new Set(overlapping.map((p) => p.col));
    let col = 0;
    while (usedCols.has(col)) col++;
    const entry: PositionedBlock = { ...item, col, cols: col + 1 };
    placed.push(entry);
    for (const o of overlapping) {
      const maxCols = Math.max(o.cols, col + 1);
      o.cols = maxCols;
      entry.cols = maxCols;
    }
  }
  return placed;
}

export function DesktopCalendar() {
  const today = useToday();
  const tasks = useData((s) => s.tasks);
  const projects = useData((s) => s.projects);
  const base = useData((s) => s.settings.baseCurrency);
  const offset = useUI((s) => s.plannerWeekOffset);
  const setOffset = (v: number | ((prev: number) => number)) => {
    const next = typeof v === "function" ? v(useUI.getState().plannerWeekOffset) : v;
    useUI.getState().setPlannerWeekOffset(next);
  };

  const [kindFilter, setKindFilter] = useState<"all" | "tasks" | "money">("all");
  const [spaceFilter, setSpaceFilter] = useState<ID | null>(null);

  const from = addDays(startOfWeek(today), offset * 7);
  const to = addDays(from, 6);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(from, i)), [from]);
  const events = useEvents(from, to);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const liveProjects = useMemo(() => projects.filter((p) => !p.archived).slice(0, 6), [projects]);

  const now = new Date();
  const nowHour = now.getHours() + now.getMinutes() / 60;
  const showNowLine = nowHour >= START_HOUR && nowHour <= END_HOUR;
  const nowTop = (nowHour - START_HOUR) * ROW_H;

  const byDay = useMemo(() => {
    const out = new Map<DayKey, { allDay: Array<{ id: string; title: string; color: string; sub?: string; done?: boolean; onClick: () => void }>; timed: PositionedBlock[] }>();
    for (const d of days) out.set(d, { allDay: [], timed: [] });

    const timedRaw = new Map<DayKey, Omit<PositionedBlock, "col" | "cols">[]>();
    for (const d of days) timedRaw.set(d, []);

    if (kindFilter !== "money") {
      for (const t of tasks) {
        if (!t.due || !out.has(t.due)) continue;
        if (spaceFilter && t.projectId !== spaceFilter) continue;
        const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
        const color = proj?.color ?? "#6366f1";
        const hr = parseHourMin(t.time);
        if (hr !== null && hr >= START_HOUR && hr < END_HOUR) {
          timedRaw.get(t.due)!.push({
            id: t.id,
            title: t.title,
            timeLabel: t.time ?? "",
            startHour: hr,
            durationHours: 1,
            color,
            done: t.done,
            onClick: () => nav.sheet("task", { id: t.id })
          });
        } else {
          out.get(t.due)!.allDay.push({
            id: t.id,
            title: t.title,
            color,
            done: t.done,
            onClick: () => nav.sheet("task", { id: t.id })
          });
        }
      }
    }

    if (kindFilter !== "tasks" && !spaceFilter) {
      for (const e of events) {
        if (e.kind === "task" || !out.has(e.date)) continue;
        const isInc = e.direction === "in";
        out.get(e.date)!.allDay.push({
          id: e.key,
          title: e.title,
          sub: e.amount ? formatMoney(e.amount, { currency: e.currency ?? base, kopecks: "never" }) : undefined,
          color: isInc ? "#10b981" : "#f59e0b",
          done: e.done,
          onClick: () => {
            if (e.kind === "plan") nav.push("plans");
            else if (e.kind === "recurring") nav.push("subscriptions");
            else if (e.kind === "debt") nav.push("debts");
            else nav.push("plans");
          }
        });
      }
    }

    for (const d of days) {
      out.get(d)!.timed = layoutDayBlocks(timedRaw.get(d)!);
    }
    return out;
  }, [days, tasks, events, projectMap, kindFilter, spaceFilter, base]);

  const hasAnyAllDay = days.some((d) => (byDay.get(d)?.allDay.length ?? 0) > 0);
  const weekLabel = offset === 0 ? tr("Эта неделя") : offset === 1 ? tr("Следующая неделя") : offset === -1 ? tr("Прошлая неделя") : "";

  return (
    <div className="px-4 pb-8">
      {/* Calendar Control Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="text-[17px] font-bold tracking-[-0.02em] text-ink">{rangeTitle(from, to)}</div>
          {weekLabel && <span className="rounded-md bg-surface-2 px-2 py-0.5 text-[11.5px] font-medium text-ink-3">{weekLabel}</span>}
        </div>

        <div className="flex items-center gap-2">
          {/* Type filter */}
          <div className="tile flex h-8 items-center rounded-[9px] p-0.5">
            {(
              [
                { id: "all", label: tr("Все") },
                { id: "tasks", label: tr("Дела") },
                { id: "money", label: tr("Финансы") }
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setKindFilter(f.id)}
                className={cn(
                  "h-7 rounded-[7px] px-2.5 text-[12px] font-medium transition-colors",
                  kindFilter === f.id ? "bg-surface-press text-ink" : "text-ink-3 hover:text-ink"
                )}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Week nav */}
          <div className="tile flex h-8 items-center gap-0.5 rounded-[9px] px-1">
            <button
              type="button"
              aria-label={tr("Предыдущая неделя")}
              onClick={() => setOffset((o) => o - 1)}
              className="grid h-6 w-6 place-items-center rounded text-ink-2 hover:bg-surface-press hover:text-ink"
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              onClick={() => setOffset(0)}
              className="px-2 text-[12px] font-medium text-ink-2 hover:text-ink"
            >
              {tr("Сегодня")}
            </button>
            <button
              type="button"
              aria-label={tr("Следующая неделя")}
              onClick={() => setOffset((o) => o + 1)}
              className="grid h-6 w-6 place-items-center rounded text-ink-2 hover:bg-surface-press hover:text-ink"
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>

      {/* Main 7-Column Hourly Calendar Surface */}
      <div className="panel overflow-hidden rounded-[20px]">
        {/* Day Headers */}
        <div className="grid border-b border-line" style={{ gridTemplateColumns: "56px repeat(7, minmax(0, 1fr))" }}>
          <div className="border-r border-line" />
          {days.map((d, idx) => {
            const isToday = d === today;
            return (
              <div key={d} className="flex flex-col items-center justify-center border-r border-line py-2.5 last:border-r-0">
                <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-3">
                  {WEEKDAYS_SHORT[idx]}
                </span>
                <span
                  className={cn(
                    "mt-1 grid h-7 w-7 place-items-center rounded-full text-[13.5px] font-bold tnum",
                    isToday ? "bg-[var(--accent)] text-white" : "text-ink"
                  )}
                >
                  {parseDay(d).getDate()}
                </span>
              </div>
            );
          })}
        </div>

        {/* All-Day & Financial Events Strip */}
        {hasAnyAllDay && (
          <div className="grid border-b border-line bg-surface-2/30" style={{ gridTemplateColumns: "56px repeat(7, minmax(0, 1fr))" }}>
            <div className="flex items-center justify-end border-r border-line pr-2 text-[10px] font-medium text-ink-3">
              {tr("Весь день")}
            </div>
            {days.map((d) => {
              const items = byDay.get(d)?.allDay ?? [];
              return (
                <div key={d} className="min-h-[38px] space-y-1 border-r border-line p-1.5 last:border-r-0">
                  {items.slice(0, 4).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={item.onClick}
                      style={{
                        background: `color-mix(in srgb, ${item.color} 18%, transparent)`,
                        borderLeft: `2.5px solid ${item.color}`
                      }}
                      className={cn(
                        "block w-full truncate rounded-[6px] px-1.5 py-1 text-left text-[11px] font-medium text-ink transition-opacity hover:opacity-85",
                        item.done && "line-through opacity-50"
                      )}
                      title={item.sub ? `${item.title} · ${item.sub}` : item.title}
                    >
                      <span className="truncate">{item.title}</span>
                      {item.sub && <span className="ml-1 text-[10px] opacity-75 tnum">{item.sub}</span>}
                    </button>
                  ))}
                  {items.length > 4 && (
                    <div className="px-1 text-[10px] font-medium text-ink-3">+{items.length - 4}</div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Hourly Time Grid */}
        <div className="relative grid" style={{ gridTemplateColumns: "56px repeat(7, minmax(0, 1fr))", height: HOURS.length * ROW_H }}>
          {/* Time Gutter */}
          <div className="relative border-r border-line">
            {HOURS.map((h, i) => (
              <div
                key={h}
                style={{ top: i * ROW_H, height: ROW_H }}
                className="absolute inset-x-0 flex items-start justify-end pr-2 pt-1 text-[10.5px] font-medium text-ink-3 tnum"
              >
                {String(h).padStart(2, "0")}:00
              </div>
            ))}
          </div>

          {/* 7 Day Columns */}
          {days.map((d) => {
            const isToday = d === today;
            const timed = byDay.get(d)?.timed ?? [];
            return (
              <div
                key={d}
                className={cn(
                  "relative border-r border-line last:border-r-0",
                  isToday && "bg-[color-mix(in_srgb,var(--accent)_3%,transparent)]"
                )}
              >
                {/* Clickable hour slots */}
                {HOURS.map((h, i) => (
                  <button
                    key={h}
                    type="button"
                    aria-label={tr("Добавить дело на {0} в {1}:00", d, String(h).padStart(2, "0"))}
                    onClick={() => nav.sheet("quickAdd", { due: d, time: `${String(h).padStart(2, "0")}:00` })}
                    style={{ top: i * ROW_H, height: ROW_H }}
                    className="group absolute inset-x-0 border-b border-line/60 text-left transition-colors hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)]"
                  >
                    <span className="pointer-events-none ml-1.5 mt-1 inline-flex items-center gap-0.5 text-[10px] font-medium text-ink-3 opacity-0 transition-opacity group-hover:opacity-100">
                      <Plus size={10} /> {String(h).padStart(2, "0")}:00
                    </span>
                  </button>
                ))}

                {/* Timed Event Blocks */}
                {timed.map((b) => {
                  const top = (b.startHour - START_HOUR) * ROW_H + 2;
                  const height = Math.max(36, b.durationHours * ROW_H - 4);
                  const wPct = 100 / b.cols;
                  const leftPct = b.col * wPct;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        b.onClick();
                      }}
                      style={{
                        top,
                        height,
                        left: `calc(${leftPct}% + 3px)`,
                        width: `calc(${wPct}% - 6px)`,
                        background: `color-mix(in srgb, ${b.color} 24%, var(--surface))`,
                        borderLeft: `3px solid ${b.color}`,
                        boxShadow: "0 4px 12px -6px rgba(0,0,0,0.4)"
                      }}
                      className={cn(
                        "absolute z-10 overflow-hidden rounded-[9px] px-2 py-1.5 text-left transition-transform hover:scale-[1.01]",
                        b.done && "opacity-55 line-through"
                      )}
                    >
                      <div className="truncate text-[11.5px] font-semibold leading-tight text-ink">{b.title}</div>
                      <div className="mt-0.5 text-[10px] font-medium text-ink-2 tnum">{b.timeLabel}</div>
                    </button>
                  );
                })}

                {/* Current time indicator on today */}
                {isToday && showNowLine && (
                  <div
                    aria-hidden="true"
                    style={{ top: nowTop }}
                    className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                  >
                    <span className="-ml-1.5 h-2.5 w-2.5 rounded-full bg-[var(--accent)]" />
                    <span className="h-[1.5px] flex-1 bg-[var(--accent)]" />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Bottom Space Legend & Quick Filter */}
        <div className="flex flex-wrap items-center gap-3 border-t border-line bg-surface-2/25 px-4 py-2.5 text-[11.5px]">
          <button
            type="button"
            onClick={() => setSpaceFilter(null)}
            className={cn(
              "rounded-md px-2 py-0.5 font-medium transition-colors",
              spaceFilter === null ? "bg-surface-press text-ink" : "text-ink-3 hover:text-ink"
            )}
          >
            {tr("Все пространства")}
          </button>
          {liveProjects.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSpaceFilter(spaceFilter === p.id ? null : p.id)}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2 py-0.5 font-medium transition-colors",
                spaceFilter === p.id ? "bg-surface-press text-ink" : "text-ink-2 hover:text-ink"
              )}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
              <span>{p.name}</span>
            </button>
          ))}
          <span className="ml-auto text-[11px] text-ink-3">{tr("Нажмите на любой час, чтобы добавить дело")}</span>
        </div>
      </div>
    </div>
  );
}
