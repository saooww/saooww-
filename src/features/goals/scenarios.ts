import { addMonths, parseDay, type DayKey } from "../../lib/dates";
import { toBase, type GoalInfo } from "../../lib/finance";
import { goalWhatIf } from "../../lib/goals";
import type { CapitalForecast } from "../../lib/analytics";
import type { Minor } from "../../lib/money";
import type { Goal, Settings } from "../../store/types";

/** Full monthly payments anchored to the starting day, including month-end clamping.
 * For a deadline under one month away, use a single payment on that day. */
function paymentSlots(today:DayKey, deadline:DayKey) {
  const start = parseDay(today), end = parseDay(deadline);
  const n = (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth();
  return Math.max(1, n - Number(addMonths(today,n) > deadline));
}

/** The first instalment is set aside today. Compare unreserved spending money
 * before the next future income day, ignoring outstanding income due today
 * or earlier. All amounts stay in goal currency until the cash comparison. */
export function compareSavings(
  goal:Goal, info:GoalInfo, today:DayKey, deadline:DayKey, monthly:Minor, settings:Settings,
  forecast:Pick<CapitalForecast, "cashItems"|"withoutIncome"|"until">, missing:string[]
) {
  const income = forecast.cashItems.find(i=>i.kind==="income" && i.amount>0 && i.date>today)?.date;
  const path = forecast.withoutIncome.filter(p=>!income || p.day < income);
  const low = path.reduce((a,b)=>a.value <= b.value ? a : b);
  const slots = paymentSlots(today,deadline);
  const rate = Math.min(info.remaining,Math.max(0,monthly));
  const required = Math.ceil(info.remaining / slots);
  const reachable = rate >= required ? goal.target : info.saved + rate*slots;
  const start = parseDay(today);
  const maxMonths = (9999 - start.getFullYear())*12 + 11 - start.getMonth();
  const eta = (amount:Minor) => {
    if (!amount || Math.ceil(info.remaining/amount) > maxMonths) return null;
    return goalWhatIf(goal,info,amount,0,today).eta;
  };
  const reachedBy = (amount:Minor)=> {
    const d = eta(amount);
    return d && d < deadline ? d : deadline;
  };
  const lastSlot = addMonths(today,slots);
  const reachableDate = lastSlot < deadline ? lastSlot : deadline;
  const options = [
    { kind:"date" as const, target:goal.target, payment:rate, date:eta(rate) },
    { kind:"amount" as const, target:reachable, payment:rate, date:!rate ? null : rate >= required ? reachedBy(rate) : reachableDate },
    { kind:"payment" as const, target:goal.target, payment:required, date:reachedBy(required) }
  ];
  const rates = new Set(missing);
  if (toBase(1,goal.currency,settings) === null) rates.add(goal.currency);
  return {
    income, until:forecast.until, missing:[...rates],
    rows:options.map(option=>{
      const cost = toBase(option.payment,goal.currency,settings);
      const minimum = !rates.size && cost !== null && Number.isSafeInteger(cost) &&
        Number.isSafeInteger(low.value - cost) ? low.value - cost : null;
      return {...option,minimum};
    })
  };
}
