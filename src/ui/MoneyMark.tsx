import { useId } from "react";

type Move = "expense" | "income" | "transfer" | "history";

// Raised facets use the same light direction even when the arrow reverses.
const finishes = {
  expense: ["#ffe1d1","#ff7762","#e71c29","#830e21"],
  income: ["#e3fff6","#72ffdc","#1bb490","#04564e"],
  transfer: ["#edf7ff","#8dceff","#4384eb","#1b3d89"],
  history: ["#fff6dc","#ffdc92","#ce8b40","#723816"]
};

export function MoneyMark({ kind }: { kind: Move }) {
  const id = "mark" + useId().replace(/:/g, "");
  const [light, top, side, base] = finishes[kind];
  const move = kind === "transfer";
  const history = kind === "history";
  const face = history
    ? "M9 19A17 17 0 1 1 8 30L14 28A11 11 0 1 0 15 20L20 21L6 26L4 13ZM22 16H26V23L31 26L29 30L22 26Z"
    : move
      ? "M5 11H31L30 5L44 15L30 25L31 19H5ZM43 29V37H17L18 43L4 33L18 23L17 29Z"
      : "M6 34L26 14L14 14L14 5L42 5L42 33L33 33L33 21L13 41Z";
  const plane = move
    ? "M6 12H32L31 7L42 15H6ZM42 30H16L17 25L6 33H42Z"
    : "M7 34L28 13H15V6H41L10 37Z";
  return <svg className="money-mark" viewBox="0 0 48 52" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={id} x1="0" x2=".82" y1="0" y2="1">
        <stop stopColor={light}/><stop offset=".31" stopColor={top}/><stop offset=".66" stopColor={side}/><stop offset="1" stopColor={top}/>
      </linearGradient>
      <linearGradient id={id + "edge"} x1="0" x2="1" y1="0" y2=".22">
        <stop stopColor={base}/><stop offset=".24" stopColor={side}/><stop offset=".42" stopColor={light}/><stop offset=".57" stopColor={side}/><stop offset="1" stopColor={base}/>
      </linearGradient>
      <path d={face} id={id + "face"} transform={kind === "income" ? "rotate(180 24 24)" : undefined}/>
    </defs>
    <g strokeLinejoin="round" strokeWidth="1.5">
      <use href={"#"+id+"face"} y="4" fill={base} stroke={base}/>
      <use href={"#"+id+"face"} y="2.4" fill={`url(#${id}edge)`} stroke={`url(#${id}edge)`}/>
      <use href={"#"+id+"face"} fill={`url(#${id})`} stroke={top}/>
      {!history && <path transform={kind === "income" ? "rotate(180 24 24)" : undefined} d={plane} fill={light} opacity=".42"/>}
      <use href={"#"+id+"face"} fill="none" stroke={light} strokeWidth=".92" opacity=".8"/>
    </g>
  </svg>;
}
