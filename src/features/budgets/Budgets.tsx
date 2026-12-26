import "../../styles/nightfall-money.css";
import { taximeter } from "../../lib/analytics";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Gauge, Pencil, Plus, ReceiptText } from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { addMonths, diffDays, endOfMonth, monthTitle, pluralN, startOfMonth } from "../../lib/dates";
import { haptic } from "../../lib/haptics";
import { budgetStates, type BudgetState } from "../../lib/insights";
import { amountToInput, formatMoney, parseAmount } from "../../lib/money";
import { useAppData, useCategoryMap, useLedger, useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import type { ID } from "../../store/types";
import { nav, useUI } from "../../store/ui";
import { undoable } from "../../store/undo";
import { Screen } from "../../nav/Screen";
import { NamedIcon } from "../../ui/icons";
import { Money } from "../../ui/Money";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { Button, EmptyState, FormRow, Group, IconButton, IconChip, ProgressBar, inputCls } from "../../ui/primitives";
import { Sheet, SheetAction, useSheet } from "../../ui/Sheet";
import { tr } from "../../i18n/i18n";


/** Spending noticeably ahead of the calendar: more than 15 points past the share of the month gone. */
const isFast = (b: BudgetState, monthShare: number) => b.level === "ok" && b.progress > monthShare + 0.15 && b.projected > b.limit;
const toneOf = (b: BudgetState, monthShare: number) => (b.level === "over" ? "negative" : b.level === "near" || isFast(b, monthShare) ? "warning" : "ink");

function statusOf(b: BudgetState, monthShare: number, daysLeft: number, currency: string): { text: string; cls: string } {
  if (b.level === "over") return { text: tr("Превышен на {0}", formatMoney(-b.remaining, { currency })), cls: "text-negative" };
  if (b.level === "near") return { text: tr("Почти исчерпан · осталось {0}", formatMoney(b.remaining, { currency })), cls: "text-warning" };
  if (isFast(b, monthShare)) return { text: tr("Быстрее плана · к концу месяца ~{0}", formatMoney(Math.round(b.projected / 10_000) * 10_000, { currency })), cls: "text-warning" };
  return { text: tr("≈ {0} в день до конца месяца", formatMoney(Math.floor(b.remaining / daysLeft / 100) * 100, { currency })), cls: "text-ink-2" };
}

function BudgetMeter({ state, monthShare, overall }: { state: BudgetState; monthShare: number; overall?: boolean }) {
  const tone = toneOf(state, monthShare);
  if (state.progress <= 1) return (
    <ProgressBar value={state.progress} tone={overall && tone === "ink" ? "positive" : tone}
      height={overall ? 6 : 5} className="fin-meter mt-3" marker={monthShare} />
  );
  // In overflow, 100% of the width represents actual spending. The hatch is only the excess.
  const limit = 100 / state.progress;
  return <div className="nf-over" aria-hidden="true">
    <span style={{ width: limit + "%" }} />
    <i style={{ left: limit * monthShare + "%" }} />
  </div>;
}

export function BudgetsScreen({focusId,scenarioId}:{focusId?:ID;scenarioId?:ID}) {
  const animated = useOpticalMotion();
  const data = useAppData();
  const base = data.settings.baseCurrency;
  const hidden = data.settings.hideAmounts;
  const { entries } = useLedger();
  const today = useToday();
  const cats = useCategoryMap();
  const states = useMemo(() => budgetStates(data, entries, today), [data, entries, today]);
  const overall = states.find((b) => b.categoryId === null);
  const items = states.filter((b) => b.categoryId !== null).sort((a, b) => a.id === focusId ? -1 : b.id === focusId ? 1 : b.progress - a.progress);
  const daysLeft = diffDays(endOfMonth(today), today) + 1;
  const monthShare = (diffDays(today, startOfMonth(today)) + 1) / (diffDays(endOfMonth(today), startOfMonth(today)) + 1);
  const calm = items.filter((b) => toneOf(b, monthShare) === "ink").length;
  // where money goes this month without a limit — candidates for one
  const unbudgeted = useMemo(() => {
    const has = new Set(states.map((b) => b.categoryId));
    const from = startOfMonth(today);
    const by = new Map<string, number>();
    for (const e of entries) {
      if (e.tx.kind !== "expense" || e.day < from || e.day > today || !e.tx.categoryId || has.has(e.tx.categoryId)) continue;
      by.set(e.tx.categoryId, (by.get(e.tx.categoryId) ?? 0) + e.base);
    }
    return [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  }, [states, entries, today]);

  const scenario = items.find(b => b.id === scenarioId);
  if (scenario?.categoryId && !hidden) {
    const category = cats.get(scenario.categoryId);
    return <Screen title={category?.name ?? tr("Бюджет")} className="optics-view fin-view" actions={<IconButton icon={Pencil} label={tr("Изменить лимит")} onClick={()=>nav.sheet("budget",{editId:scenario.id})} />}>
      <section className="flow-summary mt-3">
        <p className="flow-caption">{tr("Остаток на {0}",pluralN(daysLeft,["день","дня","дней"]))}</p>
        <Money value={scenario.remaining} currency={base} variant="hero" className="flow-value" />
        <BudgetMeter state={scenario} monthShare={monthShare}/>
        <div className="flow-pair">
          <span>{tr("Потрачено")} <Money value={scenario.spent} currency={base} /></span>
          <span>{tr("Лимит")} <Money value={scenario.limit} currency={base} /></span>
        </div>
        <WhatIf travel={scenario.categoryId === "c-taxi" || category?.icon === "CarTaxiFront"} budget={scenario} currency={base} onClose={nav.pop} />
      </section>
    </Screen>;
  }
  return (
    <Screen title={tr("Бюджеты")} className="optics-view fin-view" large actions={<IconButton icon={Plus} label={tr("Новый бюджет")} onClick={() => nav.sheet("budget")} />}>
      <div className="-mt-2 px-5 pb-4 text-subhead text-ink-2">
        {monthTitle(today)}{" "}{tr("· осталось")}{" "}{pluralN(daysLeft, ["день", "дня", "дней"])}
        {items.length > 0 && <>{" "}{tr("· в норме")}{" "}{calm}{" "}{tr("из")}{" "}{items.length}</>}
      </div>

      {states.length === 0 ? (
        <EmptyState icon={Gauge} title={tr("Бюджетов пока нет")} text={tr("Задайте месячный лимит для категории — например, «Продукты — 30 000 ₽». Мы подскажем, когда он будет близок.")} action={<Button size="md" icon={Plus} onClick={() => nav.sheet("budget")}>{tr("Создать бюджет")}</Button>} />
      ) : (
        <div className="flex flex-col gap-3 px-4">
          {overall && (
            <button type="button" className="flow-main px-1 pb-2" onClick={() => nav.sheet("budget",{editId:overall.id})}>
              <span className="flow-caption">{overall.remaining < 0 ? tr("Превышение общего бюджета") : tr("Осталось в бюджете")}</span>
              <Money value={Math.abs(overall.remaining)} currency={base} variant="hero" tone={overall.remaining < 0 ? "negative" : "inherit"} className="flow-value" />
              <span className="flow-caption">{tr("из")} <Money value={overall.limit} currency={base} /></span>
              {!hidden && <>
                <BudgetMeter state={overall} monthShare={monthShare} overall />
                <div className="flow-pair"><span>{tr("Потрачено")} <Money value={overall.spent} currency={base} /></span><span>{Math.round(overall.progress*100)}%</span></div>
                {overall.remaining > 0 && overall.projected > overall.limit && <p className="text-footnote text-warning">{tr("При текущем темпе за месяц выйдет около")} <Money value={overall.projected} currency={base} /></p>}
              </>}
            </button>
          )}
          {items.map((b, i) => {
            const c = b.categoryId ? cats.get(b.categoryId) : undefined;
            const st = statusOf(b, monthShare, daysLeft, base);
            const travel = b.categoryId === "c-taxi" || c?.icon === "CarTaxiFront";
            return (
              <motion.section key={b.id}
                initial={animated ? { opacity: 0, y: 6 } : false} animate={{ opacity: 1, y: 0 }}
                transition={{ duration: animated ? 0.3 : 0, ease: [0.22, 1, 0.36, 1], delay: animated ? Math.min(i * 0.035, 0.16) : 0 }}
                className={cn("text-left", b.id === focusId || i === 0 ? "flow-box" : "px-1 pt-3")}>
                <button type="button" onClick={() => nav.sheet("budget", { editId:b.id })} className="flow-main">
                  <div className="flex items-center gap-2">
                    <IconChip name={c?.icon} color={c?.color} size={29} />
                    <span className="min-w-0 flex-1 text-body font-medium [overflow-wrap:anywhere]">{c?.name ?? tr("Категория")}</span>
                    {!hidden && <span className={cn("text-subhead font-semibold tnum", st.cls)}>{Math.round(b.progress*100)}%</span>}
                  </div>
                  {!hidden && <BudgetMeter state={b} monthShare={monthShare} />}
                  <div className="flow-pair">
                    <span><Money value={b.spent} currency={base} /> {tr("из")} <Money value={b.limit} currency={base} /></span>
                    <span>{b.remaining < 0 ? tr("Сверх") : tr("Ещё")} <Money value={Math.abs(b.remaining)} currency={base} /></span>
                  </div>
                  {!hidden && <p className={cn("text-footnote",st.cls)}>{st.text}</p>}
                </button>
                {!hidden && b.remaining > 0 && (travel || toneOf(b,monthShare) === "warning") && <>
                  <button type="button" className="flow-main mt-1 min-h-11 text-subhead font-semibold text-warning" onClick={() => nav.push("budgets",{scenarioId:b.id})}>
                    {tr("Как уложиться в лимит")} ›
                  </button>
                </>}
              </motion.section>
            );
          })}
          {unbudgeted.length > 0 && (
            <div className="mt-3">
              <div className="section-label px-1 pb-2.5">{tr("Без лимита в этом месяце")}</div>
              <Group className="!mx-0">
                {unbudgeted.map(([id, spent]) => {
                  const c = cats.get(id);
                  return (
                    <button key={id} type="button" onClick={() => nav.sheet("budget", { categoryId: id })} className="flex min-h-[54px] w-full items-center gap-3 px-4 py-2.5 text-left active:bg-surface-press">
                      <IconChip name={c?.icon} color={c?.color} size={30} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-body text-ink">{c?.name ?? tr("Категория")}</span>
                        <span className="block text-footnote text-ink-2">{tr("потрачено")}{" "}<Money privacy value={spent} currency={base} /></span>
                      </span>
                      <span className="tile flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-footnote font-semibold text-ink">
                        <Plus size={14} strokeWidth={2.4} />{tr("Лимит")}</span>
                    </button>
                  );
                })}
              </Group>
            </div>
          )}
          <p className="px-1 pt-1 text-caption text-ink-3">{tr("Метка показывает, сколько месяца прошло. Штриховка показывает траты сверх лимита.")}</p>
        </div>
      )}
    </Screen>
  );
}

/** Local simulation only. The last observed purchase sets the initial price. */
function WhatIf({travel,budget,currency,onClose}: {travel:boolean;budget:BudgetState;currency:string;onClose:()=>void}) {
  const {entries} = useLedger();
  const today = useToday();
  const typical = useMemo(() => {
    for(let i=entries.length-1;i>=0;i--) {
      const row = entries[i];
      if(row.tx.categoryId === budget.categoryId && row.tx.kind === "expense" && row.day <= today && row.base > 0) return row.base;
    }
    return Math.max(100,Math.round(budget.remaining / 3));
  },[entries,budget,today]);
  const [price,setPrice] = useState(typical);
  const step = typical >= 10000 ? 1000 : typical >= 1000 ? 100 : 1;
  const min = Math.max(step,Math.floor(typical/(3*step))*step);
  const max = Math.max(min+step,Math.round(typical * 2/(step*10)) * step*10,typical);
  const {count,cost,left} = taximeter(budget.remaining,price);
  const label = travel ? tr("Примерная цена поездки") : tr("Примерная цена покупки");
  return <section className="flow-divider">
    <h3 className="flow-heading">{travel ? tr("Сколько поездок осталось?") : tr("Сколько покупок осталось?")}</h3>
    <div className="flow-pair"><span>{label}</span><Money value={price} currency={currency} /></div>
    <input className="h-10 w-full accent-[var(--warning)]" type="range" min={min} max={max} step={typical % step === 0 ? step : 1} value={price}
      aria-label={label} aria-valuetext={formatMoney(price,{currency})}
      onChange={e => setPrice(Number(e.currentTarget.value))} />
    <div className="flex justify-between text-caption text-ink-2"><Money value={min} currency={currency} /><Money value={max} currency={currency} /></div>
    <div className="flow-box my-7" aria-live="polite">
      <strong>{pluralN(count,travel ? ["поездка","поездки","поездок"] : ["покупка","покупки","покупок"])} {tr("по")} <Money value={price} currency={currency}/></strong>
      <div className="flow-pair"><span>{tr("Стоимость")}</span><Money value={cost} currency={currency} /></div>
      <div className="flow-pair"><span>{tr("Останется")}</span><Money value={left} currency={currency} tone="positive" /></div>
    </div>
    <p className="mb-3 text-caption text-ink-2">{tr("Проверка суммы не создаёт операцию.")}</p>
    <Button block variant="secondary" onClick={onClose}>{tr("Вернуться в бюджет")}</Button>
  </section>;
}

export function BudgetSheet({ editId, categoryId: presetCategory }: { editId?: ID; categoryId?: ID }) {
  const { close } = useSheet();
  const existing = useData((s) => (editId ? s.budgets.find((b) => b.id === editId) : undefined));
  const base = useData((s) => s.settings.baseCurrency);
  const budgets = useData((s) => s.budgets);
  const categories = useData((s) => s.categories);
  const today = useToday();
  const { entries } = useLedger();
  const [categoryId, setCategoryId] = useState<string>(existing ? existing.categoryId ?? "__all" : presetCategory ?? "");
  const [limit, setLimit] = useState(existing ? amountToInput(existing.limit).replace(",", ".") : "");
  const taken = new Set(budgets.filter((b) => b.id !== existing?.id).map((b) => b.categoryId ?? "__all"));
  const options = [{ id: "__all", name: tr("Все расходы"), icon: "Gauge" }, ...categories.filter((c) => c.kind === "expense" && !c.archived)].filter((c) => !taken.has(c.id));

  const typical = useMemo(() => {
    if (!categoryId) return 0;
    const from = addMonths(startOfMonth(today), -3, 1);
    const to = startOfMonth(today);
    let sum = 0;
    for (const e of entries) {
      if (e.tx.kind !== "expense" || e.day < from || e.day >= to) continue;
      if (categoryId !== "__all" && e.tx.categoryId !== categoryId) continue;
      sum += e.base;
    }
    return Math.round(sum / 3);
  }, [categoryId, entries, today]);

  const amount = parseAmount(limit);
  const valid = !!categoryId && amount > 0;

  const save = () => {
    if (!valid) return;
    useData.getState().saveBudget({ id: existing?.id, categoryId: categoryId === "__all" ? null : categoryId, limit: amount });
    haptic("success");
    close();
  };

  return (
    <Sheet
      title={existing ? tr("Бюджет") : tr("Новый бюджет")}
      left={<SheetAction onClick={close}>{tr("Отмена")}</SheetAction>}
      right={<SheetAction strong disabled={!valid} onClick={save}>{tr("Готово")}</SheetAction>}
    >
      <div className="flex flex-col gap-5 pt-1">
        <Group footer={typical > 0 ? tr("Обычно вы тратите здесь около {0} в месяц.", formatMoney(typical, { currency: base })) : undefined}>
          <FormRow label={tr("Лимит в месяц")}>
            <input autoFocus inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value.replace(/[^\d.,]/g, ""))} placeholder="0" className={cn(inputCls, "text-right tnum")} />
          </FormRow>
          {typical > 0 && !limit && (
            <div className="px-4 pb-3">
              <button type="button" onClick={() => setLimit(String(Math.ceil(typical / 100 / 1000) * 1000))} className="text-subhead font-medium text-accent-ink">{tr("Подставить")}{" "}{formatMoney(Math.ceil(typical / 100 / 1000) * 100_000, { currency: base })}
              </button>
            </div>
          )}
        </Group>
        <Group header={tr("Категория")}>
          <div className="grid grid-cols-2 gap-1.5 p-2">
            {(existing ? [...options, ...(existing.categoryId ? categories.filter((c) => c.id === existing.categoryId) : [{ id: "__all", name: tr("Все расходы"), icon: "Gauge" }])].filter((v, i, a) => a.findIndex((x) => x.id === v.id) === i) : options).map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={categoryId === c.id}
                onClick={() => setCategoryId(c.id)}
                className={cn("flex h-11 items-center gap-2 rounded-md px-3 text-left text-subhead transition-colors", categoryId === c.id ? "bg-ink text-ink-inverse" : "tile")}
              >
                <NamedIcon name={c.icon} size={16} strokeWidth={1.9} className="shrink-0" />
                <span className="truncate">{c.name}</span>
              </button>
            ))}
          </div>
        </Group>
        {existing && (
          <div className="flex flex-col gap-2 px-4">
            <Button
              variant="secondary"
              block
              icon={ReceiptText}
              onClick={() => {
                close();
                useUI.getState().setTxFilter({ kind: "expense", categoryId: existing.categoryId ?? undefined, period: "month" }, true);
                nav.tab("transactions");
              }}
            >{tr("Операции за месяц")}</Button>
            <Button
              variant="danger"
              block
              onClick={() => {
                undoable(tr("Бюджет удалён"), () => useData.getState().deleteBudget(existing.id));
                close();
              }}
            >{tr("Удалить бюджет")}</Button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
