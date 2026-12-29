import { useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { motion } from "framer-motion";
import { useOpticalMotion } from "../ui/useOpticalMotion";
import { dur, ease, spring } from "../ui/motion";
import { usePrivateText } from "../ui/privateText";
import { haptic } from "../lib/haptics";
import { formatShare } from "../lib/money";
import { tr } from "../i18n/i18n";
import "./donut36.css";

export interface DonutSlice {
  id: string;
  value: number;
  color: string;
  label?: string;
}

const TAU = Math.PI * 2;

// All angles start at twelve and advance clockwise. Keep the true boundaries
// for picking; only the painted face has a small bevel and a hairline joint.
function sectorsFor(slices: DonutSlice[], radius: number) {
  const valid = slices.filter(s => Number.isFinite(s.value) && s.value > 0);
  const total = valid.reduce((sum, s) => sum + s.value, 0);
  if (!Number.isFinite(total) || !total) return [];
  let accumulated = 0;
  return valid.map(slice => {
    const start = accumulated / total * TAU;
    accumulated += slice.value;
    const end = accumulated / total * TAU;
    const mid = (start + end) / 2;
    const share = slice.value / total;
    return { ...slice, start, end, mid, share, tiny: share * TAU * radius < 4 };
  });
}

function sectorPath(c: number, inner: number, outer: number, start: number, end: number, full: boolean) {
  const point = (r: number, a: number) => `${c + r * Math.sin(a)} ${c - r * Math.cos(a)}`;
  const arc = (r: number, a: number, b: number) =>
    `A${r} ${r} 0 ${Math.abs(b - a) > Math.PI ? 1 : 0} ${b > a ? 1 : 0} ${point(r, b)}`;
  if (full) {
    const circle = (r: number) => `M${point(r, 0)}${arc(r, 0, Math.PI)}${arc(r, Math.PI, TAU)}Z`;
    return circle(outer) + circle(inner);
  }
  const inset = Math.min(1 / inner, (end - start) * .035);
  const a = start + inset, b = end - inset;
  const corner = Math.min((outer - inner) * .2, (b - a) * inner * .16, 3.5);
  const i = corner / inner, o = corner / outer;
  return `M${point(outer, a + o)}${arc(outer, a + o, b - o)}
    Q${point(outer, b)} ${point(outer - corner, b)}L${point(inner + corner, b)}
    Q${point(inner, b)} ${point(inner, b - i)}${arc(inner, b - i, a + i)}
    Q${point(inner, a)} ${point(inner + corner, a)}L${point(outer - corner, a)}
    Q${point(outer, a)} ${point(outer, a + o)}Z`;
}

export function Donut({
  slices,
  size = 196,
  thickness = 18,
  selected,
  onSelect,
  children,
  animKey,
  glow = false
}: {
  slices: DonutSlice[];
  size?: number;
  thickness?: number;
  selected: string | null;
  onSelect: (id: string | null) => void;
  children?: ReactNode;
  animKey?: string;
  /** The ring lights the page under it in its own colours */
  glow?: boolean;
}) {
  const animated = useOpticalMotion();
  const display = usePrivateText();
  const uid = "donut-" + useId().replace(/:/g, "");
  const paint = (name: string) => `url(#${uid}-${name})`;
  const c = size / 2;
  const outer = c - 4;
  const inner = Math.max(1, outer - thickness);
  const r = (outer + inner) / 2;
  const sectors = sectorsFor(slices, r);
  const parts = sectors.map(p => ({ ...p, d: sectorPath(c, inner, outer, p.start, p.end, sectors.length === 1) }));
  const active = parts.find(p => p.id === selected);
  const [focus, setFocus] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const press = useRef<{ x: number; y: number } | null>(null);
  const tabStop = parts.find(p => p.id === focus) ?? active ?? parts[0];

  const toggle = (id: string | null) => {
    if (id !== null) haptic();
    onSelect(id === selected ? null : id);
  };

  function pick(svg: SVGSVGElement, clientX: number, clientY: number) {
    const box = svg.getBoundingClientRect();
    if (!box.width || !box.height) return null;
    const x = (clientX - box.left) * size / box.width - c;
    const y = (clientY - box.top) * size / box.height - c;
    const distance = Math.hypot(x, y);
    const heading = Math.atan2(x, -y);
    const angle = heading < 0 ? heading + TAU : heading;
    if (distance < inner / 2 || Math.abs(distance - r) > Math.max(22, thickness / 2 + 8)) return null;
    // The thin outer rim gives subpixel categories a touch target without
    // changing their actual angular share or stealing the adjacent face.
    if (distance > outer - 1) {
      let nearest = null, best = 12 / r;
      for (const p of parts) {
        const d = Math.abs(angle - p.mid);
        const delta = Math.min(d, TAU - d);
        if (p.tiny && delta < best) { nearest = p.id; best = delta; }
      }
      if (nearest !== null) return nearest;
    }
    return parts.find(p => angle >= p.start && angle < p.end)?.id ?? null;
  }

  function onHover(e: PointerEvent<SVGSVGElement>) {
    const down = press.current;
    if (down && Math.hypot(down.x - e.clientX, down.y - e.clientY) > 10) press.current = null;
    if (e.pointerType === "mouse" && !e.buttons) setHover(pick(e.currentTarget, e.clientX, e.clientY));
  }

  function onKey(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const n = parts.length;
    let next = index;
    switch (e.key) {
      case "ArrowRight": case "ArrowDown": next = (index + 1) % n; break;
      case "ArrowLeft": case "ArrowUp": next = (index + n - 1) % n; break;
      case "Home": next = 0; break;
      case "End": next = n - 1; break;
      case "Escape":
        if (!active) return;
        e.preventDefault();
        e.stopPropagation();
        onSelect(null);
        return;
      default: return;
    }
    e.preventDefault();
    e.currentTarget.parentElement?.querySelectorAll("button")[next]?.focus({ preventScroll: true });
  }

  const face = (fraction: number) => (inner + (outer - inner) * fraction) / outer;
  const label = tr("Распределение по категориям");
  const sweep = `M${c} ${c - r}a${r} ${r} 0 1 1 0 ${2 * r}a${r} ${r} 0 1 1 0 ${-2 * r}`;
  return (
    <div className="donut36" style={{ width: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}
        onPointerDown={e => { press.current = { x: e.clientX, y: e.clientY }; }}
        onPointerMove={onHover} onPointerLeave={() => setHover(null)}
        onPointerCancel={() => { press.current = null; setHover(null); }}
        onClick={e => {
          const down = press.current;
          press.current = null;
          if (!down && e.detail > 0) return;
          if (down && Math.hypot(down.x - e.clientX, down.y - e.clientY) > 10) return;
          toggle(pick(e.currentTarget, e.clientX, e.clientY));
        }}>
        <defs>
          <radialGradient id={uid+"-satin"} gradientUnits="userSpaceOnUse" cx={c} cy={c} r={outer}>
            <stop offset={face(0)} stopColor="#041020" stopOpacity=".6"/>
            <stop offset={face(.12)} stopColor="#071321" stopOpacity=".17"/>
            <stop offset={face(.36)} stopColor="#071321" stopOpacity="0"/>
            <stop offset={face(.62)} stopColor="white" stopOpacity=".17"/>
            <stop offset={face(.82)} stopColor="white" stopOpacity=".44"/>
            <stop offset={face(.91)} stopColor="white" stopOpacity=".12"/>
            <stop offset="1" stopColor="#051020" stopOpacity=".32"/>
          </radialGradient>
          <linearGradient id={uid+"-light"} x1=".2" y1="0" x2=".8" y2="1">
            <stop stopColor="#fff8e9" stopOpacity=".48"/>
            <stop offset=".18" stopColor="white" stopOpacity=".04"/>
            <stop offset=".62" stopColor="#061020" stopOpacity=".14"/>
            <stop offset=".86" stopColor="#ecf8ff" stopOpacity=".09"/>
            <stop offset="1" stopColor="#071223" stopOpacity=".24"/>
          </linearGradient>
          <linearGradient id={uid+"-rim"} x1="0" y1="0" x2=".64" y2="1">
            <stop stopColor="#fff8e1"/><stop offset=".3" stopColor="#fffcee" stopOpacity=".12"/>
            <stop offset=".52" stopColor="#b5d3eb" stopOpacity=".45"/>
            <stop offset=".76" stopColor="#111727" stopOpacity=".4"/>
            <stop offset="1" stopColor="#ffedc9" stopOpacity=".7"/>
          </linearGradient>
          {glow && <filter id={uid+"-glow"} x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation={thickness * .38}/>
          </filter>}
          {animated && <mask id={uid+"-reveal"} maskUnits="userSpaceOnUse" x={-8} y={-8} width={size + 16} height={size + 16}>
            <motion.path key={animKey} d={sweep} fill="none" stroke="white" strokeWidth={thickness + 24}
              initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: dur.nav, ease: ease.out }}/>
          </mask>}
        </defs>
        <circle cx={c} cy={c} r={r} fill="none" stroke="var(--line)" strokeWidth={outer - inner}/>
        <g mask={animated ? paint("reveal") : undefined} fillRule="evenodd">
          {glow && <g filter={paint("glow")} pointerEvents="none">
            {parts.map(p => <path key={p.id} d={p.d} fill={p.color} opacity={active ? active === p ? .85 : .2 : .48}/>)}
          </g>}
          {parts.map(p => {
            const chosen = active === p;
            const focused = focus === p.id;
            const hot = focused || hover === p.id;
            const distance = parts.length === 1 ? 0 : chosen ? 3.6 : hot ? 1.8 : 0;
            const dx = Math.sin(p.mid), dy = -Math.cos(p.mid);
            const d = p.d;
            return (
              <motion.g key={p.id} initial={false}
                animate={{ x: dx * distance, y: dy * distance, opacity: active && !chosen && !hot ? .44 : 1 }}
                transition={animated ? spring.smooth : { duration: 0 }}>
                <path d={d} transform="translate(0 2.4)" fill={p.color}/>
                <path d={d} transform="translate(0 2.4)" fill="#020a14" opacity=".56"/>
                <path d={d} fill={p.color}/>
                <path d={d} fill={paint("satin")}/>
                <path d={d} fill={paint("light")} stroke={paint("rim")} strokeWidth=".85"/>
                {(chosen || hot) && <path d={d} fill="none" stroke={focused ? "var(--ink)" : "var(--donut36-highlight)"}
                  strokeWidth={focused ? 2 : 1.25} strokeLinejoin="round"/>}
                {(p.tiny || focused || chosen) && <circle cx={c + dx * (outer + 2.5)} cy={c + dy * (outer + 2.5)}
                  r={focused || chosen ? 3 : 1.9} fill={p.color} stroke="var(--ink)" strokeWidth="1.2"/>}
              </motion.g>
            );
          })}
        </g>
      </svg>
      <div className="donut36-center" style={{ inset: `${100 * (c - inner + 3) / size}%` }}>{children}</div>
      {parts.length > 0 && <div className="donut36-controls" role="group" aria-label={label}>
        {parts.map((p, index) => (
          <button type="button" key={p.id} tabIndex={p === tabStop ? 0 : -1} aria-pressed={p === active}
            aria-label={`${p.label ? display(p.label) : tr("Категория") + " " + (index + 1)} · ${formatShare(p.share)}`}
            onFocus={() => setFocus(p.id)} onBlur={() => setFocus(null)}
            onKeyDown={e => onKey(e, index)} onClick={() => toggle(p.id)}/>
        ))}
      </div>}
    </div>
  );
}
