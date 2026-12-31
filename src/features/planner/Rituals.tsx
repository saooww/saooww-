import { usePrivateText } from "../../ui/privateText";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Plus, Trash2 } from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { addDays, formatDate, pluralN, type DayKey } from "../../lib/dates";
import { haptic } from "../../lib/haptics";
import { parseTask } from "../../lib/quickParse";
import { compareByDue, compareTasks, dayPlan, doneStreak, dueLabel, isInbox, projectName, quickDate } from "../../lib/tasks";
import { htmlToText, textToHtml } from "../../lib/richText";
import { forecastMovements } from "../../lib/analytics";
import { useAppData, useLedger, useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import type { ID, Task } from "../../store/types";
import { nav } from "../../store/ui";
import { spring } from "../../ui/motion";
import { Money } from "../../ui/Money";
import { Button } from "../../ui/primitives";
import { Sheet, useSheet } from "../../ui/Sheet";
import { MAX_FOCUS, deleteTask, moveTasks, toggleDone, toggleFocus } from "./actions";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { LogoMark } from "../../ui/Brand";
import { tr } from "../../i18n/i18n";

type Step = "overdue" | "inbox" | "focus" | "done";

/* ------------------------------------------------------------------ */
/*  Morning: plan the day                                              */
/* ------------------------------------------------------------------ */

/**
 * Three short steps: deal with what is left from previous days, sort the
 * inbox, pick up to three main things. Ends with «Начните с…».
 */
export function PlanDaySheet({ start }: { start?: Exclude<Step, "done"> }) {
  const { close } = useSheet();
  const today = useToday();
  const tasks = useData((s) => s.tasks);

  // Rows stay where they are while you sort them; the lists are fixed when the sheet opens.
  const [snap] = useState(() => {
    const all = useData.getState().tasks;
    return {
      overdue: all.filter((t) => !t.done && t.due && t.due < today && t.focus !== today).sort(compareByDue).map((t) => t.id),
      inbox: all.filter(isInbox).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((t) => t.id)
    };
  });
  const steps = useMemo<Step[]>(() => {
    const all: Step[] = [];
    if (snap.overdue.length) all.push("overdue");
    if (snap.inbox.length) all.push("inbox");
    all.push("focus", "done");
    const from = start ? all.indexOf(start) : 0;
    return from > 0 ? all.slice(from) : all;
  }, [snap, start]);
  const [i, setI] = useState(0);
  const step = steps[i];
  const byId = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  useEffect(() => {
    if (step === "done") useData.getState().updateSettings({ dayPlannedOn: today });
  }, [step, today]);

  const next = () => {
    haptic();
    if (i < steps.length - 1) setI(i + 1);
    else close();
  };

  const counted = steps.filter((s) => s !== "done");

  return (
    <Sheet
      tall
      ariaLabel={tr("План на день")}
      footer={
        step === "done" ? (
          <Button block onClick={close}>{tr("Начать день")}</Button>
        ) : (
          <Button block onClick={next}>
            {steps[i + 1] === "done" ? tr("Готово") : tr("Дальше")}
          </Button>
        )
      }
    >
      {step !== "done" && counted.length > 1 && (
        <div className="flex gap-1.5 px-5 pb-4" aria-label={tr("Шаг {0} из {1}", i + 1, counted.length)}>
          {counted.map((s, k) => (
            <motion.span key={s} className="h-[3px] flex-1 rounded-full" animate={{ background: k <= i ? "var(--accent)" : "var(--line-strong)" }} transition={{ duration: 0.25 }} />
          ))}
        </div>
      )}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}>
          {step === "overdue" && (
            <SortStep
              title={tr("С прошлых дней")}
              text={tr("Не успели — бывает. Решите, когда за них взяться, или отпустите.")}
              ids={snap.overdue}
              byId={byId}
              today={today}
              bulk={{ label: tr("Всё на сегодня"), run: () => moveTasks(snap.overdue.filter((id) => byId.has(id)), today) }}
              options={["today", "tomorrow", "none"]}
            />
          )}
          {step === "inbox" && (
            <SortStep
              title={tr("Входящие")}
              text={tr("Всё, что записано на бегу. Назначьте день — или оставьте на потом, если не к спеху.")}
              ids={snap.inbox}
              byId={byId}
              today={today}
              options={["today", "tomorrow", "weekend"]}
            />
          )}
          {step === "focus" && <FocusStep today={today} />}
          {step === "done" && <DoneStep today={today} />}
        </motion.div>
      </AnimatePresence>
    </Sheet>
  );
}

