import type { CSSProperties } from "react";
import "./cashRail.css";

// Decorative. The adjacent accessible amounts are always the source of truth.
// Empty segments stay mounted so moving a share to zero doesn't snap the rest.
export function CashRail({ values, colors }: { values: number[]; colors: string[] }) {
  const valid = values.every(n => Number.isSafeInteger(n) && n >= 0);
  const total = valid ? values.reduce((sum,n) => sum+n, 0) : 0;
  return <div className="cash-rail" aria-hidden="true">
    {values.map((n,i) => <span key={i} style={{
      "--cash-color": colors[i],
      width: (total ? 100 * n / total : 0) + "%"
    } as CSSProperties}/>)}
  </div>;
}
