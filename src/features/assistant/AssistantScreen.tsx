import { FinanceLink } from "../../ui/FinanceLink";
import "../../styles/optics-aux.css";
import { DateMark, Facet } from "../../ui/Facet";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, ChevronDown } from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import "../../styles/nightfall-personal.css";
import { Money } from "../../ui/Money";
import { addDays, formatDate, capitalize, WEEKDAYS_LONG, weekdayIndex } from "../../lib/dates";
import { freeCash, capitalForecast } from "../../lib/analytics";
import { answerDaily, answerLastWeek, answerSave, answerTop, answerUpcoming, answerWhy, intentOf, type Answer, type Intent } from "../../lib/assistant";
import { missingDailyRates, safeToSpend } from "../../lib/safeToSpend";
import { usePrivateText } from "../../ui/privateText";
import { goalInfo, goalSaved, toBase } from "../../lib/finance";
import { haptic } from "../../lib/haptics";
import { useAppData, useBalances, useCategoryMap, useEnvelopes, useLedger, useToday } from "../../store/hooks";
import { nav } from "../../store/ui";
import { Screen } from "../../nav/Screen";
import { NamedIcon } from "../../ui/icons";
import { Button } from "../../ui/primitives";
import { EventRow, useEvents } from "../plans/Plans";
import { QUESTIONS } from "../home/HomeHero";
import { tr } from "../../i18n/i18n";

const ORDER: Intent[] = ["top", "why", "save", "upcoming"];

interface Turn {
  id: number;
  question: string;
  answer: Answer | null;
}

/**
 * «Спросить Ardessa»: a short conversation about your money. The answers are
 * worked out from your records on this device — no guessing, no server —
 * and each one can show how it was counted.
 */
