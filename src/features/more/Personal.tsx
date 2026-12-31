import { useEffect, useMemo, useState } from "react";
import { tr } from "../../i18n/i18n";
import { addDays, capitalize, formatRelative } from "../../lib/dates";
import { showcase } from "../../store/showcase";
import type { AppData, ID } from "../../store/types";
import { nav } from "../../store/ui";
import { DateMark, Facet } from "../../ui/Facet";
import { Check, SlidersHorizontal } from "../../ui/glyphs";
import { useEvents } from "../plans/Plans";
import { closestGoal, frequentExpense, personalItems, readPersonal, type PersonalItem } from "./personalActions";
import "./personal.css";

interface Props {
  data: AppData;
  today: string;
  balances: Record<ID, number>;
  env: Record<ID, number>;
}

const key = "ardessa-profile-actions-v1";

function initial() {
  if (showcase) return [...personalItems];
  try { return readPersonal(localStorage.getItem(key)); }
  catch { return [...personalItems]; }
}

export function Personal(props:Props) {
  const [picked, setPicked] = useState(initial);
  const [edit, setEdit] = useState(false);
  useEffect(()=>{
    if (showcase) return;
    const sync = (e: StorageEvent) => {
      if (e.key === key || e.key === null) setPicked(readPersonal(e.newValue));
    };
    window.addEventListener("storage",sync);
    return ()=>window.removeEventListener("storage",sync);
  },[]);
  const change = (next:PersonalItem[]) => {
    setPicked(next);
    if (showcase) return;
    try { localStorage.setItem(key, next.join(",")); }
    catch { nav.toast(tr("Выбор сохранится до закрытия приложения"),{tone:"warning"}); }
  };
  const labels = {
    expense:tr("Частый расход"), payment:tr("Ближайший платёж"), goal:tr("Пополнить цель")
  };
  const enabled = picked.length > 0;
  // Never put inferred names, dates or progress in the DOM while privacy is on.
  if (props.data.settings.hideAmounts) return null;
  return <section className="personal-suggest" aria-label={tr("Для вас")}>
    <div className="personal-bar">
      <h2 className="text-headline font-semibold">{tr("Для вас")}</h2>
      <button type="button" onClick={()=>!enabled && !edit ? change([...personalItems]) : setEdit(!edit)} aria-expanded={edit}>
        <SlidersHorizontal size={16}/>{edit ? tr("Готово") : enabled ? tr("Настроить") : tr("Включить")}
      </button>
    </div>
    {edit ? <div className="personal-pick">
      <p className="text-footnote text-ink-2">{tr("Подсказки по расходам за 30 дней, ближайшим платежам и прогрессу целей. Выбор хранится на этом устройстве.")}</p>
      {personalItems.map(item=><button type="button" key={item} role="switch" aria-checked={picked.includes(item)}
        onClick={()=>change(picked.includes(item) ? picked.filter(i=>i!==item) : [...picked,item])}>
        {labels[item]}<span aria-hidden>{picked.includes(item) && <Check size={16}/>}</span>
      </button>)}
      <button type="button" className="text-accent-ink" onClick={()=>{change(enabled ? [] : [...personalItems]); setEdit(false);}}>
        {enabled ? tr("Отключить все") : tr("Включить все")}
      </button>
    </div> : enabled && <Suggestions {...props} picked={picked} labels={labels}/>}
  </section>;
}

function Suggestions({data,today,env,balances,picked,labels}:Props & {picked:PersonalItem[]; labels:Record<PersonalItem,string>}) {
  const events = useEvents(today,addDays(today,29));
  const category = useMemo(()=>picked.includes("expense") ? frequentExpense(data,today) : undefined,[picked,data,today]);
  const goal = useMemo(()=>picked.includes("goal") ? closestGoal(data,balances,env) : undefined,[picked,data,balances,env]);
  const payment = picked.includes("payment") && events.find(e=>e.direction==="out" && !e.done && (e.amount??0)>0);
  const actions: {id:PersonalItem; text:string; run:()=>void}[] = [];
  if (category) actions.push({id:"expense",text:category.name,run:()=>nav.sheet("composer", {
    kind:"expense",categoryId:category.categoryId,walletId:category.walletId
  })});
  if (payment) actions.push({id:"payment",text:capitalize(formatRelative(payment.date)),run:payment.onOpen});
  if (goal) actions.push({id:"goal",text:goal.name,run:()=>nav.sheet("goalMoney",{goalId:goal.id,direction:"deposit"})});
  if (!actions.length) return <p className="text-footnote text-ink-2">{tr("Подсказки появятся, когда будут повторяющиеся траты, платежи или цели.")}</p>;
  const short = {expense:tr("Расход"),payment:tr("Платёж"),goal:tr("В цель")};
  return <div className="personal-list">
    {actions.map(({id,text,run})=><button type="button" key={id} data-action={id} aria-label={labels[id]+" · "+text} onClick={run}>
      <span className="red-tool-mark">
        {id==="payment" && payment ? <DateMark date={payment.date} size={36}/> :
          <Facet name={id==="expense"?"expense":"goal"} size={30}/>}
      </span>
      <span className="min-w-0">
        <span className="block text-caption text-ink-2">{short[id]}</span>
        <strong className="block truncate text-subhead">{text}</strong>
      </span>
    </button>)}
  </div>;
}
