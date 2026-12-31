import { DateMark, Facet } from "../../ui/Facet";
import { usePrivateText } from "../../ui/privateText";
import { DateField } from "../../ui/DateField";
import "./journal.css";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { OpticalGlyph } from "../../ui/OpticalGlyph";
import { BookOpen, ChevronDown, ChevronRight, ListChecks, ListPlus, NotebookPen, Pin, PinOff, Plus, Search, Trash2, X } from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { addDays, diffDays, WEEKDAYS_SHORT, WEEKDAYS_LONG, capitalize, dayOf, formatDate, formatDayHeading, nowISO, parseDay, pluralN, timeOf, todayKey, weekdayIndex } from "../../lib/dates";
import { haptic } from "../../lib/haptics";
import { useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import type { EntityLink, ID, LinkType, Note } from "../../store/types";
import { nav, useUI } from "../../store/ui";
import { undoable } from "../../store/undo";
import { LifeScreen as Screen } from "../planner/LifeScreen";
import { spring } from "../../ui/motion";
import { EmptyState, IconButton, Button } from "../../ui/primitives";
import { TagInput } from "../../ui/TagInput";
import { Sheet, useSheet } from "../../ui/Sheet";
import { Checklist } from "../planner/TaskSheet";
import { usePhotoUrl } from "../transactions/Photos";
import { RichEditor } from "./RichEditor";
import { moveChecklist } from "./toTasks";
import { photoIdsOf } from "../../lib/richText";
import { tr } from "../../i18n/i18n";

function stamp(iso: string) {
  const d = dayOf(iso);
  return d === todayKey() ? timeOf(iso) : formatDate(d);
}

function journalTitle(day: string): string {
  return capitalize(WEEKDAYS_LONG[weekdayIndex(day)]) + ", " + formatDate(day, {long:true, year:"auto"});
}

/** Creates an empty note and opens it. */
export function createNote(init?: Partial<Note>) {
  const id = useData.getState().addNote(init);
  nav.push("note", { id, isNew: true });
}

/** Empty days stay local to the editor until the first edit. */
export function openJournal(day: string) {
  const existing = useData.getState().notes.find(n => n.journal === day);
  nav.push("note", existing ? { id: existing.id } : { id: "day-" + day, draftDay: day, isNew: true });
}

/** Card and header tints: the planner's magenta first, then the app's own colours */
export const NOTE_COLORS = ["#e440d4", "#a678ff", "#fa0717", "#4f8cff", "#3cc896", "#f0b14e"] as const;
const FONTS: Array<{ id: NonNullable<Note["font"]>; label: string; cls: string }> = [
  { id: "sans", label: "Aa", cls: "" },
  { id: "serif", label: "Aa", cls: "font-serif" },
  { id: "mono", label: "Aa", cls: "font-mono" }
];

export type Filter = { kind: "all" } | { kind: "journal" } | { kind: "tag"; tag: string };

/** Day navigation previews entries, creating one only when the user asks to write. */
function JournalDays({ notes, today }: { notes: Note[]; today:string }) {
  const display = usePrivateText();
  const [picked, setPicked] = useState<string>();
  const day = picked && picked < today ? picked : today;
  const recent = addDays(today,-6);
  const end = addDays(today, -7 * Math.floor(diffDays(today,day)/7));
  const entries = useMemo(() => new Map(notes.filter(n => n.journal).map(n => [n.journal!, n])), [notes]);
  const entry = entries.get(day);
  const preview = entry?.body.trim().split("\n", 1)[0] || entry?.checklist?.find(c => c.title.trim())?.title;
  return <section className="diary-days" aria-label={tr("Дневник")}>
    <header>
      <h2 className="text-headline font-semibold">
        <Facet name="diary" size={34}/>{tr("Дневник")}
      </h2>
      <DateField label={tr("Дневник") + " · " + tr("Дата")} value={day} min="0100-01-07" max={today}
        onChange={d => { if (d >= "0100-01-07" && d <= today && d.length===10) setPicked(d); }} />
    </header>
    <div className="diary-week">
      {Array.from({length:7},(_,i) => {
        const d = addDays(end, i - 6);
        return <button type="button" key={d} aria-current={d===today ? "date" : undefined} aria-pressed={d===day}
          aria-label={journalTitle(d) + (entries.has(d) ? " · " + tr("Изменить") : "")}
          data-entry={entries.has(d)} onClick={() => setPicked(d)}>
          <span>{WEEKDAYS_SHORT[weekdayIndex(d)]}</span>
          <b>{parseDay(d).getDate()}</b>
        </button>;
      })}
    </div>
    <footer>
      <button type="button" className="diary-open" onClick={()=>openJournal(day)}>
        <span className="min-w-0 flex-1">
          <span className="block text-subhead font-semibold">{formatDayHeading(day)} · {entry ? tr("Изменить") : tr("Записать")}</span>
          {preview && <span className="mt-1 block truncate text-footnote text-ink-2">{display(preview)}</span>}
        </span>
        <span className="diary-action">{entry ? <ChevronRight size={17}/> : <Plus size={18}/>}</span>
      </button>
      {day < recent && <button type="button" onClick={()=>setPicked(undefined)}>{tr("Сегодня")}</button>}
    </footer>
  </section>;
}

export function NotesView({memory}:{memory?: React.MutableRefObject<{q:string; filter:Filter}>}) {
  const notes = useData((s) => s.notes);
  const today = useToday();
  const [q, setQ] = useState(memory?.current.q ?? "");
  const [filter, setFilter] = useState<Filter>(memory?.current.filter ?? {kind:"all"});
  useEffect(() => {
    if (memory) memory.current = {q, filter};
  }, [q, filter, memory]);
  const tags = useMemo(() => [...new Set(notes.flatMap((n) => n.tags))].sort(), [notes]);
  const hasJournal = notes.some((n) => n.journal);
  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return notes
      .filter((n) => (filter.kind === "journal" ? !!n.journal : filter.kind === "tag" ? n.tags.includes(filter.tag) : true))
      .filter((n) => !query || `${n.journal ? journalTitle(n.journal) + " " + n.journal : ""} ${n.title} ${n.body} ${n.tags.join(" ")} ${(n.checklist ?? []).map((c) => c.title).join(" ")}`.toLowerCase().includes(query))
      .sort((a, b) => filter.kind === "journal" ? b.journal!.localeCompare(a.journal!) :
        Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
  }, [notes, q, filter]);
  useEffect(() => {
    if ((filter.kind === "tag" && !tags.includes(filter.tag)) || (filter.kind === "journal" && !hasJournal)) setFilter({kind:"all"});
  }, [tags, filter, hasJournal]);
  const display = usePrivateText();

  return (
    <div>
      <div className="px-4">
        <label className="mt-3 af-life-notes-search flex h-11 items-center gap-2 rounded-sm tile px-3">
          <OpticalGlyph name="search" size={18} className="text-ink-2" />
          <input aria-label={tr("Поиск по заметкам")} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Поиск по заметкам")} className="h-full min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-ink-3" />
          {q && (
            <button type="button" aria-label={tr("Очистить")} onClick={() => setQ("")} className="grid h-6 w-6 place-items-center rounded-full bg-ink-4 text-ink-inverse">
              <X size={13} strokeWidth={3} />
            </button>
          )}
        </label>
      </div>

      {!q.trim() && filter.kind !== "tag" && <JournalDays notes={notes} today={today} />}

      {(tags.length > 0 || hasJournal) && (
        <div className="scroll-x mt-3 flex gap-2 px-4">
          <FilterChip on={filter.kind === "all"} onClick={() => setFilter({ kind: "all" })}>{tr("Все")}</FilterChip>
          {hasJournal && (
            <FilterChip on={filter.kind === "journal"} onClick={() => setFilter({ kind: "journal" })}>{tr("Дневник")}</FilterChip>
          )}
          {tags.map((t) => (
            <FilterChip key={t} on={filter.kind === "tag" && filter.tag === t} onClick={() => setFilter(filter.kind === "tag" && filter.tag === t ? { kind: "all" } : { kind: "tag", tag: t })}>
              #{display(t)}
            </FilterChip>
          ))}
        </div>
      )}

      {notes.length === 0 ? (
        <EmptyState
          icon={NotebookPen}
          title={tr("Записывайте, чтобы не держать в голове")}
          text={tr("Идеи, списки покупок, договорённости, планы на поездку. Пункты чек-листа превращаются в дела одной кнопкой.")}
          action={
            <Button size="md" icon={Plus} onClick={() => createNote()}>{tr("Новая заметка")}</Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState icon={Search} title={tr("Ничего не найдено")} />
      ) : (
        <div className="personal-notes mt-4 columns-2 gap-2.5 px-4 lg:columns-3">
          {filtered.map((n, i) => (
            <NoteCard key={n.id} note={n} index={i} />
          ))}
        </div>
      )}
    </div>
  );
}

function FilterChip({ on, children, onClick }: { on: boolean; children: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" data-note-filter aria-pressed={on} onClick={onClick} className={cn("h-8 shrink-0 rounded-full px-3 text-subhead font-medium transition-colors", on ? "bg-[var(--plan)] text-white shadow-[0_6px_18px_-8px_var(--plan)]" : "tile text-ink-2")}>
      {children}
    </button>
  );
}

function NoteCover({ id }: { id: string }) {
  const url = usePhotoUrl(id);
  return <div className="-mx-3.5 -mt-3.5 mb-2.5 h-[104px] overflow-hidden rounded-t-[20px] bg-surface-3">{url && <img src={url} alt="" className="h-full w-full object-cover" draggable={false} />}</div>;
}

function NoteCard({ note: n, index }: { note: Note; index: number }) {
  const display = usePrivateText();
  const animate = useOpticalMotion();
  const list = n.checklist ?? [];
  const done = list.filter((c) => c.done).length;
  const cover = photoIdsOf(n.html)[0];
  const tint = n.color ?? (n.journal ? "var(--plan)" : undefined);
  return (
    <motion.button
      type="button"
      data-featured={n.pinned || undefined}
      initial={animate ? { opacity: 0, y: 6 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 10) * 0.025, duration: 0.24 }}
      whileTap={animate ? { scale: 0.98 } : undefined}
      onClick={() => nav.push("note", { id: n.id })}
      className="af-life-note panel relative mb-2.5 block w-full break-inside-avoid overflow-hidden rounded-[22px] p-3.5 text-left"
      style={tint ? ({ ["--k" as string]: tint } as React.CSSProperties) : undefined}
    >
      {tint && <span aria-hidden className="note-tab" />}
      <div className="relative">
        {cover && <NoteCover id={cover} />}
        {n.pinned && <p className="personal-kicker"><Pin aria-hidden size={13} className="fill-current"/>{tr("Закреплено")}</p>}
        {n.journal && (
          <div className="mb-1 flex items-center gap-1.5 text-caption font-medium text-[var(--plan)]">
            <BookOpen size={12} strokeWidth={2.2} />{tr("Дневник")}</div>
        )}
        <div className="flex items-start gap-1.5">
          <span className="line-clamp-2 min-w-0 flex-1 text-callout font-semibold text-ink">{n.journal ? journalTitle(n.journal) : display(n.title) || tr("Без названия")}</span>
        </div>
        {n.body && <p className={cn("mt-1 whitespace-pre-line text-footnote text-ink-2", cover ? "line-clamp-3" : "line-clamp-6", n.font === "serif" && "font-serif", n.font === "mono" && "font-mono")}>{display(n.body)}</p>}
        {list.length > 0 && (
          <div className="note-items mt-2 flex flex-col gap-1">
            {list.slice(0, 4).map((c) => (
              <div key={c.id} className="flex items-center gap-1.5 text-footnote">
                <span className={cn("note-mark shrink-0 rounded-[5px] border", c.done ? "border-positive bg-positive" : "border-ink-3")} />
                <span className={cn("truncate", c.done ? "text-ink-3 line-through" : "text-ink-2")}>{display(c.title)}</span>
              </div>
            ))}
            {list.length > 4 && <div className="text-caption text-ink-3">{tr("и ещё")}{" "}{list.length - 4}</div>}
          </div>
        )}
        <div className="note-info mt-2.5 flex items-center gap-2 text-caption text-ink-3">
          <span>{stamp(n.updatedAt)}</span>
          {list.length > 0 && (
            <span className="flex items-center gap-1">
              <ListChecks size={11} />
              {done}/{list.length}
            </span>
          )}
          {n.tags.slice(0, 2).map((t) => (
            <span key={t} className="truncate">
              #{display(t)}
            </span>
          ))}
        </div>
      </div>
    </motion.button>
  );
}

