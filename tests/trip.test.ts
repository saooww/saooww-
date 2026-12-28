import assert from "node:assert/strict";
import { parseTripBudget, readTrip, tripAllowance } from "../src/lib/trip";

const plan = parseTripBudget("1 000,01", "3", "EUR")!;
assert.deepEqual(plan, { total: 100001, days: 3, currency: "EUR" });
assert.deepEqual(tripAllowance(plan), { daily: 33333, remainder: 2 });
for (const duration of ["0", "366", "-1", "3.5", "1e2"]) assert.equal(parseTripBudget("25", duration, "JPY"), undefined);
for (const amount of ["-1", "0", "9.999", "6e5", "90071992547409.92"]) assert.equal(parseTripBudget(amount, "7", "RUB"), undefined);
assert.equal(parseTripBudget("25", "7", "ZZZ"), undefined);
const toggled = readTrip({ spending: plan, budget: false, checked: ["passport", "passport"] });
assert.deepEqual(toggled.checked, ["passport"]);
assert.deepEqual(toggled.spending, plan);
assert.deepEqual(readTrip(JSON.parse('{"checked":"tickets","spending":{"total":23},"documents":"false"}')), readTrip());
console.log("Trip budget and document checks passed");
