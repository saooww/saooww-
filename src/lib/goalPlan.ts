import { addMonths, diffDays, type DayKey } from "./dates";
import type { Minor } from "./money";

/** One payment each full month or week. A short final horizon means one
 * payment on the deadline itself. Round up to kopecks, never above the gap. */
export function goalPlan(remaining: Minor, today: DayKey, deadline?: DayKey) {
  const days = deadline ? diffDays(deadline, today) : null;
  const empty = { days, monthly: null, weekly: null };
  if (!deadline || days === null || days < 0 || remaining <= 0) return empty;
  const months = (Number(deadline.slice(0, 4)) - Number(today.slice(0, 4))) * 12
    + Number(deadline.slice(5, 7)) - Number(today.slice(5, 7));
  const slots = Math.max(1, months - Number(addMonths(today, months) > deadline));
  return {
    days,
    monthly: Math.ceil(remaining / slots),
    weekly: Math.ceil(remaining / Math.max(1, Math.floor(days / 7)))
  };
}
