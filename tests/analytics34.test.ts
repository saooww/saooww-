import assert from "node:assert/strict";
import { comparisonRange, drivers } from "../src/features/analytics/compare";
import { periodRange, periodStats, type LedgerEntry } from "../src/lib/finance";

for(const today of ["2026-03-30","2024-02-29","2027-01-01","2026-12-31","2027-02-15"]){
  for(const period of ["month","year","quarter","week"] as const) {
    for(const offset of [0,-1,-3]){
      const current = periodRange(period,offset,today);
      const comparable = comparisonRange(current,today,"equal");
      const calendar = comparisonRange(current,today,"calendar");
      assert.equal(periodStats([],current,today).elapsedDays,periodStats([],comparable,today).elapsedDays);
      assert.ok(calendar.to<current.from && calendar.to>=calendar.from);
      assert.equal(calendar.days,periodStats([],calendar,today).elapsedDays);
    }
  }
}
const today="2026-03-30";
const current=periodRange("month",0,today);
assert.equal(comparisonRange(current,today,"equal").from,"2026-01-30");
const previous=comparisonRange(current,today,"calendar");
assert.equal(previous.to,"2026-02-28");
const entries=[
  {day:"2026-02-01",tx:{categoryId:"a",kind:"expense"},base:3000},
  {day:"2026-02-02",tx:{categoryId:"b",kind:"expense"},base:200},
  {day:"2026-03-02",tx:{categoryId:"a",kind:"expense"},base:500},
  {day:"2026-03-15",tx:{kind:"expense"},base:1500},
  {day:"2026-03-16",tx:{kind:"income"},base:998},
  {day:"2026-03-31",tx:{kind:"income"},base:100000}
] as LedgerEntry[];
const a=periodStats(entries,current,today), b=periodStats(entries,previous,today);
assert.deepEqual(drivers(a,b,"expense").map(x=>[x.id,x.diff]),[["a",-2500],["none",1500],["b",-200]]);
for(const key of ["income","expense"] as const) assert.equal(drivers(a,b,key).reduce((n,x)=>n+x.diff,0),a[key]-b[key]);
assert.equal(a.income,998);
console.log("Analytics comparisons · equal windows, leap days, removed categories, missing categories and future entries passed");
