import { useRoute } from "../../nav/Screen";
import { minuteOfDay, timeColumns } from "./agenda";
import { usePrivateText } from "../../ui/privateText";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useMotionValue } from "framer-motion";
import { cn } from "../../lib/cn";
import { haptic } from "../../lib/haptics";
import { useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import { nav } from "../../store/ui";
import type { Task } from "../../store/types";
import { ChevronDown } from "../../ui/glyphs";
import { tr } from "../../i18n/i18n";

const HOUR = 55; // px per hour
const SNAP = 15; // minutes
const BLOCK = 50; // height of a task, px

const toMin = (time:string) => minuteOfDay(time)!;
const toTime = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/**
 * «Расписание»: today's tasks with a time, on an hour grid. Drag a task up or
 * down to move it — it snaps to a quarter of an hour; tap to open it.
 */
export function Schedule() {
  const { active } = useRoute();
  const today = useToday();
  const tasks = useData((s) => s.tasks);
  const timed = useMemo(() => tasks.filter((t) => t.due === today && minuteOfDay(t.time) !== undefined).sort((a, b) => a.time!.localeCompare(b.time!)), [tasks, today]);
  const [agendaOnly, setAgenda] = useState(false);
  const expanded = useData(s => s.settings.plannerScheduleOpen === true);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active || !expanded || !timed.length) return;
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, [active, expanded, timed.length]);
  if (!timed.length) return null;

  const first = toMin(timed[0].time!);
  const last = toMin(timed[timed.length - 1].time!);
  const from = Math.max(0, Math.floor(first / 60) - 1) * 60;
  const to = Math.min(24, Math.max(Math.ceil(last / 60) + 2, Math.floor(from / 60) + 7)) * 60;
  const y = (min: number) => ((min - from) / 60) * HOUR;
  const nowMin = now.getHours() * 60 + now.getMinutes();

  const cols = timeColumns(timed, BLOCK * 60 / HOUR);
  const crowded = [...cols.values()].some(slot=>slot.of>2);
  const list = crowded || agendaOnly;
  const next = timed.find(t=>!t.done && toMin(t.time!) >= nowMin);
  return (
    <section>
      <button type="button" aria-expanded={expanded} className="flex min-h-11 w-full flex-wrap items-center gap-2 px-5 text-left" onClick={()=>useData.getState().updateSettings({plannerScheduleOpen:!expanded})}>
        <span className="text-headline font-semibold">{tr("Расписание")}</span>
        <span className="text-subhead text-ink-2">{expanded && !list ? tr("перетащите, чтобы перенести") : timed.length}</span>
        <ChevronDown size={18} className={cn("ml-auto text-ink-2",expanded && "rotate-180")} />
      </button>
      {expanded && (
      <>
      <div className="mx-5 mb-2 flex flex-wrap items-center justify-between gap-1">
        <span className="text-footnote text-ink-2">{next ? tr("Следующее дело") + " · " + next.time : ""}</span>
        {!crowded && <button type="button" className="min-h-11 text-subhead font-medium text-accent-ink" onClick={()=>setAgenda(v=>!v)}>{list ? tr("Шкала времени") : tr("Списком")}</button>}
      </div>
      {list ? <TimeList timed={timed}/> : <div className="panel relative mx-4 overflow-hidden rounded-[22px]" style={{ height: Math.max(y(to) + 24, y(last) + BLOCK + 12) }}>
        {Array.from({ length: (to - from) / 60 + 1 }, (_, i) => from / 60 + i).map((h) => (
          <div key={h} className="absolute inset-x-0 flex items-center gap-2 pl-3 pr-3" style={{ top: y(h * 60) + 6 }}>
            <span className="w-8 -translate-y-[1px] text-[11px] font-medium tabular-nums text-ink-3">{String(h % 24).padStart(2, "0")}:00</span>
            <span className="h-px flex-1 bg-[var(--line)]" />
          </div>
        ))}
        {nowMin >= from && nowMin <= to && (
          <div className="pointer-events-none absolute left-11 right-3 z-10 flex items-center" style={{ top: y(nowMin) + 6 }}>
            <span className="h-2 w-2 -translate-x-1 rounded-full bg-accent" />
            <span className="h-[1.5px] flex-1 bg-accent" />
          </div>
        )}
        {timed.map((t) => (
          <Block key={t.id} task={t} top={y(toMin(t.time!)) + 6} from={from} to={to} slot={cols.get(t.id)!} now={!t.done && nowMin >= toMin(t.time!) && nowMin < toMin(t.time!) + 60} />
        ))}
      </div>}
      </>)}
    </section>
  );
}

