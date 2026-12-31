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

/** A cover is a picture of a specific place or object, not a category icon.
 * An unspecified destination, for instance, should never acquire Mount Fuji. */
export function goalCover({ name, cover }: Pick<Goal, "name" | "icon" | "cover">): NonNullable<Goal["cover"]> {
  if (cover) return cover;
  const title = name.trim().toLowerCase();
  if (/(?:^|[^\p{L}])(?:япони[яиюей]|фудзи(?:яма|яму)?|japan|fuji)(?!\p{L})/u.test(title)) return "trip";
  if (/^(?:(?:накопить )?на |купить |нов(?:ая|ую|ый|ое) )?(?:авто|автомобиль|машин[ау]|купе|car|new car)(?!\p{L})/u.test(title)) return "car";
  if (/^(?:(?:накопить )?на |купить |нов(?:ая|ую|ый) )?(?:квартир[ау]|ипотек[ау]|дач[ау]|дом|вилл[ау]|home|house|new house)(?!\p{L})/u.test(title)) return "home";
  return "none";
}

export function coverImage(cover: NonNullable<Goal["cover"]>, color: string) {
  return cover === "none"
    ? 'radial-gradient(ellipse at 98% -5%, color-mix(in srgb,' + color + ' 14%, transparent), transparent 66%), linear-gradient(132deg,#1e1e22,#101013 70%)'
    : 'var(--scene-' + cover + ', linear-gradient(135deg,#141925,#3f4353))';
}
