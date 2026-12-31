import { usePrivateText } from "../../ui/privateText";
import "../../styles/optics-aux.css";
import { OpticalGlyph } from "../../ui/OpticalGlyph";
import "../../styles/nightfall-personal.css";
import { amountMatches, amountQuery } from "./amount";
import { taximeter } from "../../lib/analytics";
import { budgetStates } from "../../lib/insights";
import { useLedger, useToday } from "../../store/hooks";
import { Money } from "../../ui/Money";
import { ProgressBar } from "../../ui/primitives";
import { useMemo, useEffect, useRef, useState } from "react";
import { Facet, DateMark, type FacetName } from "../../ui/Facet";
import { dayOf, formatDate, pluralN } from "../../lib/dates";
import { useData } from "../../store/store";
import { nav, useUI } from "../../store/ui";
import { walletKindInfo } from "../../store/catalog";
import { IconChip } from "../../ui/primitives";
import { Sheet, useSheet } from "../../ui/Sheet";
import { TxRow, usePresentCtx } from "../transactions/TxRow";
import { tr } from "../../i18n/i18n";

interface Hit {
  key: string;
  icon?: FacetName;
  markDay?: string;
  iconName?: string;
  title: string;
  sub?: string;
  open: () => void;
}

/** One search box for everything: operations, wallets, goals, debts, notes, tasks, plans, subscriptions, categories. */
export function SearchSheet() {
  const display = usePrivateText();
  const { close } = useSheet();
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const [scope,setScope] = useState(0);
  const [expanded,setExpanded] = useState<string[]>([]);
  useEffect(()=>{
    const frame = requestAnimationFrame(()=>input.current?.focus({preventScroll:true}));
    return ()=>cancelAnimationFrame(frame);
  },[]);
  const s = useData();
  const today = useToday();
  const {entries, skipped} = useLedger();
  const ctx = usePresentCtx();
  const query = q.trim().toLowerCase();

  const res = useMemo(() => {
    if (!query) return null;
    const has = (...parts: Array<string | undefined>) => parts.some((p) => p && p.toLowerCase().includes(query));
    const amount = amountQuery(query);
    const cat = new Map(s.categories.map((c) => [c.id, c.name]));
    const go = (fn: () => void) => () => {
      close();
      setTimeout(fn, 60);
    };
    const tx = scope > 1 ? [] : s.transactions
      .filter((t) => has(t.note, t.categoryId ? cat.get(t.categoryId) : undefined, ...t.tags) || amountMatches(t.amount,amount) || (t.toAmount !== undefined && amountMatches(t.toAmount,amount)))
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, 12);
    const example = tx.find(t=>t.kind === "expense" && t.categoryId && amountMatches(t.amount,amount)
      && s.wallets.find(w=>w.id === t.walletId)?.currency === s.settings.baseCurrency);
    const budget = example && !skipped && !s.settings.hideAmounts ? budgetStates(s, entries, today).find(b=>b.categoryId === example.categoryId) : undefined;
    const groups: Array<{ title: string; hits: Hit[] }> = [
      { title: tr("Кошельки"), hits: s.wallets.filter((w) => has(w.name, w.ident)).map((w) => ({ key: w.id, iconName: walletKindInfo(w.kind).icon, title: w.name, sub: w.archived ? tr("В архиве") : walletKindInfo(w.kind).label, open: go(() => nav.push("wallet", { id: w.id }, "wallets")) })) },
      { title: tr("Цели"), hits: s.goals.filter((g) => has(g.name)).map((g) => ({ key: g.id, icon: "goal" as const, title: g.name, sub: g.deadline ? tr("до {0}", formatDate(g.deadline)) : undefined, open: go(() => nav.push("goal", { id: g.id }, "more")) })) },
      { title: tr("Долги"), hits: s.debts.filter((d) => has(d.counterparty, d.note)).map((d) => ({ key: d.id, icon: "debt" as const, title: d.counterparty, sub: d.direction === "owed_to_me" ? tr("Вам должны") : tr("Вы должны"), open: go(() => nav.push("debt", { id: d.id }, "more")) })) },
      { title: tr("Дела"), hits: s.tasks.filter((t) => has(t.title, t.note, ...(t.subtasks ?? []).map((x) => x.title))).sort((a, b) => Number(a.done) - Number(b.done)).map((t) => ({ key: t.id, icon: "tasks" as const, title: t.title, sub: t.done ? tr("Сделано") : t.due ? formatDate(t.due) : s.projects.find((p) => p.id === t.projectId)?.name ?? tr("Входящие"), open: go(() => nav.sheet("task", { editId: t.id })) })) },
      { title: tr("Списки"), hits: s.projects.filter((p) => has(p.name, p.note)).map((p) => ({ key: p.id, iconName: p.icon, title: p.name, sub: p.archived ? tr("В архиве") : pluralN(s.tasks.filter((t) => t.projectId === p.id && !t.done).length, ["дело", "дела", "дел"]), open: go(() => nav.push("project", { id: p.id }, "planner")) })) },
      { title: tr("Заметки"), hits: s.notes.filter((n) => has(n.title, n.body, ...n.tags, ...(n.checklist ?? []).map((c) => c.title))).map((n) => ({ key: n.id, icon: "diary" as const, markDay: n.journal, title: n.title || tr("Без названия"), sub: display(n.body).slice(0, 60) || (n.journal ? tr("Дневник") : undefined), open: go(() => nav.push("note", { id: n.id }, "planner")) })) },
      { title: tr("Планы"), hits: s.plans.filter((p) => has(p.title, p.note)).map((p) => ({ key: p.id, icon: "plans" as const, markDay: p.date, title: p.title, sub: formatDate(p.date), open: go(() => nav.sheet("planActions", { id: p.id })) })) },
      { title: tr("Подписки и платежи"), hits: s.recurring.filter((r) => has(r.title)).map((r) => ({ key: r.id, icon: "repeat" as const, markDay: r.nextDate, title: r.title, sub: tr("следующий — {0}", formatDate(r.nextDate)), open: go(() => nav.sheet("recurring", { editId: r.id })) })) },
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
    ].filter((g) => g.hits.length && (scope===0 || (scope===2 && [tr("Дела"),tr("Списки")].includes(g.title)) || (scope===3 && g.title===tr("Заметки"))));
    return { tx, groups, budget, amount, total: tx.length + groups.reduce((n, g) => n + g.hits.length, 0) };
  }, [query, s, close, scope, today, entries, skipped, display]);

  return (
    <Sheet tall className="aux-search personal-search" title={tr("Поиск")}
      right={<button type="button" className="grid h-11 w-11 place-items-center" aria-label={tr("Закрыть")} onClick={close}><OpticalGlyph name="close" size={18}/></button>}>
      <div className="px-4 pb-3">
        <label className="aux-search-field flex min-h-12 items-center gap-2 rounded-[16px] px-3">
          <Facet name="search" size={22} />
          <input ref={input} aria-label={tr("Поиск")} value={q} onChange={(e) => {setQ(e.target.value); setExpanded([]);}} placeholder={tr("Операции, дела, заметки, люди…")} enterKeyHint="search" className="h-full min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-ink-3" />
          {q && (
            <button type="button" aria-label={tr("Очистить")} onClick={() => setQ("")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink-2">
              <OpticalGlyph name="close" size={18} />
            </button>
          )}
        </label>
      </div>
      <div className="personal-scope scroll-x mb-5 flex gap-2 px-4" role="group" aria-label={tr("Поиск")}>
        {[tr("Все"),tr("Операции"),tr("Дела"),tr("Заметки")].map((label,index)=>
          <button type="button" key={label} aria-pressed={scope===index} onClick={()=>setScope(index)}>{label}</button>)}
      </div>
      {!res ? (
        <div className="aux-search-empty">
          <span className="aux-search-lens" aria-hidden="true"><Facet name="search" size={47} /></span>
          <p className="mx-auto mt-3 max-w-[260px] text-callout text-ink-2">{tr("Ищите по названию, комментарию, тегу, имени или сумме")}</p>
        </div>
      ) : res.total === 0 ? (
        <div className="aux-search-empty text-callout text-ink-2" role="status">
          <span className="aux-search-lens" aria-hidden="true"><Facet name="search" size={47} tone="silver" /></span>
          <p className="mt-3 break-words">{tr("По запросу «")}{q}{tr("» ничего нет")}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {res.groups.map((g) => (
            <section key={g.title}>
              <h3 className="section-label px-5 pb-2.5">{g.title}</h3>
              <div className="aux-search-results mx-4 overflow-hidden panel rounded-lg [&>*+*]:hairline-t">
                {g.hits.slice(0, expanded.includes(g.title) ? undefined : 6).map((h) => (
                  <button key={h.key} type="button" onClick={h.open} className="flex min-h-[52px] w-full items-center gap-3 px-4 py-2 text-left active:bg-surface-press">
                    {h.markDay ? <DateMark date={h.markDay} size={38}/> : h.icon
                      ? <span className="grid w-[38px] shrink-0 place-items-center"><Facet name={h.icon} size={29}/></span>
                      : <IconChip name={h.iconName} size={38}/>}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-body">{display(h.title)}</div>
                      {h.sub && <div className="truncate text-footnote text-ink-2">{display(h.sub)}</div>}
                    </div>
                  </button>
                ))}
              </div>
              {g.hits.length > 6 && <button type="button" className="mx-5 min-h-11 text-subhead font-semibold text-accent-ink"
                aria-expanded={expanded.includes(g.title)}
                onClick={()=>setExpanded(old=>old.includes(g.title) ? old.filter(x=>x!==g.title) : [...old,g.title])}>
                {expanded.includes(g.title) ? tr("Свернуть") : tr("Показать все") + " · " + g.hits.length}
              </button>}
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
              {res.budget && !!res.amount && <section className="mx-5 border-t border-line py-5">
                <h3 className="text-headline font-semibold">{tr("Бюджет")} · {s.categories.find(c=>c.id === res.budget?.categoryId)?.name}</h3>
                <div className="mt-4 text-footnote text-ink-2">{res.budget.remaining < 0 ? tr("Превышение") : tr("До конца месяца осталось")}</div>
                <Money value={Math.abs(res.budget.remaining)} currency={s.settings.baseCurrency} className="mb-3 mt-1 block text-title-1" />
                <ProgressBar value={res.budget.progress} tone={res.budget.remaining<0?"negative":"warning"} />
                {res.budget.remaining>=0 && <p className="mt-3 text-footnote text-ink-2">{tr("Ещё по этой цене")} · {taximeter(res.budget.remaining,res.amount).count}</p>}
                <button type="button" className="mt-4 min-h-11 text-callout font-semibold text-accent-ink" onClick={()=>{setQ(""); input.current?.focus();}}>{tr("Проверить другую сумму")}</button>
              </section>}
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

