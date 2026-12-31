import { useId } from "react";
import { MARK } from "./brandPaths";

type Move = "expense" | "income" | "transfer" | "history";

/** The exact ARDESSA sail. Its two longest tips lie at 57 degrees, so a mirrored
 * pair fits close to horizontal with the cut ends facing out. */
export function MoneyMark({ kind }: { kind: Move }) {
  const id = "sail" + useId().replace(/:/g, "");
  if (kind === "history") {
    return <svg className="money-mark" data-kind={kind} aria-hidden="true" focusable="false" viewBox="0 0 48 48"
      stroke="currentColor" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4">
      <path d="M7 20a17.5 17.5 0 1 1 3 14M6 9v12h12" />
      <path d="M24 13v12l7 5" />
    </svg>;
  }
  const transfer = kind === "transfer";
  const sail = (turn:number, reverse=false) => (
    <g transform={`rotate(${turn} 24 24)`}>
      <path d={MARK.d} transform={transfer ? "translate(0 24) scale(1 -.91) translate(29 -16) scale(.33) rotate(55)" : "translate(7.43 2) scale(.44)"}
        fill={`url(#${id}${reverse ? "b" : "a"})`} />
    </g>
  );
  return <svg className="money-mark" data-kind={kind} viewBox="0 0 48 48" aria-hidden="true" focusable="false" fill="none">
    <defs>
      <linearGradient id={id+"a"} x1="0" x2=".95" y1=".9" y2=".08">
        <stop stopColor="var(--fold-far,currentColor)" />
        <stop offset=".26" stopColor="var(--fold-low,currentColor)" />
        <stop offset=".49" stopColor="var(--move)" />
        <stop offset=".62" stopColor="var(--fold-high,currentColor)" />
        <stop offset=".82" stopColor="var(--move)" />
        <stop offset="1" stopColor="var(--fold-high,currentColor)" />
      </linearGradient>
      {transfer && <linearGradient id={id+"b"} x1=".1" x2="1" y1="1" y2="0">
        <stop stopColor="var(--fold-low,currentColor)" />
        <stop offset=".4" stopColor="var(--move)" />
        <stop offset=".7" stopColor="var(--fold-high,currentColor)" />
        <stop offset="1" stopColor="var(--move)" />
      </linearGradient>}
    </defs>
    {sail(kind === "expense" ? 180 : 0)}
    {transfer && sail(180,true)}
  </svg>;
}
