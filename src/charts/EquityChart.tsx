import { useId, useMemo } from "react";
import { tr } from "../i18n/i18n";
import { formatNumber } from "../lib/money";
import type { CapitalCurve } from "../lib/analytics";
import { SeriesPlot } from "./LineChart";
import { monotonePath } from "./util";

interface Point {
  day: string;
  value: number;
}

const drawdownHeight = 62;

/** Capital and distance from the running peak always share the selected day. */
export function EquityChart({
  series,
  curve,
  height = 150,
  color = "var(--ink)",
  formatValue,
  formatDay,
  onScrub,
  ariaLabel
}: {
  series: Point[];
  curve: CapitalCurve;
  height?: number;
  color?: string;
  formatValue: (v: number) => string;
  formatDay: (d: string) => string;
  onScrub?: (index: number | null) => void;
  ariaLabel: string;
}) {
  const peak = [tr("Пик"),formatDay(curve.peak.day),"·",formatValue(curve.peak.value)].join(" ");
  const low = [tr("Минимум"),formatDay(curve.low.day),"·",formatValue(curve.low.value)].join(" ");
  return <SeriesPlot points={series} color={color} height={height} ariaLabel={ariaLabel}
    animKey={ariaLabel+series[0]?.day+series[series.length-1]?.day}
    onScrub={onScrub} formatValue={formatValue}
    detail={{
      peak,low,day:i => formatDay(series[i].day),
      describe:i => curve.maxDrawdown ? tr("Просадка от пика")+" "+formatNumber(curve.drawdown[i]) : "",
      height:curve.maxDrawdown ? drawdownHeight : 0,
      panel:(width,active) => curve.maxDrawdown && <Drawdown width={width} active={active}
        values={curve.drawdown} formatValue={formatValue}/>
    }}/>;
}

function Drawdown({width,active,values,formatValue}: {
  width:number; active:number | null; values:number[]; formatValue:(value:number) => string;
}) {
  const id = "drawdown" + useId().replace(/:/g,"");
  const baseline = 22;
  const g = useMemo(() => {
    const low = Math.min(-1,...values);
    const points = values.map((value,i): [number,number] => [
      width*i/Math.max(1,values.length-1), baseline + (drawdownHeight-baseline-6)*value/low
    ]);
    const path = monotonePath(points);
    return {points,path,area:path+" V "+baseline+" H 0 Z"};
  },[values,width]);
  const index = active ?? values.length-1;
  const point = g.points[index];
  if (!point) return null;
  return <div className="line36-dd" style={{height:drawdownHeight}}>
    <svg aria-hidden="true" width={width} height={drawdownHeight}>
      <defs>
        <linearGradient id={id} x1={0} x2={0} y1={baseline} y2={drawdownHeight} gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--negative)" stopOpacity=".04"/>
          <stop offset="1" stopColor="var(--negative)" stopOpacity=".38"/>
        </linearGradient>
      </defs>
      <line x2={width} y1={baseline} y2={baseline} stroke="var(--line-strong)" strokeDasharray="2 3"/>
      <g className="line36-reveal">
        <path d={g.area} fill={"url(#"+id+")"}/>
        <path d={g.path} fill="none" stroke="var(--negative)" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"/>
      </g>
      {active !== null && <g>
        <line x1={point[0]} x2={point[0]} y1={baseline} y2={drawdownHeight} stroke="var(--ink-2)" strokeDasharray="2 3"/>
        <circle cx={point[0]} cy={point[1]} r="7" fill="var(--negative)" opacity=".18"/>
        <circle cx={point[0]} cy={point[1]} r="4" fill="var(--negative)" stroke="var(--l36-back)" strokeWidth="1.6"/>
      </g>}
    </svg>
    <div className="line36-dd-caption">
      <span>{tr("Просадка от пика")}</span>
      <strong data-loss={values[index] < 0}>{formatValue(values[index])}</strong>
    </div>
  </div>;
}
