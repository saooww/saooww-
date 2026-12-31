import { useMemo, useRef, useState, type CSSProperties } from "react";
import { tr } from "../../i18n/i18n";
import { allocationContext, allocationReceipt, alreadyAllocated, checkAllocation, postedIncomes, type AllocationContext, type AllocationDraft } from "../../lib/allocation36";
import { dayOf, formatDate } from "../../lib/dates";
import { amountToInput, currencySymbol, formatMoney, formatNumber, formatShare, parseBalance } from "../../lib/money";
import { IncomeStreams } from "./IncomeStreams";
import { haptic } from "../../lib/haptics";
import { Screen } from "../../nav/Screen";
import { useAppData, useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import type { AppData } from "../../store/types";
import { nav } from "../../store/ui";
import { undoable } from "../../store/undo";
import { DateMark, Facet } from "../../ui/Facet";
import { Button } from "../../ui/primitives";
import "./allocation.css";

const format = (n: number, currency: string) => formatMoney(n, { currency, kopecks: "auto" });
const fields = ["payments", "reserve", "goal"] as const;
const colors = ["#ff6271", "#a4bcff", "#ffcd87", "#5fddbb"];
const icons = ["calendar", "lock", "goal", "wallet"] as const;
const tones = ["red", "ice", "amber", "mint"] as const;
const labels = () => [tr("Платежи"), tr("Резерв"), tr("На цель"), tr("На жизнь")];
const input = (amount: number) => {
  const formatted = formatNumber(amount, { kopecks:"auto" });
  return parseBalance(formatted) === amount ? formatted : amountToInput(amount) || "0";
};
const values = (d: AllocationDraft) => [d.payments, d.reserve, d.goal, d.total - d.payments - d.reserve - d.goal];

export function AllocationScreen({ incomeId }: { incomeId?: string }) {
  const data = useAppData();
  return <Screen title={tr("Распределить доход")} className="optics-view fin-view">
    <div className="alloc36">
      {data.settings.hideAmounts
        ? <p className="a36-panel">{tr("Суммы скрыты. Чтобы распределить доход, включите их показ.")}</p>
        : <Picker data={data} incomeId={incomeId} />}
    </div>
  </Screen>;
}

function Picker({ data, incomeId }: { data: AppData; incomeId?: string }) {
  const today = useToday();
  const incomes = useMemo(() => postedIncomes(data, today), [data, today]);
  const wallets = useMemo(() => new Map(data.wallets.map(w => [w.id, w])), [data.wallets]);
  const [picked, setPicked] = useState(incomeId);
  const preferred = incomes.find(t => !alreadyAllocated(t) && wallets.get(t.walletId!)?.kind !== "savings")
    ?? incomes.find(t => !alreadyAllocated(t)) ?? incomes[0];
  const selected = picked === undefined ? preferred : incomes.find(t => t.id === picked);
  const ctx = useMemo(() => selected && allocationContext(data, selected.id, today), [data, today, selected]);
  const receipt = selected && allocationReceipt(selected);
  if (!incomes.length) return <>
    <div className="a36-cover"><h2>{tr("Сначала запишите доход")}</h2><p>{tr("Здесь появятся поступления на активные счета. Ожидаемые суммы в расчёт не входят.")}</p></div>
    <Button block onClick={() => nav.sheet("composer", { kind: "income" })}>{tr("Добавить доход")}</Button>
  </>;
  return <>
    <label className="a36-source">{tr("Поступление")}
      <select value={selected?.id ?? ""} onChange={e => setPicked(e.target.value)}>
        {!selected && <option value="" disabled>{tr("Выберите другое поступление")}</option>}
        {incomes.map(t => {
          const w = wallets.get(t.walletId!)!;
          const title = t.note || data.categories.find(c => c.id === t.categoryId)?.name || tr("Доход");
          return <option key={t.id} value={t.id}>{alreadyAllocated(t) ? "✓ " : ""}{format(t.amount, w.currency)} · {title} · {formatDate(dayOf(t.date))} · {w.name}</option>;
        })}
      </select>
    </label>
    {ctx && ctx.total > 0 ? <Editor key={ctx.income.id} ctx={ctx} keep={() => setPicked(ctx.income.id)} />
      : receipt ? <>
        <Hero draft={receipt} title={tr("Доход распределён")} subtitle={formatDate(receipt.day)} />
        <Summary draft={receipt} data={data} />
        <p className="a36-info"><Facet name="check" size={23} tone="mint"/>{tr("Это разбивка на дату распределения. Повторно провести её нельзя.")}</p>
      </> : <p className="a36-panel">{ctx ? tr("На этом счёте нет доступного остатка.") : tr("Это поступление недоступно для распределения.")}</p>}
  </>;
}

function Hero({ draft, title, subtitle, choose, limits, update }: {
  draft: AllocationDraft; title: string; subtitle: string;
  choose?: (index: number) => void; limits?: number[];
  update?: (index: number, amount: number) => void;
}) {
  const [active, select] = useState(0);
  const parts = values(draft);
  const names = labels();
  const valid = draft.total > 0 && parts.every(n => Number.isSafeInteger(n) && n >= 0);
  const shares = parts.map(n => valid ? n / draft.total : 0);
  const portion = parts[active];
  const pool = portion + parts[3];
  const maximum = Math.min(pool, limits?.[active] ?? 0);
  const adjust = (value: number) => update?.(active, Math.max(0, Math.min(maximum, value)));
  const interactive = !!update;
  return <section className="a36-cover">
    <div className="review-key"><Facet name="money" tone="mint" size={28}/>{title}</div>
    <strong><span key={draft.incomeId} className="num-display cash-figure">{format(draft.total,draft.currency)}</span></strong>
    <p>{subtitle}</p>
    <div className="a36-flow">
      <div className="a36-streambox"><IncomeStreams shares={shares} colors={colors} active={interactive ? active : undefined}/></div>
      <div className="a36-outputs">
        {names.map((name, i) => {
          const content = <>
            <span>{name} <em>{valid ? formatShare(shares[i], 1) : "—"}</em></span>
            <b className="num">{valid ? format(parts[i], draft.currency) : "—"}</b>
          </>;
          const style = { "--a36-color": colors[i] } as CSSProperties;
          return interactive && i < 3 ?
            <button type="button" key={i} style={style} aria-pressed={i === active} onClick={() => {
              if (i !== active) haptic();
              select(i);
              if (!valid || !limits?.[i]) choose?.(i);
            }}>{content}</button>
            : <div key={i} style={style}>{content}</div>;
        })}
      </div>
    </div>
    {interactive && valid && maximum > 0 && <div className="a36-mix" style={{ "--a36-color": colors[active] } as CSSProperties}>
      <div><span>{names[active]}</span><span>{names[3]}</span></div>
      <input className="a36-range" type="range" min={0} max={maximum} step={1}
        aria-label={names[active]} aria-valuetext={format(Math.min(maximum, portion), draft.currency)}
        style={{ "--filled": Math.min(100, portion / maximum * 100) + "%" } as CSSProperties}
        value={Math.min(maximum, portion)}
        onKeyDown={e => {
          const sign = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 :
            e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
          if (!sign) return;
          e.preventDefault();
          adjust(portion + sign * Math.max(1, Math.round(maximum / 100)));
        }}
        onChange={e => {
          const exact = e.currentTarget.valueAsNumber;
          const step = maximum < 10_000 ? 1 : maximum < 1_000_000 ? 100 : 10_000;
          adjust(exact === maximum ? maximum : Math.round(exact / step) * step);
        }} />
    </div>}
  </section>;
}

function Summary({ draft, data }: { draft: AllocationDraft; data: AppData }) {
  const wallet = (id?: string) => data.wallets.find(w => w.id === id)?.name;
  const source = wallet(draft.walletId);
  const goal = data.goals.find(g => g.id === draft.goalId)?.name;
  const names = [source, wallet(draft.reserveId), [goal, wallet(draft.goalWalletId)].filter(Boolean).join(" · "), source];
  const parts = values(draft);
  return <section className="a36-panel">
    {labels().map((name, i) => <div key={i} className="a36-summary">
      <div><span className="review-key"><Facet name={icons[i]} tone={tones[i]} size={24}/>{name}</span>{parts[i] > 0 && <small>{names[i]}</small>}</div>
      <b className="num">{format(parts[i], draft.currency)}</b>
    </div>)}
  </section>;
}

function Editor({ ctx, keep }: { ctx: AllocationContext; keep: () => void }) {
  const data = useAppData();
  const [base, setBase] = useState(ctx.suggestion);
  const [amounts, setAmounts] = useState(() => fields.map(k => input(base[k])));
  const [review, setReview] = useState(false);
  const [failed, setFailed] = useState(false);
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const [payments, reserve, goal] = amounts.map(v => parseBalance(v) ?? NaN);
  const draft = { ...base, payments, reserve, goal };
  const error = checkAllocation(ctx, draft);
  const money = (n: number) => format(n, draft.currency);
  const names = labels();
  const left = values(draft)[3];
  const selectedGoal = ctx.goals.find(g => g.id === draft.goalId);
  const reset = () => {
    setBase(ctx.suggestion);
    setAmounts(fields.map(k => input(ctx.suggestion[k])));
    setReview(false);
    setFailed(false);
  };
  const choose = (index: number) => {
    const row = refs.current[index];
    row?.scrollIntoView({ block: "center" });
    (row?.querySelector<HTMLElement>("select, button") ?? row?.querySelector("input"))?.focus({ preventScroll: true });
  };
  const submit = () => {
    if (error) return;
    if (!review) { setReview(true); return; }
    keep();
    if (!undoable(tr("Доход распределён"), () => useData.getState().allocateIncome(draft))) {
      setFailed(true);
      setReview(false);
    }
  };
  return <>
    <Hero draft={draft} title={review ? tr("К подтверждению") : tr("Можно распределить")}
      subtitle={ctx.wallet.name + " · " + formatDate(dayOf(ctx.income.date))} choose={review ? undefined : choose}
      limits={[draft.total, base.reserveId ? draft.total : 0, selectedGoal?.remaining ?? 0]}
      update={review ? undefined : (i, n) => setAmounts(prev => prev.map((v, j) => i === j ? input(n) : v))} />
    {ctx.total < ctx.income.amount && <p className="a36-info">{tr("Счёт содержит меньше суммы дохода. В расчёте только доступный остаток.")}</p>}
    {review ? <>
      <Summary draft={draft} data={data} />
      <p className="a36-info">{tr("Со счёта будет перенесено {0}. На платежи и жизнь останется {1} из поступления.", money(reserve + goal), money(payments + left))}</p>
      <p className="a36-info">{tr("Это запись в ARDESSA. Деньги в банке не перемещаются. Платежи останутся неоплаченными.")}</p>
    </> : <>
      <div className="a36-balance">
        <h2>{tr("На жизнь")} <span className="a36-live num">{!error ? money(left) : "—"}</span></h2>
        <button type="button" onClick={reset}>{tr("Пересчитать")}</button>
      </div>
      <section className="a36-panel">
        {names.map((name, i) => {
          return <div key={i} ref={el => { refs.current[i] = el; }} className="a36-row" style={{ "--a36-color": colors[i] } as CSSProperties}>
            <div className="a36-line">
              <span><span className="a36-icon"><Facet name={icons[i]} tone={tones[i]} size={25}/></span>{name}</span>
              {i < 3 ? <label className="a36-input">
                <input aria-label={name} inputMode="decimal" value={amounts[i]} onFocus={e => e.currentTarget.select()}
                  maxLength={23}
                  onChange={e => setAmounts(amounts.map((v, j) => i === j ? e.target.value : v))} />
                {currencySymbol(draft.currency)}
              </label> : <b aria-live="polite" className="num">{!error ? money(left) : "—"}</b>}
            </div>
            {i === 0 && (ctx.items.length ? <details>
              <summary>{tr("Платежи со счёта за 30 дней · {0}", money(ctx.due))}</summary>
              {ctx.items.map((item, index) => <div className="a36-event" key={index}><DateMark date={item.date} size={36}/><span>{formatDate(item.date)} · {item.title}</span><b>{money(item.amount)}</b></div>)}
            </details> : <small>{tr("На 30 дней по этому счёту нет запланированных платежей.")}</small>)}
            {i === 1 && (ctx.destinations.length ? <select aria-label={tr("Счёт для резерва")} value={base.reserveId ?? ""}
              onChange={e => setBase({ ...base, reserveId: e.target.value || undefined })}>
              <option value="">{tr("Выберите счёт для резерва")}</option>
              {ctx.destinations.map(w => <option value={w.id} key={w.id}>{w.name}</option>)}
            </select> : <button className="a36-new" onClick={() => nav.sheet("wallet")}>{tr("Добавить счёт в {0}", draft.currency)}</button>)}
            {i === 2 && (ctx.goals.length ? <>
              <select aria-label={tr("Выберите цель")} value={base.goalId ?? ""} onChange={e => {
                const g = ctx.goals.find(x => x.id === e.target.value);
                setBase({ ...base, goalId: g?.id, goalWalletId: g?.walletId });
              }}>
                <option value="">{tr("Выберите цель")}</option>
                {ctx.goals.map(g => <option value={g.id} key={g.id}>{g.name}</option>)}
              </select>
              {selectedGoal && <small>{tr("До цели осталось {0}", money(selectedGoal.remaining))}</small>}
            </> : <button className="a36-new" onClick={() => nav.sheet("goal")}>{tr("Добавить цель в {0}", draft.currency)}</button>)}
            {i === 3 && <small>{tr("Остаток поступления после распределения. Деньги останутся на этом счёте.")}</small>}
          </div>;
        })}
      </section>
      <p className="a36-info">{tr("Сначала учитываем плановые и регулярные расходы на 30 дней. Из остатка предлагаем по 10% на накопительный счёт и цель, если они есть. Суммы можно менять.")}</p>
    </>}
    {error && <p className="a36-error" role="alert">{error}</p>}
    {failed && <p className="a36-error" role="alert">{tr("Распределение не сохранено. Проверьте счета и пересчитайте суммы.")}</p>}
    <Button block disabled={!!error} onClick={submit}>{review ? tr("Подтвердить") : tr("Проверить")}</Button>
    {review && <Button variant="secondary" block onClick={() => setReview(false)}>{tr("Изменить")}</Button>}
  </>;
}
