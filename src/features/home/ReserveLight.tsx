import { useId } from "react";
import { dur, ease } from "../../ui/motion";

/** One horizon, viewed through curved glass. The edge at the right runs
 * from the bottom (empty) to the top (100% available). The rest of the
 * illustration refracts that edge. It is not a forecast or a time series. */
export function ReserveLight({ fraction, animated }: { fraction:number; animated:boolean }) {
  const id = "reserve" + useId().replace(/:/g, "");
  const paint = (key:string) => `url(#${id}-${key})`;
  const edge = "M0 128 C102 116 150 102 189 67 C215 43 219 18 250 -1";
  return <svg className="reserve-light" aria-hidden="true" focusable="false" viewBox="0 0 250 128" preserveAspectRatio="none" fill="none">
    <defs>
      <linearGradient id={id+"-film"} x1="0" x2="1" y1=".44" y2=".6">
        <stop stopColor="var(--sea)" stopOpacity="0"/>
        <stop offset=".32" stopColor="var(--sea)" stopOpacity=".33"/>
        <stop offset=".68" stopColor="var(--tide)" stopOpacity=".78"/>
        <stop offset=".87" stopColor="var(--crest)"/>
        <stop offset="1" stopColor="var(--tide)"/>
      </linearGradient>
      <linearGradient id={id+"-depth"} x1=".7" x2=".95" y1=".23" y2=".94">
        <stop stopColor="#0d131e" stopOpacity="0"/>
        <stop offset=".33" stopColor="#061122" stopOpacity=".08"/>
        <stop offset=".65" stopColor="#061126" stopOpacity=".66"/>
        <stop offset="1" stopColor="#080e19" stopOpacity=".94"/>
      </linearGradient>
      <linearGradient id={id+"-cut"} x1=".22" x2="1" y1=".95" y2=".4">
        <stop stopColor="var(--sea)" stopOpacity="0"/>
        <stop offset=".3" stopColor="var(--tide)" stopOpacity=".64"/>
        <stop offset=".72" stopColor="var(--crest)"/>
        <stop offset=".89" stopColor="#fff"/>
        <stop offset="1" stopColor="var(--crest)" stopOpacity=".63"/>
      </linearGradient>
      <radialGradient id={id+"-glare"}>
        <stop stopColor="var(--crest)" stopOpacity=".62"/>
        <stop offset=".3" stopColor="var(--tide)" stopOpacity=".45"/>
        <stop offset="1" stopColor="var(--sea)" stopOpacity="0"/>
      </radialGradient>
    </defs>
    <path d={edge} stroke="var(--crest)" strokeOpacity=".13" strokeWidth="1.2"/>
    <path d={edge+"V128Z"} fill="var(--tide)" opacity=".04"/>
    <g style={{
      transformOrigin:"0 128px", transformBox:"view-box", transform:`scaleY(${fraction})`,
      transition:animated ? `transform ${dur.nav}s cubic-bezier(${ease.out.join(",")})` : "none"
    }}>
      <ellipse cx="198" cy="65" rx="100" ry="36" transform="rotate(-43 198 65)" fill={paint("glare")}/>
      <path d={edge+"V130H0Z"} fill={paint("film")}/>
      <path d={edge+"V130H0Z"} fill={paint("depth")}/>
      <path d="M0 128C104 114 173 110 221 52Q243 25 256 21V132H0Z" fill={paint("depth")}/>
      <path d="M65 130C127 109 197 119 256 44V89C188 128 149 108 65 130Z" fill={paint("film")} opacity=".73"/>
      <path d="M0 128C120 110 182 127 256 47V133H0Z" fill={paint("depth")}/>
      <path d="M46 129C136 106 192 137 254 73V133H0Z" fill={paint("depth")}/>
      <path d={edge} stroke={paint("cut")} strokeWidth="1.45" />
      <path d="M16 130C124 106 180 135 253 49" stroke={paint("cut")} strokeWidth=".95" opacity=".8"/>
    </g>
  </svg>;
}
