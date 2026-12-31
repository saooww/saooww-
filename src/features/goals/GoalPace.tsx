import { useId, useMemo } from "react";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { motion } from "framer-motion";
import { ease } from "../../ui/motion";
import { useWidth } from "../../charts/util";
import { addDays, diffDays, formatDate } from "../../lib/dates";
import type { GoalInfo } from "../../lib/finance";
import { goalHistory, goalPace } from "../../lib/goals";
import { formatCompact } from "../../lib/money";
import { useAppData, useBalances, useToday } from "../../store/hooks";
import type { Goal } from "../../store/types";
import { tr } from "../../i18n/i18n";
import "./goals36.css";

const H = 136;

/** The solid line ends today. Only the dashed segments are projections.
 * Both slopes keep the same time and money scales as the actual history. */
export function GoalPaceChart({ goal, info }: { goal: Goal; info: GoalInfo }) {
  const animated = useOpticalMotion();
  const data = useAppData();
  const balances = useBalances();
  const today = useToday();
  const [ref,width] = useWidth<HTMLDivElement>();
  const id = useId().replace(/:/g,"");
  const hist = useMemo(() => goalHistory(goal, data, balances, today), [goal, data, balances, today]);
  const pace = useMemo(() => goalPace(goal, data, balances, today), [goal, data, balances, today]);
  if (data.settings.hideAmounts) return <div ref={ref} aria-hidden/>;

  const start = hist[0]?.day ?? addDays(today, -60);
  const end = goal.deadline && goal.deadline > today ? goal.deadline : addDays(today, 180);
  const span = Math.max(1, diffDays(end, start));
  const months = Math.max(0, diffDays(end, today) / 30.44);
  const top = hist.reduce((max, point) => Math.max(max, point.value), Math.max(goal.target, info.saved, 1));
  const paceEnd = Math.min(top, Math.max(0, info.saved + pace * months));
  const W = width || 320;
  const left = 10, right = W - 10;
  const x = (d: string) => left + (diffDays(d, start) / span) * (right-left);
  const y = (v: number) => 14 + (1 - v / top) * (H - 27);
  // Balances only change on transaction days. Connecting monthly deposits
  // with a diagonal would imply that money arrived gradually between them.
  const actual = hist.map((p, i) => {
    const px = x(p.day).toFixed(2);
    const py = y(Math.max(0,p.value)).toFixed(2);
    return i ? `H${px} V${py}` : `M${px} ${py}`;
  }).join(" ");
  const nowX = x(today), nowY = y(info.saved);
  const targetY = y(goal.target), paceY = y(paceEnd);
  // Clip a fast rise or withdrawal at the chart boundary without flattening its slope.
  const projectedChange = pace * months;
  const fraction = projectedChange ? Math.min(1, (paceEnd - info.saved) / projectedChange) : 1;
  const paceX = nowX + (right - nowX) * fraction;
  const needMonthly = info.monthly;
  const behind = needMonthly !== null && pace < needMonthly * 0.9;
  const hasPlan = !info.done && needMonthly !== null;
  const todayPoint = `M${nowX} ${nowY}`;
  const line = { duration:animated ? .52 : 0, ease:ease.out };
  const labels = id+"legend";

  return (
    <div ref={ref} className="g36-pace">
      <div role="img" aria-label={tr("Темп накоплений")} aria-describedby={info.done ? undefined : labels}>
        <svg viewBox={`0 0 ${W} ${H}`} height={H} width="100%" aria-hidden>
          <defs>
            <linearGradient id={id+"history"} x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="var(--goal-mint)" stopOpacity=".34"/>
              <stop offset="1" stopColor="var(--goal-mint)" stopOpacity=".025"/>
            </linearGradient>
            <linearGradient id={id+"gap"}>
              <stop stopColor="var(--goal-gold)" stopOpacity=".02"/>
              <stop offset="1" stopColor="var(--goal-gold)" stopOpacity=".17"/>
            </linearGradient>
          </defs>
          {[0,.25,.5,.75,1].map(f=><line key={f} x1={left} x2={right} y1={y(top*f)} y2={y(top*f)}
            stroke={f ? "var(--line)" : "var(--line-strong)"} strokeDasharray={f ? "2 4" : undefined}/>)}
          <path d={`M${left} ${targetY}H${right}`} stroke="var(--goal-gold)" opacity=".55" strokeDasharray="2 4"/>
          <path d={`M${nowX} 8V${y(0)}`} stroke="var(--ink-2)" opacity=".48" strokeDasharray="1 3"/>
          {hist.length>1 && <>
            <path d={actual+` L${nowX} ${y(0)} H${left} Z`} fill={`url(#${id}history)`}/>
            <motion.path d={actual} fill="none" stroke="var(--goal-mint)" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round"
              initial={animated ? {pathLength:0} : false} animate={{pathLength:1}} transition={line}/>
          </>}
          {!info.done && <motion.g initial={animated ? {opacity:0} : false} animate={{opacity:1}} transition={line}>
            {hasPlan && <>
              <path d={todayPoint+` L${right} ${targetY} L${paceX} ${paceY} Z`} fill={`url(#${id}gap)`}/>
              <path d={todayPoint+` L${right} ${targetY}`} stroke="var(--goal-gold)" strokeWidth="2" strokeDasharray="6 4"/>
            </>}
            <path d={todayPoint+` L${paceX} ${paceY}`} stroke="var(--goal-mint)" strokeWidth="2" strokeDasharray="2 5" strokeLinecap="round"/>
            <circle cx={paceX} cy={paceY} r="3" fill="var(--goal-mint)"/>
          </motion.g>}
          <circle cx={right} cy={targetY} r="6.5" fill="var(--goal-gold)" opacity=".16"/>
          <circle cx={right} cy={targetY} r="4" stroke="var(--goal-gold)" fill="var(--surface)" strokeWidth="2"/>
          <circle cx={nowX} cy={nowY} r="9" fill="var(--goal-mint)" opacity=".17"/>
          <circle cx={nowX} cy={nowY} r="4.25" fill="var(--goal-mint)" stroke="var(--surface)" strokeWidth="2"/>
        </svg>
        <div className="g36-dates" aria-hidden>
          <span>{start === today ? tr("Сегодня") : formatDate(start, { year: "auto" })}</span>
          {nowX > 92 && right - nowX > 88 && <span className="g36-today" style={{left:(nowX/W)*100+"%"}}>{tr("Сегодня")}</span>}
          <span>{formatDate(end, { year: "auto" })}</span>
        </div>
      </div>
      {!info.done && <div className="g36-legend" id={labels}>
        {needMonthly !== null && <span className="g36-needed">{tr("нужно {0} в мес", formatCompact(needMonthly, goal.currency))}</span>}
        <span className="g36-now" data-behind={behind}>{pace>0 ? tr("сейчас {0} в мес",formatCompact(pace,goal.currency)) : tr("нет прироста")}</span>
      </div>}
    </div>
  );
}
