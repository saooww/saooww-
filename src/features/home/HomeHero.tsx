import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, type LucideIcon } from "../../ui/glyphs";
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

const ACTIONS: Array<{ kind: "expense" | "income" | "transfer"; label: string; icon: LucideIcon; color: string; bg: string }> = [
  { kind: "expense", label: tr("Расход"), icon: ArrowUpRight, color: "var(--accent-ink)", bg: "var(--accent-soft)" },
  { kind: "income", label: tr("Доход"), icon: ArrowDownLeft, color: "var(--positive)", bg: "var(--positive-soft)" },
  { kind: "transfer", label: tr("Перевод"), icon: ArrowLeftRight, color: "var(--transfer)", bg: "color-mix(in srgb, var(--transfer) 14%, transparent)" }
];

function QuickActions() {
  return (
    <div className="ard-actions mx-4 grid grid-cols-3 gap-2">
      {ACTIONS.map(({ kind, label, icon: Icon, color, bg }) => (
        <button
          key={kind}
          type="button"
          onClick={() => {
            haptic();
            nav.sheet("composer", { kind });
          }}
          className="ard-action panel flex min-w-0 flex-col items-start justify-between text-left"
        >
          <span className="ard-action-chip grid h-8 w-8 place-items-center rounded-full" style={{ background: bg }}>
            <Icon size={19} strokeWidth={2.2} style={{ color }} />
          </span>
          <span className="text-footnote font-semibold leading-tight text-ink [overflow-wrap:anywhere]">{label}</span>
        </button>
      ))}
    </div>
  );
}

export const QUESTIONS = [tr("На что ушло больше всего?"), tr("Почему траты выросли?"), tr("Сколько можно отложить?"), tr("Что скоро списать?")];
