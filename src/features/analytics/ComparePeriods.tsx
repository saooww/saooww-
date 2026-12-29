import { useState } from "react";
import { ChevronDown, ChevronRight } from "../../ui/glyphs";
import { useCategoryMap } from "../../store/hooks";
import { useUI } from "../../store/ui";
import { formatDate, pluralN } from "../../lib/dates";
import type { Range, PeriodStats } from "../../lib/finance";
import { Money } from "../../ui/Money";
import { tr } from "../../i18n/i18n";
import { drivers, type Comparison } from "./compare";

type Props = {
  stats:PeriodStats; prev:PeriodStats; range:Range; previous:Range; visibleEnd:string;
  mode: Comparison; setMode:(mode:Comparison)=>void; walletId?:string; base:string;
};

export function ComparePeriods({ stats,prev,range,previous,visibleEnd,mode,setMode,walletId,base }:Props) {
  const [income, setIncome] = useState(false);
  const [all, setAll] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const cats = useCategoryMap();
  const kind = income ? "income" : "expense";
  const data = expanded ? drivers(stats, prev, kind) : [];
  const max = Math.max(1,stats[kind],prev[kind]);
  const diff = stats[kind] - prev[kind];
  const open = (prior:boolean,categoryId?:string)=>{
    const ui = useUI.getState();
    ui.setTxFilter({ kind, categoryId, period:"custom", from:prior ? previous.from : range.from,
      to:prior ? previous.to : visibleEnd, walletId },true);
    ui.popToRoot("transactions");
    ui.setTab("transactions");
  };
  return <div className="a34-compare">
    <button type="button" className="a34-expand" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
      {tr("Сравнить периоды")} <ChevronDown size={16} className={expanded ? "rotate-180" : ""}/>
    </button>
    {expanded && <div className="pb-2">
      <div className="a34-switch">
        <button type="button" aria-pressed={mode==="calendar"} onClick={()=>setMode("calendar")}>{tr("По календарю")}</button>
        <button type="button" aria-pressed={mode==="equal"} onClick={()=>setMode("equal")}>{tr("Поровну дней")}</button>
      </div>
      <p className="my-2 text-caption text-ink-2">{mode==="equal" ? tr("Берём столько же дней перед началом периода.") :
        tr("У текущего периода сравниваем прошедшие дни, у завершённого — весь период.")}</p>
      <div className="a34-switch">
        <button type="button" aria-pressed={!income} onClick={()=>setIncome(false)}>{tr("Расходы")}</button>
        <button type="button" aria-pressed={income} onClick={()=>setIncome(true)}>{tr("Доходы")}</button>
      </div>
      {[false,true].map(prior=>{
        const start = prior ? previous.from : range.from;
        const end = prior ? previous.to : visibleEnd;
        const sample = prior ? prev : stats;
        return <button type="button" className="block w-full py-3 text-left" key={start} onClick={()=>open(prior)}>
          <div className="flex flex-wrap justify-between gap-1 text-subhead">
            <span>{formatDate(start)}{end !== start && " – " + formatDate(end)}</span>
            <strong><Money currency={base} value={sample[kind]} /> ›</strong>
          </div>
          <div aria-hidden className="my-1.5 h-2 overflow-hidden rounded-full bg-surface-press"><div className="a36-compare-cash h-full rounded-full"
            style={{width:(100*sample[kind]/max)+"%",backgroundColor:prior?"var(--ink-3)":income?"var(--positive)":"var(--a36-gold)"}}/></div>
          <span className="text-caption text-ink-2">{pluralN(sample.elapsedDays,["день","дня","дней"])} · {tr("в среднем")} <Money value={Math.round(sample[kind]/sample.elapsedDays)} currency={base}/> {tr("в день")}</span>
        </button>;
      })}
      <div className="flex flex-wrap justify-between gap-1 pt-1 text-subhead font-semibold">
        {tr("Разница")} <Money value={diff} currency={base} sign="always" tone={!diff?"inherit":(diff>0)===income?"positive":"negative"}/>
      </div>
      {data.length>0 && <p className="py-2 text-caption text-ink-2">{tr("Изменения по категориям. Нажмите сумму, чтобы открыть операции.")}</p>}
      {(all ? data : data.slice(0,3)).map(row=><div key={row.id} className="a34-change">
        <div className="flex flex-wrap justify-between gap-1 text-subhead font-medium">
          <span>{cats.get(row.id)?.name ?? tr("Без категории")}</span>
          <Money value={row.diff} currency={base} sign="always" tone={(row.diff>0)===income?"positive":"negative"}/>
        </div>
        <div className="flex flex-wrap justify-between gap-x-2 text-footnote text-ink-2">
          {[false,true].map(prior=>{
            const amount = prior ? row.previous : row.current;
            return <button key={String(prior)} type="button" className="flex min-h-11 flex-wrap items-center gap-1 text-left"
              disabled={amount===0} onClick={()=>open(prior, row.id)}>
              {prior ? tr("Раньше") : tr("В периоде")} <Money currency={base} value={amount}/>{!!amount && <ChevronRight size={12}/>}
            </button>;
          })}
        </div>
      </div>)}
      {data.length>3 && <button className="fin33-link" type="button" onClick={()=>setAll(!all)}>
        {all ? tr("Свернуть") : tr("Все изменения")} · {data.length}</button>}
      <p className="text-caption text-ink-2">{tr("Переводы между своими кошельками, долги и цели не считаются доходами и расходами.")}</p>
    </div>}
  </div>;
}
