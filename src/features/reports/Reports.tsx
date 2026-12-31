import { useMemo, useRef, useState } from "react";
import { tr } from "../../i18n/i18n";
import { formatPercent } from "../../lib/money";
import { periodRange } from "../../lib/finance";
import { exportNotice } from "../../lib/backupFile";
import { saveReport } from "../../lib/saveReport";
import { Screen } from "../../nav/Screen";
import { useAppData, useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import { nav, useUI } from "../../store/ui";
import { ArrowDownToLine, ChevronLeft, ChevronRight, EyeOff } from "../../ui/glyphs";
import { Money } from "../../ui/Money";
import { Segmented } from "../../ui/primitives";
import { makeReport, span, type Flow, type Period, type Report } from "./statement";
import { pdfBlob } from "./pdf";
import { xlsxBlob } from "./xlsx";
import { Facet } from "../../ui/Facet";
import { ReviewPlot } from "./ReviewPlot";
import "./reports.css";

export function Reports() {
  const data=useAppData(), today=useToday();
  const [period,setPeriod]=useState<Period>("month");
  const [offset,setOffset]=useState(0);
  const report=useMemo(()=>makeReport(data,today,period,offset),[data,today,period,offset]);
  const range=periodRange(period,offset,today);
  const label=span(range.from,range.to>today?today:range.to);
  return <Screen title={tr("Отчёты")}>
    <div className="r35">
      <Segmented<Period> value={period} options={[{value:"week",label:tr("Неделя")},{value:"month",label:tr("Месяц")},{value:"year",label:tr("Год")}]}
        onChange={v=>{setPeriod(v);setOffset(0);}} />
      <div className="r35-date">
        <button aria-label={tr("Предыдущий период")} disabled={range.from.slice(0,4)<="1900"} onClick={()=>setOffset(v=>v-1)}><ChevronLeft size={20}/></button>
        <button onClick={()=>setOffset(0)} disabled={offset===0} aria-label={offset?tr("Вернуться к текущему периоду"):label}><span>{label}{offset!==0 && <small>{tr("К текущему периоду")}</small>}</span></button>
        <button aria-label={tr("Следующий период")} disabled={offset>=0} onClick={()=>setOffset(v=>Math.min(v+1,0))}><ChevronRight size={20}/></button>
      </div>
      {report.state==="ready" ? <Details key={period+offset} report={report}/> :
        <section className="r35-hero">
          {report.state==="private" ? <EyeOff size={28}/> : <Facet name="diary" size={36}/>}
          <h2 className="mt-4 text-title-3 font-semibold">{report.state==="private" ? tr("Суммы скрыты") : report.state==="empty" ? tr("Нет операций за период") : tr("Отчёт недоступен")}</h2>
          <p className="mt-2 text-subhead">{report.state==="private" ? tr("Для просмотра и экспорта откройте суммы на главной.") :
            report.state==="rates" ? tr("Укажите недостающие курсы валют.") :
            report.state==="wallet" ? tr("Проверьте счета операций за этот период.") :
            report.state==="overflow" ? tr("Выберите более короткий период.") :
            tr("Выберите другой период или добавьте доходы и расходы.")}</p>
          {report.state==="rates" && <button className="mt-3 min-h-11 font-semibold" onClick={()=>nav.push("currencies")}>{tr("Курсы валют")} ›</button>}
        </section>}
    </div>
  </Screen>;
}

function Details({report:r}:{report:Report}) {
  const [kind,setKind]=useState<Flow>("expense");
  const [all,setAll]=useState(false);
  const [busy,setBusy]=useState("");
  const running=useRef(false);
  const [index,setIndex]=useState<number|null>(null);
  const point=index!==null ? r.series[index] : undefined;
  const rows=r[kind], currency=r.currency;
  const active=point??r.current;
  const compare=r.previous?r.current.net-r.previous.net:0;
  async function save(format:"pdf"|"xlsx"){
    if(running.current || useData.getState().settings.hideAmounts || useUI.getState().locked) return;
    running.current=true;
    setBusy(format);
    const failed=()=>nav.toast(tr("Не удалось сохранить отчёт"),{tone:"warning"});
    try {
      const file=format==="xlsx" ? xlsxBlob(r) : pdfBlob(r);
      const result=await saveReport(file,"ardessa-"+r.start+"-"+r.end+"."+format);
      if(result==="failed") failed();
      else if(result!=="cancelled") nav.toast(exportNotice(result));
    } catch { failed(); } finally { running.current=false;setBusy(""); }
  }
  return <>
    <section className="r35-hero">
      <div className="r35-flex text-subhead"><span className="review-key"><Facet name="analytics" size={25}/>{tr("Доходы минус расходы")}</span><b className="text-caption">{currency}</b></div>
      <Money className="r35-value" value={r.current.net} sign="always" variant="hero" currency={currency}/>
      <div className="r35-vs text-footnote">
        {r.previous ? <>{tr("Изменение")} <strong><Money currency={currency} sign="always" value={compare}/></strong> · {tr("к периоду")} {r.compared}</> : tr("Недостаточно данных для сравнения")}
      </div>
      <div className="r35-pair">{(["income","expense"] as const).map(flow=><div key={flow}>
        <span className="review-key"><Facet name={flow} size={20} tone={flow==="income" ? "mint" : "red"}/>{flow==="income"?tr("Доходы"):tr("Расходы")}</span>
        <Money value={r.current[flow]} currency={currency}/>
      </div>)}</div>
    </section>
    <div className="r35-files">{(["pdf","xlsx"] as const).map(format=>
      <button key={format} disabled={!!busy} onClick={()=>void save(format)}>
        <ArrowDownToLine size={20}/>{busy===format?tr("Подготовка…"):format.toUpperCase()}
      </button>)}</div>
    <p className="text-caption text-ink-2">{tr("В файле будут суммы и названия категорий. Без шифрования.")}</p>
    <section className="r35-box panel">
      <div className="r35-flex"><h2 className="review-key"><Facet name="analytics" size={24}/>{tr("Динамика")}</h2>
        <button className="r35-reset text-footnote" disabled={!point} onClick={()=>setIndex(null)}>{point ? point.tip+" ×" : tr("За период")}</button>
      </div>
      <div className="r35-flex text-footnote font-semibold">
        <span><i data-flow="income"/><Money currency={currency} value={active.income}/></span>
        <span><i data-flow="expense"/><Money currency={currency} value={active.expense}/></span>
      </div>
      <div className="r35-plot">
        <ReviewPlot columns={r.series.length} selected={index} lines={[
          { values:r.series.map(s=>s.income), color:"var(--positive)" },
          { values:r.series.map(s=>s.expense), color:"var(--negative)" }
        ]}/>
        <input aria-label={tr("Выбрать дату на графике")} type="range" min={0} max={Math.max(0,r.series.length-1)} value={point?index!:0}
          aria-valuetext={point?.tip??tr("За период")} onChange={e=>setIndex(+e.currentTarget.value)}
          onPointerDown={e=>{ const rect=e.currentTarget.getBoundingClientRect();setIndex(Math.max(0,Math.min(r.series.length-1,Math.floor(r.series.length*(e.clientX-rect.left)/rect.width))));}}/>
      </div>
      <div className="review-axis text-caption text-ink-2" style={{gridTemplateColumns:"repeat("+r.series.length+",minmax(0,1fr))"}}>
        {r.series.map((b,i)=>i%Math.ceil(r.series.length/6)===0 && <span key={b.from} style={{gridColumn:i+1}}>{b.label}</span>)}
      </div>
    </section>
    <section className="r35-box panel">
      <h2 className="mb-3 review-key"><Facet name="budget" size={24}/>{tr("Категории")}</h2>
      <Segmented<Flow> options={[{value:"expense",label:tr("Расходы")},{value:"income",label:tr("Доходы")}]} value={kind} onChange={v=>{setKind(v);setAll(false);}}/>
      {!rows.length && <p className="mt-3 text-subhead text-ink-2">{tr("Нет операций за период")}</p>}
      {(all ? rows : rows.slice(0,5)).map(({name,amount,previous},i)=><div key={i} className="r35-row">
        <div className="r35-flex text-subhead font-semibold">{name}<Money currency={currency} value={amount}/></div>
        <div className="r35-track"><div data-flow={kind} style={{width:100*amount/Math.max(1,r.current[kind])+"%"}}/></div>
        <div className="r35-flex text-caption text-ink-2">
          <span>{formatPercent(amount/Math.max(1,r.current[kind]),1)}</span>
          {previous!==null && <span>{tr("Было")} <Money currency={currency} value={previous}/></span>}
        </div>
      </div>)}
      {rows.length>5 && <button className="min-h-11 w-full text-subhead font-semibold text-accent-ink" onClick={()=>setAll(!all)}>{all?tr("Свернуть"):tr("Все категории")}</button>}
    </section>
    <p className="text-footnote text-ink-2">{tr("Учтены доходы и расходы по всем счетам по вашим курсам. Переводы, цели и долги исключены.")} {r.previous && tr("У текущего периода сравниваем прошедшие дни, у завершённого — весь период.")}</p>
  </>;
}
