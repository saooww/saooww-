import "../../styles/nightfall-money.css";
import "../analytics/finance33.css";
import "../analytics/report.css";
import { rateOf } from "../../lib/finance";
import { forecastMovements, taximeter } from "../../lib/analytics";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Gauge, Pencil, Plus, ReceiptText } from "../../ui/glyphs";
import { cn } from "../../lib/cn";
import { addMonths, diffDays, endOfMonth, monthTitle, pluralN, startOfMonth } from "../../lib/dates";
import { haptic } from "../../lib/haptics";
import { budgetProjection, budgetStates, type BudgetState } from "../../lib/insights";
import { amountToInput, formatMoney, parseBalance } from "../../lib/money";
import { useAppData, useCategoryMap, useLedger, useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import type { ID } from "../../store/types";
import { nav, useUI } from "../../store/ui";
import { undoable } from "../../store/undo";
import { Screen } from "../../nav/Screen";
import { Facet } from "../../ui/Facet";
import { NamedIcon } from "../../ui/icons";
import { Money } from "../../ui/Money";
import { usePrivateText } from "../../ui/privateText";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { Button, EmptyState, FormRow, Group, IconButton, IconChip, ProgressBar, inputCls } from "../../ui/primitives";
import { Sheet, SheetAction, useSheet } from "../../ui/Sheet";
import { tr } from "../../i18n/i18n";


const toneOf = (b: BudgetState) => (b.level === "over" ? "negative" : b.level === "near" || b.risk ? "warning" : "ink");

function statusOf(b: BudgetState, daysLeft: number, currency: string, free: number): { text: string; cls: string } {
  if (b.level === "over") return { text: tr("Превышен на {0}", formatMoney(-b.remaining, { currency })), cls: "text-negative" };
  if (b.risk) return { text: tr("Риск превысить лимит · прогноз {0}", budgetProjection(b, currency)), cls: "text-warning" };
  if (b.level === "near") return { text: tr("Почти исчерпан · осталось {0}", formatMoney(b.remaining, { currency })), cls: "text-warning" };
  return { text: tr("≈ {0} в день до конца месяца", formatMoney(Math.floor(free / daysLeft), { currency })), cls: "text-ink-2" };
}

function BudgetMeter({ state, monthShare, overall }: { state: BudgetState; monthShare: number; overall?: boolean }) {
  const tone = toneOf(state);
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
  const display = usePrivateText();
  const { entries } = useLedger();
  const today = useToday();
  const cats = useCategoryMap();
  const states = useMemo(() => budgetStates(data, entries, today), [data, entries, today]);
  const reserved = useMemo(() => {
    const { plannedExpenses, plannedSpend } = forecastMovements(data, today, endOfMonth(today));
    const totals = new Map<string | null, number>([[null, plannedSpend]]);
    for (const item of plannedExpenses) if (item.categoryId) {
      totals.set(item.categoryId, (totals.get(item.categoryId) ?? 0) + item.amount);
    }
    return totals;
  }, [data,today]);
  const missing = data.wallets.some(w => !rateOf(w.currency,data.settings) && (!w.archived || data.transactions.some(t => t.walletId === w.id && t.kind === "expense" && t.date.slice(0,7) === today.slice(0,7))));
  const inspect = (categoryId: string | null) => {
    const ui = useUI.getState();
    ui.setTxFilter({ kind:"expense", categoryId:categoryId ?? undefined, period:"month" }, true);
    ui.popToRoot("transactions");
    ui.setTab("transactions");
  };
  const overall = states.find((b) => b.categoryId === null);
  const items = states.filter((b) => b.categoryId !== null).sort((a, b) => a.id === focusId ? -1 : b.id === focusId ? 1 : b.progress - a.progress);
  const daysLeft = diffDays(endOfMonth(today), today) + 1;
  const monthShare = (diffDays(today, startOfMonth(today)) + 1) / (diffDays(endOfMonth(today), startOfMonth(today)) + 1);
  const [riskOnly,setRiskOnly] = useState(false);
  const calm = items.filter((b) => toneOf(b) === "ink").length;
  const filtered = !hidden && !missing && riskOnly && calm < items.length;
  const visible = filtered ? items.filter(b=>toneOf(b)!=="ink") : items;
  // where money goes this month without a limit — candidates for one
  const unbudgeted = useMemo(() => {
    const has = new Set(states.map((b) => b.categoryId));
    const valid = new Set(data.categories.filter(c=>c.kind==="expense" && !c.archived).map(c=>c.id));
    const from = startOfMonth(today);
    const by = new Map<string, number>();
    for (const e of entries) {
      if (e.tx.kind !== "expense" || e.day < from || e.day > today || !e.tx.categoryId || !valid.has(e.tx.categoryId) || has.has(e.tx.categoryId)) continue;
      by.set(e.tx.categoryId, (by.get(e.tx.categoryId) ?? 0) + e.base);
    }
    return [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  }, [states, entries, today,data.categories]);

  const scenario = items.find(b => b.id === scenarioId);
  const overallFree = (overall?.remaining ?? 0) - (reserved.get(null) ?? 0);
  const available = (b:BudgetState) => b.remaining - (reserved.get(b.categoryId) ?? 0);
  if (scenario?.categoryId && !hidden && !missing && available(scenario) > 0) {
    const category = cats.get(scenario.categoryId);
    return <Screen title={category?.name ?? tr("Бюджет")} className="optics-view fin-view" actions={<IconButton icon={Pencil} label={tr("Изменить лимит")} onClick={()=>nav.sheet("budget",{editId:scenario.id})} />}>
      <section className="flow-summary a34-scenario red-budget-scenario mt-3">
        <p className="flow-caption red-budget-label"><Facet name="budget" size={25}/>{tr("Остаток на {0}",pluralN(daysLeft,["день","дня","дней"]))}</p>
        <Money value={available(scenario)} currency={base} variant="hero" className="flow-value" />
        <BudgetMeter state={scenario} monthShare={monthShare}/>
        <div className="flow-pair">
          <span>{tr("Потрачено")} <Money value={scenario.spent} currency={base} /></span>
          <span>{tr("Лимит")} <Money value={scenario.limit} currency={base} /></span>
        </div>
        {!!reserved.get(scenario.categoryId) && <div className="flow-pair"><span>{tr("Запланировано")}</span><Money value={reserved.get(scenario.categoryId)!} currency={base} /></div>}
        <WhatIf travel={scenario.categoryId === "c-taxi" || category?.icon === "CarTaxiFront"} budget={{...scenario,remaining:available(scenario)}} currency={base} onClose={nav.pop} />
      </section>
    </Screen>;
  }
  return (
    <Screen title={tr("Бюджеты")} className="optics-view fin-view" large actions={<IconButton icon={Plus} label={tr("Новый бюджет")} onClick={() => nav.sheet("budget")} />}>
      <div className="px-4 pb-4 text-subhead text-ink-2">
        {monthTitle(today)}{" "}{tr("· осталось")}{" "}{pluralN(daysLeft, ["день", "дня", "дней"])}
        {!hidden && !missing && items.length > 0 && <>{" "}{tr("· в норме")}{" "}{calm}{" "}{tr("из")}{" "}{items.length}</>}
      </div>

      {!hidden && missing && <button type="button" className="mx-5 mb-4 min-h-11 text-left text-footnote text-warning" onClick={()=>nav.push("currencies")}>
        {tr("Без курса валюты итог может быть неполным. Проверить курсы")} ›
      </button>}
      {states.length === 0 ? (
        <EmptyState icon={Gauge} title={tr("Бюджетов пока нет")} text={display(tr("Задайте месячный лимит для категории — например, «Продукты — 30 000 ₽». Мы подскажем, когда он будет близок."))} action={<Button size="md" icon={Plus} onClick={() => nav.sheet("budget")}>{tr("Создать бюджет")}</Button>} />
      ) : (
        <div className="a34-budget red-budget flex flex-col gap-3 px-4">
          {overall && (
            <button type="button" className="a34-hero on-dark flow-main" onClick={() => nav.sheet("budget",{editId:overall.id})}>
              <span className="flow-caption red-budget-label"><Facet name="budget" size={29}/>{missing ? tr("Общий лимит") : !hidden && overall.remaining < 0 ? tr("Превышение общего бюджета") : tr("Осталось в бюджете")}</span>
              <Money value={missing?overall.limit:Math.abs(overall.remaining)} currency={base} variant="hero" tone={!missing && !hidden && overall.remaining < 0 ? "negative" : "inherit"} className="flow-value" />
              {!missing && <span className="flow-caption">{tr("из")} <Money value={overall.limit} currency={base} /></span>}
              {!hidden && !missing && <>
                <BudgetMeter state={overall} monthShare={monthShare} overall />
                <div className="flow-pair"><span>{tr("Потрачено")} <Money value={overall.spent} currency={base} /></span><span>{Math.round(overall.progress*100)}%</span></div>
                {!missing && !!reserved.get(null) && <div className="flow-pair"><span>{tr("Запланировано")}</span><Money value={reserved.get(null)!} currency={base}/></div>}
                {!missing && overall.remaining > 0 && <div className="fin33-remainder">
                  <span>{overallFree < 0 ? tr("Не хватает на планы") : tr("В день после планов")}</span>
                  <Money value={overallFree < 0 ? -overallFree : Math.floor(overallFree / daysLeft)} currency={base} tone={overallFree < 0 ? "negative" : "inherit"} />
                </div>}
                {!missing && overall.risk && <p className="text-footnote text-warning">{tr("При текущем темпе за месяц выйдет около")} <Money value={overall.projected} currency={base} /></p>}
              </>}
            </button>
          )}
          {!hidden && !missing && overall && <div className="red-budget-links">
            <button type="button" className="fin33-link" onClick={()=>inspect(null)}><Facet name="diary" size={23}/>{tr("Операции за месяц")}</button>
            <button type="button" className="fin33-link" onClick={()=>nav.push("plans")}><Facet name="plans" size={23}/>{tr("Планы")}</button>
          </div>}
          {!overall && <button type="button" className="fin33-link" onClick={()=>nav.sheet("budget",{categoryId:"__all"})}>＋ {tr("Общий лимит")}</button>}
          {!hidden && !missing && items.length>1 && calm<items.length && <div className="a34-switch">
            <button type="button" aria-pressed={!filtered} onClick={()=>setRiskOnly(false)}>{tr("Все")} · {items.length}</button>
            <button type="button" aria-pressed={filtered} onClick={()=>setRiskOnly(true)}>{tr("Требуют внимания")} · {items.length-calm}</button>
          </div>}
          {visible.map((b, i) => {
            const c = b.categoryId ? cats.get(b.categoryId) : undefined;
            const free = available(b);
            const st = statusOf(b, daysLeft, base, free);
            return (
              <motion.section key={b.id}
                initial={animated ? { opacity: 0, y: 6 } : false} animate={{ opacity: 1, y: 0 }}
                transition={{ duration: animated ? 0.3 : 0, ease: [0.22, 1, 0.36, 1], delay: animated ? Math.min(i * 0.035, 0.16) : 0 }}
                className="fin33-budget fin33-panel text-left" data-focus={b.id === focusId} data-budget-id={b.id}>
                <button type="button" onClick={() => nav.sheet("budget", { editId:b.id })} className="flow-main">
                  <div className="flex items-center gap-3">
                    <IconChip name={c?.icon} color={c?.color} size={36} />
                    <span className="min-w-0 flex-1 text-body font-medium [overflow-wrap:anywhere]">{display(c?.name ?? tr("Категория"))}</span>
                    {!hidden && !missing && <span className={cn("text-subhead font-semibold tnum", st.cls)}>{Math.round(b.progress*100)}%</span>}
                  </div>
                  {!hidden && !missing && <BudgetMeter state={b} monthShare={monthShare} />}
                  {missing ? <div className="flow-pair">{tr("Лимит")} <Money value={b.limit} currency={base}/></div> :
                  <div className="flow-pair">
                    <span><Money value={b.spent} currency={base} /> {tr("из")} <Money value={b.limit} currency={base} /></span>
                    <span className={cn(!hidden && b.remaining < 0 && "text-negative")}>{!hidden && b.remaining < 0 ? tr("Сверх") : tr("Ещё")} <Money value={Math.abs(b.remaining)} currency={base} /></span>
                  </div>}
                  {!hidden && !missing && !!reserved.get(b.categoryId) && <div className="flow-pair"><span>{tr("Запланировано")}</span><Money value={reserved.get(b.categoryId)!} currency={base} /></div>}
                  {!hidden && !missing && b.remaining >= 0 && <p className={cn("text-footnote",st.cls)}>{free < 0 && b.remaining >= 0 ? tr("Не хватает на планы") + " · " + formatMoney(-free,{currency:base}) : st.text}</p>}
                </button>
                <div className="red-category-links">
                  <button type="button" className="fin33-link" onClick={() => inspect(b.categoryId)}>{tr("Операции")} ›</button>
                  {!hidden && !missing && free > 0 && <button type="button" className="fin33-link" onClick={() => nav.push("budgets",{scenarioId:b.id})}>
                    {tr("Как уложиться в лимит")} ›
                  </button>}
                </div>
              </motion.section>
            );
          })}
          {!hidden && !missing && !filtered && unbudgeted.length > 0 && (
            <div className="mt-3">
              <div className="section-label px-1 pb-2.5">{tr("Без лимита в этом месяце")}</div>
              <Group className="!mx-0">
                {unbudgeted.map(([id, spent]) => {
                  const c = cats.get(id);
                  return (
                    <button key={id} type="button" onClick={() => nav.sheet("budget", { categoryId: id })} className="flex min-h-[54px] w-full items-center gap-3 px-4 py-2.5 text-left active:bg-surface-press">
                      <IconChip name={c?.icon} color={c?.color} size={30} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-body text-ink">{display(c?.name ?? tr("Категория"))}</span>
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
          {!hidden && <p className="px-1 pt-1 text-caption text-ink-3">{tr("Метка показывает, сколько месяца прошло. Штриховка показывает траты сверх лимита.")} {tr("Расчёт по категории учитывает её планы. Проверьте также общий бюджет и остаток на счёте.")}</p>}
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
    <input className="min-h-11 w-full accent-[var(--accent)]" type="range" min={min} max={max} step={typical % step === 0 ? step : 1} value={price}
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
  const hidden = useData((s) => s.settings.hideAmounts);
  const display = usePrivateText();
  const budgets = useData((s) => s.budgets);
  const categories = useData((s) => s.categories);
  const today = useToday();
  const { entries, skipped } = useLedger();
  const data = useAppData();
  const [categoryId, setCategoryId] = useState<string>(existing ? existing.categoryId ?? "__all" : presetCategory ?? "");
  const [limit, setLimit] = useState(existing ? amountToInput(existing.limit).replace(",", ".") : "");
  const taken = new Set(budgets.filter((b) => b.id !== existing?.id).map((b) => b.categoryId ?? "__all"));
  const options = [{ id: "__all", name: tr("Все расходы"), icon: "Gauge" }, ...categories.filter((c) => c.kind === "expense" && !c.archived)].filter((c) => !taken.has(c.id));

  const typical = useMemo(() => {
    if (hidden || skipped || !categoryId) return 0;
    const from = addMonths(startOfMonth(today), -3, 1);
    const to = startOfMonth(today);
    let sum = 0;
    for (const e of entries) {
      if (e.tx.kind !== "expense" || e.day < from || e.day >= to) continue;
      if (categoryId !== "__all" && e.tx.categoryId !== categoryId) continue;
      sum += e.base;
    }
    return Math.round(sum / 3);
  }, [hidden, skipped, categoryId, entries, today]);

  const amount = parseBalance(limit) ?? 0; // Reject ambiguous pasted separators and negative limits.
  const valid = !!categoryId && !taken.has(categoryId) && amount > 0 && (!editId || !!existing)
    && (categoryId === "__all" || categories.some(c=>c.kind === "expense" && c.id === categoryId && (!c.archived || existing?.categoryId === c.id)));
  const draft = useMemo(()=>{
    if (!valid || hidden || skipped || data.wallets.some(w=>!w.archived && !rateOf(w.currency,data.settings))) return null;
    const candidate = {id:"preview", categoryId:categoryId==="__all"?null:categoryId,limit:amount,createdAt:today};
    return budgetStates({...data,budgets:[candidate]},entries,today)[0];
  },[valid,hidden,skipped,categoryId,amount,data,entries,today]);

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
            <input aria-label={tr("Лимит в месяц")} autoFocus inputMode="decimal" value={limit} aria-invalid={!!limit && amount <= 0} onChange={(e) => setLimit(e.target.value)} placeholder="0" className={cn(inputCls, "text-right tnum")} />
          </FormRow>
          {!!limit && amount <= 0 && <p className="px-4 pb-3 text-footnote text-negative" role="alert">{tr("Укажите положительную сумму с точностью до двух знаков.")}</p>}
          {typical > 0 && typical !== amount && (
            <div className="px-4 pb-3">
              <button type="button" onClick={() => setLimit(amountToInput(typical))} className="min-h-11 text-subhead font-medium text-accent-ink">{tr("Подставить")}{" "}{formatMoney(typical, { currency: base })}
              </button>
            </div>
          )}
        </Group>
        {draft && <section className="fin33-panel a34-scenario red-budget-scenario mx-4" aria-live="polite">
          <div className="text-headline font-semibold red-budget-label"><Facet name="budget" size={25}/>{tr("Если сохранить лимит")}</div>
          <div className="flow-pair"><span>{tr("Потрачено")}</span><Money value={draft.spent} currency={base} /></div>
          <div className="flow-pair"><span>{draft.remaining<0 ? tr("Сверх лимита") : tr("Осталось в бюджете")}</span>
            <Money value={Math.abs(draft.remaining)} tone={draft.remaining<0?"negative":"positive"} currency={base} /></div>
          <div className="flow-pair"><span>{tr("Прогноз до конца месяца")}</span>
            <Money value={draft.projected} currency={base} tone={draft.projected>draft.limit?"negative":"inherit"}/></div>
        </section>}
        <Group header={tr("Категория")}>
          <div className="red-type-grid red-category-grid">
            {(existing ? [...options, ...(existing.categoryId ? categories.filter((c) => c.id === existing.categoryId) : [{ id: "__all", name: tr("Все расходы"), icon: "Gauge" }])].filter((v, i, a) => a.findIndex((x) => x.id === v.id) === i) : options).map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={categoryId === c.id}
                onClick={() => setCategoryId(c.id)}
                className="flex items-center gap-2 text-left text-subhead text-ink"
              >
                {c.id==="__all" ? <Facet name="budget" size={22}/> : <NamedIcon name={c.icon} size={19} strokeWidth={1.9} className="shrink-0" />}
                <span>{display(c.name)}</span>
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
                useUI.getState().popToRoot("transactions");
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
