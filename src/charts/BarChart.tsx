import { useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { tr } from "../i18n/i18n";
import { haptic } from "../lib/haptics";
import { formatMoney } from "../lib/money";
import { useSettings } from "../store/hooks";
import { niceMax, useWidth } from "./util";
import "./bar36.css";

export interface BarDatum {
  label: string;
  value: number;
  /** Optional second series drawn beside the first (e.g. income vs expense) */
  value2?: number;
}

export interface BarChartProps {
  data: BarDatum[];
  height?: number;
  color?: string;
  color2?: string;
  /** Net cash flow. Keep the sign even when every observation is positive. */
  signed?: boolean;
  selected: number | null;
  onSelect: (i: number | null) => void;
  average?: number;
  averageLabel?: ReactNode;
  formatAxis?: (v: number) => string;
  animKey?: string;
  emphasis?: number;
  ariaLabel?: string;
  formatValue?: (v: number) => string;
}

const clamp = (x:number, lo:number, hi:number) => Math.min(hi, Math.max(lo,x));
const amount = (v?:number) => v !== undefined && Number.isFinite(v) ? v : 0;
const textWidth = (text:string) => Array.from(text).reduce((w,c) => w + (/\s/.test(c) ? 4 : c.charCodeAt(0)>0x2fff ? 12 : 7),0);

// Keep the highlighted tick visible, even at the edges of a crowded month.
function labels(data:BarDatum[], slot:number, width:number, focus:number | null) {
  const ticks:{index:number; x:number; half:number}[] = [];
  function place(index:number) {
    const label = data[index]?.label;
    if (!label) return;
    const half = textWidth(label) / 2;
    const x = clamp(slot*(index+.5),half,width-half);
    if (ticks.some(t=>Math.abs(t.x-x)<half+t.half+7)) return;
    ticks.push({index,x,half});
  }
  if (focus !== null) place(focus);
  const step = data.length > 16 ? Math.ceil(data.length / 8) : 1;
  for (let i=0;i<data.length;i+=step) place(i);
  place(data.length-1);
  return ticks;
}

interface Drag {
  id:number; x:number; y:number; time:number; start:number | null;
  index:number; last:number | null; moved:boolean;
}

export function BarChart({
  data, height = 176, color = "var(--b36-gold)", color2 = "var(--b36-mint)", signed = false,
  selected, onSelect, average, averageLabel, formatAxis, animKey, emphasis, ariaLabel, formatValue
}: BarChartProps) {
  const [ref,width] = useWidth<HTMLDivElement>();
  const { hideAmounts, baseCurrency } = useSettings();
  const gid = useId().replace(/:/g,"");
  const drag = useRef<Drag>();
  const [preview,setPreview] = useState<number | null>(null);
  const n = data.length;
  if (hideAmounts || !n) return <div ref={ref} aria-hidden="true" style={{height}}/>;

  const dual = data.some(d=>d.value2 !== undefined);
  const mean = amount(average);
  const values = data.flatMap(d=>[amount(d.value),amount(d.value2)]);
  const high = Math.max(0,mean,...values);
  const low = Math.min(0,mean,...values);
  const net = signed || low < 0;
  // A single linear scale on both sides of zero. No minimum bar height:
  // a kopeck stays a kopeck even beside a salary.
  const ceiling = high ? niceMax(high) : low ? 0 : 1;
  const floor = low ? -niceMax(-low) : 0;
  const top = 25;
  const plotH = Math.max(1,height-top-23);
  const y = (v:number) => top + (ceiling-v)/(ceiling-floor)*plotH;
  const zero = y(0);
  const ticks:{v:number; text:string}[] = [];
  if (formatAxis) {
    for (const v of [0,high ? ceiling : 0,floor,ceiling/2,floor/2]) {
      if (!Number.isInteger(v) || (!high && v>0) || ticks.some(t=>Math.abs(y(v)-y(t.v))<17)) continue;
      const text = formatAxis(v);
      if (!ticks.some(t=>t.text===text) && !(v && /^[−-]?0$/.test(text))) ticks.push({v,text});
    }
  }
  const gutter = ticks.length ? Math.min(width*.29,Math.max(...ticks.map(t=>textWidth(t.text)))+9) : 0;
  const plotW = width-gutter;
  const slot = plotW/n;
  const gap = Math.min(3,slot*.09);
  const barW = Math.min(dual ? 16 : 29,slot*(dual ? .345 : .63));
  const valid = (i?:number | null):i is number => i != null && Number.isInteger(i) && i>=0 && i<n;
  const active = valid(preview) ? preview : valid(selected) ? selected : null;
  const focus = active ?? (valid(emphasis) ? emphasis : null);
  const center = (i:number) => slot*(i+.5);
  const point = (e:PointerEvent<HTMLDivElement>) => {
    const bounds = e.currentTarget.getBoundingClientRect();
    return clamp(Math.floor((e.clientX-bounds.left)/bounds.width*width/slot),0,n-1);
  };
  const cancel = () => {
    const g = drag.current;
    drag.current = undefined;
    setPreview(null);
    if (g && g.last !== g.start) onSelect(g.start);
  };
  const down = (e:PointerEvent<HTMLDivElement>) => {
    if (!width || !e.isPrimary || e.button !== 0 || drag.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (e.clientX > rect.left + rect.width * plotW / width) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const index = point(e);
    drag.current = {id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp,index,start:active,last:active,moved:false};
    setPreview(index);
  };
  const move = (e:PointerEvent<HTMLDivElement>) => {
    const g = drag.current;
    if (!g || g.id !== e.pointerId) return;
    if (!g.moved) {
      const dx = Math.abs(e.clientX-g.x), dy = Math.abs(e.clientY-g.y);
      if (dy>8 && dy>dx) return cancel();
      if (dx<5) return;
      g.moved = true;
    }
    const index = point(e);
    if (g.index !== index) haptic();
    g.index = index;
    setPreview(index);
    // The journal toggles on repeated selections. Send only real changes.
    if (g.last !== index) {
      g.last = index;
      onSelect(index);
    }
  };
  const up = (e:PointerEvent<HTMLDivElement>) => {
    move(e);
    const g = drag.current;
    if (!g || g.id !== e.pointerId) return;
    drag.current = undefined;
    setPreview(null);
    if (!g.moved) {
      const clear = g.index === g.start && e.timeStamp-g.time < 400;
      if (clear || g.index !== g.last) onSelect(clear ? null : g.index);
      haptic();
    }
  };
  const abort = (e:PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id === e.pointerId) cancel();
  };
  const key = (e:KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key==="Escape") {
      e.preventDefault();
      if (drag.current) cancel(); else onSelect(null);
      return;
    }
    if (drag.current) return;
    const pos = focus ?? 0;
    const keys:Record<string,number> = {ArrowLeft:pos-1, ArrowDown:pos-1, ArrowRight:pos+1, ArrowUp:pos+1,
      Home:0,End:n-1,PageDown:pos-7,PageUp:pos+7};
    if (e.key===" " || e.key==="Enter") {
      e.preventDefault();
      onSelect(active===null ? pos : null);
    } else if (typeof keys[e.key] === "number") {
      e.preventDefault();
      const next = clamp(keys[e.key],0,n-1);
      if (next !== active) onSelect(next);
    }
  };

  const format = (v:number) => {
    const s = formatValue ? formatValue(v) : formatMoney(v,{currency:baseCurrency});
    return net && v>0 && !s.startsWith("+") ? "+"+s : s;
  };
  const current = data[focus ?? 0];
  const a = amount(current.value);
  const b = amount(current.value2);
  const valueText = [current.label || String((focus ?? 0)+1), dual ? tr("Доходы")+" "+format(b) : "",
    dual ? tr("Расходы")+" "+format(a) : format(a)].filter(Boolean).join(" · ");
  const colors = [color,color2,"var(--b36-mint)","var(--b36-loss)"];
  const tone = (v:number,series:number) => net ? (v<0 ? 3 : 2) : series;
  const showValue = focus !== null && (active !== null || (!!formatValue && !dual && a !== 0));
  const cursor = center(focus ?? 0);
  const railW = Math.min(56,Math.max(slot*.96,Math.min(14,slot*1.6)));
  return <div ref={ref} className="bar36" style={{height}} role="slider" tabIndex={0}
    aria-label={ariaLabel} aria-valuemin={1} aria-valuemax={n} aria-valuenow={(focus ?? 0)+1}
    aria-valuetext={valueText} aria-orientation="horizontal"
    onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={abort}
    onLostPointerCapture={abort} onKeyDown={key}>
    {width>0 && <svg width={width} height={height} aria-hidden="true">
      <defs>
        {colors.map((c,i)=><linearGradient key={i} id={gid+"face"+i} x1="0" x2="0" y1="1" y2="0">
          <stop stopColor={c}/><stop offset=".46" stopColor={c} stopOpacity=".93"/>
          <stop offset="1" stopColor={c} stopOpacity=".54"/>
        </linearGradient>)}
        <linearGradient id={gid+"satin"}>
          <stop stopColor="white" stopOpacity=".06"/><stop offset=".2" stopColor="white" stopOpacity=".34"/>
          <stop offset=".5" stopColor="white" stopOpacity=".02"/><stop offset=".86" stopColor="black" stopOpacity=".19"/>
          <stop offset="1" stopColor="white" stopOpacity=".09"/>
        </linearGradient>
      </defs>
      {ticks.map(t=><g key={t.v}>
        {t.v!==0 && <line className="bar36-grid" x1={0} x2={plotW} y1={y(t.v)} y2={y(t.v)}/>}
        <text className="bar36-scale" x={width} y={y(t.v)+3} textAnchor="end">{t.text}</text>
      </g>)}
      <line className="bar36-zero" x1={0} x2={plotW} y1={zero} y2={zero}/>
      {focus!==null && <rect className="bar36-rail" x={clamp(cursor-railW/2,0,plotW-railW)} y={top-4}
        width={Math.min(railW,plotW)} height={plotH+8} rx={Math.min(11,railW/2)} fill={colors[tone(a,0)]}/>}
      <g key={animKey}>
        {data.map((d,i)=>{
          const cx = center(i);
          const bars = dual ? [amount(d.value2),amount(d.value)] : [amount(d.value)];
          return <g key={i} className="bar36-group" data-dim={active!==null && active!==i}>
            {bars.map((v,j)=>{
              if (!v) return null;
              const x = dual ? cx+(j ? gap/2 : -gap/2-barW) : cx-barW/2;
              const h = Math.abs(v)/(ceiling-floor)*plotH;
              const r = Math.min(barW/2,h/2,6);
              const tint = tone(v,dual && !j ? 1 : 0);
              // Draw outwards from the baseline on both sides. A separate
              // transform for reveal keeps the actual SVG geometry exact.
              return <g key={j} transform={`translate(${x} ${zero}) scale(1 ${v<0 ? 1 : -1})`}>
                <g className="bar36-metal" style={{animationDelay:i/n*120+"ms"}}>
                  <rect width={barW} height={h} rx={r} fill={`url(#${gid}face${tint})`}/>
                  <rect width={barW} height={h} rx={r} fill={`url(#${gid}satin)`}/>
                  {h>4 && barW>3 && <path d={`M${barW*.18} ${h-r*.42} Q${barW/2} ${h+r*.08} ${barW*.82} ${h-r*.42}`}
                    stroke="white" strokeWidth={i===focus ? 1.4 : 1} opacity={i===focus ? .9 : .55} fill="none"/>}
                </g>
              </g>;
            })}
          </g>;
        })}
      </g>
      {mean!==0 && <g>
        <line x1={0} x2={plotW} y1={y(mean)} y2={y(mean)} className="bar36-average"/>
        {averageLabel && <text x={2} y={y(mean)-5} className="bar36-scale">{averageLabel}</text>}
      </g>}
      {labels(data,slot,plotW,focus).map(t=><text key={t.index} x={t.x} y={height-4} textAnchor="middle"
        className="bar36-label" data-focus={t.index===focus}>{data[t.index].label}</text>)}
      {focus!==null && <circle cx={cursor} cy={zero} r={2.6} className="bar36-pin"/>}
    </svg>}
    {showValue && width>0 && <span className="bar36-value num" aria-hidden="true" style={{
      "--center":cursor+"px","--total":width+"px"
    } as CSSProperties}>
      {dual && <span><i style={{background:colors[tone(b,1)]}}/>{format(b)}</span>}
      <span><i style={{background:colors[tone(a,0)]}}/>{format(a)}</span>
    </span>}
  </div>;
}