type SortOption = "today" | "tomorrow" | "weekend" | "none";

function SortStep({ title, text, ids, byId, today, bulk, options }: { title: string; text: string; ids: ID[]; byId: Map<ID, Task>; today: DayKey; bulk?: { label: string; run: () => void }; options: SortOption[] }) {
  const projects = useData((s) => s.projects);
  const rows = ids.map((id) => byId.get(id)).filter(Boolean) as Task[];
  const display = usePrivateText();
  const dayFor = (o: SortOption): DayKey | undefined => {
    if (o === "today") return today;
    if (o === "tomorrow") return addDays(today, 1);
    if (o === "weekend") return quickDate("weekend", today);
    return undefined;
  };
  const LABEL: Record<SortOption, string> = { today: tr("Сегодня"), tomorrow: tr("Завтра"), weekend: tr("Выходные"), none: tr("Без даты") };

  return (
    <div>
      <StepHeader title={title} text={text} />
      {bulk && rows.length > 1 && (
        <div className="px-5 pb-3">
          <button type="button" onClick={bulk.run} className="text-subhead font-semibold text-accent-ink">
            {bulk.label}
          </button>
        </div>
      )}
      <div className="flex flex-col gap-2 px-4">
        <AnimatePresence initial={false}>
          {rows.map((t) => {
            const list = projectName(projects, t.projectId);
            return (
              <motion.div key={t.id} layout exit={{ opacity: 0, height: 0 }} transition={spring.smooth} className="panel overflow-hidden rounded-lg px-4 py-3">
                <div className="flex items-start gap-3">
                  <button type="button" onClick={() => nav.sheet("task", { editId: t.id })} className="min-w-0 flex-1 text-left">
                    <div className="text-body text-ink">{display(t.title)}</div>
                    {(t.due || list) && (
                      <div className="mt-0.5 text-footnote text-ink-3">
                        {[t.due && t.due < today ? tr("было на {0}", formatDate(t.due)) : t.due ? dueLabel(t.due, today) : "", list].filter(Boolean).join(", ")}
                      </div>
                    )}
                  </button>
                  <button type="button" aria-label={tr("Удалить: {0}", display(t.title))} onClick={() => deleteTask(t)} className="-mr-2 -mt-1 grid h-8 w-8 place-items-center rounded-full text-ink-3 active:bg-surface-3">
                    <Trash2 size={16} />
                  </button>
                </div>
                <div className="mt-2.5 flex gap-1.5">
                  {options.map((o) => {
                    const d = dayFor(o);
                    const on = o === "none" ? !t.due : t.due === d;
                    return (
                      <button
                        key={o}
                        type="button"
                        aria-pressed={on}
                        onClick={() => moveTasks([t.id], d)}
                        className={cn("h-8 flex-1 rounded-full text-footnote font-semibold transition-colors", on ? "bg-ink text-ink-inverse" : "tile text-ink-2")}
                      >
                        {LABEL[o]}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
        {!rows.length && <div className="rounded-lg border border-dashed border-line-strong px-4 py-6 text-center text-subhead text-ink-2">{tr("Всё разобрано")}</div>}
      </div>
    </div>
  );
}

function StepHeader({ title, text }: { title: string; text: string }) {
  return (
    <div className="px-5 pb-4">
      <h2 className="text-title-2 font-semibold">{title}</h2>
      <p className="mt-1.5 text-callout text-ink-2">{text}</p>
    </div>
  );
}

function FocusStep({ today }: { today: DayKey }) {
  const tasks = useData((s) => s.tasks);
  const projects = useData((s) => s.projects);
  const [draft, setDraft] = useState("");
  const todays = useMemo(() => tasks.filter((t) => !t.done && (t.due === today || t.focus === today)).sort((a, b) => Number(b.focus === today) - Number(a.focus === today) || compareTasks(a, b)), [tasks, today]);
  const others = useMemo(
    () =>
      tasks
        .filter((t) => !t.done && t.due !== today && t.focus !== today && (!t.due || t.due <= addDays(today, 7)))
        .sort((a, b) => b.priority - a.priority || compareByDue(a, b))
        .slice(0, 6),
    [tasks, today]
  );
  const picked = tasks.filter((t) => t.focus === today && !t.done).length;

  const add = () => {
    const p = parseTask(draft, today, { projects, defaultDue: today });
    if (!p.title) return;
    const id = useData.getState().addTask({ title: p.title, due: today, time: p.time, priority: p.priority ?? 0, repeat: p.repeat ?? "none", projectId: p.projectId, focus: picked < MAX_FOCUS ? today : undefined });
    haptic("success");
    setDraft("");
    return id;
  };

  return (
    <div>
      <StepHeader title={tr("Главное на сегодня")} text={tr("Выберите до трёх дел, чтобы начать с главного.")} />
      <div className="flex items-center gap-2 px-5 pb-3">
        {Array.from({ length: MAX_FOCUS }, (_, k) => (
          <motion.span key={k} className="grid h-7 w-7 place-items-center rounded-[8px] border-[1.5px]" animate={{ borderColor: k < picked ? "rgba(0,0,0,0)" : "var(--line-strong)", background: k < picked ? "var(--accent)" : "rgba(0,0,0,0)" }} transition={spring.snappy}>
            {k < picked && <Check size={14} strokeWidth={3} className="text-[var(--accent-on)]" />}
          </motion.span>
        ))}
        <span className="ml-1 text-footnote text-ink-2">{picked ? tr("выбрано {0} из {1}", picked, MAX_FOCUS) : tr("пока ничего")}</span>
      </div>

      <div className="mx-4 overflow-hidden panel rounded-lg [&>*+*]:hairline-t">
        {todays.map((t) => (
          <PickRow key={t.id} task={t} on={t.focus === today} today={today} />
        ))}
        <div className="flex min-h-[52px] items-center gap-3 px-4">
          <Plus size={18} className="shrink-0 text-ink-3" />
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
            placeholder={tr("Дело на сегодня")}
            enterKeyHint="done"
            aria-label={tr("Дело на сегодня")}
            className="min-w-0 flex-1 bg-transparent py-3 text-body outline-none placeholder:text-ink-3"
          />
          {draft.trim() && (
            <button type="button" onClick={add} className="text-subhead font-semibold text-accent-ink">{tr("Добавить")}</button>
          )}
        </div>
      </div>

      {others.length > 0 && (
        <div className="mt-6">
          <div className="px-5 pb-2.5 text-subhead font-medium text-ink-2">{tr("Можно взять из других дней")}</div>
          <div className="mx-4 overflow-hidden panel rounded-lg [&>*+*]:hairline-t">
            {others.map((t) => (
              <PickRow key={t.id} task={t} on={false} today={today} showDue />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function PickRow({ task, on, today, showDue }: { task: Task; on: boolean; today: DayKey; showDue?: boolean }) {
  const display = usePrivateText();
  return (
    <button type="button" aria-pressed={on} onClick={() => toggleFocus(task, today)} className="flex min-h-[54px] w-full items-center gap-3 px-4 py-2.5 text-left active:bg-surface-press">
      <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-[7px] border-[1.6px] transition-colors", on ? "fill-accent border-transparent text-[var(--accent-on)]" : "border-ink-3")}>
        {on && <Check size={14} strokeWidth={3} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-body text-ink">{display(task.title)}</span>
        {showDue && <span className="block text-footnote text-ink-3">{task.due ? dueLabel(task.due, today) : tr("без даты")}</span>}
      </span>
      {task.time && <span className="num text-subhead text-ink-2">{task.time}</span>}
    </button>
  );
}

function DoneStep({ today }: { today: DayKey }) {
  const display = usePrivateText();
  const tasks = useData((s) => s.tasks);
  const focus = tasks.filter((t) => t.focus === today && !t.done).sort(compareTasks);
  const plan = dayPlan(tasks, today);
  const animate = useOpticalMotion();
  return (
    <div className="flex flex-col items-center px-6 pt-4 text-center">
      <LogoMark size={42}/>
      <h2 className="mt-5 text-title-2 font-semibold">{tr("План на день готов")}</h2>
      {focus.length ? (
        <>
          <p className="mt-2 max-w-[300px] text-callout text-ink-2">{tr("Начните с «")}{display(focus[0].title)}». {focus.length > 1 ? tr("Потом — остальное главное.") : ""}
          </p>
          <div className="mt-5 flex w-full flex-col gap-2">
            {focus.map((t, k) => (
              <motion.div key={t.id} initial={animate ? { opacity: 0, y: 8 } : false} animate={{ opacity: 1, y: 0 }} transition={{ delay: animate ? k * 0.05 : 0 }} className="panel flex items-center gap-3 rounded-lg px-4 py-3 text-left">
                <span className="fill-accent grid h-6 w-6 shrink-0 place-items-center rounded-[7px] text-caption font-bold text-[var(--accent-on)]">
                  {k + 1}
                </span>
                <span className="min-w-0 flex-1 truncate text-body">{display(t.title)}</span>
                {t.time && <span className="num text-subhead text-ink-2">{t.time}</span>}
              </motion.div>
            ))}
          </div>
        </>
      ) : (
        <p className="mt-2 max-w-[300px] text-callout text-ink-2">
          {plan.total ? tr("На сегодня {0}. Главное можно выбрать позже.", pluralN(plan.total - plan.completed, ["дело", "дела", "дел"])) : tr("Свободный день. Запишите дела, когда появятся.")}
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Evening: review the day                                            */
/* ------------------------------------------------------------------ */

function EveningCheck({today}: {today: DayKey}) {
  const data = useAppData();
  const { entries, skipped } = useLedger();
  const tomorrow = addDays(today,1);
  const payments = useMemo(() => forecastMovements(data,today,tomorrow).cash.events
    .filter(e => e.date === tomorrow && e.kind === "expense"),[data,today,tomorrow]);
  const spent = entries.filter(e => e.day === today && e.tx.kind === "expense").reduce((n,e) => n + e.base,0);
  return <div className="panel mx-4 mt-4 rounded-lg p-4 text-subhead">
    <div className="flex flex-wrap justify-between gap-2">
      {tr("Все расходы записаны?")}
      <Money value={spent} currency={data.settings.baseCurrency} />
    </div>
    <div className="mt-2 flex flex-wrap justify-between gap-2">
      {tr("Платежи завтра")}
      <Money value={payments.reduce((n,e) => n+e.amount,0)} currency={data.settings.baseCurrency} />
    </div>
    {!!skipped && <p className="mt-1 text-warning">{tr("Неполные данные")}</p>}
  </div>;
}

export function ReviewDaySheet() {
  const display = usePrivateText();
  const { close } = useSheet();
  const today = useToday();
  const tasks = useData((s) => s.tasks);
  const plan = useMemo(() => dayPlan(tasks, today), [tasks, today]);
  const streak = useMemo(() => doneStreak(tasks, today), [tasks, today]);
  const leftRows = tasks.filter(t => !t.done && (t.focus === today || (t.due && t.due <= today))).sort(compareByDue);
  const journal = useData((s) => s.notes.find((n) => n.journal === today));
  // A plain textarea cannot round-trip inline styling or image positions.
  // For a rich entry the evening text is an addition to the existing journal.
  const append = !!journal?.html;
  const [text, setText] = useState(append ? "" : journal?.body ?? "");
  const allDone = plan.total > 0 && plan.completed === plan.total;

  const finish = () => {
    const st = useData.getState();
    const trimmed = text.trim();
    if (append && trimmed) {
      const current = st.notes.find(n => n.journal === today);
      const base = (current?.html ?? textToHtml(current?.body ?? "")).trimEnd();
      // Contenteditable can leave bare text outside a paragraph. Keep the
      // review on its own line in both rendered HTML and search previews.
      const breakLine = base && !/<\/(p|div|h[1-6]|[ou]l|blockquote|figure)>$|<br\s*\/?>$/i.test(base);
      const html = base + (breakLine ? "<br>" : "") + textToHtml(trimmed);
      st.updateNote(st.journalNote(today), { body:htmlToText(html), html });
    } else if (!append && trimmed !== (journal?.body ?? "").trim()) {
      st.updateNote(st.journalNote(today), { body:trimmed });
    }
    st.updateSettings({ dayReviewedOn: today });
    haptic("success");
    nav.toast(tr("День закрыт. До завтра"), { tone: "positive" });
    close();
  };

  return (
    <Sheet
      tall
      ariaLabel={tr("Итоги дня")}
      footer={
        <Button block onClick={finish}>{tr("Завершить день")}</Button>
      }
    >
      <div className="flex flex-col items-center px-6 pt-2 text-center">
        <LogoMark size={38}/>
        <h2 className="mt-4 text-title-2 font-semibold">{tr("Итоги дня")}</h2>
        <p className="mt-1.5 max-w-[300px] text-callout text-ink-2">
          {plan.total === 0
            ? tr("Сегодня без отмеченных дел. Завтра попробуйте начать с плана.")
            : allDone
              ? tr("Всё, что планировали, — сделано.")
              : tr("Сделано {0} из {1}.", plan.completed, plan.total)}
          {streak > 1 ? tr(" {0} подряд с отмеченными делами.", pluralN(streak, ["день", "дня", "дней"])) : ""}
        </p>
      </div>

      <EveningCheck today={today} />

      {plan.done.length > 0 && (
        <div className="mt-6">
          <div className="px-5 pb-2.5 text-subhead font-medium text-ink-2">{tr("Сделано")}</div>
          <div className="mx-4 overflow-hidden panel rounded-lg [&>*+*]:hairline-t">
            {plan.done.slice(0, 8).map((t) => (
              <div key={t.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="fill-positive grid h-5 w-5 shrink-0 place-items-center rounded-full text-white">
                  <Check size={12} strokeWidth={3} />
                </span>
                <span className="min-w-0 flex-1 truncate text-subhead text-ink-2">{display(t.title)}</span>
              </div>
            ))}
            {plan.done.length > 8 && <div className="px-4 py-2.5 text-footnote text-ink-3">{tr("и ещё")}{" "}{plan.done.length - 8}</div>}
          </div>
        </div>
      )}

      {leftRows.length > 0 && (
        <div className="mt-6">
          <div className="flex items-baseline justify-between px-5 pb-2.5">
            <span className="text-subhead font-medium text-ink-2">{tr("Открытые дела")}</span>
            <button type="button" onClick={() => moveTasks(leftRows.map((t) => t.id), addDays(today, 1), tr("Перенесено на завтра"))} className="text-subhead font-semibold text-accent-ink">{tr("Всё на завтра")}</button>
          </div>
          <div className="mx-4 overflow-hidden panel rounded-lg [&>*+*]:hairline-t">
            <AnimatePresence initial={false}>
              {leftRows.map((t) => {
                const tomorrow = addDays(today, 1);
                return (
                  <motion.div key={t.id} layout exit={{ opacity: 0, height: 0 }} className="px-4 py-3">
                    <div className="text-body [overflow-wrap:anywhere]">{display(t.title)}</div>
                    <div className="mt-2 flex flex-wrap gap-1.5 [&>button]:min-h-11 [&>button]:rounded-[14px] [&>button]:px-3 [&>button]:text-footnote [&>button]:font-semibold">
                      <button type="button" className="tile text-ink-2" onClick={() => moveTasks([t.id], tomorrow, tr("Перенесено на завтра"))}>{tr("Завтра")}</button>
                      {t.focus === today ?
                        <button type="button" className="tile text-ink-2" onClick={() => toggleFocus(t, today)}>{tr("Убрать из главных")}</button> :
                        <button type="button" className="tile text-ink-2" onClick={() => moveTasks([t.id], undefined, tr("Без даты"))}>{tr("Без даты")}</button>}
                      <button type="button" className="bg-[var(--plan-soft)] text-[var(--plan)]" onClick={() => toggleDone(t)}>{tr("Сделано")}</button>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </div>
      )}

      <div className="mt-6 px-4">
        {append && <div className="mb-3 px-1">
          <h3 className="text-headline font-semibold">{tr("Дневник")}</h3>
          <p className="mt-1 whitespace-pre-line text-subhead text-ink-2 [overflow-wrap:anywhere]">{display(journal?.body ?? "")}</p>
        </div>}
        <div className="px-1 pb-2.5 text-subhead font-medium text-ink-2">{append ? tr("Добавить") : tr("Пара строк о дне")}</div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          placeholder={tr("Что получилось? Что мешало? Что важно завтра?")}
          className="panel w-full resize-none rounded-lg px-4 py-3 text-body leading-[23px] outline-none placeholder:text-ink-3"
        />
        <p className="px-1 pt-2 text-footnote text-ink-3">{tr("Сохранится в дневник — его видно в «Заметках».")}</p>
      </div>
    </Sheet>
  );
}
