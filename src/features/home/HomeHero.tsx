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
    <BalanceHero>
      <QuickActions />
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

function QuickActions() {
  const animations = useData((s) => s.settings.animations);
  const reduced = useReducedMotion();
  const animate = animations && !reduced;
  return (
    <div className="panel home-prism-actions mx-4 grid grid-cols-3 overflow-hidden rounded-[22px]">
      {ACTIONS.map(({ kind, label }) => (
        <motion.button
          key={kind}
          type="button"
          data-action-tone={kind}
          onClick={() => {
            haptic();
            nav.sheet("composer", { kind });
          }}
          whileTap={animate ? { scale: 0.96 } : undefined}
          className="home-prism-action flex min-h-[76px] min-w-0 flex-col items-center justify-center gap-1.5 border-l border-[var(--line)] px-1 py-2.5 text-center first:border-l-0"
        >
          <span className="home-prism-chip grid h-9 w-9 place-items-center rounded-[12px]">
            <OpticalGlyph name={kind} size={22} />
          </span>
          <span className="text-footnote font-semibold leading-tight text-ink [overflow-wrap:anywhere]">{label}</span>
        </motion.button>
      ))}
    </div>
  );
}

export const QUESTIONS = [tr("На что ушло больше всего?"), tr("Почему траты выросли?"), tr("Сколько можно отложить?"), tr("Что скоро списать?")];
