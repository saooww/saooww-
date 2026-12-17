import "../../styles/optics-aux.css";
import { OpticalGlyph } from "../../ui/OpticalGlyph";
import { useMemo, useState } from "react";
import { BookOpen, CalendarCheck, HandCoins, ListTodo, NotebookPen, Repeat, Target } from "../../ui/glyphs";
import { dayOf, formatDate, pluralN } from "../../lib/dates";
import { useData } from "../../store/store";
import { nav, useUI } from "../../store/ui";
import { walletKindInfo } from "../../store/catalog";
import { IconChip } from "../../ui/primitives";
import { Sheet, useSheet } from "../../ui/Sheet";
import { TxRow, usePresentCtx } from "../transactions/TxRow";
import type { LucideIcon } from "../../ui/glyphs";
import { tr } from "../../i18n/i18n";

interface Hit {
  key: string;
  icon?: LucideIcon;
  iconName?: string;
  title: string;
  sub?: string;
  open: () => void;
}

/** One search box for everything: operations, wallets, goals, debts, notes, tasks, plans, subscriptions, categories. */
export function SearchSheet() {
  const { close } = useSheet();
  const [q, setQ] = useState("");
  const s = useData();
  const ctx = usePresentCtx();
  const query = q.trim().toLowerCase();

  const res = useMemo(() => {
    if (query.length < 2) return null;
    const has = (...parts: Array<string | undefined>) => parts.some((p) => p && p.toLowerCase().includes(query));
    const digits = query.replace(/[^\d]/g, "");
    const cat = new Map(s.categories.map((c) => [c.id, c.name]));
    const go = (fn: () => void) => () => {
      close();
      setTimeout(fn, 60);
    };
    const tx = s.transactions
      .filter((t) => has(t.note, t.categoryId ? cat.get(t.categoryId) : undefined, ...t.tags) || (digits.length >= 2 && String(Math.round(t.amount / 100)).includes(digits)))
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, 12);
    const groups: Array<{ title: string; hits: Hit[] }> = [
      { title: tr("Кошельки"), hits: s.wallets.filter((w) => has(w.name, w.ident)).map((w) => ({ key: w.id, iconName: walletKindInfo(w.kind).icon, title: w.name, sub: w.archived ? tr("В архиве") : walletKindInfo(w.kind).label, open: go(() => nav.push("wallet", { id: w.id }, "wallets")) })) },
      { title: tr("Цели"), hits: s.goals.filter((g) => has(g.name)).map((g) => ({ key: g.id, icon: Target, title: g.name, sub: g.deadline ? tr("до {0}", formatDate(g.deadline)) : undefined, open: go(() => nav.push("goal", { id: g.id }, "more")) })) },
      { title: tr("Долги"), hits: s.debts.filter((d) => has(d.counterparty, d.note)).map((d) => ({ key: d.id, icon: HandCoins, title: d.counterparty, sub: d.direction === "owed_to_me" ? tr("Вам должны") : tr("Вы должны"), open: go(() => nav.push("debt", { id: d.id }, "more")) })) },
      { title: tr("Дела"), hits: s.tasks.filter((t) => has(t.title, t.note, ...(t.subtasks ?? []).map((x) => x.title))).sort((a, b) => Number(a.done) - Number(b.done)).map((t) => ({ key: t.id, icon: ListTodo, title: t.title, sub: t.done ? tr("Сделано") : t.due ? formatDate(t.due) : s.projects.find((p) => p.id === t.projectId)?.name ?? tr("Входящие"), open: go(() => nav.sheet("task", { editId: t.id })) })) },
      { title: tr("Списки"), hits: s.projects.filter((p) => has(p.name, p.note)).map((p) => ({ key: p.id, iconName: p.icon, title: p.name, sub: p.archived ? tr("В архиве") : pluralN(s.tasks.filter((t) => t.projectId === p.id && !t.done).length, ["дело", "дела", "дел"]), open: go(() => nav.push("project", { id: p.id }, "planner")) })) },
      { title: tr("Заметки"), hits: s.notes.filter((n) => has(n.title, n.body, ...n.tags, ...(n.checklist ?? []).map((c) => c.title))).map((n) => ({ key: n.id, icon: n.journal ? BookOpen : NotebookPen, title: n.title || tr("Без названия"), sub: n.body.slice(0, 60) || (n.journal ? tr("Дневник") : undefined), open: go(() => nav.push("note", { id: n.id }, "planner")) })) },
      { title: tr("Планы"), hits: s.plans.filter((p) => has(p.title, p.note)).map((p) => ({ key: p.id, icon: CalendarCheck, title: p.title, sub: formatDate(p.date), open: go(() => nav.sheet("planActions", { id: p.id })) })) },
      { title: tr("Подписки и платежи"), hits: s.recurring.filter((r) => has(r.title)).map((r) => ({ key: r.id, icon: Repeat, title: r.title, sub: tr("следующий — {0}", formatDate(r.nextDate)), open: go(() => nav.sheet("recurring", { editId: r.id })) })) },
      {
        title: tr("Категории"),
        hits: s.categories
          .filter((c) => has(c.name))
          .map((c) => ({
            key: c.id,
            iconName: c.icon,
            title: c.name,
            sub: tr("Показать операции"),
            open: go(() => {
              useUI.getState().setTxFilter({ categoryId: c.id }, true);
              nav.tab("transactions");
            })
          }))
      }
    ].filter((g) => g.hits.length);
    return { tx, groups, total: tx.length + groups.reduce((n, g) => n + g.hits.length, 0) };
  }, [query, s, close]);

  return (
    <Sheet tall className="aux-search" ariaLabel={tr("Поиск")}>
      <div className="px-4 pb-3">
        <label className="aux-search-field flex min-h-12 items-center gap-2 rounded-[16px] px-3">
          <OpticalGlyph name="search" size={20} className="shrink-0 text-accent-ink" />
          <input aria-label={tr("Поиск")} autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Операции, дела, заметки, люди…")} enterKeyHint="search" className="h-full min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-ink-3" />
          {q && (
            <button type="button" aria-label={tr("Очистить")} onClick={() => setQ("")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink-2">
              <OpticalGlyph name="close" size={18} />
            </button>
          )}
        </label>
      </div>
      {!res ? (
        <div className="aux-search-empty">
          <span className="aux-search-lens" aria-hidden="true"><OpticalGlyph name="search" size={38} /></span>
          <p className="mx-auto mt-3 max-w-[260px] text-callout text-ink-2">{tr("Ищите по названию, комментарию, тегу, имени или сумме")}</p>
        </div>
      ) : res.total === 0 ? (
        <div className="aux-search-empty text-callout text-ink-2" role="status">
          <span className="aux-search-lens" aria-hidden="true"><OpticalGlyph name="empty" size={36} /></span>
          <p className="mt-3 break-words">{tr("По запросу «")}{q}{tr("» ничего нет")}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {res.groups.map((g) => (
            <section key={g.title}>
              <h3 className="section-label px-5 pb-2.5">{g.title}</h3>
              <div className="aux-search-results mx-4 overflow-hidden panel rounded-lg [&>*+*]:hairline-t">
                {g.hits.slice(0, 6).map((h) => (
                  <button key={h.key} type="button" onClick={h.open} className="flex min-h-[52px] w-full items-center gap-3 px-4 py-2 text-left active:bg-surface-press">
                    <IconChip icon={h.icon} name={h.iconName} size={32} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-body">{h.title}</div>
                      {h.sub && <div className="truncate text-footnote text-ink-2">{h.sub}</div>}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          ))}
          {res.tx.length > 0 && (
            <section>
              <h3 className="section-label px-5 pb-2.5">{tr("Операции")}</h3>
              <div className="aux-search-results mx-4 overflow-hidden panel rounded-lg [&>*+*]:hairline-t">
                {res.tx.map((t) => (
                  <div key={t.id}>
                    <div className="px-4 pt-2 text-caption text-ink-3">{formatDate(dayOf(t.date))}</div>
                    <TxRow tx={t} ctx={ctx} dense onOpen={(x) => { close(); setTimeout(() => nav.sheet("tx", { id: x.id }), 60); }} />
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  useUI.getState().setTxFilter({ query: q }, true);
                  close();
                  nav.tab("transactions");
                }}
                className="mt-2 w-full py-2 text-center text-subhead font-semibold text-accent-ink"
              >{tr("Все операции по запросу")}</button>
            </section>
          )}
        </div>
      )}
    </Sheet>
  );
}

