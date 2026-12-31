import { useId } from "react";
import { formatDate, parseDay, WEEKDAYS_SHORT, weekdayIndex } from "../../lib/dates";
import { tr } from "../../i18n/i18n";

/** Each point is centred on its local calendar day. Horizontal tangents prevent
 * an interpolated peak or dip outside the two adjacent completion counts. */
export function WeekMosaic({days, compact = false}: {
  days: {day: string; count: number}[];
  compact?: boolean;
}) {
  const id = "rhythm" + useId().replace(/:/g, "");
  const max = Math.max(1, ...days.map(d => d.count));
  const points = days.map(({count}, i) => ({x: i * 40 + 20, y: 54 - count / max * 44}));
  const last = points[points.length - 1];
  if (!last) return null;
  const path = points.map(({x,y}, i) => i
    ? `C${x-20} ${points[i-1].y} ${x-20} ${y} ${x} ${y}`
    : `M${x} ${y}`).join(" ");
  return <span className="task-curve" data-compact={compact || undefined} aria-hidden={compact || undefined}>
    {!compact && <span className="task-curve-row">
      {days.map(({day,count}) => <strong key={day} aria-label={tr("{0}: {1} дел", formatDate(day), count)}>{count}</strong>)}
    </span>}
    <svg aria-hidden="true" viewBox="0 0 280 66" preserveAspectRatio="none" focusable="false">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".33"/>
          <stop offset="1" stopColor="currentColor" stopOpacity="0"/>
        </linearGradient>
      </defs>
      <path d={path + `V66H20Z`} fill={`url(#${id})`}/>
      <path d={path} fill="none" stroke="currentColor" vectorEffect="non-scaling-stroke" strokeWidth="2" strokeLinecap="round"/>
      {points.map(({x,y},i) => <circle key={x} cx={x} cy={y} r={i===points.length-1 ? 5 : 2.8} fill="var(--ink)" stroke="currentColor" strokeWidth="2"/>)}
    </svg>
    <span className="task-curve-row">
      {days.map(({day}) => <span key={day}>
        {!compact && <span>{WEEKDAYS_SHORT[weekdayIndex(day)]} </span>}
        {parseDay(day).getDate()}
      </span>)}
    </span>
  </span>;
}
