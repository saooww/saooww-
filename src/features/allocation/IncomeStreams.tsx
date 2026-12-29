import { useId } from "react";

// The width at the inlet is linear in the share. All four outlets use
// the same 0.48 scale, even when a single destination takes the full sum.
export function IncomeStreams({ shares, colors, active }: {
  shares: number[]; colors: string[]; active?: number;
}) {
  const id = "stream" + useId().replace(/:/g, "");
  const stops = [0, .15, .3, .46, .64, .79, 1];
  let top = 60;
  const paths = shares.map((share, i) => {
    const height = 80 * share;
    const start = top + height / 2;
    const end = 25 + i * 50;
    top += height;
    const curve = (fraction: number) => {
      const y = start + fraction * height;
      const out = end + fraction * height * .48;
      return `M0 ${y} H10 C78 ${y} 85 ${out} 146 ${out} H158`;
    };
    const bottom = end + height * .24;
    return {
      center: curve(0), cap: curve(-.5),
      shape: `${curve(-.5)} V${bottom} H146 C85 ${bottom} 78 ${top} 10 ${top} H0 Z`,
      end
    };
  });
  return <svg viewBox="0 0 170 200" preserveAspectRatio="none" aria-hidden="true" className="a36-streams">
    <defs>
      {colors.map((color, i) => <linearGradient id={id + i} key={i}>
        {stops.map((offset, j) => <stop key={j} offset={offset} stopColor={color}
          stopOpacity={[.35,.87,.43,.68,1,.48,.96][j]} />)}
      </linearGradient>)}
      <linearGradient id={id + "sheen"}>
        {stops.map((offset, j) => <stop key={j} offset={offset} stopColor="#fff"
          stopOpacity={[.02,.16,0,0,.4,0,.12][j]} />)}
      </linearGradient>
    </defs>
    {paths.map(({ shape, cap, center, end }, i) => {
      const lit = active === undefined || active === i || i === 3;
      return <g key={i} opacity={lit ? 1 : .65}>
        {shares[i] > 0 ? <>
          <path d={shape} fill={`url(#${id}${i})`} />
          <path d={shape} fill={`url(#${id}sheen)`} />
          <path d={cap} fill="none" stroke="white" strokeOpacity=".53" strokeWidth=".8" />
          <path d={center} fill="none" stroke={colors[i]} strokeWidth=".7" opacity=".8"/>
          {lit && <path key={active} className="a36-current" d={center} pathLength="1" fill="none" stroke="white" strokeLinecap="round" strokeWidth="1.5" />}
          <circle cx="158" cy={end} r="7" fill={colors[i]} opacity=".18" />
          <circle cx="158" cy={end} r="3.3" fill={colors[i]} stroke="#fff" strokeWidth=".9" />
        </> : <circle cx="158" cy={end} r="3" fill="none" stroke={colors[i]} />}
      </g>;
    })}
  </svg>;
}
