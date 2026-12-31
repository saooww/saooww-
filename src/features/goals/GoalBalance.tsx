import { motion } from "framer-motion";
import { tr } from "../../i18n/i18n";
import type { GoalInfo } from "../../lib/finance";
import { useData } from "../../store/store";
import type { Goal } from "../../store/types";
import { AnimatedMoney, Money } from "../../ui/Money";
import { dur, ease } from "../../ui/motion";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { goalPercent } from "./presentation";

export function GoalBalance({ goal, info }: { goal: Goal; info: GoalInfo }) {
  const animate = useOpticalMotion();
  const hidden = useData(s => s.settings.hideAmounts);
  return <span className="goal-balance">
    <span className="p36-saved">
      <span className="sr-only">{tr("Отложено")}</span>
      <AnimatedMoney value={info.saved} currency={goal.currency} variant="hero" duration={dur.nav} className="goal-saved" />
      {!hidden && <span className="goal-target">{tr("из")} <Money value={goal.target} currency={goal.currency} /></span>}
    </span>
    {!hidden && <>
      <span className="goal-scale">
        <span className="goal-funding" aria-hidden="true">
          <motion.span style={{ color: info.done ? "#79e3c2" : goal.color ?? "var(--accent-ink)" }}
            initial={false} animate={{ scaleX:Math.max(0,info.progress) }}
            transition={{duration:animate ? dur.nav : 0, ease:ease.out}} />
        </span>
        <span className="num">{goalPercent(info.progress)}</span>
      </span>
      {!info.done && <span className="p36-left">
        {tr("Осталось")} <Money value={info.remaining} currency={goal.currency}/>
      </span>}
    </>}
  </span>;
}