/** Kept for the «Ещё» stack and old links. */
export function NotesScreen() {
  return (
    <Screen title={tr("Заметки")} large actions={<IconButton icon={Plus} label={tr("Новая заметка")} onClick={() => createNote()} />}>
      <NotesView />
    </Screen>
  );
}

/* ------------------------------------------------------------------ */
/*  Editor                                                             */
/* ------------------------------------------------------------------ */

function useLinkLabel() {
  const goals = useData((s) => s.goals);
  const tasks = useData((s) => s.tasks);
  const plans = useData((s) => s.plans);
  const debts = useData((s) => s.debts);
  const projects = useData((s) => s.projects);
  return (l: EntityLink): string | null => {
    if (l.type === "goal") return goals.find((x) => x.id === l.id)?.name ?? null;
    if (l.type === "task") return tasks.find((x) => x.id === l.id)?.title ?? null;
    if (l.type === "plan") return plans.find((x) => x.id === l.id)?.title ?? null;
    if (l.type === "project") return projects.find((x) => x.id === l.id)?.name ?? null;
    return debts.find((x) => x.id === l.id)?.counterparty ?? null;
  };
}

const LINK_KIND: Record<LinkType, string> = { project: tr("Список"), task: tr("Дело"), goal: tr("Цель"), plan: tr("План"), debt: tr("Долг") };

