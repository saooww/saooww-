import { useMemo, useState } from "react";
import {
  CalendarRange,
  Check,
  CheckCheck,
  Inbox,
  Layers,
  LayoutGrid,
  Pencil,
  Plus,
  Search,
  Sun,
  Trash2
} from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { formatDate, formatDayHeading } from "../../lib/dates";
import { haptic } from "../../lib/haptics";
import { compareByDue, compareTasks, dayPlan, isInbox, projectStats } from "../../lib/tasks";
import { useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import type { ID, Task } from "../../store/types";
import { nav } from "../../store/ui";
import { undoable } from "../../store/undo";
import { tr } from "../../i18n/i18n";

type SmartView = "inbox" | "today" | "upcoming" | "all" | "kanban" | "done";

export function DesktopTasks() {
  const tasks = useData((s) => s.tasks);
  const projects = useData((s) => s.projects);
  const today = useToday();

  const [view, setView] = useState<SmartView>("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<ID | null>(null);

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const liveProjects = useMemo(() => projects.filter((p) => !p.archived), [projects]);

  const counts = useMemo(() => {
    const open = tasks.filter((t) => !t.done);
    const plan = dayPlan(tasks, today);
    return {
      inbox: open.filter(isInbox).length,
      today: plan.total - plan.completed,
      upcoming: open.filter((t) => t.due && t.due > today).length,
      all: open.length,
      done: tasks.filter((t) => t.done).length
    };
  }, [tasks, today]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list: Task[] = [];
    if (view === "inbox") list = tasks.filter((t) => !t.done && isInbox(t)).sort(compareTasks);
    else if (view === "today") list = tasks.filter((t) => !t.done && t.due && t.due <= today).sort(compareByDue);
    else if (view === "upcoming") list = tasks.filter((t) => !t.done && t.due && t.due > today).sort(compareByDue);
    else if (view === "done") list = tasks.filter((t) => t.done).sort((a, b) => (b.doneAt ?? "").localeCompare(a.doneAt ?? ""));
    else list = tasks.filter((t) => !t.done).sort(compareByDue);

    if (q) {
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          (t.note ?? "").toLowerCase().includes(q) ||
          (t.projectId && (projectMap.get(t.projectId)?.name.toLowerCase().includes(q) ?? false))
      );
    }
    return list;
  }, [tasks, view, query, today, projectMap]);

  const selected = useMemo(
    () => filtered.find((t) => t.id === selectedId) ?? filtered[0] ?? null,
    [filtered, selectedId]
  );

  const navItems: Array<{ id: SmartView; label: string; icon: typeof Inbox; count?: number }> = [
    { id: "inbox", label: tr("Входящие"), icon: Inbox, count: counts.inbox },
    { id: "today", label: tr("Сегодня"), icon: Sun, count: counts.today },
    { id: "upcoming", label: tr("Предстоящие"), icon: CalendarRange, count: counts.upcoming },
    { id: "all", label: tr("Все задачи"), icon: Layers, count: counts.all },
    { id: "kanban", label: "Kanban", icon: LayoutGrid },
    { id: "done", label: tr("Завершённые"), icon: CheckCheck, count: counts.done }
  ];

  const removeTask = (t: Task) => {
    undoable(tr("Дело удалено"), () => useData.getState().deleteTask(t.id));
  };

  return (
    <div className="grid grid-cols-12 items-start gap-5 px-4 pb-10">
      {/* Left 3 cols: Smart Filters + Spaces */}
      <aside className="col-span-3 space-y-4">
        <div className="panel rounded-[18px] p-2.5">
          <div className="space-y-0.5">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={cn(
                  "flex h-9 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-[13px] font-medium transition-colors",
                  view === item.id ? "bg-surface-press text-ink" : "text-ink-2 hover:bg-surface-2 hover:text-ink"
                )}
              >
                <item.icon size={15} className={view === item.id ? "text-ink" : "text-ink-3"} />
                <span className="flex-1 truncate text-left">{item.label}</span>
                {item.count !== undefined && item.count > 0 && (
                  <span className="text-[11.5px] text-ink-3 tnum">{item.count}</span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="panel rounded-[18px] p-2.5">
          <div className="mb-1.5 flex items-center justify-between px-2 pt-0.5">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3">
              {tr("Пространства")}
            </span>
            <button
              type="button"
              aria-label={tr("Новый список")}
              onClick={() => nav.sheet("project", {})}
              className="grid h-5 w-5 place-items-center rounded text-ink-3 hover:bg-surface-2 hover:text-ink"
            >
              <Plus size={13} />
            </button>
          </div>
          <div className="space-y-0.5">
            {liveProjects.map((p) => {
              const st = projectStats(p, tasks, today);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => nav.push("project", { id: p.id })}
                  className="flex h-8 w-full items-center gap-2.5 rounded-[9px] px-2.5 text-[13px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
                >
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: p.color }} />
                  <span className="flex-1 truncate text-left">{p.name}</span>
                  {st.open > 0 && <span className="text-[11.5px] text-ink-3 tnum">{st.open}</span>}
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Main Content: Kanban OR List + Inspector */}
      {view === "kanban" ? (
        <div className="col-span-9 grid grid-cols-3 gap-4">
          {[
            {
              title: tr("Входящие и без даты"),
              color: "var(--ink-3)",
              items: tasks.filter((t) => !t.done && !t.due).sort(compareTasks)
            },
            {
              title: tr("Сегодня и в работе"),
              color: "var(--accent)",
              items: tasks.filter((t) => !t.done && t.due && t.due <= today).sort(compareByDue)
            },
            {
              title: tr("Запланировано"),
              color: "var(--positive)",
              items: tasks.filter((t) => !t.done && t.due && t.due > today).sort(compareByDue).slice(0, 15)
            }
          ].map((col) => (
            <section key={col.title} className="panel rounded-[18px] p-3.5">
              <div className="mb-3 flex items-center justify-between px-1">
                <span className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                  <span className="h-2 w-2 rounded-full" style={{ background: col.color }} />
                  {col.title}
                </span>
                <span className="text-[12px] text-ink-3 tnum">{col.items.length}</span>
              </div>
              <div className="space-y-2">
                {col.items.map((t) => {
                  const p = t.projectId ? projectMap.get(t.projectId) : undefined;
                  return (
                    <div key={t.id} className="rounded-[12px] bg-surface-2/75 p-3 transition-colors hover:bg-surface-press">
                      <button
                        type="button"
                        onClick={() => nav.sheet("task", { id: t.id })}
                        className="block w-full text-left text-[13px] font-medium leading-snug text-ink"
                      >
                        {t.title}
                      </button>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-ink-3">
                        <span className="flex items-center gap-1.5 truncate">
                          {p && <span className="h-1.5 w-1.5 rounded-full" style={{ background: p.color }} />}
                          <span>{p?.name ?? (t.due ? formatDayHeading(t.due) : tr("Без даты"))}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            haptic("light");
                            useData.getState().toggleTask(t.id);
                          }}
                          className="font-medium text-ink-2 hover:text-ink"
                        >
                          {tr("Готово")}
                        </button>
                      </div>
                    </div>
                  );
                })}
                {col.items.length === 0 && (
                  <div className="py-6 text-center text-[12px] text-ink-3">{tr("Пусто")}</div>
                )}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <>
          {/* Center 5 cols: Search + Task List */}
          <section className="panel col-span-5 rounded-[20px] p-3">
            <div className="mb-2.5 flex items-center gap-2 px-1">
              <label className="tile flex h-9 flex-1 items-center gap-2 rounded-[10px] px-3">
                <Search size={14} className="text-ink-3" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={tr("Фильтр задач...")}
                  className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-3"
                />
              </label>
              <button
                type="button"
                onClick={() => nav.sheet("quickAdd", view === "today" ? { due: today } : {})}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-surface-2 text-ink hover:bg-surface-press"
                aria-label={tr("Новое дело")}
              >
                <Plus size={16} />
              </button>
            </div>

            {filtered.length > 0 ? (
              <div className="divide-y divide-line">
                {filtered.slice(0, 60).map((t) => {
                  const p = t.projectId ? projectMap.get(t.projectId) : undefined;
                  const isSel = selected?.id === t.id;
                  return (
                    <div
                      key={t.id}
                      className={cn(
                        "flex items-center gap-2.5 rounded-[10px] px-2.5 py-2.5 transition-colors",
                        isSel ? "bg-surface-press" : "hover:bg-surface-2/60"
                      )}
                    >
                      <button
                        type="button"
                        aria-label={t.title}
                        onClick={() => {
                          haptic("light");
                          useData.getState().toggleTask(t.id);
                        }}
                        className="grid h-4 w-4 shrink-0 place-items-center rounded-[5px] border"
                        style={{
                          borderColor: p?.color ?? "var(--ink-3)",
                          background: t.done ? p?.color ?? "var(--positive)" : "transparent"
                        }}
                      >
                        {t.done && <Check size={11} className="text-white" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedId(t.id)}
                        onDoubleClick={() => nav.sheet("task", { id: t.id })}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className={cn("truncate text-[13.5px] font-medium", t.done ? "text-ink-3 line-through" : "text-ink")}>
                          {t.title}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11.5px] text-ink-3">
                          {p && (
                            <span className="flex items-center gap-1">
                              <span className="h-1.5 w-1.5 rounded-full" style={{ background: p.color }} />
                              {p.name}
                            </span>
                          )}
                          {t.due && (
                            <span className={cn("tnum", !t.done && t.due < today && "text-negative")}>
                              {formatDayHeading(t.due)}
                              {t.time ? ` · ${t.time}` : ""}
                            </span>
                          )}
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-12 text-center text-[13px] text-ink-3">{tr("Нет задач в этом представлении")}</div>
            )}
          </section>

          {/* Right 4 cols: Sticky Task Detail Inspector */}
          {selected && (
            <aside className="panel sticky top-6 col-span-4 rounded-[20px] p-5">
              {(() => {
                const p = selected.projectId ? projectMap.get(selected.projectId) : undefined;
                return (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-medium text-ink-3">{tr("Свойства задачи")}</span>
                      {p && (
                        <button
                          type="button"
                          onClick={() => nav.push("project", { id: p.id })}
                          className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-0.5 text-[11.5px] font-medium text-ink hover:bg-surface-press"
                        >
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: p.color }} />
                          {p.name}
                        </button>
                      )}
                    </div>

                    <div className={cn("mt-3 text-[16px] font-bold leading-snug text-ink", selected.done && "line-through opacity-60")}>
                      {selected.title}
                    </div>
                    {selected.note && <p className="mt-2 text-[13px] leading-relaxed text-ink-2">{selected.note}</p>}

                    {/* Subtasks if present */}
                    {selected.subtasks && selected.subtasks.length > 0 && (
                      <div className="mt-4 border-t border-line pt-3">
                        <div className="mb-2 text-[11.5px] font-semibold text-ink-3">{tr("Подзадачи")}</div>
                        <div className="space-y-1.5">
                          {selected.subtasks.map((st) => (
                            <div key={st.id} className="flex items-center gap-2 text-[12.5px]">
                              <span
                                className={cn(
                                  "grid h-3.5 w-3.5 shrink-0 place-items-center rounded-[4px] border",
                                  st.done ? "border-positive bg-positive text-white" : "border-line-strong"
                                )}
                              >
                                {st.done && <Check size={9} />}
                              </span>
                              <span className={cn("truncate", st.done ? "text-ink-3 line-through" : "text-ink")}>
                                {st.title}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="mt-4 space-y-2 border-t border-line pt-3 text-[12.5px]">
                      <div className="flex justify-between">
                        <span className="text-ink-3">{tr("Дата")}</span>
                        <span className="font-medium text-ink tnum">
                          {selected.due ? formatDate(selected.due) : tr("Без даты")}
                        </span>
                      </div>
                      {selected.time && (
                        <div className="flex justify-between">
                          <span className="text-ink-3">{tr("Время")}</span>
                          <span className="font-medium text-ink tnum">{selected.time}</span>
                        </div>
                      )}
                      {selected.priority > 0 && (
                        <div className="flex justify-between">
                          <span className="text-ink-3">{tr("Приоритет")}</span>
                          <span className="font-medium text-accent-ink">{"!".repeat(selected.priority)}</span>
                        </div>
                      )}
                    </div>

                    <div className="mt-5 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => nav.sheet("task", { id: selected.id })}
                        className="flex h-9 items-center justify-center gap-1.5 rounded-[10px] bg-[var(--ink)] text-[12.5px] font-semibold text-[var(--bg)] hover:opacity-90"
                      >
                        <Pencil size={13} />
                        <span>{tr("Изменить")}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          haptic("light");
                          useData.getState().toggleTask(selected.id);
                        }}
                        className="flex h-9 items-center justify-center gap-1.5 rounded-[10px] bg-surface-2 text-[12.5px] font-medium text-ink hover:bg-surface-press"
                      >
                        <Check size={14} />
                        <span>{selected.done ? tr("Вернуть") : tr("Выполнить")}</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeTask(selected)}
                      className="mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-[10px] text-[12.5px] font-medium text-negative hover:bg-[var(--accent-soft)]"
                    >
                      <Trash2 size={14} />
                      <span>{tr("Удалить задачу")}</span>
                    </button>
                  </>
                );
              })()}
            </aside>
          )}
        </>
      )}
    </div>
  );
}
