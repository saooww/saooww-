import "./setup";
import assert from "node:assert/strict";
import { createDemoData } from "../src/store/seed";
import { buildLedger, computeBalances, toBase } from "../src/lib/finance";
import { forecastMovements } from "../src/lib/analytics";
import { safeToSpend } from "../src/lib/safeToSpend";
import { endOfMonth } from "../src/lib/dates";
import { allowanceDays, purchaseSteps } from "../src/features/home/allowanceDays";

for (const today of ["2026-11-11","2028-02-29","2027-01-01"]) {
  const demo = createDemoData(today);
  for (const budgets of [demo.budgets, []]) {
    const data = {...demo, budgets};
    const store = JSON.stringify(data);
    const {entries} = buildLedger(data);
    const limit = safeToSpend(data,computeBalances(data.wallets,data.transactions),entries,today)!;
    const schedule = allowanceDays(data, entries, today, limit);
    const cash = forecastMovements(data,today,endOfMonth(today)).cash;
    assert.equal(schedule.days.length, Number(endOfMonth(today).slice(-2)));
    assert.equal(schedule.days.find(d=>d.day===today)?.spent,limit.spentToday);
    assert.ok(schedule.everyday.every(e => !e.tx.recurringId && !e.tx.planId));
    assert.equal(schedule.days.flatMap(d=>d.scheduled).reduce((sum,r)=>sum+r.value,0), cash.income-cash.expense+cash.transferNet);
    assert.equal(JSON.stringify(data),store);
  }
}
const {settings} = createDemoData("2026-11-11");
assert.deepEqual(purchaseSteps(12345,"RUB",settings),[3086,6172,12345]);
assert.deepEqual(purchaseSteps(1,"RUB",settings),[1]);
assert.deepEqual(purchaseSteps(-30,"RUB",settings),[]);
assert.deepEqual(purchaseSteps(300,"XYZ",settings),[]);
for (const amount of [1, 25, 99, 100, 1000, 10000, 55555, 12345678]) {
  const steps = purchaseSteps(amount,"USD",settings);
  assert.ok(steps.every(v => Number.isSafeInteger(v) && v>0 && toBase(v,"USD",settings)! <= amount));
}
console.log("Allowance calendar matches reservations, binding scope, FX and leap month");
