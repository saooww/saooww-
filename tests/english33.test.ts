import "./setup";
import assert from "node:assert/strict";
import { answerPhrase, usableCourse, weeklyRecall, type TravelEnglish } from "../src/lib/travelEnglish";
import { addDays } from "../src/lib/dates";

const day = (n: number) => addDays("2026-12-27", n);
const previous: TravelEnglish = {goalId: "trip", started: day(0), cards:{}};
assert.ok(usableCourse(previous));
const first = answerPhrase(previous, day(0), "gate", true);
assert.equal(weeklyRecall(first, day(0)).count, 0);
const repeat = answerPhrase(first, day(1), "gate", true);
assert.deepEqual(weeklyRecall(repeat, day(1)), { count:1, recalled:1, spaced:0, remembered:0 });
assert.equal(answerPhrase(repeat, day(1), "gate", true), repeat);
const third = answerPhrase(repeat, day(4), "gate", true);
assert.equal(weeklyRecall(third, day(7)).count, 2);
assert.equal(weeklyRecall(third, day(8)).count, 1);
const last = answerPhrase(third, day(11), "gate", false);
assert.deepEqual(weeklyRecall(last, day(11)), { count:1, recalled:0, spaced:1, remembered:0 });
assert.deepEqual(weeklyRecall(answerPhrase(third, day(11), "gate", true), day(11)),
  { count:1, recalled:1, spaced:1, remembered:1 });
assert.equal(weeklyRecall({...third, reviews: [null as never]}, day(7)).count, 0);
assert.equal(weeklyRecall(last, day(18)).count, 0);
assert.ok(usableCourse(last));
assert.equal(previous.reviews, undefined);
console.log("Weekly and spaced recall, old course and malformed statistics passed");
