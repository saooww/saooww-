import { memo, useId } from "react";
import { MARK } from "./brandPaths";

/** The same master outline as the wordmark, with a folded metal finish.
 * All highlights are local to the SVG so several cards can coexist. */
export const Insignia = memo(function Insignia({ silver = false }: { silver?: boolean }) {
  const id = useId().replace(/:/g, "");
  const colors = silver
    ? ["#696976", "#fafaff", "#727780", "#ecedf2", "#a3a2aa", "#ffffff"]
    : ["#800014", "#ff8b87", "#da001b", "#ff3340", "#920013", "#ff5a62"];
  return (
    <svg className="ardessa-insignia" viewBox="-4 -3 84 108" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`foil-${id}`} x1="0" x2=".32" y1="0" y2="1">
          {colors.map((color, i) => <stop key={i} offset={[0,.31,.49,.5,.88,1][i]} stopColor={color} />)}
        </linearGradient>
        <linearGradient id={`edge-${id}`} x2=".4" y2="1">
          <stop stopColor="white" /><stop offset=".44" stopColor="#ffffff" stopOpacity=".14" />
          <stop offset=".5" stopColor="white" /><stop offset="1" stopColor="#fff" stopOpacity=".2" />
        </linearGradient>
      </defs>
      <path d={MARK.d} transform="translate(.5 1.8)" fill={silver ? "#686875" : "#6f0411"} />
      <path d={MARK.d} fill={`url(#foil-${id})`} stroke={`url(#edge-${id})`} strokeWidth=".55" />
    </svg>
  );
});

/** Security-print lines. The panel scales independently of the logo. */
export const Engraving = memo(function Engraving({ metal = false }: { metal?: boolean }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 400 225" className="ardessa-engraving" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`thread-${id}`}>
          <stop stopColor="currentColor" stopOpacity="0" />
          <stop offset=".49" stopColor="currentColor" stopOpacity=".16" />
          <stop offset=".84" stopColor="currentColor" stopOpacity=".86" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".42" />
        </linearGradient>
      </defs>
      <g fill="none" stroke={`url(#thread-${id})`} strokeWidth=".7">
        {Array.from({ length: metal ? 27 : 14 }, (_, i) =>
          <path key={i} d={`M0 ${142 + 4*i} C154 ${194+2*i} ${304-i*3} ${119-i*3} 412 ${-12+8*i}`} />
        )}
      </g>
    </svg>
  );
});
