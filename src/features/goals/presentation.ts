import { formatPercent } from "../../lib/money";
import type { Goal } from "../../store/types";

/** Show fractional progress, without claiming completion before the last cent. */
export function goalPercent(progress: number): string {
  if (progress >= 1) return formatPercent(1);
  if (progress <= 0) return formatPercent(0);
  if (progress < .0001) return "<" + formatPercent(.0001, 2);
  return formatPercent(Math.min(progress, .9999), 2).replace(/[.,]00%$/, "%");
}

export function travelGoal(goal: Goal): boolean {
  return /plane|flight|airplane/i.test(goal.icon) || /авиабилет|билет[ыа]? в |перел[её]т|белград|✈|flight to/i.test(goal.name);
}

export function goalCover({ name, icon, cover }: Pick<Goal, "name" | "icon" | "cover">): NonNullable<Goal["cover"]> {
  if (cover) return cover;
  if (/plane|flight|airplane/i.test(icon) || /отпуск|путешеств|поездк|перел[её]т|белград|билет|япони|✈|travel|trip|flight|holiday|vacation/i.test(name)) return "trip";
  if (/^(car|carfront)$/i.test(icon) || /авто|машин|купе|\bcar\b/i.test(name)) return "car";
  if (/house|home/i.test(icon) || /квартир|ипотек|дач[ауи]|(^|\s)дом(\s|$)|home|house/i.test(name)) return "home";
  return "goal";
}

export function coverImage(cover: NonNullable<Goal["cover"]>, color: string) {
  return cover === "none"
    ? 'radial-gradient(ellipse at 94% 8%, ' + color + ', transparent 76%)'
    : 'var(--scene-' + cover + ', linear-gradient(135deg,#141925,#3f4353))';
}
