import { useId } from "react";

/** Two series, one zero baseline. Horizontal tangents always stay between
 * their adjacent samples. A shortened week ends on the last recorded day. */
export function ReviewPlot({lines, columns, selected}:{
  lines:{values:number[]; color:string; dashed?:boolean}[];
  columns:number; selected?:number|null;
}) {
  const id = "trace"+useId().replace(/:/g,"");
  const peak=Math.max(1,...lines.flatMap(line=>line.values));
  const x=(i:number)=>350*(i+.5)/Math.max(1,columns);
  const y=(n:number)=>112-103*n/peak;
  return <svg className="red-review-plot" viewBox="0 0 350 120" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    {[9,43,78,112].map(v=><path key={v} d={"M0 "+v+"H350"} stroke="var(--line-strong)" strokeDasharray={v===112 ? undefined : "2 5"}/>)}
    {selected!=null && <path d={"M"+x(selected)+" 4V115"} stroke="var(--ink-2)" strokeDasharray="3 4"/>}
    {lines.map(({values,color,dashed},j)=>{
      if (!values.length) return null;
      const path=values.map((n,i)=>{
        if (!i) return "M"+x(0)+" "+y(n);
        const mid=x(i-.5);
        return "C"+mid+" "+y(values[i-1])+" "+mid+" "+y(n)+" "+x(i)+" "+y(n);
      }).join("");
      const fill=id+j;
      return <g key={j} stroke={color} fill="none">
        <defs>
          <linearGradient id={fill} x1="0" x2="0" y1="0" y2="1">
            <stop stopColor={color} stopOpacity=".23"/><stop offset="1" stopColor={color} stopOpacity="0"/>
          </linearGradient>
        </defs>
        {!dashed && <path d={path+"V112H"+x(0)+"Z"} fill={"url(#"+fill+")"} stroke="none"/>}
        <path d={path} strokeWidth={dashed ? 1.8 : 2.5} strokeDasharray={dashed?"4 4":undefined} strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
        {values.map((n,i)=>columns<=7 || i===selected || i===values.length-1 ?
          <circle key={i} cx={x(i)} cy={y(n)} r={i===selected ? 4.5 : 2.7} strokeWidth="2" fill={i===selected ? "var(--ink)" : "var(--surface)"}/> : null)}
      </g>;
    })}
  </svg>;
}
