import { useData } from "../../store/store";
import type { ID } from "../../store/types";

const key = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

/** Re-read the note after choosing a destination. Double taps, empty rows and
 * existing active tasks in the target list must not create duplicates. */
export function moveChecklist(noteId: ID, selected: Set<ID>, projectId?: ID) {
  const st = useData.getState();
  const note = st.notes.find(n => n.id === noteId);
  if (!note || (projectId && !st.projects.some(p => p.id === projectId && !p.archived))) return;
  const taken = new Set(st.tasks.filter(t => !t.done && t.projectId === projectId).map(t => key(t.title)));
  const moved = new Map<ID, ID>();
  const before = note.checklist ?? [];
  for (const row of before) {
    const title = row.title.trim();
    if (!selected.has(row.id) || !title || row.done || taken.has(key(title))) continue;
    moved.set(row.id, st.addTask({ title, projectId, priority: 0, repeat: "none" }));
    taken.add(key(title));
  }
  if (!moved.size) return;
  const ids = new Set(moved.values());
  const created = useData.getState().tasks.filter(t => ids.has(t.id));
  st.updateNote(noteId, {
    checklist: before.filter(c => !moved.has(c.id)),
    links: [...note.links, ...created.map(t => ({ type: "task" as const, id: t.id }))]
  });
  return {
    count: created.length,
    undo() {
      // Revert just this move, preserving edits made while the toast was up.
      const current = useData.getState();
      const fresh = current.notes.find(n => n.id === noteId);
      if (!fresh) return;
      const removable = new Set(created.filter(t => current.tasks.includes(t)
        && !current.notes.some(n => n.id !== noteId && n.links.some(l => l.type === "task" && l.id === t.id))).map(t => t.id));
      const checklist = [...(fresh.checklist ?? [])];
      before.forEach((c, i) => {
        const id = moved.get(c.id);
        if (id && removable.has(id) && !checklist.some(x => x.id === c.id)) checklist.splice(i, 0, c);
      });
      for (const id of removable) current.deleteTask(id);
      current.updateNote(noteId, { checklist });
    }
  };
}
