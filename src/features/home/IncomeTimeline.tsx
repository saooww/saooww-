import { memo, useId } from "react";
import { dayOf, endOfMonth } from "../../lib/dates";
import type { monthIncomes } from "../../lib/monthIncomes";

type Month = ReturnType<typeof monthIncomes>;
const W = 320;
const baseline = 74;
const day = (iso:string) => Number(iso.slice(8,10));

/** Compare scheduled and posted amounts at the close of each day. The
 * schedule follows instalments, cash follows transaction dates. No line
 * projects receipts into the future, including payments credited early. */
export const IncomeTimeline = memo(function IncomeTimeline({ model }: { model:Month }) {
  const id = useId();
  const { month, today, expected, received, rows } = model;
  const last = endOfMonth(month);
  const count = day(last);
  const cutoff = today < month ? 0 : today > last ? count : day(today);
  const schedule = Array<number>(count + 1).fill(0);
  const actual = Array<number>(count + 1).fill(0);
  for (const { slots, receipts } of rows) {
    for (const slot of slots) schedule[day(slot.date)] += slot.amount;
    for (const receipt of receipts) {
      const key = dayOf(receipt.date);
      if (key >= month && key <= last && key <= today) actual[day(key)] += receipt.amount;
    }
  }
  const x = (n:number) => W * n / count;
  const y = (n:number) => baseline - 64 * n / Math.max(expected, received, 1);
  function series(amounts:number[], until:number) {
    let path = 'M0 ' + baseline;
    let total = 0;
    for (let d=1; d<=until; d++) {
      if (!amounts[d]) continue;
      const mid = x(d-.5);
      const old = y(total);
      total += amounts[d];
      path += `H${x(d-1)}C${mid} ${old} ${mid} ${y(total)} ${x(d)} ${y(total)}`;
    }
    return path + 'H' + x(until);
  }
  const plan = series(schedule,count);
  const paid = series(actual,cutoff);
  // Label the largest posted day, or the next planned date if still waiting.
  // Reserve enough room between neighbouring labels for large text.
  const keyDay = received ? actual.lastIndexOf(Math.max(...actual)) : schedule.findIndex(n => n > 0);
  const ticks = [keyDay];
  for (const n of [1,count,7,14,21,28]) if (ticks.every(t => Math.abs(t-n) >= 4)) ticks.push(n);
  return <div className="income-timeline" aria-hidden="true">
    <svg viewBox="0 0 320 80" preserveAspectRatio="none" focusable="false">
      <defs>
        <linearGradient id={id + 'p'} x2="0" y2="1">
          <stop stopColor="#b6bcff" stopOpacity=".29"/>
          <stop offset="1" stopColor="#b6bcff" stopOpacity=".015"/>
        </linearGradient>
        <linearGradient id={id + 'a'} x2="0" y2="1">
          <stop stopColor="#65ffd3" stopOpacity=".38"/>
          <stop offset="1" stopColor="#48eabd" stopOpacity=".02"/>
        </linearGradient>
        <pattern id={id + 'r'} width={x(1)} height={baseline} patternUnits="userSpaceOnUse">
          <rect x={x(.12)} width={x(.76)} height={baseline} fill="white" opacity=".085"/>
        </pattern>
      </defs>
      <path d="M0 10H320M0 42H320M0 74H320" fill="none" stroke="#fff" opacity=".19" strokeDasharray="2 5"/>
      <path d={plan + 'V74H0Z'} fill={`url(#${id}p)`}/>
      {received > 0 && <path d={paid + 'V74H0Z'} fill={`url(#${id}a)`}/>}
      <path d={(received ? paid : plan) + 'V74H0Z'} fill={`url(#${id}r)`}/>
      {cutoff > 0 && <path d={paid} stroke="var(--pulse-actual)" strokeWidth="2.6" fill="none" strokeLinecap="round"/>}
      <path d={plan} stroke="var(--pulse-plan)" strokeWidth="1.7" fill="none" strokeDasharray="4 5" strokeLinecap="round"/>
      <circle cx={W} cy={y(expected)} r="3" stroke="var(--pulse-plan)" fill="#172236" strokeWidth="1.5"/>
      {cutoff > 0 && <g transform={`translate(${x(cutoff)} ${y(received)})`}>
        <circle r="8" fill="var(--pulse-actual)" opacity=".15"/>
        <circle r="4" fill="var(--pulse-actual)" stroke="#071a1a" strokeWidth="1.5"/>
      </g>}
    </svg>
    <div className="pulse-dates num">
      {ticks.map(d =>
        <span key={d} data-mark={d === keyDay ? received ? "posted" : "due" : undefined}
          style={{left:x(d-.5)/W*100 + '%'}}>{d}</span>
      )}
    </div>
  </div>;
});
