import { tr } from "../../i18n/i18n";
import type { Goal } from "../../store/types";
import { NamedIcon } from "../../ui/icons";
import { usePrivateText } from "../../ui/privateText";
import { coverImage, goalCover } from "./presentation";

type Preview = Pick<Goal, "name"|"cover"|"icon"|"color">;
export function GoalCoverPicker({goal,onSelect}:{goal:Preview;onSelect:(cover:Goal["cover"])=>void}) {
  const display = usePrivateText();
  const options: [Goal["cover"], string][] = [
    [undefined,tr("Авто")],["goal",tr("Вершина")],["trip",tr("Япония")],["home",tr("Вилла")],["car",tr("Купе")],["none",tr("Цвет")]
  ];
  const image = (cover:Goal["cover"])=>coverImage(goalCover({...goal,cover}),goal.color ?? "#455166");
  return <div className="p-3">
    <div className="on-dark flex min-h-28 flex-col justify-end rounded-2xl bg-[#141722] bg-cover bg-[position:72%_center] p-4 text-ink"
      style={{backgroundImage:'linear-gradient(90deg,#050811db,transparent), '+image(goal.cover)}}>
      <NamedIcon name={goal.icon} size={19}/>
      <div className="mt-1 w-3/4 text-title-3 font-semibold [overflow-wrap:anywhere]">{display(goal.name) || tr("Новая цель")}</div>
      <div className="mt-2 h-1 w-12 rounded-full" style={{background:goal.color}}/>
    </div>
    <div role="radiogroup" aria-label={tr("Обложка цели")} className="scroll-x mt-2 flex gap-2 py-1">
      {options.map(([cover,label])=><button type="button" key={label} role="radio" aria-checked={cover===goal.cover}
        className="w-[66px] shrink-0 rounded-xl p-1 text-caption" onClick={()=>onSelect(cover)}
        style={{background:cover===goal.cover?"var(--ink)":undefined,color:cover===goal.cover?"var(--ink-inverse)":undefined}}>
        <span className="mb-1 block h-10 rounded-lg bg-[#141722] bg-cover bg-[position:78%_center]" style={{backgroundImage:image(cover)}}/>
        {label}
      </button>)}
    </div>
  </div>;
}
