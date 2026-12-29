import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { tr } from "../i18n/i18n";
import { formatDate } from "../lib/dates";
import { haptic } from "../lib/haptics";
import { formatCompact, formatNumber } from "../lib/money";
import { useData } from "../store/store";
import { useOpticalMotion } from "../ui/useOpticalMotion";
import { monotonePath, useWidth } from "./util";
import "./line36.css";

export interface LinePoint {
  value: number;
}

export interface LineChartProps {
  points: LinePoint[];
  height?: number;
  color?: string;
  /** Called with the scrubbed index, or null on release */
  onScrub?: (i: number | null) => void;
  /** Show faint labels for min and max */
  formatValue?: (v: number) => string;
  animKey?: string;
  /** Leave room so the line never touches the edges */
  padY?: number;
  /** Faint horizontal reference line (e.g. a target) */
  reference?: number;
  ariaLabel?: string;
  interactive?: boolean;
  fill?: boolean;
  strokeWidth?: number;
}

type PlotProps = LineChartProps & {
  detail?: {
    peak: string;
    low: string;
    day: (index: number) => string;
    describe: (index: number) => string;
    height: number;
    panel: (width: number, active: number | null) => ReactNode;
  };
};

export function LineChart(props: LineChartProps) {
  return <SeriesPlot {...props}/>;
}

/** Both charts share a single timeline, even when the lower panel is touched. */
export function SeriesPlot(props: PlotProps) {
  const hidden = useData(s => s.settings.hideAmounts);
  if (hidden || !props.points.length) return null;
  return <Plot key={props.animKey} {...props}/>;
}

function useTimeline(n: number, enabled: boolean, onScrub: LineChartProps["onScrub"]) {
  const [active, setActive] = useState<number | null>(null);
  const last = useRef<number | null>(null);
  const finger = useRef<{ id: number; x: number; y: number; horizontal: boolean } | null>(null);
  const tick = useRef(-Infinity);
  const callback = useRef(onScrub);
  useLayoutEffect(() => { callback.current = onScrub; }, [onScrub]);
  useLayoutEffect(() => {
    setActive(null);
    return () => {
      finger.current = null;
      if (last.current !== null) callback.current?.(null);
      last.current = null;
    };
  }, [n,enabled]);

  function choose(i: number) {
    const next = Math.max(0, Math.min(n-1, i));
    if (last.current === next) return;
    if (performance.now() - tick.current >= 48) {
      tick.current = performance.now();
      haptic();
    }
    last.current = next;
    setActive(next);
    onScrub?.(next);
  }
  function release(el: HTMLDivElement) {
    const id = finger.current?.id;
    finger.current = null;
    if (id !== undefined && el.hasPointerCapture(id)) el.releasePointerCapture(id);
    if (last.current === null) return;
    last.current = null;
    setActive(null);
    onScrub?.(null);
  }
  function point(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width) choose(Math.round((e.clientX-rect.left) / rect.width * (n-1)));
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0 || finger.current) return;
    finger.current = { id:e.pointerId, x:e.clientX, y:e.clientY, horizontal:false };
    e.currentTarget.setPointerCapture(e.pointerId);
    point(e);
  }
  function drag(e: PointerEvent<HTMLDivElement>) {
    const p = finger.current;
    if (!p || e.pointerId !== p.id) return;
    const dx = Math.abs(e.clientX-p.x), dy = Math.abs(e.clientY-p.y);
    if (e.pointerType === "touch" && !p.horizontal && dy > 7 && dy > dx) {
      release(e.currentTarget);
      return;
    }
    if (dx >= 4) p.horizontal = true;
    point(e);
  }
  function stop(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerId === finger.current?.id) release(e.currentTarget);
  }
  function key(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      if (last.current !== null) {
        e.preventDefault();
        e.stopPropagation();
        release(e.currentTarget);
      }
      return;
    }
    const i = last.current ?? n-1;
    const step: Record<string,number> = {
      Home:0, End:n-1, ArrowLeft:i-1, ArrowRight:i+1, ArrowUp:i+1, ArrowDown:i-1,
      PageDown:i-7, PageUp:i+7, Enter:i, " ":i
    };
    if (Object.prototype.hasOwnProperty.call(step,e.key)) {
      e.preventDefault();
      choose(step[e.key]);
    }
  }
  const events = enabled ? {
    onPointerDown:down, onPointerMove:drag, onPointerUp:stop, onPointerCancel:stop, onLostPointerCapture:stop,
    onKeyDown:key, onBlur:(e: { currentTarget: HTMLDivElement }) => release(e.currentTarget),
    onContextMenu:(e: { preventDefault: () => void }) => e.preventDefault()
  } : {};
  return { active:enabled && active !== null && active < n ? active : null, events };
}

