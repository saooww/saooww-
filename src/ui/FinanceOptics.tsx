import type { ReactNode } from "react";
import { LogoMark } from "./Brand";
import { cn } from "../lib/cn";
import { OpticalGlyph, type OpticalGlyphName } from "./OpticalGlyph";
import "../styles/optics-finance.css";

/** Quiet optical stamp; the visible label always explains the metric. */
export function FinanceKicker({ icon, children, className }: { icon: OpticalGlyphName; children: ReactNode; className?: string }) {
  return (
    <div className={cn("fin-kicker", className)}>
      <span className="fin-kicker-mark"><OpticalGlyph name={icon} size={16} /></span>
      <span>{children}</span>
      <LogoMark size={21} className="signature-stamp" />
    </div>
  );
}
