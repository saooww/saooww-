import { locale } from "../../i18n/i18n";
import { useMemo } from "react";
import { CalendarCheck, CircleCheckBig, ReceiptText } from "../../ui/glyphs";
import { capitalize, dayOf, startOfWeek } from "../../lib/dates";
import { safeToSpend } from "../../lib/safeToSpend";
import { monthDots, type DayMark } from "../../lib/monthRing";
import { dayPlan } from "../../lib/tasks";
import { useAppData, useBalances, useLedger, useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import { nav } from "../../store/ui";
import { Money } from "../../ui/Money";
import { Button, Group, ProgressBar } from "../../ui/primitives";
import { Sheet, useSheet } from "../../ui/Sheet";
import { TxRow, usePresentCtx } from "../transactions/TxRow";
import { useLingering } from "../planner/actions";
import { tr } from "../../i18n/i18n";

/** Behind the day card: today's money and tasks in plain numbers. */
export function DaySheet() {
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
  const plan = useMemo(() => dayPlan(tasks, today, keep), [tasks, today, keep]);
  const todays = useMemo(() => transactions.filter((t) => dayOf(t.date) === today && (t.kind === "expense" || t.kind === "income")).sort((a, b) => (a.date < b.date ? 1 : -1)), [transactions, today]);
  const dots = useMemo(() => monthDots(entries, today, s?.allowance ?? 0), [entries, today, s]);
  const count = (m: DayMark) => dots.filter((d) => d.mark === m).length;
  const title = capitalize(new Intl.DateTimeFormat(locale(), { weekday: "long", day: "numeric", month: "long" }).format(new Date()));

  const go = (fn: () => void) => {
    close();
    window.setTimeout(fn, 120);
  };

  return (
    <Sheet title={tr("Ваш день")} ariaLabel={tr("Ваш день")} tall>
      <div className="px-5 pb-4 text-center text-subhead text-ink-2">{title}</div>

      {s && s.allowance > 0 && (
        <Group header={tr("Деньги")}>
          <div className="grid grid-cols-3 gap-2 p-3">
            <Stat label={s.today < 0 ? tr("Сверх нормы") : tr("Можно ещё")}>
              <Money value={Math.abs(s.today)} currency={base} tone={s.today < 0 ? "negative" : "default"} privacy />
            </Stat>
            <Stat label={tr("Потрачено")}>
              <Money value={s.spentToday} currency={base} privacy />
            </Stat>
            <Stat label={tr("Норма")}>
              <Money value={s.allowance} currency={base} privacy />
            </Stat>
          </div>
          <div className="px-4 pb-4">
            <ProgressBar value={s.allowance ? Math.min(1, s.spentToday / s.allowance) : 0} tone={s.today < 0 ? "negative" : "ink"} />
            <div className="mt-2 text-footnote text-ink-2">
              {s.daysLeft === 1 ? tr("Последний день месяца") : tr("До конца месяца {0} дн.", s.daysLeft)}{" "}{tr("· норма пересчитывается каждое утро")}</div>
          </div>
        </Group>
      )}

      {s && s.allowance > 0 && (
        <div className="mt-4">
          <Group header={tr("Дни этого месяца")} footer={tr("Норма — сегодняшняя сумма на день.")}>
            <div className="grid grid-cols-3 gap-2 p-3">
              <Legend color="var(--positive)" label={tr("без трат")} n={count("free")} />
              <Legend color="color-mix(in srgb, var(--ink) 62%, transparent)" label={tr("в норме")} n={count("ok")} />
              <Legend color="var(--accent)" label={tr("сверх нормы")} n={count("over")} />
            </div>
          </Group>
        </div>
      )}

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
    </Sheet>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="tile rounded-[14px] px-3 py-2.5">
      <div className="text-caption text-ink-2">{label}</div>
      <div className="mt-0.5 truncate text-subhead font-semibold tnum text-ink">{children}</div>
    </div>
  );
}

function Legend({ color, label, n }: { color: string; label: string; n: number }) {
  return (
    <div className="tile flex flex-col items-start rounded-[14px] px-3 py-2.5">
      <span className="flex items-center gap-1.5 text-caption text-ink-2">
        <span className="h-2 w-2 rounded-full" style={{ background: color }} />
        {label}
      </span>
      <span className="num mt-1 text-title-3 font-semibold text-ink">{n}</span>
    </div>
  );
}
