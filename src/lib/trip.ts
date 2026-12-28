import { CURRENCIES, parseBalance, type Minor } from "./money";

export const travelDocuments = ["passport", "entry", "tickets", "insurance"] as const;
type TravelDocument = (typeof travelDocuments)[number];

export interface TripBudget {
  total: Minor;
  days: number;
  currency: string;
}

export interface TripPlan {
  documents?: boolean;
  checked?: TravelDocument[];
  budget?: boolean;
  spending?: TripBudget;
  bookings?: boolean;
}

// This is an earmarked amount in the destination currency, never a transaction.
// Integer division keeps even the last day within the planned total.
export function tripAllowance(b: TripBudget) {
  const daily = Math.floor(b.total / b.days);
  return { daily, remainder: b.total - daily * b.days };
}

function validBudget(b?: TripBudget): b is TripBudget {
  return !!b && Number.isSafeInteger(b.total) && b.total > 0 &&
    Number.isInteger(b.days) && b.days > 0 && b.days <= 365 &&
    CURRENCIES.some(c => c.code === b.currency);
}

export function parseTripBudget(amount: string, duration: string, currency: string): TripBudget | undefined {
  if (!/^\d{1,3}$/.test(duration)) return;
  const b = { total: parseBalance(amount) ?? 0, days: Number(duration), currency };
  return validBudget(b) ? b : undefined;
}

// Older and imported data can lack these optional fields. Do not write defaults on read.
export function readTrip(input?: TripPlan): TripPlan {
  return {
    documents: input?.documents === true,
    checked: travelDocuments.filter(id => Array.isArray(input?.checked) && input.checked.includes(id)),
    budget: input?.budget === true,
    spending: validBudget(input?.spending) ? input.spending : undefined,
    bookings: input?.bookings === true
  };
}