/** Align to a point while keeping even long labels inside the chart edges. */
function at(i: number, count: number) {
  const position = (count < 2 ? 50 : 100*i/(count-1)) + "%";
  return {left:position, transform:"translateX(-"+position+")"};
}

function Plot({
  points, height = 160, color = "var(--ink)", onScrub, formatValue,
  padY = 18, reference, ariaLabel, interactive = true, fill = true, strokeWidth = 2, detail
}: PlotProps) {
  const [ref,width] = useWidth<HTMLDivElement>();
  const animated = useOpticalMotion();
  const id = "trace" + useId().replace(/:/g,"");
  const n = points.length;
  const enabled = interactive && n > 1;
  const { active, events } = useTimeline(n, enabled, onScrub);
  const labels = !!detail || (!!formatValue && n > 2);
  const inset = Math.min(height*.35, Math.max(padY, labels ? detail ? 27 : 17 : 4));
  const g = useMemo(() => {
    let high = 0, low = 0;
    for (let i=1;i<n;i++) {
      if (points[i].value > points[high].value) high=i;
      if (points[i].value < points[low].value) low=i;
    }
    const lo = Math.min(points[low].value, reference ?? Infinity);
    const hi = Math.max(points[high].value, reference ?? -Infinity);
    const y = (v:number) => lo === hi ? height/2 : inset + (height - 2*inset) * (hi-v)/(hi-lo);
    const coords = points.map((p,i): [number,number] => [n===1 ? width/2 : width*i/(n-1), y(p.value)]);
    const line = monotonePath(coords);
    const baseline = reference ?? (lo < 0 && hi > 0 ? 0 : null);
    return { high,low,coords,line, area:line+" V "+height+" H 0 Z", axis:baseline === null ? null : y(baseline) };
  }, [points, width, n, inset, height, reference]);
  const index = active ?? n-1;
  const p = points[index];
  const day = detail ? detail.day(index) :
    "day" in p && typeof p.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.day) ? formatDate(p.day) : "";
  const reading = [day,(formatValue ?? formatCompact)(p.value)].filter(Boolean).join(" · ");
  const description = [day,formatNumber(p.value),detail?.describe(index)].filter(Boolean).join(" · ");
  const high = detail?.peak ?? formatValue?.(points[g.high].value);
  const low = detail?.low ?? formatValue?.(points[g.low].value);
  const selected = g.coords[index];
  const showLow = g.high !== g.low && low !== high;
  const compact = height < 90;
  const total = height + (detail?.height ?? 0);
  const steps = compact ? 2 : 4;
  const columns = Math.max(2,Math.min(8,Math.floor(width/60)));
  return <div ref={ref} className="line36" data-motion={animated} data-active={active !== null}
    data-equity={!!detail} data-neutral={color === "var(--ink)"} data-compact={compact}
    style={{height:total, "--l36-color":color} as CSSProperties}
    role={enabled ? "slider" : "img"} tabIndex={enabled ? 0 : undefined}
    aria-label={ariaLabel ?? tr("Баланс")}
    aria-valuemin={enabled ? 1 : undefined} aria-valuemax={enabled ? n : undefined}
    aria-valuenow={enabled ? index+1 : undefined}
    aria-valuetext={enabled ? description : undefined}
    {...events}>
    {width > 0 && <>
      <svg width={width} height={height} aria-hidden="true">
        <defs>
          <linearGradient id={id+"ink"} gradientUnits="userSpaceOnUse" x1={0} x2={width} y1={0} y2={0}>
            <stop stopColor="var(--l36-start)"/><stop offset=".54" stopColor={color}/>
            <stop offset="1" stopColor="var(--l36-end)"/>
          </linearGradient>
          <linearGradient id={id+"pool"} gradientUnits="userSpaceOnUse" x1={0} x2={0} y1={inset} y2={height}>
            <stop stopColor="var(--l36-start)" stopOpacity=".33"/>
            <stop offset=".45" stopColor={color} stopOpacity=".13"/>
            <stop offset="1" stopColor="var(--l36-end)" stopOpacity="0"/>
          </linearGradient>
          <linearGradient id={id+"guide"} gradientUnits="userSpaceOnUse" x1={0} x2={0} y1={0} y2={height}>
            <stop stopColor="var(--ink)" stopOpacity=".02"/>
            <stop offset=".45" stopColor="var(--ink)" stopOpacity=".6"/>
            <stop offset="1" stopColor="var(--ink)" stopOpacity=".04"/>
          </linearGradient>
          <radialGradient id={id+"focus"}>
            <stop stopColor={color} stopOpacity=".4"/>
            <stop offset="1" stopColor={color} stopOpacity="0"/>
          </radialGradient>
        </defs>
        <g className="line36-grid">
          {Array.from({length:steps+1},(_,i) => {
            const y = inset+(height-inset*2)*i/steps;
            return <g key={i}>
              <line x2={width} y1={y} y2={y} strokeDasharray="1 5"/>
              <path d={"M0 "+y+" h4 M"+width+" "+y+" h-4"}/>
            </g>;
          })}
          {Array.from({length:columns-1},(_,i) => {
            const x = width*(i+1)/columns;
            return <path key={i} d={"M"+x+" "+inset+" V"+(height-inset)} strokeDasharray="1 6" opacity=".6"/>;
          })}
        </g>
        {g.axis !== null && <line x2={width} y1={g.axis} y2={g.axis} stroke="var(--ink-2)" opacity=".68" strokeDasharray="4 4"/>}
        <g className="line36-reveal">
          {fill && n > 1 && <path d={g.area} fill={"url(#"+id+"pool)"}/>}
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d={g.line} stroke={color} opacity=".08" strokeWidth={strokeWidth*3.4}/>
            <path d={g.line} stroke={"url(#"+id+"ink)"} strokeWidth={strokeWidth}/>
          </g>
          {active === null && <>
            {labels && [g.high,...(showLow ? [g.low] : [])].map(i =>
              <circle key={i} cx={g.coords[i][0]} cy={g.coords[i][1]} r="3" fill="var(--l36-back)"
                stroke={detail && i===g.low && showLow ? "var(--negative)" : color} strokeWidth="1.7"/>)}
            <circle cx={selected[0]} cy={selected[1]} r="7" fill="var(--l36-end)" opacity=".15"/>
            <circle cx={selected[0]} cy={selected[1]} r="3.6" fill="var(--l36-end)" stroke="var(--l36-back)" strokeWidth="1.7"/>
          </>}
        </g>
        {active !== null && <g>
          <line x1={selected[0]} x2={selected[0]} y2={height} stroke={"url(#"+id+"guide)"}/>
          <circle cx={selected[0]} cy={selected[1]} r="21" fill={"url(#"+id+"focus)"}/>
          <circle cx={selected[0]} cy={selected[1]} r="10" stroke={color} strokeOpacity=".35" fill="none"/>
          <circle cx={selected[0]} cy={selected[1]} r="5.6" fill={color} stroke="var(--l36-back)" strokeWidth="2"/>
          <circle cx={selected[0]} cy={selected[1]} r="2" fill="var(--l36-back)"/>
        </g>}
      </svg>
      {active === null && labels && <>
        <span className="line36-extreme" style={{...at(g.high,n),top:Math.max(0,g.coords[g.high][1]-inset)}}>{high}</span>
        {showLow && <span className="line36-extreme line36-low" style={{...at(g.low,n),top:g.coords[g.low][1]+4}}>{low}</span>}
      </>}
      {active !== null && <span className="line36-reading" style={{...at(active,n),top:selected[1] > height/2 ? 0 : height-22}}>{reading}</span>}
      {detail?.panel(width,active)}
    </>}
  </div>;
}
