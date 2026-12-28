import { useState } from "react";
import { tr } from "../../i18n/i18n";
import { amountToInput, CURRENCIES, formatMoney } from "../../lib/money";
import { parseTripBudget, readTrip, travelDocuments, tripAllowance, type TripBudget, type TripPlan } from "../../lib/trip";
import { useData } from "../../store/store";
import type { Goal } from "../../store/types";
import { nav } from "../../store/ui";
import { Check, ChevronDown, ChevronRight, ListChecks, NotebookPen, Plane, Wallet } from "../../ui/glyphs";
import { Button, Toggle } from "../../ui/primitives";
import { isTravel } from "../planner/travel";
import { travelGoal } from "./presentation";

function Spending({ saved, currency, save }: {
  saved?: TripBudget;
  currency: string;
  save: (budget: TripBudget) => void;
}) {
  const [editing, setEditing] = useState(!saved);
  const [amount, setAmount] = useState(amountToInput(saved?.total ?? 0));
  const [days, setDays] = useState(String(saved?.days ?? 7));
  const [code, setCode] = useState(saved?.currency ?? (CURRENCIES.some(c => c.code === currency) ? currency : "RUB"));
  const draft = parseTripBudget(amount, days, code);
  const current = editing ? draft : saved;
  const perDay = current && tripAllowance(current);
  const fmt = (n: number) => formatMoney(n, { currency: current?.currency, kopecks: "auto" });
  const field = "tile mt-1 min-h-11 w-full min-w-0 rounded-xl px-2.5 text-body text-ink";

  return (
    <div className="pb-3">
      {editing &&
        <div className="grid gap-2 text-footnote text-ink-2" style={{ gridTemplateColumns: "minmax(0,1fr) 5.2rem 4rem" }}>
          <label>{tr("На поездку")}
            <input className={field} inputMode="decimal" placeholder="0" maxLength={24} value={amount} onChange={e => setAmount(e.target.value)} />
          </label>
          <label>{tr("Валюта")}
            <select className={field} value={code} onChange={e => setCode(e.target.value)}>
              {CURRENCIES.map(c => <option key={c.code} value={c.code}>{c.code}</option>)}
            </select>
          </label>
          <label>{tr("Дней")}
            <input className={field} inputMode="numeric" maxLength={3} value={days} onChange={e => setDays(e.target.value)} />
          </label>
        </div>}
      {current && perDay ?
        <div className="mt-2 break-words rounded-2xl bg-positive-soft px-3 py-2 text-footnote">
          <div className="num text-headline font-semibold text-positive">{tr("{0} в день", fmt(perDay.daily))}</div>
          <div className="mt-0.5">{fmt(current.total)} · {current.currency} · {tr("Дней")} {current.days}</div>
          {perDay.remainder > 0 && <div>{tr("Останется {0}", fmt(perDay.remainder))}</div>}
        </div> :
        <p className="mt-2 text-footnote text-ink-2">{tr("Введите сумму и число дней от 1 до 365.")}</p>}
      <p className="my-2 text-footnote text-ink-2">{tr("Расчёт в валюте поездки. Деньги на счетах и в цели не меняются.")}</p>
      {editing ?
        <div className="flex flex-wrap gap-2">
          <Button size="md" disabled={!draft} onClick={() => {
            if (draft) { save(draft); setEditing(false); }
          }}>{tr("Сохранить")}</Button>
          {saved && <Button size="md" variant="secondary" onClick={() => {
            setAmount(amountToInput(saved.total)); setDays(String(saved.days)); setCode(saved.currency);
            setEditing(false);
          }}>{tr("Отмена")}</Button>}
        </div> :
        <Button size="md" variant="secondary" onClick={() => setEditing(true)}>{tr("Изменить бюджет")}</Button>}
    </div>
  );
}

