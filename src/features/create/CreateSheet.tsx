import type { CSSProperties } from "react";
import { motion } from "framer-motion";
import { ArrowDownLeft, CircleCheckBig, HandCoins, NotebookPen, Target, type LucideIcon } from "../../ui/glyphs";
import { haptic } from "../../lib/haptics";
import { useData } from "../../store/store";
import { nav } from "../../store/ui";
import { ease } from "../../ui/motion";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { OpticalGlyph, type OpticalGlyphName } from "../../ui/OpticalGlyph";
import { Group, Row } from "../../ui/primitives";
import { Sheet, useSheet } from "../../ui/Sheet";
import { tr } from "../../i18n/i18n";

interface Big {
  label: string;
  icon: OpticalGlyphName;
  tone: "ruby" | "mint" | "indigo" | "amber";
  /** the kind's own colour (a token, so the light theme gets its darker twin): expense, income, transfer, saving */
  color: string;
  run: () => void;
}

const BIG: Big[] = [
  { label: tr("Расход"), icon: "expense", tone: "ruby", color: "var(--accent)", run: () => nav.sheet("composer", { kind: "expense" }) },
  { label: tr("Доход"), icon: "income", tone: "mint", color: "var(--positive)", run: () => nav.sheet("composer", { kind: "income" }) },
  { label: tr("Перевод"), icon: "transfer", tone: "indigo", color: "var(--transfer)", run: () => nav.sheet("composer", { kind: "transfer" }) },
  {
    label: tr("Отложить в цель"),
    icon: "target",
    tone: "amber",
    color: "var(--saving)",
    run: () => {
      const goals = useData.getState().goals.filter((g) => !g.archived);
      const goal = goals.find((g) => g.primary) ?? goals[0];
      if (goal) nav.sheet("goalMoney", { goalId: goal.id, direction: "deposit" });
      else nav.sheet("goal", {});
    }
  }
];

const MORE: Array<{ label: string; icon: LucideIcon; run: () => void }> = [
  { label: tr("Долг"), icon: HandCoins, run: () => nav.sheet("debt", {}) },
  { label: tr("Дело"), icon: CircleCheckBig, run: () => nav.sheet("quickAdd", {}) },
  { label: tr("Ожидаемый доход"), icon: ArrowDownLeft, run: () => nav.sheet("plan", { kind: "income" }) },
  {
    label: tr("Заметка"),
    icon: NotebookPen,
    run: () => {
      nav.planner("notes");
      void import("../notes/Notes").then((m) => m.createNote());
    }
  },
  { label: tr("Цель"), icon: Target, run: () => nav.sheet("goal", {}) }
];

/** The «+» in the tab bar: every kind of record one tap away, each in its own colour. */
export function CreateSheet() {
  const { close } = useSheet();
  const animated = useOpticalMotion();
  const go = (run: () => void) => () => {
    haptic();
    close();
    run();
  };
  return (
    <Sheet title={tr("Создать")} ariaLabel={tr("Создать")} tone="ruby">
      <div className="px-5 pb-3">
        <div className="text-title-3 font-semibold">{tr("Что записать?")}</div>
        <div className="text-footnote text-ink-2">{tr("Каждый тип — своего цвета")}</div>
      </div>
      <div className="grid grid-cols-2 gap-2.5 px-4">
        {BIG.map((a, i) => (
          <motion.button
            key={a.label}
            type="button"
            aria-label={a.label}
            initial={animated ? { opacity: 0, y: 8 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: animated ? 0.2 : 0, ease: ease.out, delay: animated ? 0.025 * i : 0 }}
            whileTap={animated ? { scale: 0.97 } : undefined}
            onClick={go(a.run)}
            className="panel optics-panel relative flex min-h-[64px] items-center gap-2 overflow-hidden rounded-[20px] py-2 pl-3 pr-2 text-left"
            data-optic={a.tone}
            style={{ "--k": a.color, "--glyph-fill": "currentColor", "--glyph-fill-o": 0.25 } as CSSProperties}
          >
            <span className="optics-badge relative grid h-10 w-10 shrink-0 place-items-center rounded-[12px]" style={{ color: "var(--k)" }}>
              <OpticalGlyph name={a.icon} size={22} />
            </span>
            <span className="relative min-w-0 text-subhead font-semibold leading-tight text-ink [overflow-wrap:anywhere]">{a.label}</span>
          </motion.button>
        ))}
      </div>
      <div className="mt-3.5">
        <Group>
          {MORE.map((a) => (
            <Row key={a.label} icon={a.icon} className="!min-h-[48px] !py-2" title={a.label} chevron onClick={go(a.run)} ariaLabel={a.label} />
          ))}
        </Group>
      </div>
    </Sheet>
  );
}
