import "./setup";
import assert from "node:assert/strict";
import { createEmptyData } from "../src/store/seed";
import { compareSavings } from "../src/features/goals/scenarios";
import { capitalForecast } from "../src/lib/analytics";
import { buildLedger, computeBalances, goalInfo } from "../src/lib/finance";

const today = "2028-01-31";
const data = createEmptyData();
data.wallets[0].openingBalance = 5_000_00;
data.plans.push(
  { id:"past",kind:"income",status:"planned",date:"2028-01-30",amount:40_000_00,title:"Pay",createdAt:today },
  { id:"tax",kind:"expense",status:"planned",date:today,amount:2_000_00,title:"Tax",createdAt:today },
  { id:"next",kind:"income",status:"planned",date:"2028-02-02",amount:10_000_00,title:"Pay",createdAt:today },
  { id:"after",kind:"expense",status:"planned",date:"2028-02-03",amount:20_000_00,title:"Rent",createdAt:today }
);
const before = JSON.stringify(data);
const goal = { id:"test", target:10_000_01, currency:"RUB", icon:"Target", name:"Bike", createdAt:today };
const forecast = capitalForecast(data,computeBalances(data.wallets,data.transactions),buildLedger(data).entries,today,"2028-02-29");
const info = goalInfo(goal,1_000_00,today);
const run = (deadline:string,payment=1_000_00,currency="RUB",missing:string[]=[]) =>
  compareSavings({...goal,currency},info,today,deadline,payment,data.settings,forecast,missing);
const {rows,income} = run("2028-03-31");
assert.equal(income,"2028-02-02");
assert.deepEqual(rows.map(r=>r.payment),[100000,100000,450001]);
assert.deepEqual(rows.map(r=>r.minimum),[200000,200000,-150001]);
assert.deepEqual(rows.map(r=>r.target),[1000001,300000,1000001]);
assert.deepEqual(rows.map(r=>r.date),["2028-11-30","2028-03-31","2028-03-31"]);
assert.equal(run("2028-03-30").rows[1].date,"2028-02-29");
assert.equal(run("2028-02-29").rows[2].payment,900001);
assert.equal(run("2028-02-01").rows[2].date,"2028-02-01");
assert.equal(run("2028-02-29",0).rows[0].date,null);
assert.equal(run("2028-02-29",1_000_00,"AUD").rows[0].minimum,null);
assert.equal(run("2028-02-29",1_000_00,"RUB",["CAD"]).rows[0].minimum,null);
assert.equal(run("2028-02-29",1_000_00,"USD").rows[0].minimum,300000-100000*data.settings.rates.USD);
assert.equal(run("2028-02-29",9999999).rows[0].payment,900001);
assert.equal(JSON.stringify(data),before);
console.log("Savings scenarios · 14 checks passed");
