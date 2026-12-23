import { motion, useReducedMotion } from "framer-motion";
import { useData } from "../../store/store";
import { OpticalGlyph } from "../../ui/OpticalGlyph";
import { haptic } from "../../lib/haptics";
import { nav } from "../../store/ui";
import { BalanceHero } from "./BalanceHero";
import { ForecastStrip } from "./Forecast";
import { DayStrip } from "./DayBudget";
import { tr } from "../../i18n/i18n";

/**
 * Balance and frequently used actions, followed by the daily allowance and forecast.
 */
export function HomeHero() {
  return (
    <BalanceHero actions={(walletId) => <QuickActions walletId={walletId} />}>
      <DayStrip />
      <ForecastStrip />
    </BalanceHero>
  );
}

const ACTIONS = [
  { kind: "expense", label: tr("Расход") },
  { kind: "income", label: tr("Доход") },
  { kind: "transfer", label: tr("Перевод") }
] as const;

function QuickActions({ walletId }: { walletId?: string }) {
  const animations = useData((s) => s.settings.animations);
  const reduced = useReducedMotion();
  const animate = animations && !reduced;
  return (
    <div className="nf-actions grid grid-cols-3">
      {ACTIONS.map(({ kind, label }) => (
        <motion.button
          key={kind}
          type="button"
          data-action-tone={kind}
          onClick={() => {
            haptic();
            nav.sheet("composer", { kind, walletId });
          }}
          whileTap={animate ? { scale: 0.96 } : undefined}
          className="horizon-action flex min-w-0 justify-center items-center gap-1.5 px-1 py-2 text-center"
        >
          <span className="nf-arrow grid place-items-center rounded-full">
            <OpticalGlyph name={kind} size={21} />
          </span>
          <span className="text-footnote font-semibold leading-tight text-white [overflow-wrap:anywhere]">{label}</span>
        </motion.button>
      ))}
    </div>
  );
}

export const QUESTIONS = [tr("На что ушло больше всего?"), tr("Почему траты выросли?"), tr("Сколько можно отложить?"), tr("Что скоро списать?")];
