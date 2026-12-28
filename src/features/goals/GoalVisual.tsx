import "../../styles/optics-finance.css";
import { motion } from "framer-motion";
import { ChevronRight, Star } from "../../ui/glyphs";
import { formatDate, pluralN } from "../../lib/dates";
import type { GoalInfo } from "../../lib/finance";
import { goalPlan, type GoalStatus } from "../../lib/goals";
import { coverImage, goalCover, goalPercent } from "./presentation";
import type { Goal } from "../../store/types";
import { useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import { NamedIcon } from "../../ui/icons";
import { Money } from "../../ui/Money";
import { usePrivateText } from "../../ui/privateText";
import { useOpticalMotion } from "../../ui/useOpticalMotion";
import { tr } from "../../i18n/i18n";

export function GoalVisual({ goal, info, status, onOpen }: { goal: Goal; info: GoalInfo; status: GoalStatus; onOpen?: () => void }) {
  const animate = useOpticalMotion();
  const today = useToday();
  const hidden = useData(s=>s.settings.hideAmounts);
  const display = usePrivateText();
  const color = info.done ? "var(--positive)" : goal.color ?? "#ffbd72";
  const { days } = goalPlan(info.remaining, today, goal.deadline);
  const countdown = days === null ? tr("Без срока") : days < 0 ? tr("Срок прошёл") : days === 0 ? tr("Сегодня") :
    days === 1 ? tr("Завтра") : tr("Осталось {0}", pluralN(days, ["день", "дня", "дней"]));
  const subtitle = info.done ? tr("Цель достигнута") : status.kind === "onTrack" ? tr("По плану")
    : status.kind === "late" ? tr("Отстаёт от срока") : info.saved ? tr("В пути") : tr("Первый взнос");
  return (
    <div className="on-dark relative isolate overflow-hidden rounded-[26px] bg-[#0b0f18] p-5 text-ink shadow-lg">
      <div aria-hidden className="absolute inset-0 -z-10 bg-cover bg-[position:72%_center]"
        style={{backgroundImage: coverImage(goalCover(goal), goal.color ?? "#62459e")}} />
      <div aria-hidden className="absolute inset-0 -z-10"
        style={{background:"linear-gradient(90deg, #040810b8, #04081024 82%), linear-gradient(0deg,#060914f5,#060914aa 22%,transparent 70%)",boxShadow:"inset 0 0 0 1px #ffffff20",borderRadius:"inherit"}} />
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-caption font-medium">
            <NamedIcon name={goal.icon} size={16} />
            {subtitle}
          </div>
          <h2 className="mt-1 pr-3 text-[24px] font-semibold leading-tight tracking-tight [overflow-wrap:anywhere]">{display(goal.name)}</h2>
          {!info.done && <div className="mt-1 text-footnote text-white/90">{countdown}</div>}
        </div>
        <button type="button" className="relative z-10 grid size-11 shrink-0 place-items-center rounded-full border border-white/20 bg-black/40 text-white backdrop-blur-md"
          aria-pressed={!!goal.primary} aria-label={goal.primary ? tr("Убрать с главного экрана") : tr("Показывать на главном экране")}
          onClick={() => useData.getState().setPrimaryGoal(goal.id)}>
          <Star size={18} className={goal.primary ? "fill-current text-[#ffcd73]" : ""}/>
        </button>
      </div>
      <Money value={info.saved} currency={goal.currency} variant="hero" className="mt-12 block !whitespace-normal text-[clamp(28px,8vw,40px)] leading-tight [overflow-wrap:anywhere]" />
      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-1 text-footnote">
        <span className="min-w-0 text-ink-2 [overflow-wrap:anywhere]">{tr("из")} <Money value={goal.target} currency={goal.currency} className="!whitespace-normal"/></span>
        {!hidden && <strong className="num text-body">{goalPercent(info.progress)}</strong>}
      </div>
      {!hidden && <div className="relative mt-2 h-2 overflow-hidden rounded-full bg-white/25" aria-hidden>
        <motion.div className="h-full origin-left rounded-full" style={{ background: color }} initial={animate ? { scaleX: 0 } : false} animate={{ scaleX: Math.max(0, info.progress) }} transition={{ duration: animate ? 0.6 : 0 }} />
        {[25,50,75].map(x=><i key={x} className="absolute inset-y-0 w-0.5 bg-black/50" style={{left:x+"%"}} />)}
      </div>}
      <div className="mt-3 flex items-center justify-between gap-2 text-footnote text-ink-2">
        <span>{goal.deadline ? formatDate(goal.deadline, {year:"always"}) : tr("Без срока")}</span>
        {onOpen && <button type="button" onClick={onOpen} aria-label={tr("Открыть цель «{0}»", display(goal.name))}
          className="flex items-center gap-1 font-medium text-ink after:absolute after:inset-0">
          {tr("Подробнее")} <ChevronRight size={14} />
        </button>}
      </div>
    </div>
  );
}
