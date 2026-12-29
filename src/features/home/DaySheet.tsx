import { FinanceLink } from "../../ui/FinanceLink";
import { locale } from "../../i18n/i18n";
import { useMemo, useState } from "react";
import { CalendarCheck, CircleCheckBig, ReceiptText } from "../../ui/glyphs";
import { capitalize, dayOf, formatDate, startOfWeek, pluralN } from "../../lib/dates";
import { safeToSpend, type SpendingLimit } from "../../lib/safeToSpend";
import { AllowanceCalendar } from "./AllowanceCalendar";
import { dayPlan } from "../../lib/tasks";
import { useAppData, useBalances, useLedger, useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import { nav, useUI } from "../../store/ui";
import { activeWallets } from "../../lib/finance";
import { AllowanceSummary } from "./AllowanceSummary";
import { Money } from "../../ui/Money";
import { Button, Group, ProgressBar, Segmented } from "../../ui/primitives";
import { Sheet, useSheet } from "../../ui/Sheet";
import { TxRow, usePresentCtx } from "../transactions/TxRow";
import { useLingering } from "../planner/actions";
import { tr } from "../../i18n/i18n";
import { PurchasePreview } from "./PurchasePreview";

/** Behind the day card: today's money and tasks in plain numbers. */
export function DaySheet({accountsOpen=false}:{accountsOpen?:boolean}) {
  const { close } = useSheet();
  const data = useAppData();
  const balances = useBalances();
  const { entries } = useLedger();
  const today = useToday();
  const tasks = useData((s) => s.tasks);
  const transactions = useData((s) => s.transactions);
  const keep = useLingering();
  const ctx = usePresentCtx();
  const base = data.settings.baseCurrency;
  const s = useMemo(() => safeToSpend(data, balances, entries, today), [data, balances, entries, today]);
  const hidden = data.settings.hideAmounts;
  const conservative = useMemo(() => !hidden && s?.expected
    ? safeToSpend(data, balances, entries, today, "no-receipts") : null, [data, balances, entries, today, hidden, s]);
  const index = useUI(state => state.homeCardIndex);
  const wallets = activeWallets(data.wallets);
  const selected = wallets[index - (wallets.length > 1 ? 1 : 0)];
  const plan = useMemo(() => dayPlan(tasks, today, keep), [tasks, today, keep]);
  const todays = useMemo(() => transactions.filter((t) => dayOf(t.date) === today && (t.kind === "expense" || t.kind === "income")).sort((a, b) => (a.date < b.date ? 1 : -1)), [transactions, today]);
  const [tab, setTab] = useState<"today" | "calendar" | "math">("today");
  const section = hidden || !s ? "today" : tab;
  const title = capitalize(new Intl.DateTimeFormat(locale(), { weekday: "long", day: "numeric", month: "long" }).format(new Date(today+"T12:00")));

  const go = (fn: () => void) => {
    close();
    window.setTimeout(fn, 120);
  };

  return (
    <Sheet title={tr("Ваш день")} ariaLabel={tr("Ваш день")} tall tone="indigo">
      <div className="px-5 pb-4 text-center text-subhead text-ink-2">{title}</div>

      {s && (
        <section className="flow-summary allowance-sheet">
          <AllowanceSummary accountsOpen={accountsOpen} limit={s} conservative={conservative} showAccounts={section==="today"}>
            {!hidden && <Segmented className="allowance-tabs my-3" value={section} onChange={setTab}
              options={[
                {value:"today",label:tr("Сегодня")},
                {value:"calendar",label:tr("По дням")},
                {value:"math",label:tr("Расчёт")}
              ]}/>}
          </AllowanceSummary>
          {section==="today" && <PurchasePreview remaining={s.today}/>}
          {section==="calendar" && <AllowanceCalendar limit={s} open={id=>go(()=>nav.sheet("tx",{id}))}/>}
          {section==="math" && <div className="allowance-focus">
            <h2 className="text-headline font-semibold mb-2">{tr("Как получился лимит")}</h2>
            {s.budgetLimit && <p className="mb-2 text-footnote text-ink-2">
              {s.basis === "budget" ? tr("Сегодня меньше остаётся по бюджету.") : tr("Сегодня меньше остаётся на расходных счетах.")}
            </p>}
            <LimitDetails limit={s} budget={s.basis === "budget"} base={base} />
            {s.budgetLimit && (
              <details className="flow-divider">
                <summary className="cursor-pointer py-3 text-subhead font-medium">
                  {s.basis === "budget" ? tr("Расчёт по счетам") : tr("Расчёт по бюджету")}
                </summary>
                <LimitDetails limit={s.basis === "budget" ? s.cashLimit : s.budgetLimit} budget={s.basis !== "budget"} base={base} />
              </details>
            )}
          </div>}
        </section>
      )}

      {section==="today" && <>
      <div className="mx-4 mt-4"><FinanceLink to="payday" onClick={() => go(() => nav.push("payday"))} /></div>
      <div className="mx-4 mt-4"><Button block onClick={() => go(() => nav.sheet("composer", { kind: "expense", walletId: selected?.id }))}>{tr("Добавить расход")}</Button></div>
      {todays.length > 0 && (
        <div className="mt-4">
          <Group header={tr("Операции сегодня")}>
            {todays.slice(0, 6).map((tx) => (
              <TxRow key={tx.id} tx={tx} ctx={ctx} onOpen={(t) => go(() => nav.sheet("tx", { id: t.id }))} />
            ))}
          </Group>
        </div>
      )}


      <div className="mt-4">
        <Group header={tr("Дела")}>
          <div className="p-4">
            <div className="flex items-baseline justify-between">
              <span className="text-title-3 font-semibold tnum">
                {plan.completed}{" "}
                <span className="text-subhead font-normal text-ink-3">{tr("из")}{" "}{plan.total}</span>
              </span>
              <span className="text-footnote text-ink-2">{plan.total === 0 ? tr("на сегодня ничего") : plan.completed === plan.total ? tr("всё сделано") : tr("осталось {0}", plan.total - plan.completed)}</span>
            </div>
            <ProgressBar value={plan.total ? plan.completed / plan.total : 0} tone={plan.total && plan.completed === plan.total ? "positive" : "ink"} className="mt-3" />
          </div>
        </Group>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-2 px-4">
        <Button variant="secondary" icon={CircleCheckBig} onClick={() => go(() => nav.planner("today"))}>{tr("Открыть дела")}</Button>
        <Button variant="secondary" icon={ReceiptText} onClick={() => go(() => nav.tab("transactions"))}>{tr("Все операции")}</Button>
        <Button variant="secondary" icon={CalendarCheck} onClick={() => go(() => nav.sheet("weekReview", { from: startOfWeek(today) }))}>{tr("Итоги недели")}</Button>
      </div>
      </>}
    </Sheet>
  );
}

function LimitDetails({ limit: l, budget, base }: { limit: SpendingLimit; budget: boolean; base: string }) {
  return (
    <>
      <div className="flow-pair"><span>{budget ? tr("Бюджет на месяц") : tr("На расходных счетах до трат")}</span><Money value={l.start} currency={base} /></div>
      {budget && <div className="flow-pair"><span>{tr("До сегодняшнего дня")}</span><Money value={-l.prior} currency={base} /></div>}
      {!!l.paidToday && <div className="flow-pair"><span>{tr("Сегодня оплачено по плану")}</span><Money value={-l.paidToday} currency={base} /></div>}
      {!!l.income && <div className="flow-pair"><span>{tr("Поступления по плану")}</span><Money value={l.income} currency={base} sign="always" tone="positive" /></div>}
      <div className="flow-pair"><span>{tr("Платежи по плану")}</span><Money value={-l.planned} currency={base} /></div>
      {!!l.transfers && <div className="flow-pair"><span>{tr("Между счетами")}</span><Money value={l.transfers} currency={base} sign="always" className="flow-blue" /></div>}
      <div className="flow-pair flow-total"><span>{tr("На {0}", pluralN(l.days, ["день","дня","дней"]))}</span><Money value={l.pool} currency={base} /></div>
      {!budget && <p className="text-footnote text-ink-2">{tr("Проверили каждый день до конца месяца. Самый строгий лимит действует по {0} включительно.", formatDate(l.until))}</p>}
      <p className="text-footnote text-ink-2">{l.pool < 0 ? tr("После запланированных расходов свободных денег не останется.") : tr("Делим на {0} и округляем вниз до целой суммы.", l.days)}</p>
      <div className="flow-pair"><span>{tr("Норма на день")}</span><Money value={l.allowance} currency={base} /></div>
      <div className="flow-pair"><span>{tr("Обычные траты сегодня")}</span><Money value={-l.spentToday} currency={base} /></div>
      <div className="flow-pair flow-total"><span>{tr("Остаток на сегодня")}</span><Money value={l.today} currency={base} /></div>
    </>
  );
}