function editorOpen(id: ID, day?: string) {
  return Object.values(useUI.getState().stacks).some(stack => stack.some(route =>
    route.name === "note" && (route.params?.id === id || (day && route.params?.draftDay === day))));
}

export function NoteEditor({ id, isNew, draftDay }: { id: ID; isNew?: boolean; draftDay?: string }) {
  const [picked, setPicked] = useState<Set<ID> | null>(null);
  const saved = useData(s => s.notes.find(n => draftDay ? n.journal === draftDay : n.id === id));
  const [draft] = useState<Note | undefined>(() => draftDay ? {
    id, journal: draftDay, title: journalTitle(draftDay), body: "", tags: [], links: [],
    pinned: false, createdAt: nowISO(), updatedAt: nowISO()
  } : undefined);
  const note = saved ?? draft;
  const persisted = useRef<ID | undefined>(draftDay ? undefined : id);
  const saveId = () => (persisted.current ??= useData.getState().journalNote(draftDay!));
  const projects = useData((s) => s.projects);
  const label = useLinkLabel();
  const allTags = useData((s) => [...new Set(s.notes.flatMap((n) => n.tags))]);

  // A diary title is generated automatically. Opening and leaving a day
  // should not create a blank entry, even under the dev StrictMode remount.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (!isNew) return;
      // Wait until the route exit and the editor's last flush have committed.
      // Updating the note list in the exit microtask can drop a reopened editor.
      window.setTimeout(() => {
        if (mounted.current || !persisted.current || editorOpen(persisted.current, draftDay)) return;
        const n = useData.getState().notes.find(x => x.id === persisted.current);
        if (!n || (!n.journal && n.title.trim()) || n.body.trim() || n.links.length || n.tags.length || n.pinned ||
            photoIdsOf(n.html).length || n.checklist?.some(c => c.title.trim())) return;
        useData.getState().deleteNote(n.id);
      }, 0);
    };
  }, [id, isNew, draftDay]);

  if (!note) {
    return (
      <Screen title={tr("Заметка")}>
        <EmptyState icon={NotebookPen} title={tr("Заметка удалена")} />
      </Screen>
    );
  }

  const update = (patch: Partial<Note>) => useData.getState().updateNote(saveId(), patch);
  const openLink = (l: EntityLink) => {
    if (l.type === "goal") nav.push("goal", { id: l.id });
    else if (l.type === "debt") nav.push("debt", { id: l.id });
    else if (l.type === "project") nav.push("project", { id: l.id });
    else if (l.type === "task") nav.sheet("task", { editId: l.id });
    else nav.sheet("planActions", { id: l.id });
  };

  const openItems = (note.checklist ?? []).filter((c) => !c.done && c.title.trim());
  const chosen = picked ?? new Set(openItems.map(c => c.id));

  const toTasks = () => {
    const linkedProject = note.links.find((l) => l.type === "project")?.id;
    nav.sheet("picker", {
      title: tr("Куда добавить дела"),
      value: linkedProject ?? "",
      options: [{ value: "", label: tr("Входящие"), sub: tr("Разберёте при планировании дня") }, ...projects.filter((p) => !p.archived).map((p) => ({ value: p.id, label: p.name, iconName: p.icon }))],
      onSelect: (v: string) => {
        const result = moveChecklist(saveId(), chosen, v || undefined);
        setPicked(null);
        if (!result) return nav.toast(tr("Такое дело уже есть"));
        haptic("success");
        nav.toast(pluralN(result.count, ["дело создано", "дела созданы", "дел создано"]), {
          tone: "positive", action: { label: tr("Отменить"), run: result.undo }
        });
      }
    });
  };

  return (
    <Screen
      title={note.journal ? tr("Дневник") : tr("Заметка")}
      actions={
        <>
          <IconButton icon={note.pinned ? PinOff : Pin} label={note.pinned ? tr("Открепить") : tr("Закрепить")} onClick={() => { haptic(); update({ pinned: !note.pinned }); }} />
          <IconButton
            icon={Trash2}
            label={tr("Удалить")}
            onClick={() => {
              // Safari can leave the rich editor focused on a button tap.
              // Commit any pending input and capture only this entry's ID.
              if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
              const target = saved?.id ?? persisted.current;
              nav.pop();
              if (target) window.setTimeout(() => {
                if (editorOpen(target, note.journal) || !useData.getState().notes.some(n => n.id === target)) return;
                undoable(tr("Заметка удалена"), () => useData.getState().deleteNote(target));
              }, 380);
            }}
          />
        </>
      }
    >
      <div className={cn("relative px-5", note.font === "serif" && "font-note-serif", note.font === "mono" && "font-note-mono")}>
        <span aria-hidden className="pointer-events-none absolute -top-24 left-0 right-0 h-56" style={{ background: `radial-gradient(70% 100% at 20% 0%, color-mix(in srgb, ${note.color && /^#[0-9a-fA-F]{3,8}$/.test(note.color) ? note.color : "var(--plan)"} 20%, transparent), transparent 70%)` }} />
        <div className="relative">
          {note.journal ? (
            <>
              <div className="mt-2 flex items-center gap-3">
                <DateMark date={note.journal} size={40}/>
                <h1 className="diary-title text-title-2 font-semibold">{journalTitle(note.journal)}</h1>
              </div>
            </>
          ) : (
            <>
              <div className="text-caption text-ink-3">
                {formatDayHeading(dayOf(note.updatedAt))}, {timeOf(note.updatedAt)}
              </div>
              <input
                autoFocus={isNew}
                value={note.title}
                onChange={(e) => update({ title: e.target.value })}
                placeholder={tr("Заголовок")}
                className="mt-1 w-full bg-transparent text-[28px] font-bold leading-[34px] tracking-[-0.02em] outline-none placeholder:text-ink-4"
              />
            </>
          )}
          <details className="note-format mt-2">
            <summary><span>Aa</span>{tr("Оформление заметки")} <ChevronDown size={16} /></summary>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label={tr("Оформление заметки")}>
            {NOTE_COLORS.map((c) => (
              <button key={c} type="button" aria-label={c} aria-pressed={note.color === c} onClick={() => { haptic(); update({ color: note.color === c ? undefined : c }); }} className="grid h-6 w-6 place-items-center rounded-full transition-transform active:scale-90" style={{ background: c, boxShadow: note.color === c ? `0 0 0 2px var(--bg), 0 0 0 3.5px ${c}` : "inset 0 0 0 1px rgba(255,255,255,0.18)" }} />
            ))}
            <span aria-hidden className="mx-1 h-5 w-px bg-[var(--line)]" />
            {FONTS.map((f) => (
              <button key={f.id} type="button" aria-label={{ sans: tr("Обычный шрифт"), serif: tr("Шрифт с засечками"), mono: tr("Моноширинный шрифт") }[f.id]} aria-pressed={(note.font ?? "sans") === f.id} onClick={() => { haptic(); update({ font: f.id === "sans" ? undefined : f.id }); }} className={cn("h-7 w-9 rounded-[8px] text-[14px] font-semibold", f.cls, (note.font ?? "sans") === f.id ? "bg-[var(--plan-soft)] text-[var(--plan)]" : "text-ink-3")}>
                {f.label}
              </button>
            ))}
            </div>
          </details>
          <div className="mt-3">
            <RichEditor
              noteId={id}
              saveId={saveId}
              html={note.html}
              body={note.body}
              autoFocus={isNew && !!note.journal}
              placeholder={note.journal ? tr("Что получилось? Что мешало? Что важно завтра?") : tr("Текст заметки")}
              onChange={(html, text) => update({ html, body: text })}
            />
          </div>
        </div>
      </div>

      <div className="mt-2 flex flex-col gap-5">
        {note.checklist ? (
          <div>
            {picked ? (
              <fieldset className="panel mx-4 rounded-lg px-4">
                <legend className="text-footnote font-medium text-ink-2">{tr("Выбрать пункты")}</legend>
                {openItems.map(c => (
                  <label key={c.id} className="flex min-h-11 items-center gap-3 text-body [overflow-wrap:anywhere]">
                    <input type="checkbox" className="h-5 w-5 shrink-0 accent-[var(--plan)]" checked={picked.has(c.id)} onChange={e => {
                      const next = new Set(picked);
                      if (e.target.checked) next.add(c.id);
                      else next.delete(c.id);
                      setPicked(next);
                    }} />
                    {c.title}
                  </label>
                ))}
              </fieldset>
            ) : <Checklist header={tr("Чек-лист")} items={note.checklist} onChange={(checklist) => update({ checklist })} />}
            {openItems.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 px-4 pt-2">
                <Button size="sm" variant="tinted" icon={ListPlus} disabled={!chosen.size} onClick={toTasks}>
                  {chosen.size === 1 ? tr("Сделать делом") : tr("Сделать делами: {0}", chosen.size)}
                </Button>
                {(picked || openItems.length > 1) && <button type="button" className="min-h-11 px-2 text-subhead font-medium text-accent-ink" onClick={() => setPicked(picked ? null : new Set())}>
                  {picked ? tr("Отмена") : tr("Выбрать пункты")}
                </button>}
              </div>
            )}
          </div>
        ) : (
          <div className="px-4">
            <Button size="sm" variant="secondary" icon={ListChecks} onClick={() => update({ checklist: [] })}>{tr("Добавить чек-лист")}</Button>
          </div>
        )}

        <section className="mx-4 panel rounded-lg px-4 py-3">
          <div className="pb-2 text-footnote font-medium text-ink-2">{tr("Теги")}</div>
          <TagInput value={note.tags} onChange={(tags) => update({ tags })} suggestions={allTags} />
        </section>
        <section className="mx-4 panel rounded-lg">
          <div className="flex items-center justify-between px-4 pb-1 pt-3">
            <span className="text-footnote font-medium text-ink-2">{tr("Связи")}</span>
            <button type="button" onClick={() => nav.sheet("linkPicker", { noteId: saveId() })} className="text-subhead font-semibold text-accent-ink">{tr("Добавить")}</button>
          </div>
          {note.links.length === 0 ? (
            <div className="px-4 pb-3 text-subhead text-ink-3">{tr("Привяжите список, дело, цель, план или долг")}</div>
          ) : (
            note.links.map((l) => {
              const name = label(l);
              if (!name) return null;
              return (
                <div key={`${l.type}-${l.id}`} className="flex items-center gap-3 px-4 py-2.5 hairline-t">
                  <button type="button" onClick={() => openLink(l)} className="min-w-0 flex-1 text-left">
                    <div className="text-caption text-ink-3">{LINK_KIND[l.type]}</div>
                    <div className="truncate text-body">{name}</div>
                  </button>
                  <button type="button" aria-label={tr("Убрать связь")} onClick={() => update({ links: note.links.filter((x) => !(x.type === l.type && x.id === l.id)) })} className="grid h-8 w-8 place-items-center rounded-full text-ink-3 active:bg-surface-3">
                    <X size={16} />
                  </button>
                </div>
              );
            })
          )}
        </section>
        <div className="px-4">
          <Button block variant="secondary" icon={ListPlus} onClick={() => nav.sheet("quickAdd", {noteId:saveId(), projectId:note.links.find(l=>l.type === "project")?.id})}>{tr("Создать дело из заметки")}</Button>
        </div>
      </div>
    </Screen>
  );
}

