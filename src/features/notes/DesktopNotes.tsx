import { useMemo, useState } from "react";
import { BookOpen, NotebookPen, Pencil, Pin, PinOff, Plus, Search, Trash2, X } from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { dayOf, formatDate, timeOf, todayKey } from "../../lib/dates";
import { useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import type { ID, Note } from "../../store/types";
import { nav } from "../../store/ui";
import { undoable } from "../../store/undo";
import { tr } from "../../i18n/i18n";

type FolderFilter = { kind: "all" } | { kind: "pinned" } | { kind: "journal" } | { kind: "tag"; tag: string };

function stamp(iso: string) {
  const d = dayOf(iso);
  return d === todayKey() ? timeOf(iso) : formatDate(d);
}

export function DesktopNotes() {
  const notes = useData((s) => s.notes);
  const projects = useData((s) => s.projects);
  const today = useToday();

  const [filter, setFilter] = useState<FolderFilter>({ kind: "all" });
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<ID | null>(null);

  const tags = useMemo(() => [...new Set(notes.flatMap((n) => n.tags))].sort(), [notes]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (filter.kind === "pinned") return n.pinned;
        if (filter.kind === "journal") return !!n.journal;
        if (filter.kind === "tag") return n.tags.includes(filter.tag);
        return true;
      })
      .filter(
        (n) =>
          !q ||
          `${n.title} ${n.body} ${n.tags.join(" ")}`.toLowerCase().includes(q)
      )
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
  }, [notes, filter, query]);

  const selected: Note | null = useMemo(
    () => filtered.find((n) => n.id === selectedId) ?? filtered[0] ?? null,
    [filtered, selectedId]
  );

  const createNew = () => {
    const id = useData.getState().addNote({});
    setSelectedId(id);
  };

  const openTodayJournal = () => {
    const id = useData.getState().journalNote(today);
    setFilter({ kind: "journal" });
    setSelectedId(id);
  };

  const updateSelected = (patch: Partial<Note>) => {
    if (!selected) return;
    useData.getState().updateNote(selected.id, patch);
  };

  const removeSelected = () => {
    if (!selected) return;
    const id = selected.id;
    undoable(tr("Заметка удалена"), () => useData.getState().deleteNote(id));
  };

  return (
    <div className="grid grid-cols-12 items-start gap-4 px-4 pb-10">
      {/* Pane 1 (3 cols): Folders & Tags */}
      <aside className="col-span-3 space-y-4">
        <div className="panel rounded-[18px] p-2.5">
          <div className="mb-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={createNew}
              className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[9px] bg-[var(--ink)] text-[12px] font-semibold text-[var(--bg)] hover:opacity-90"
            >
              <Plus size={14} strokeWidth={2.4} />
              <span>{tr("Новая заметка")}</span>
            </button>
            <button
              type="button"
              onClick={openTodayJournal}
              title={tr("Дневник на сегодня")}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] bg-surface-2 text-ink-2 hover:bg-surface-press hover:text-ink"
            >
              <BookOpen size={14} />
            </button>
          </div>

          <div className="space-y-0.5">
            {[
              { id: "all" as const, label: tr("Все заметки"), icon: NotebookPen, count: notes.length },
              { id: "pinned" as const, label: tr("Закреплённые"), icon: Pin, count: notes.filter((n) => n.pinned).length },
              { id: "journal" as const, label: tr("Дневник"), icon: BookOpen, count: notes.filter((n) => n.journal).length }
            ].map((item) => {
              const active = filter.kind === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter({ kind: item.id })}
                  className={cn(
                    "flex h-8 w-full items-center gap-2 rounded-[9px] px-2.5 text-[12.5px] font-medium transition-colors",
                    active ? "bg-surface-press text-ink" : "text-ink-2 hover:bg-surface-2 hover:text-ink"
                  )}
                >
                  <item.icon size={14} className={active ? "text-ink" : "text-ink-3"} />
                  <span className="flex-1 truncate text-left">{item.label}</span>
                  <span className="text-[11px] text-ink-3 tnum">{item.count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {tags.length > 0 && (
          <div className="panel rounded-[18px] p-3">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-3">{tr("Теги")}</div>
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tg) => {
                const active = filter.kind === "tag" && filter.tag === tg;
                return (
                  <button
                    key={tg}
                    type="button"
                    onClick={() => setFilter(active ? { kind: "all" } : { kind: "tag", tag: tg })}
                    className={cn(
                      "rounded-md px-2 py-1 text-[11.5px] font-medium transition-colors",
                      active ? "bg-[var(--ink)] text-[var(--bg)]" : "bg-surface-2 text-ink-2 hover:text-ink"
                    )}
                  >
                    #{tg}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </aside>

      {/* Pane 2 (3 cols): Search + Note List */}
      <section className="panel col-span-3 rounded-[18px] p-2.5">
        <label className="tile mb-2 flex h-8 items-center gap-2 rounded-[9px] px-2.5">
          <Search size={13} className="shrink-0 text-ink-3" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr("Поиск...")}
            className="h-full min-w-0 flex-1 bg-transparent text-[12.5px] text-ink outline-none placeholder:text-ink-3"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} className="text-ink-3 hover:text-ink">
              <X size={12} />
            </button>
          )}
        </label>

        {filtered.length > 0 ? (
          <div className="max-h-[620px] space-y-1 overflow-y-auto">
            {filtered.map((n) => {
              const isSel = selected?.id === n.id;
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setSelectedId(n.id)}
                  className={cn(
                    "block w-full rounded-[11px] px-2.5 py-2.5 text-left transition-colors",
                    isSel ? "bg-surface-press ring-1 ring-inset ring-[var(--line-strong)]" : "hover:bg-surface-2/70"
                  )}
                >
                  <div className="flex items-center gap-1.5">
                    {n.pinned && <Pin size={11} className="shrink-0 text-accent-ink" />}
                    <span className="truncate text-[13px] font-semibold text-ink">
                      {n.title || tr("Без названия")}
                    </span>
                  </div>
                  {n.body && (
                    <div className="mt-0.5 line-clamp-2 text-[11.5px] text-ink-3">{n.body}</div>
                  )}
                  <div className="mt-1 text-[10.5px] text-ink-3 tnum">{stamp(n.updatedAt)}</div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="py-12 text-center text-[12.5px] text-ink-3">{tr("Заметок нет")}</div>
        )}
      </section>

      {/* Pane 3 (6 cols): Inline Autosaving Editor */}
      <section className="panel col-span-6 flex min-h-[540px] flex-col rounded-[20px] p-5">
        {selected ? (
          <>
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-line pb-3">
              <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-ink-3">
                <span>{tr("Обновлено")}: {stamp(selected.updatedAt)}</span>
                {selected.links.map((l) => {
                  const p = l.type === "project" ? projectMap.get(l.id) : undefined;
                  if (!p) return null;
                  return (
                    <button
                      key={`${l.type}-${l.id}`}
                      type="button"
                      onClick={() => nav.push("project", { id: p.id })}
                      className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-ink hover:bg-surface-press"
                    >
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: p.color }} />
                      {p.name}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label={selected.pinned ? tr("Открепить") : tr("Закрепить")}
                  onClick={() => updateSelected({ pinned: !selected.pinned })}
                  className="grid h-8 w-8 place-items-center rounded-[8px] text-ink-2 hover:bg-surface-2 hover:text-ink"
                >
                  {selected.pinned ? <PinOff size={15} /> : <Pin size={15} />}
                </button>
                <button
                  type="button"
                  onClick={() => nav.push("note", { id: selected.id })}
                  className="flex h-8 items-center gap-1 rounded-[8px] bg-surface-2 px-2.5 text-[12px] font-medium text-ink hover:bg-surface-press"
                >
                  <Pencil size={13} />
                  <span>{tr("Полный редактор")}</span>
                </button>
                <button
                  type="button"
                  aria-label={tr("Удалить заметку")}
                  onClick={removeSelected}
                  className="grid h-8 w-8 place-items-center rounded-[8px] text-ink-3 hover:bg-[var(--accent-soft)] hover:text-negative"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            <input
              value={selected.title}
              onChange={(e) => updateSelected({ title: e.target.value })}
              placeholder={tr("Заголовок заметки")}
              className="w-full bg-transparent font-display text-[22px] font-bold tracking-[-0.02em] text-ink outline-none placeholder:text-ink-3"
            />

            <textarea
              value={selected.body}
              onChange={(e) => updateSelected({ body: e.target.value })}
              placeholder={tr("Начните писать... Автосохранение работает мгновенно.")}
              className="mt-3 min-h-[380px] w-full flex-1 resize-none bg-transparent text-[14px] leading-relaxed text-ink outline-none placeholder:text-ink-3"
            />
          </>
        ) : (
          <div className="my-auto text-center">
            <div className="text-[14px] text-ink-3">{tr("Выберите заметку или создайте новую")}</div>
            <button
              type="button"
              onClick={createNew}
              className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-[var(--ink)] px-3.5 text-[13px] font-semibold text-[var(--bg)]"
            >
              <Plus size={15} />
              <span>{tr("Новая заметка")}</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
