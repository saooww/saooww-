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