function TimeList({timed}:{timed:Task[]}) {
  const display = usePrivateText();
  return <div className="panel mx-4 rounded-[22px] px-4">
    {timed.map(t=><button type="button" key={t.id} onClick={()=>nav.sheet("task",{editId:t.id})}
      className="flex min-h-12 w-full items-center gap-3 border-b border-line py-3 text-left last:border-none">
      <span className="num text-subhead text-accent-ink">{t.time}</span>
      <span className={cn("min-w-0 text-body [overflow-wrap:anywhere]",t.done && "line-through opacity-60")}>{display(t.title)}</span>
    </button>)}
  </div>;
}

function Block({ task, top, from, to, slot, now }: { task: Task; top: number; from: number; to: number; slot: { col: number; of: number }; /** Happening now: filled with the accent */ now?: boolean }) {
  const dy = useMotionValue(0);
  const [dragging, setDragging] = useState(false);
  // a drag ends with a click event too; it must not open the task
  const moved = useRef(false);
  const [preview, setPreview] = useState<string | null>(null);
  const at = toMin(task.time!);
  const display = usePrivateText();
  const shift = (offset: number) => Math.max(from, Math.min(to - SNAP, Math.round((at + (offset / HOUR) * 60) / SNAP) * SNAP));

  return (
    <motion.button
      type="button"
      aria-label={tr("{0}, {1}", display(task.title), task.time!)}
      drag={task.done ? false : "y"}
      dragMomentum={false}
      dragElastic={0}
      style={{ y: dy, top, left: `calc(56px + (100% - 68px) * ${slot.col / slot.of})`, width: `calc((100% - 68px) / ${slot.of} - 4px)`, height: BLOCK - 2 }}
      onPointerDown={()=>{ moved.current = false; }}
      onDragStart={() => {
        moved.current = true;
        setDragging(true);
        haptic();
      }}
      onDrag={(_, info) => setPreview(toTime(shift(info.offset.y)))}
      onDragEnd={(_, info) => {
        const next = shift(info.offset.y);
        setDragging(false);
        setPreview(null);
        if (toTime(next) !== task.time) {
          useData.getState().updateTask(task.id, { time: toTime(next) });
          haptic("success");
        }
        dy.set(0);
      }}
      onClick={() => {
        if (moved.current) {
          moved.current = false;
          return;
        }
        nav.sheet("task", { editId: task.id });
      }}
      whileDrag={{ scale: 1.03, zIndex: 20 }}
      className={cn(
        "absolute z-[5] flex touch-none flex-col justify-center overflow-hidden rounded-[12px] pl-3 pr-2 text-left",
        task.done ? "bg-[var(--chart-grid)] opacity-60" : now ? "fill-accent text-[var(--accent-on)]" : "bg-accent-soft",
        dragging && "shadow-pop"
      )}
    >
      {!now && <span className="absolute inset-y-1.5 left-1 w-[3px] rounded-full bg-accent" />}
      <span className={cn("w-full truncate text-subhead font-semibold", now ? "text-white" : "text-ink", task.done && "line-through")}>{display(task.title)}</span>
      <span className={cn("text-caption tabular-nums", now ? "text-white/85" : "text-ink-2")}>{preview ?? task.time}</span>
    </motion.button>
  );
}
