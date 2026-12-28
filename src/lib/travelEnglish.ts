import { addDays, diffDays, type DayKey } from "./dates";

// Stable keys keep progress attached to the same sentence if the deck is reordered.
export const phrases = [
  ["gate", "Where is the gate for the flight to Tokyo?", "Где выход на посадку на рейс в Токио?"],
  ["hotel", "I have a reservation for two nights.", "У меня бронь на две ночи."],
  ["receipt", "Could I have a receipt, please?", "Можно мне чек, пожалуйста?"],
  ["train", "Does this train stop at the airport?", "Этот поезд останавливается в аэропорту?"],
  ["size", "Do you have this in a smaller size?", "У вас есть такой же товар поменьше?"],
  ["luggage", "Where can I pick up my suitcase?", "Где я могу забрать чемодан?"],
  ["checkin", "Can I check in a little early?", "Можно заселиться немного раньше?"],
  ["table", "Do you have a table by the window?", "Есть свободный столик у окна?"],
  ["ticket", "I'd like a one-way ticket to the city centre.", "Мне нужен билет в один конец до центра."],
  ["card", "Can I pay by card here?", "У вас можно заплатить картой?"],
  ["carryon", "Can I take this bag on board?", "Можно взять эту сумку в салон?"],
  ["quiet", "Is there a quieter room available?", "Есть свободный номер потише?"],
  ["nuts", "Does this dish contain nuts?", "В этом блюде есть орехи?"],
  ["bus", "Which bus goes to the museum?", "Какой автобус идёт до музея?"],
  ["price", "Is the discount included in this price?", "В этой цене уже учтена скидка?"],
  ["boarding", "What time does boarding start?", "Во сколько начинается посадка?"],
  ["storage", "Can I leave my bags here until six?", "Можно оставить здесь вещи до шести?"],
  ["takeout", "Could I get this to go?", "Можно взять это с собой?"],
  ["exit", "Which exit leads to the park?", "Какой выход ведёт к парку?"],
  ["return", "Can I return this if it doesn't fit?", "Можно вернуть товар, если он не подойдёт?"]
] as const;

export interface TravelEnglish {
  goalId: string;
  started: DayKey;
  paused?: boolean;
  /** Optional, since 3.3. Only reviews count, never the first encounter. */
  reviews?: { day: DayKey; recalled: boolean; afterWeek: boolean }[];
  cards: Record<string, { stage: number; due: DayKey; answered: DayKey; fresh: boolean }>;
}

function recentReviews(course: TravelEnglish, today: DayKey) {
  const first = addDays(today, -6);
  if (!Array.isArray(course.reviews)) return [];
  // Two reviews a day at most. Ignore malformed optional stats in older imports.
  return course.reviews.slice(-14).filter(row => row && typeof row.day === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(row.day) && row.day >= first && row.day <= today &&
    addDays(row.day, 0) === row.day && typeof row.recalled === "boolean" && typeof row.afterWeek === "boolean");
}

export function weeklyRecall(course: TravelEnglish, today: DayKey) {
  const reviews = recentReviews(course, today);
  const spaced = reviews.filter(r => r.afterWeek);
  return {
    count: reviews.length, recalled: reviews.filter(r => r.recalled).length,
    spaced: spaced.length, remembered: spaced.filter(r => r.recalled).length
  };
}

const intervals = [1, 3, 7];
export const trialDays = 14;

/** An invalid optional lesson in a restored file must never break the planner. */
export function usableCourse(course?: TravelEnglish): course is TravelEnglish {
  const day = (value: string) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && addDays(value, 0) === value;
  return !!course && day(course.started) && !!course.cards && typeof course.cards === "object" &&
    phrases.every(([key]) => {
      const card = course.cards[key];
      return card === undefined || (!!card && Number.isInteger(card.stage) && card.stage >= 0 && card.stage <= intervals.length
        && day(card.answered) && day(card.due) && typeof card.fresh === "boolean");
    });
}

export function lesson(course: TravelEnglish, today: DayKey) {
  const age = Math.max(0, diffDays(today, course.started));
  const expired = age >= trialDays;
  const seen = phrases.filter(([key]) => course.cards[key]);
  const answers = seen.filter(([key]) => course.cards[key].answered === today);
  const reviews = answers.filter(([key]) => !course.cards[key].fresh).length;
  // No backlog of tasks: the oldest two due sentences and one new phrase.
  const due = seen.filter(([key]) => course.cards[key].due <= today && course.cards[key].answered !== today)
    .sort(([a],[b]) => course.cards[a].due.localeCompare(course.cards[b].due));
  const remaining = due.slice(0, Math.max(0, 2 - reviews));
  const fresh = phrases.find(([key]) => !course.cards[key]);
  if (fresh && reviews === answers.length) remaining.push(fresh);
  const next = seen.map(([key]) => course.cards[key].due).sort()[0];
  return {
    expired, day: Math.min(trialDays, age + 1), seen: seen.length,
    phrase: course.paused || expired ? undefined : remaining[0],
    position: answers.length + 1, total: answers.length + remaining.length,
    next: fresh || !next || next <= today ? addDays(today, 1) : next
  };
}

export function answerPhrase(course: TravelEnglish, today: DayKey, key: string, recalled: boolean): TravelEnglish {
  if (lesson(course, today).phrase?.[0] !== key) return course;
  const previous = course.cards[key];
  const stage = recalled ? Math.min((previous?.stage ?? 0) + 1, intervals.length) : 0;
  const due = addDays(today, intervals[Math.max(0, stage - 1)]);
  const reviews = recentReviews(course, today);
  if (previous) reviews.push({ day: today, recalled, afterWeek: diffDays(today, previous.answered) >= 7 });
  return { ...course, reviews, cards: { ...course.cards, [key]: { stage, due, answered: today, fresh: !previous } } };
}
