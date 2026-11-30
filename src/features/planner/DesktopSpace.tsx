import { useMemo, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  NotebookPen,
  Pencil,
  Plus,
  ReceiptText
} from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { formatDate, formatDayHeading } from "../../lib/dates";
import { haptic } from "../../lib/haptics";
import { toBase } from "../../lib/finance";
import { compareByDue, compareTasks, projectStats } from "../../lib/tasks";
import { useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import type { ID, Project } from "../../store/types";
import { nav } from "../../store/ui";
import { IconChip } from "../../ui/primitives";
import { Money } from "../../ui/Money";
import { tr } from "../../i18n/i18n";

type SpaceTab = "overview" | "tasks" | "kanban" | "notes" | "finance";

export function DesktopSpace({ project }: { project: Project }) {
  const id = project.id;
  const tasks = useData((s) => s.tasks);
  const notes = useData((s) => s.notes);
  const transactions = useData((s) => s.transactions);
  const wallets = useData((s) => s.wallets);
  const settings = useData((s) => s.settings);
  const today = useToday();
  const base = settings.baseCurrency;

  const [tab, setTab] = useState<SpaceTab>("overview");
  const [selectedTaskId, setSelectedTaskId] = useState<ID | null>(null);

  const ownTasks = useMemo(() => tasks.filter((t) => t.projectId === id), [tasks, id]);
  const openTasks = useMemo(() => ownTasks.filter((t) => !t.done).sort(compareByDue), [ownTasks]);
  const doneTasks = useMemo(
    () => ownTasks.filter((t) => t.done).sort((a, b) => (b.doneAt ?? "").localeCompare(a.doneAt ?? "")),
    [ownTasks]
  );
  const todayTasks = useMemo(() => openTasks.filter((t) => t.due && t.due <= today), [openTasks, today]);
  const backlogTasks = useMemo(() => openTasks.filter((t) => !t.due || t.due > today).sort(compareTasks), [openTasks, today]);

  const linkedNotes = useMemo(
    () => notes.filter((n) => n.links.some((l) => l.type === "project" && l.id === id)),
    [notes, id]
  );

  const tagKey = project.name.trim().toLowerCase();
  const spaceTxs = useMemo(() => {
    return transactions
      .filter((t) => {
        const hasTag = t.tags.some((tg) => tg.trim().toLowerCase() === tagKey);
        const inNote = (t.note ?? "").toLowerCase().includes(tagKey);
        return hasTag || inNote;
      })
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [transactions, tagKey]);

  const financeTotals = useMemo(() => {
    const wCur = new Map(wallets.map((w) => [w.id, w.currency]));
    let income = 0;
    let expense = 0;
    for (const t of spaceTxs) {
      if (t.kind !== "income" && t.kind !== "expense") continue;
      const cur = (t.walletId && wCur.get(t.walletId)) || base;
      const v = toBase(t.amount, cur, settings) ?? 0;
      if (t.kind === "income") income += v;
      else expense += v;
    }
    return { income, expense, net: income - expense };
  }, [spaceTxs, wallets, settings, base]);

  const st = projectStats(project, tasks, today);
  const totalCount = st.open + st.done;
  const pct = totalCount > 0 ? Math.round(st.progress * 100) : 0;

  const selectedTask = useMemo(
    () => ownTasks.find((t) => t.id === selectedTaskId) ?? openTasks[0] ?? null,
    [ownTasks, openTasks, selectedTaskId]
  );

  const tabs: Array<{ id: SpaceTab; label: string; count?: number }> = [
    { id: "overview", label: tr("Обзор") },
    { id: "tasks", label: tr("Задачи"), count: openTasks.length },
    { id: "kanban", label: "Kanban" },
    { id: "notes", label: tr("Заметки"), count: linkedNotes.length },
    { id: "finance", label: tr("Финансы"), count: spaceTxs.length || undefined }
  ];

  const createLinkedNote = () => {
    const nid = useData.getState().addNote({ links: [{ type: "project", id }] });
    nav.push("note", { id: nid, isNew: true });
  };

  return (
    <div className="px-6 pb-10 pt-6">
      {/* Space Header */}
      <header className="mb-5">
        <button
          type="button"
          onClick={() => nav.pop()}
          className="mb-2 inline-flex items-center gap-1 text-[12px] font-medium text-ink-3 hover:text-ink"
        >
          <ChevronLeft size={14} />
          <span>{tr("Пространства")}</span>
        </button>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <IconChip name={project.icon} color={project.color} size={46} />
            <div>
              <h1 className="font-display text-[26px] font-bold leading-tight tracking-[-0.03em] text-ink">
                {project.name}
              </h1>
              <p className="mt-0.5 text-[13px] text-ink-2">
                {project.note || (project.deadline ? tr("Срок до {0}", formatDate(project.deadline, { long: true })) : tr("Модульное пространство ARDESSA"))}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={createLinkedNote}
              className="flex h-9 items-center gap-1.5 rounded-[10px] bg-surface-2 px-3 text-[12.5px] font-medium text-ink-2 transition-colors hover:bg-surface-press hover:text-ink"
            >
              <NotebookPen size={14} />
              <span>{tr("Заметка")}</span>
            </button>
            <button
              type="button"
              onClick={() => nav.sheet("project", { editId: id })}
              className="flex h-9 items-center gap-1.5 rounded-[10px] bg-surface-2 px-3 text-[12.5px] font-medium text-ink-2 transition-colors hover:bg-surface-press hover:text-ink"
            >
              <Pencil size={14} />
              <span>{tr("Настроить")}</span>
            </button>
            <button
              type="button"
              onClick={() => nav.sheet("quickAdd", { projectId: id })}
              className="flex h-9 items-center gap-1.5 rounded-[10px] bg-[var(--ink)] px-3.5 text-[13px] font-semibold text-[var(--bg)] transition-opacity hover:opacity-90"
            >
              <Plus size={15} strokeWidth={2.4} />
              <span>{tr("Новая задача")}</span>
            </button>
          </div>
        </div>

        {/* Modular Tabs */}
        <div className="mt-5 flex items-center gap-1 border-b border-line">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "relative flex items-center gap-1.5 px-3.5 py-2.5 text-[13px] font-medium transition-colors",
                tab === t.id ? "text-ink" : "text-ink-3 hover:text-ink-2"
              )}
            >
              <span>{t.label}</span>
              {t.count !== undefined && t.count > 0 && (
                <span className="rounded-full bg-surface-2 px-1.5 py-0.5 text-[10.5px] font-semibold text-ink-2 tnum">
                  {t.count}
                </span>
              )}
              {tab === t.id && (
                <span
                  className="absolute inset-x-2 bottom-0 h-[2px] rounded-full"
                  style={{ background: project.color }}
                />
              )}
            </button>
          ))}
        </div>
      </header>

      {/* TAB: OVERVIEW */}
      {tab === "overview" && (
        <div className="space-y-5">
          {/* 3 KPI Cards */}
          <div className="grid grid-cols-12 gap-4">
            <div className="panel col-span-4 rounded-[18px] p-4">
              <div className="text-[12px] font-medium text-ink-2">{tr("Задачи")}</div>
              <div className="mt-1.5 text-[26px] font-bold leading-none tracking-[-0.025em] text-ink tnum">
                {st.done} <span className="text-[18px] font-medium text-ink-3">/ {totalCount}</span>
              </div>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--line)]">
                <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: project.color }} />
              </div>
            </div>

            <div className="panel col-span-4 rounded-[18px] p-4">
              <div className="text-[12px] font-medium text-ink-2">{tr("Финансы пространства")}</div>
              <div className="mt-1.5 text-[26px] font-bold leading-none tracking-[-0.025em] tnum">
                <Money
                  value={financeTotals.net}
                  currency={base}
                  sign="always"
                  privacy
                  className={financeTotals.net >= 0 ? "text-positive" : "text-ink"}
                />
              </div>
              <div className="mt-2 text-[11.5px] text-ink-3 tnum">
                {spaceTxs.length > 0
                  ? `${tr("Доходы")}: ${spaceTxs.length} ${tr("зап.")}`
                  : tr("Отметьте операции тегом #{0}", project.name)}
              </div>
            </div>

            <div className="panel col-span-4 rounded-[18px] p-4">
              <div className="text-[12px] font-medium text-ink-2">{tr("Знания и заметки")}</div>
              <div className="mt-1.5 text-[26px] font-bold leading-none tracking-[-0.025em] text-ink tnum">
                {linkedNotes.length}
              </div>
              <button
                type="button"
                onClick={createLinkedNote}
                className="mt-2 text-[12px] font-medium text-ink-2 hover:text-ink"
              >
                + {tr("Создать заметку")}
              </button>
            </div>
          </div>

          {/* Active Tasks + Linked Notes */}
          <div className="grid grid-cols-12 items-start gap-5">
            <section className="panel col-span-7 rounded-[20px] p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[15px] font-semibold text-ink">{tr("Активные задачи")}</h2>
                <button type="button" onClick={() => setTab("tasks")} className="text-[12px] text-ink-2 hover:text-ink">
                  {tr("Все задачи")} →
                </button>
              </div>
              {openTasks.length > 0 ? (
                <div className="divide-y divide-line">
                  {openTasks.slice(0, 6).map((t) => (
                    <div key={t.id} className="flex items-center gap-3 py-2.5">
                      <button
                        type="button"
                        aria-label={t.title}
                        onClick={() => {
                          haptic("light");
                          useData.getState().toggleTask(t.id);
                        }}
                        className="grid h-4 w-4 shrink-0 place-items-center rounded-[5px] border transition-colors hover:bg-surface-2"
                        style={{ borderColor: project.color }}
                      />
                      <button
                        type="button"
                        onClick={() => nav.sheet("task", { id: t.id })}
                        className="min-w-0 flex-1 truncate text-left text-[13.5px] font-medium text-ink hover:opacity-80"
                      >
                        {t.title}
                      </button>
                      {t.due && (
                        <span className="shrink-0 text-[12px] text-ink-3 tnum">
                          {formatDayHeading(t.due)}
                          {t.time ? ` · ${t.time}` : ""}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center text-[13px] text-ink-3">{tr("Все задачи выполнены!")}</div>
              )}
            </section>

            <section className="panel col-span-5 rounded-[20px] p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-[15px] font-semibold text-ink">{tr("Заметки и документы")}</h2>
                <button type="button" onClick={createLinkedNote} className="text-[12px] text-ink-2 hover:text-ink">
                  + {tr("Добавить")}
                </button>
              </div>
              {linkedNotes.length > 0 ? (
                <div className="space-y-2">
                  {linkedNotes.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => nav.push("note", { id: n.id })}
                      className="flex w-full items-center justify-between gap-2 rounded-[12px] bg-surface-2/60 px-3 py-2.5 text-left transition-colors hover:bg-surface-press"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-medium text-ink">{n.title || tr("Без названия")}</div>
                        {n.body && <div className="mt-0.5 truncate text-[11.5px] text-ink-3">{n.body.slice(0, 70)}</div>}
                      </div>
                      <ChevronRight size={14} className="shrink-0 text-ink-3" />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center text-[13px] text-ink-3">
                  {tr("Привяжите заметки к пространству, чтобы держать документацию рядом с задачами.")}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB: TASKS (Master-Detail) */}
      {tab === "tasks" && (
        <div className="grid grid-cols-12 items-start gap-5">
          <section className="panel col-span-8 rounded-[20px] p-4">
            <div className="divide-y divide-line">
              {[...openTasks, ...doneTasks.slice(0, 10)].map((t) => {
                const isSel = selectedTask?.id === t.id;
                return (
                  <div
                    key={t.id}
                    className={cn(
                      "flex items-center gap-3 rounded-[10px] px-3 py-2.5 transition-colors",
                      isSel ? "bg-surface-press" : "hover:bg-surface-2/60"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        haptic("light");
                        useData.getState().toggleTask(t.id);
                      }}
                      className="grid h-4 w-4 shrink-0 place-items-center rounded-[5px] border"
                      style={{
                        borderColor: project.color,
                        background: t.done ? project.color : "transparent"
                      }}
                    >
                      {t.done && <Check size={11} className="text-white" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedTaskId(t.id)}
                      onDoubleClick={() => nav.sheet("task", { id: t.id })}
                      className={cn(
                        "min-w-0 flex-1 truncate text-left text-[13.5px] font-medium",
                        t.done ? "text-ink-3 line-through" : "text-ink"
                      )}
                    >
                      {t.title}
                    </button>
                    {t.due && <span className="text-[12px] text-ink-3 tnum">{formatDayHeading(t.due)}</span>}
                  </div>
                );
              })}
            </div>
          </section>

          {selectedTask && (
            <aside className="panel sticky top-6 col-span-4 rounded-[20px] p-5">
              <div className="text-[12px] font-medium text-ink-3">{tr("Детали задачи")}</div>
              <div className="mt-1.5 text-[16px] font-bold text-ink">{selectedTask.title}</div>
              {selectedTask.note && <p className="mt-2 text-[13px] text-ink-2">{selectedTask.note}</p>}
              <div className="mt-4 space-y-2 border-t border-line pt-3 text-[12.5px]">
                <div className="flex justify-between">
                  <span className="text-ink-3">{tr("Срок")}</span>
                  <span className="font-medium text-ink">{selectedTask.due ? formatDate(selectedTask.due) : tr("Без даты")}</span>
                </div>
                {selectedTask.time && (
                  <div className="flex justify-between">
                    <span className="text-ink-3">{tr("Время")}</span>
                    <span className="font-medium text-ink tnum">{selectedTask.time}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-ink-3">{tr("Статус")}</span>
                  <span className="font-medium text-ink">{selectedTask.done ? tr("Выполнено") : tr("В работе")}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => nav.sheet("task", { id: selectedTask.id })}
                className="mt-5 flex h-9 w-full items-center justify-center rounded-[10px] bg-[var(--ink)] text-[12.5px] font-semibold text-[var(--bg)] hover:opacity-90"
              >
                {tr("Редактировать задачу")}
              </button>
            </aside>
          )}
        </div>
      )}

      {/* TAB: KANBAN */}
      {tab === "kanban" && (
        <div className="grid grid-cols-3 gap-4">
          {[
            { title: tr("В планах"), items: backlogTasks, tone: "var(--ink-3)" },
            { title: tr("Сегодня и срочно"), items: todayTasks, tone: project.color },
            { title: tr("Готово"), items: doneTasks.slice(0, 12), tone: "var(--positive)" }
          ].map((col) => (
            <section key={col.title} className="panel rounded-[18px] p-3.5">
              <div className="mb-3 flex items-center justify-between px-1">
                <div className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                  <span className="h-2 w-2 rounded-full" style={{ background: col.tone }} />
                  <span>{col.title}</span>
                </div>
                <span className="text-[12px] text-ink-3 tnum">{col.items.length}</span>
              </div>
              <div className="space-y-2">
                {col.items.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-[12px] bg-surface-2/75 p-3 transition-colors hover:bg-surface-press"
                  >
                    <button
                      type="button"
                      onClick={() => nav.sheet("task", { id: t.id })}
                      className={cn(
                        "block w-full text-left text-[13px] font-medium leading-snug",
                        t.done ? "text-ink-3 line-through" : "text-ink"
                      )}
                    >
                      {t.title}
                    </button>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-ink-3">
                      <span>{t.due ? formatDayHeading(t.due) : tr("Без даты")}</span>
                      <button
                        type="button"
                        onClick={() => useData.getState().toggleTask(t.id)}
                        className="font-medium text-ink-2 hover:text-ink"
                      >
                        {t.done ? tr("Вернуть") : tr("Готово")}
                      </button>
                    </div>
                  </div>
                ))}
                {col.items.length === 0 && (
                  <div className="py-6 text-center text-[12px] text-ink-3">{tr("Пусто")}</div>
                )}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* TAB: NOTES */}
      {tab === "notes" && (
        <div className="grid grid-cols-3 gap-4">
          {linkedNotes.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => nav.push("note", { id: n.id })}
              className="panel flex min-h-[140px] flex-col justify-between rounded-[18px] p-4 text-left transition-colors hover:bg-surface-press"
            >
              <div>
                <div className="text-[14.5px] font-semibold text-ink">{n.title || tr("Без названия")}</div>
                <p className="mt-1.5 line-clamp-3 text-[12.5px] text-ink-2">{n.body || tr("Пустая заметка")}</p>
              </div>
              <div className="text-[11px] text-ink-3">{formatDate(n.updatedAt.slice(0, 10))}</div>
            </button>
          ))}
          <button
            type="button"
            onClick={createLinkedNote}
            className="flex min-h-[140px] flex-col items-center justify-center gap-2 rounded-[18px] border border-dashed border-line-strong text-[13px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <Plus size={18} />
            <span>{tr("Новая заметка")}</span>
          </button>
        </div>
      )}

      {/* TAB: FINANCE */}
      {tab === "finance" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-6 text-[13px] tnum">
              <span>
                <span className="text-ink-3">{tr("Доходы")}: </span>
                <Money value={financeTotals.income} currency={base} className="font-semibold text-positive" />
              </span>
              <span>
                <span className="text-ink-3">{tr("Расходы")}: </span>
                <Money value={financeTotals.expense} currency={base} className="font-semibold text-ink" />
              </span>
            </div>
            <button
              type="button"
              onClick={() => nav.sheet("composer", { kind: "expense", note: project.name })}
              className="flex h-9 items-center gap-1.5 rounded-[10px] bg-surface-2 px-3 text-[12.5px] font-medium text-ink hover:bg-surface-press"
            >
              <ReceiptText size={14} />
              <span>{tr("Записать операцию")}</span>
            </button>
          </div>
          {spaceTxs.length > 0 ? (
            <div className="panel divide-y divide-line rounded-[18px]">
              {spaceTxs.slice(0, 20).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => nav.sheet("tx", { id: t.id })}
                  className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-surface-2/60"
                >
                  <div>
                    <div className="text-[13.5px] font-medium text-ink">{t.note || tr("Операция")}</div>
                    <div className="text-[11.5px] text-ink-3">{formatDate(t.date.slice(0, 10))}</div>
                  </div>
                  <Money
                    value={t.kind === "income" ? t.amount : -t.amount}
                    currency={base}
                    sign="always"
                    className={cn("text-[13.5px] font-semibold tnum", t.kind === "income" ? "text-positive" : "text-ink")}
                  />
                </button>
              ))}
            </div>
          ) : (
            <div className="panel rounded-[18px] py-12 text-center text-[13px] text-ink-3">
              {tr("Операции с тегом #{0} или упоминанием «{0}» появятся здесь автоматически.", project.name)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
