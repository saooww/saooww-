import "../../styles/optics-finance.css";
import "./goals36.css";
import { ChevronRight, Star } from "../../ui/glyphs";
import { formatDate, pluralN } from "../../lib/dates";
import type { GoalInfo } from "../../lib/finance";
import { goalPlan, type GoalStatus } from "../../lib/goals";
import { coverImage, goalCover } from "./presentation";
import type { Goal } from "../../store/types";
import { useToday } from "../../store/hooks";
import { useData } from "../../store/store";
import { GoalBalance } from "./GoalBalance";
import { GoalLight } from "./GoalLight";
import { GoalMark } from "./GoalMark";
import { usePrivateText } from "../../ui/privateText";
import { tr } from "../../i18n/i18n";

export function GoalVisual({ goal, info, status, onOpen }: { goal: Goal; info: GoalInfo; status: GoalStatus; onOpen?: () => void }) {
  const today = useToday();
  const display = usePrivateText();
  const cover = goalCover(goal);
  const { days } = goalPlan(info.remaining, today, goal.deadline);
  const countdown = days === null ? tr("Без срока") : days < 0 ? tr("Срок прошёл") : days === 0 ? tr("Сегодня") :
    days === 1 ? tr("Завтра") : tr("Осталось {0}", pluralN(days, ["день", "дня", "дней"]));
  const subtitle = info.done ? tr("Цель достигнута") : status.kind === "onTrack" ? tr("По плану")
    : status.kind === "late" ? tr("Отстаёт от срока") : info.saved ? tr("В пути") : tr("Первый взнос");
  return (
    <div className="on-dark goal-card" data-cover={cover} data-facets={!goal.cover && cover === "none"}>
      <div aria-hidden className="goal-art" style={{ backgroundImage: coverImage(cover, goal.color ?? "#994253") }} />
      {!goal.cover && cover === "none" && <GoalLight />}
      <div className="goal-heading flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-footnote font-medium text-ink-2">
            <GoalMark name={goal.icon} size={23} />
            {subtitle}
          </div>
          <h2 className="mt-2 text-[23px] font-semibold leading-tight tracking-tight">{display(goal.name)}</h2>
          {!info.done && <div className="mt-1 text-footnote text-ink-2">{countdown}</div>}
        </div>
        <button type="button" className="goal-favorite"
          aria-pressed={!!goal.primary} aria-label={goal.primary ? tr("Убрать с главного экрана") : tr("Показывать на главном экране")}
          onClick={() => useData.getState().setPrimaryGoal(goal.id)}>
          <Star size={18} className={goal.primary ? "fill-current text-white" : ""}/>
        </button>
      </div>
      <GoalBalance goal={goal} info={info} />
      {(goal.deadline || onOpen) && <div className="goal-footer">
        {goal.deadline && <span>{tr("Срок")} · {formatDate(goal.deadline, {year:"always"})}</span>}
        {onOpen && <button type="button" onClick={onOpen} aria-label={tr("Открыть цель «{0}»", display(goal.name))}
          className="ml-auto flex min-h-11 items-center gap-1 font-medium text-ink after:absolute after:inset-0">
          {tr("Подробнее")} <ChevronRight size={14} />
        </button>}
      </div>}
    </div>
  );
}
