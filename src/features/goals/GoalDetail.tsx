import { usePrivateText } from "../../ui/privateText";
import "../../styles/optics-finance.css";
import { useMemo, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Pencil, Star, Target, Trash2 } from "../../ui/glyphs";
import { dayOf, formatDate, formatDayHeading, pluralN } from "../../lib/dates";
import { goalPace, goalPlan, goalStatus } from "../../lib/goals";
import { goalInfo, goalSaved } from "../../lib/finance";
import { formatMoney } from "../../lib/money";
import { useAppData, useBalances, useEnvelopes, useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import type { ID } from "../../store/types";
import { nav } from "../../store/ui";
import { confirmDelete, undoable } from "../../store/undo";
import { Screen } from "../../nav/Screen";
import { Facet } from "../../ui/Facet";
import { GoalVisual } from "./GoalVisual";
import { GoalPaceChart } from "./GoalPace";
import { GoalWhatIf } from "./GoalWhatIf";
import { GoalTasks } from "./GoalTasks";
import { TripPreparation } from "./TripPreparation";
import { TravelLesson } from "../english/TravelLesson";
import { Money } from "../../ui/Money";
import { Button, EmptyState, Group, Row } from "../../ui/primitives";
import { tr } from "../../i18n/i18n";

export function GoalDetail({ id }: { id: ID }) {
  const goal = useData((s) => s.goals.find((g) => g.id === id));
  const transactions = useData((s) => s.transactions);
  const wallets = useData((s) => s.wallets);
  const data = useAppData();
  const hidden = data.settings.hideAmounts;
  const display = usePrivateText();
  const balances = useBalances();
  const env = useEnvelopes();
  const today = useToday();

  const history = useMemo(
    () => transactions.filter((t) => t.goalId === id).sort((a, b) => (a.date < b.date ? 1 : -1)),
    [transactions, id]
  );

  const pace = useMemo(() => (goal ? goalPace(goal, data, balances, today) : 0), [goal, data, balances, today]);
  const [allHistory, setAllHistory] = useState(false);

  if (!goal) {
    return (
      <Screen title={tr("Цель")}>
        <EmptyState icon={Target} title={tr("Цель удалена")} />
      </Screen>
    );
  }

  const info = goalInfo(goal, goalSaved(goal, env, balances), today);
  const plan = goalPlan(info.remaining,today,goal.deadline);
  const linked = goal.walletId ? wallets.find((w) => w.id === goal.walletId) : undefined;
  const status = goalStatus(goal, info, pace, today);
  const shown = allHistory ? history : history.slice(0, 5);

  return (
    <Screen title={tr("Цель")} className="optics-view fin-view fin-tone-gold goal-detail" actions={<button type="button" className="h-9 px-1 text-body text-accent-ink" onClick={() => nav.sheet("goal", { editId: goal.id })}>{tr("Изменить")}</button>}>
      <div className="px-4 pt-1">
        <GoalVisual goal={goal} info={info} status={status} />
      </div>

      <div className="goal-detail-actions mx-4 mt-3 flex gap-3 [&>*]:min-w-0 [&>*]:flex-1">
          {!info.done && <Button icon={ArrowDownToLine} onClick={() => nav.sheet("goalMoney", { goalId: goal.id, direction: "deposit" })}>{tr("Пополнить")}</Button>}
          <Button variant="secondary" icon={ArrowUpFromLine} disabled={info.saved <= 0} onClick={() => nav.sheet("goalMoney", { goalId: goal.id, direction: "withdraw" })}>{tr("Снять")}</Button>
      </div>

      {!hidden && <>
        <div className="g36-pace-card mx-4 mt-3 px-4 pb-3 pt-4">
          <h2 className="goal-title mb-2 text-headline font-semibold"><Facet name="analytics" size={24}/>{tr("Темп накоплений")}</h2>
          <GoalPaceChart goal={goal} info={info} />
        </div>

        <GoalWhatIf key={goal.id} goal={goal} info={info} pace={pace} />
      </>}

      <div className="mt-6 flex flex-col gap-5">
        <Group footer={linked ? tr("Прогресс равен балансу кошелька «{0}». Пополнение — это перевод на него.", display(linked.name)) : tr("У цели свой баланс: пополнения переносят деньги из кошелька, а снятие возвращает их обратно.")}>
          {!info.done && <Row title={tr("Осталось накопить")} value={<Money value={info.remaining} currency={goal.currency} />} />}
          <Row title={tr("Срок")} value={goal.deadline ? `${formatDate(goal.deadline, { year: "always" })}${plan.days !== null && plan.days > 0 && !info.done ? ` · ${pluralN(plan.days, ["день", "дня", "дней"])}` : ""}` : tr("Без срока")} />
          {info.monthly !== null && !info.done && <Row title={tr("Откладывать в месяц")} value={<Money value={info.monthly} currency={goal.currency} className="font-semibold text-ink" />} />}
          {!info.done && <Row title={tr("Темп за 3 месяца")} value={hidden ? tr("Сумма скрыта") : pace > 0 ? tr("{0} в месяц", formatMoney(pace, { currency: goal.currency })) : tr("нет прироста")} />}
          {linked && <Row title={tr("Кошелёк")} value={display(linked.name)} chevron onClick={() => nav.push("wallet", { id: linked.id })} />}
        </Group>

        <GoalTasks goal={goal} />
        <TripPreparation key={goal.id} goal={goal} />
        <TravelLesson goal={goal} />

        <section>
          <h2 className="section-label px-5 pb-2.5">{tr("История")}</h2>
          {history.length === 0 ? (
            <div className="mx-5 rounded-lg border border-dashed border-line-strong px-4 py-6 text-center text-subhead text-ink-2">{tr("Пополнений пока не было")}</div>
          ) : (
            <Group>
              {shown.map((t) => {
                const deposit = t.kind === "transfer" ? t.toWalletId === goal.walletId : t.flow === "out";
                const w = wallets.find((x) => x.id === (t.kind === "transfer" ? (deposit ? t.walletId : t.toWalletId) : t.walletId));
                return (
                  <Row
                    key={t.id}
                    leading={<Facet name={deposit ? "income" : "expense"} tone={deposit ? "mint" : "red"} size={30}/>}
                    title={deposit ? tr("Пополнение") : tr("Снятие")}
                    subtitle={`${formatDayHeading(dayOf(t.date))}${w ? ` · ${deposit ? tr("из") : tr("в")} «${display(w.name)}»` : ""}`}
                    value={<Money value={deposit ? t.toAmount ?? t.amount : -t.amount} sign="always" tone={deposit ? "positive" : "default"} currency={goal.currency} />}
                    onClick={() => nav.sheet("tx", { id: t.id })}
                  />
                );
              })}
              {history.length > 5 && (
                <button type="button" onClick={() => setAllHistory((v) => !v)} className="w-full py-3 text-center text-subhead font-medium text-accent-ink active:opacity-60">
                  {allHistory ? tr("Свернуть") : tr("Показать все · {0}", history.length)}
                </button>
              )}
            </Group>
          )}
        </section>

        <Group>
          <Row icon={Pencil} title={tr("Изменить цель")} chevron onClick={() => nav.sheet("goal", { editId: goal.id })} />
          <Row icon={Star} title={goal.primary ? tr("Убрать с главного экрана") : tr("Показывать на главном экране")} onClick={() => useData.getState().setPrimaryGoal(goal.id)} />
          <Row
            icon={Trash2}
            iconTone="negative"
            title={tr("Удалить цель")}
            destructive
            onClick={() =>
              confirmDelete({
                title: tr("Удалить «{0}»?", display(goal.name)),
                message: linked ? tr("Кошелёк и его деньги останутся без изменений.") : info.saved > 0 ? tr("Накопленные {0} вернутся в кошельки, из которых их переводили.", hidden ? tr("Сумма скрыта") : formatMoney(info.saved, { currency: goal.currency })) : undefined,
                onConfirm: () => {
                  nav.pop();
                  setTimeout(() => undoable(tr("Цель удалена"), () => useData.getState().deleteGoal(goal.id)), 380);
                }
              })
            }
          />
        </Group>
      </div>
    </Screen>
  );
}