export function TripPreparation({ goal }: { goal: Goal }) {
  const trip = readTrip(goal.trip);
  const notes = useData(s => s.notes);
  const hidden = useData(s => s.settings.hideAmounts);
  const [open, setOpen] = useState(Boolean(trip.documents || trip.budget || trip.bookings));
  if (goal.archived || (!goal.trip && !travelGoal(goal) && !isTravel(goal.name))) return null;

  function update(patch: Partial<TripPlan>) {
    useData.getState().updateGoal(goal.id, { trip: { ...trip, ...patch } });
  }
  const done = trip.checked ?? [];
  const labels = {
    passport: tr("Паспорт"),
    entry: tr("Условия въезда"),
    tickets: tr("Билеты"),
    insurance: tr("Страховка")
  };
  const title = tr("Подготовка к поездке");
  const links = notes.filter(n => n.links.some(l => l.type === "goal" && l.id === goal.id));
  const toggle = (key: "bookings" | "documents" | "budget", label: string, Icon: typeof Plane) => (
    <div className="flex min-h-[54px] items-center gap-2 border-t border-line">
      <Icon size={18} className="shrink-0 text-ink-2" />
      <span className="flex-1 text-subhead font-medium">{label}</span>
      {key === "documents" && trip.documents && <span className="num text-footnote text-ink-2">{done.length}/{travelDocuments.length}</span>}
      <Toggle checked={!!trip[key]} label={label} onChange={on => update({ [key]: on })} />
    </div>
  );

  return (
    <section className="panel mx-4 rounded-[22px] px-4" aria-label={title}>
      <h2><button type="button" className="flex min-h-[58px] w-full items-center gap-2 py-2 text-left" aria-expanded={open} onClick={() => setOpen(v => !v)}>
        <Plane className="shrink-0 text-positive" size={20} />
        <span className="flex-1 text-headline font-semibold">{title}</span>
        <ChevronDown size={18} className={open ? "rotate-180" : ""} />
      </button></h2>
      {open && <>
        {toggle("documents", tr("Документы"), ListChecks)}
        {trip.documents && <div className="mb-3 rounded-2xl bg-surface-press px-3">
          {travelDocuments.map(key => {
            const on = done.includes(key);
            return (
              <button type="button" key={key} role="checkbox" aria-checked={on} className="flex min-h-11 w-full items-center gap-3 text-left text-subhead"
                onClick={() => update({ checked: on ? done.filter(d => d !== key) : [...done, key] })}>
                <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${on ? "border-positive text-positive" : "border-line-strong"}`}>
                  {on && <Check size={14} strokeWidth={2.5} />}
                </span>
                {labels[key]}
              </button>
            );
          })}
        </div>}
        {toggle("budget", tr("Бюджет на месте"), Wallet)}
        {trip.budget && (hidden ?
          <p className="pb-3 text-footnote text-ink-2">{tr("Сумма скрыта")}</p> :
          <Spending currency={goal.currency} saved={trip.spending} save={spending => update({ spending })} />)}
        {toggle("bookings", tr("Бронирования"), NotebookPen)}
        {trip.bookings && <div className="pb-4">
          {links.map(n => (
            <button type="button" key={n.id} className="flex min-h-11 w-full items-center justify-between gap-2 text-subhead" onClick={() => nav.push("note", { id: n.id })}>
              <span className="truncate">{hidden ? tr("Заметка") : n.title || tr("Без названия")}</span>
              <ChevronRight className="shrink-0 text-ink-2" size={16} />
            </button>
          ))}
          <p className="mb-2 text-footnote text-ink-2">{tr("Заметки этой цели. Не записывайте данные паспортов и карт.")}</p>
          <Button variant="secondary" size="md" block onClick={() => {
            const id = useData.getState().addNote({ title: tr("Бронирования"), links: [{ type: "goal", id: goal.id }] });
            nav.push("note", { id, isNew: true });
          }}>{tr("Добавить заметку")}</Button>
        </div>}
      </>}
    </section>
  );
}