export function AssistantScreen({ ask }: { ask?: number }) {
  const motionOK = useOpticalMotion();
  const privateText = usePrivateText();
  const data = useAppData();
  const { entries, skipped } = useLedger();
  const balances = useBalances();
  const env = useEnvelopes();
  const categories = useCategoryMap();
  const today = useToday();
  const base = data.settings.baseCurrency;
  const events = useEvents(today, addDays(today, 14));
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const seq = useRef(0);
  const end = useRef<HTMLDivElement>(null);

  const forecast = useMemo(() => capitalForecast(data, balances, entries, today), [data, balances, entries, today]);
  const cautious = forecast.withoutIncome[forecast.withoutIncome.length-1]?.value;
  const upcoming = events.filter(e=>e.direction==="out" && !e.done).slice(0,2);
  const goal = useMemo(() => {
    const live = data.goals.filter((g) => !g.archived && goalInfo(g, goalSaved(g, env, balances), today).progress < 1 && g.currency === base);
    const g = live.find((x) => x.primary) ?? live[0];
    return g ? { id: g.id, name: g.name } : null;
  }, [data.goals, env, balances, today, base]);

  const answer = (intent: Intent, question: string): Answer | null => {
    if (intent === "daily") {
      const missing = missingDailyRates(data, today);
      if (missing.length) return {intent,text:tr("Для расчёта нужен курс {0}",missing.join(", ")),rows:[],how:tr("Курсы валют"),needsRates:true};
      return answerDaily(safeToSpend(data, balances, entries, today), base);
    }
    if (intent === "lastWeek") return answerLastWeek(question, entries, categories, today, base);
    if (intent === "top") return answerTop(entries, categories, today, base);
    if (intent === "why") return answerWhy(entries, categories, today, base);
    if (intent === "save") return answerSave(freeCash(data, balances, entries, today), goal, base);
    return answerUpcoming(
      events
        .filter((e) => !e.done && e.date >= today)
        .map((e) => ({
          date: e.date,
          title: e.title,
          amount: e.amount !== undefined ? (toBase(e.amount, e.currency ?? base, data.settings) ?? undefined) : undefined,
          direction: e.direction,
          kind: e.kind
        })),
      base
    );
  };

  const askQ = (question: string, intent: Intent | null) => {
    haptic();
    const turn = { id: ++seq.current, question, answer: intent ? answer(intent, question) : null };
    setTurns((t) => [...t, turn]);
  };

  // opened from a chip on the home screen: that question first
  useEffect(() => {
    if (ask !== undefined && ORDER[ask]) askQ(QUESTIONS[ask], ORDER[ask]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (turns.length) end.current?.scrollIntoView({ behavior: motionOK ? "smooth" : "auto", block: "end" });
  }, [turns.length, motionOK]);

  return (
    <Screen title={tr("Спросить Ardessa")} className="aux-assistant personal-assistant">
      {(skipped > 0 || forecast.missingRates.length > 0) && (
        <button type="button" className="mx-5 min-h-11 text-left text-footnote text-warning" onClick={()=>nav.push("currencies")}>
          {tr("Часть сумм не учтена")} {tr("— нет курса валюты →")}
        </button>
      )}
      {!turns.length && <>
        <button type="button" className="personal-brief" onClick={()=>nav.push("plans")}>
          <span className="red-sky-heading text-headline font-semibold">
            <DateMark date={today} size={42}/>
            <span>{capitalize(WEEKDAYS_LONG[weekdayIndex(today)])}, {formatDate(today,{long:true,year:"never"})}</span>
          </span>
          <span className="mb-1 mt-4 block text-footnote">{tr("Без новых поступлений к концу месяца")}</span>
          <Money value={cautious} currency={base} className="text-title-1" />
          <span className="mt-3 block text-subhead">{tr("Как получилась эта сумма?")} →</span>
        </button>
        {!!upcoming.length && <section className="mx-4 mb-5 border-b border-line">
          <h2 className="red-sky-heading mb-2 mt-4 text-headline font-semibold"><Facet name="plans" size={26}/>{tr("Ближайшие платежи")}</h2>
          {upcoming.map(event => <EventRow key={event.key} e={{ ...event, title: privateText(event.title) }} />)}
        </section>}
        <div className="mx-4 mb-4"><FinanceLink to="weekly" onClick={() => nav.push("weekly")} /></div>
        <div className="mx-5 mb-4 text-footnote text-ink-2">{tr("Ответы — только из ваших записей на этом устройстве, с расчётом. Без догадок.")}</div>
      </>}

      {turns.length === 0 && (
        <div className="aux-assist-prompts mx-4" data-aux-motion={motionOK ? "on" : "off"}>
          {QUESTIONS.map((q, i) => (
            <button key={q} type="button" onClick={() => askQ(q, ORDER[i])} data-prompt={ORDER[i]} className="aux-assist-prompt text-left">
              <Facet name={([ "budget", "analytics", "goal", "calendar" ] as const)[i]} size={28} />
              <span className="text-callout">{q}</span>
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-3 px-4">
        {turns.map((t) => (
          <div key={t.id} className="flex flex-col gap-2">
            <motion.div initial={motionOK ? { opacity: 0, y: 6 } : false} animate={{ opacity: 1, y: 0 }} className="aux-question fill-accent ml-auto max-w-[85%] rounded-[18px] rounded-br-[5px] px-3.5 py-2.5 text-callout text-[var(--accent-on)]">
              {privateText(t.question)}
            </motion.div>
            <motion.div initial={motionOK ? { opacity: 0, y: 8 } : false} animate={{ opacity: 1, y: 0 }} transition={{ delay: motionOK ? 0.12 : 0 }}>
              {t.answer ? data.settings.hideAmounts ? <p className="text-subhead text-ink-2">{tr("Суммы скрыты")}</p> : <AnswerCard a={t.answer} /> : <NotUnderstood onPick={(i) => askQ(QUESTIONS[i], ORDER[i])} />}
            </motion.div>
          </div>
        ))}
        <div ref={end} />
      </div>

      {turns.length > 0 && (
        <div className="scroll-x mt-4 flex gap-2 px-4">
          {QUESTIONS.map((q, i) => (
            <button key={q} type="button" onClick={() => askQ(q, ORDER[i])} className="tile min-h-11 shrink-0 rounded-full px-3 py-1.5 text-footnote">
              {q}
            </button>
          ))}
        </div>
      )}

      <form
        className="aux-ask panel mx-4 mt-4 flex min-h-12 items-center gap-2 rounded-[18px] pl-4 pr-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          askQ(text.trim(), intentOf(text));
          setText("");
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={tr("Спросите о своих деньгах")} aria-label={tr("Вопрос")} enterKeyHint="send" className="h-full min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-ink-3" />
        <button type="submit" aria-label={tr("Спросить")} disabled={!text.trim()} className="fill-accent grid h-11 w-11 shrink-0 place-items-center rounded-full text-[var(--accent-on)] disabled:opacity-30">
          <ArrowUp size={18} />
        </button>
      </form>
    </Screen>
  );
}

function AnswerCard({ a }: { a: Answer }) {
  const [how, setHow] = useState(false);
  return (
    <div className="aux-answer panel max-w-[94%] rounded-[22px] rounded-bl-[6px] p-4">
      <p className="text-callout leading-snug text-ink">{a.text}</p>
      {a.rows.length > 0 && (
        <div className="mt-3 flex flex-col gap-2.5">
          {a.rows.map((r, i) => (
            <div key={i} className="assist-amount flex items-center gap-3">
              <span className="tile grid h-9 w-9 shrink-0 place-items-center rounded-[12px]" style={r.color ? { color: r.color } : undefined}>
                <NamedIcon name={r.icon} size={17} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-subhead text-ink">{r.title}</span>
                {r.sub && <span className="block truncate text-caption text-ink-3">{r.sub}</span>}
              </span>
              <span className={cn("num shrink-0 text-subhead font-semibold", r.tone === "negative" ? "text-accent-ink" : r.tone === "positive" ? "text-positive" : "text-ink")}>{r.value}</span>
            </div>
          ))}
        </div>
      )}
      {a.intent === "daily" && (
        <Button size="sm" className="mt-3" onClick={() => a.needsRates ? nav.push("currencies") : a.rows.length ? nav.sheet("day") : nav.tab("wallets")}>
          {a.needsRates ? tr("Курсы валют") : a.rows.length ? tr("Ваш день") : tr("Счета")}
        </Button>
      )}
      {a.action && (
        <Button size="sm" className="mt-3" onClick={() => nav.sheet("goalMoney", { goalId: a.action!.goalId, direction: "deposit", amount: a.action!.amount })}>
          {tr("Отложить в «{0}»", a.action.goalName)}
        </Button>
      )}
      <button type="button" onClick={() => setHow((v) => !v)} className="mt-1 flex min-h-11 items-center gap-1 text-caption font-medium text-ink-3" aria-expanded={how}>
        <ChevronDown size={13} className={cn("transition-transform", how && "rotate-180")} />
        {tr("Как посчитано")}
      </button>
      <AnimatePresence initial={false}>
        {how && (
          <motion.p initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden pt-1.5 text-caption leading-snug text-ink-2">
            {a.how}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

function NotUnderstood({ onPick }: { onPick: (i: number) => void }) {
  return (
    <div className="aux-answer panel max-w-[94%] rounded-[22px] rounded-bl-[6px] p-4">
      <p className="text-callout text-ink">{tr("Пока я отвечаю на такие вопросы — выберите один:")}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {QUESTIONS.map((q, i) => (
          <button key={q} type="button" onClick={() => onPick(i)} className="tile rounded-full px-3 py-1.5 text-footnote">
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}