export function LinkPickerSheet({ noteId }: { noteId: ID }) {
  const { close } = useSheet();
  const note = useData((s) => s.notes.find((n) => n.id === noteId));
  const goals = useData((s) => s.goals);
  const tasks = useData((s) => s.tasks);
  const plans = useData((s) => s.plans);
  const debts = useData((s) => s.debts);
  const projects = useData((s) => s.projects);
  const [type, setType] = useState<LinkType>("project");
  if (!note) return null;
  const items: Array<{ id: ID; title: string }> =
    type === "project"
      ? projects.filter((p) => !p.archived).map((p) => ({ id: p.id, title: p.name }))
      : type === "goal"
        ? goals.filter((g) => !g.archived).map((g) => ({ id: g.id, title: g.name }))
        : type === "task"
          ? tasks.filter((t) => !t.done).map((t) => ({ id: t.id, title: t.title }))
          : type === "plan"
            ? plans.filter((p) => p.status === "planned").map((p) => ({ id: p.id, title: p.title }))
            : debts.map((d) => ({ id: d.id, title: d.counterparty }));
  const has = (id: ID) => note.links.some((l) => l.type === type && l.id === id);

  return (
    <Sheet title={tr("Связать с…")}>
      <div className="scroll-x flex gap-2 px-4 pb-3">
        {(["project", "task", "goal", "plan", "debt"] as LinkType[]).map((t) => (
          <button key={t} type="button" onClick={() => setType(t)} className={cn("h-8 shrink-0 rounded-full px-3.5 text-subhead font-medium", type === t ? "bg-ink text-ink-inverse" : "tile")}>
            {LINK_KIND[t]}
          </button>
        ))}
      </div>
      {items.length === 0 ? (
        <div className="px-6 py-8 text-center text-callout text-ink-2">{tr("Здесь пока пусто")}</div>
      ) : (
        <div className="mx-4 overflow-hidden panel rounded-lg [&>*+*]:hairline-t">
          {items.map((it) => (
            <motion.button
              key={it.id}
              type="button"
              whileTap={{ scale: 0.99 }}
              transition={spring.press}
              disabled={has(it.id)}
              onClick={() => {
                haptic();
                useData.getState().updateNote(noteId, { links: [...note.links, { type, id: it.id }] });
                close();
              }}
              className="flex min-h-[50px] w-full items-center px-4 text-left text-body disabled:text-ink-3"
            >
              <span className="truncate">{it.title}</span>
              {has(it.id) && <span className="ml-auto text-footnote">{tr("уже связано")}</span>}
            </motion.button>
          ))}
        </div>
      )}
    </Sheet>
  );
}
