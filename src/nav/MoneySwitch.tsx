import type { ReactNode } from "react";
import { Facet, type FacetName } from "../ui/Facet";
import "../styles/optics-finance.css";
import "./switch36.css";
import { haptic } from "../lib/haptics";
import { useUI, type Tab } from "../store/ui";
import { tr } from "../i18n/i18n";

const OPTIONS: Array<{ value: Tab; label: string; icon: FacetName }> = [
  { value: "wallets", icon: "card", label: tr("Счета") },
  { value: "transactions", icon: "diary", label: tr("Операции") },
  { value: "analytics", icon: "analytics", label: tr("Аналитика") }
];

/**
 * «Деньги» is one section in the tab bar; accounts, operations and analytics
 * are its three views, switched by pills in the top bar. Each view keeps its
 * own scroll and screens.
 */
export function MoneyHeader({ current, actions }: { current: Tab; actions?: ReactNode }) {
  return (
    <div className="fin-money-switch money36">
      <div role="tablist" aria-label={tr("Деньги")} className="fin-money-tabs">
        {OPTIONS.map((o) => {
          const on = o.value === current;
          return (
            <button
              key={o.value}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => {
                if (on) return;
                haptic();
                useUI.getState().setTab(o.value);
              }}
              className="fin-money-tab"
            >
              {on && <span aria-hidden="true" className="fin-pill" />}
              <Facet name={o.icon} size={18} tone={on ? "red" : "silver"} className="af-optical-glyph" />
              <span className="relative">{o.label}</span>
            </button>
          );
        })}
      </div>
      <div className="fin-money-actions">{actions}</div>
    </div>
  );
}
