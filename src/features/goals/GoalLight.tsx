import { memo, useId } from "react";
import "./goals36.css";

// Curved surfaces cut from the same silhouette as the tower. The bevel and the
// reflected strip are drawn separately, so the dark and light edges stay sharp.
const planes = [
  "M-8 177 C41 102 94 109 98 -9 L144 -9 C138 106 64 118 -8 177Z",
  "M-8 177 C38 104 121 116 132 -9 L174 -9 C169 111 65 130 -8 177Z",
  "M-8 177 C46 106 143 129 163 -9 L205 -9 C197 115 57 143 -8 177Z",
  "M-8 177 C52 112 173 132 191 -9 L238 -9 C212 117 86 147 -8 177Z",
  "M-8 177 C66 113 195 140 227 -9 L258 32 C244 116 95 158 -8 177Z",
  "M-8 177 C84 120 208 143 250 29 L266 72 C253 133 119 165 -8 177Z",
  "M-8 177 C110 124 201 147 250 82 L275 141 Q221 167 -8 177Z",
];

export const GoalLight = memo(function GoalLight() {
  const id = "facet" + useId().replace(/:/g, "");
  return <svg viewBox="0 0 220 180" preserveAspectRatio="none"
    className="goal-light" aria-hidden="true" focusable="false" fill="none">
    <defs>
      <linearGradient id={id} x1=".15" y1=".9" x2=".95" y2=".1">
        <stop stopColor="currentColor" stopOpacity=".09" />
        <stop offset=".43" stopColor="currentColor" stopOpacity=".43" />
        <stop offset=".72" stopColor="currentColor" />
        <stop offset="1" stopColor="currentColor" stopOpacity=".25" />
      </linearGradient>
      <linearGradient id={id+"fold"} x1=".48" y1="0" x2="1" y2=".76">
        <stop stopColor="#0b1019"/>
        <stop offset=".35" stopColor="#120915" stopOpacity=".8"/>
        <stop offset=".46" stopColor="#ffe8ec" stopOpacity=".45"/>
        <stop offset=".49" stopColor="#fff" stopOpacity="0"/>
        <stop offset=".57" stopColor="currentColor" stopOpacity=".2"/>
        <stop offset=".69" stopColor="#080413" stopOpacity=".85"/>
        <stop offset=".78" stopColor="#998ade" stopOpacity=".14"/>
        <stop offset=".84" stopColor="#0a0c12"/>
        <stop offset="1" stopColor="#0a0c12" stopOpacity="0"/>
      </linearGradient>
      <linearGradient id={id+"edge"} x1="0" x2="1" y1=".94" y2=".1">
        <stop stopColor="currentColor" stopOpacity="0"/>
        <stop offset=".59" stopColor="currentColor"/>
        <stop offset=".72" stopColor="#fff" stopOpacity=".96"/>
        <stop offset=".92" stopColor="currentColor" stopOpacity=".38"/>
        <stop offset="1" stopColor="currentColor" stopOpacity=".1"/>
      </linearGradient>
    </defs>
    {planes.map((d,i)=><g key={i} opacity={[.28,.6,1,1,.9,.7,.5][i]}>
      <path d={d} fill={`url(#${id})`} />
      <path d={d} fill={`url(#${id}fold)`} stroke={`url(#${id}edge)`} strokeWidth=".88"/>
    </g>)}
  </svg>;
});
