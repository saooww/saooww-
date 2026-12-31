import "./setup";
import assert from "node:assert/strict";
import { monthIncomes, postedPlanIncomes } from "../src/lib/monthIncomes";
import type { Plan, Transaction } from "../src/store/types";
import { useData } from "../src/store/store";
import { createDemoData } from "../src/store/seed";
import { computeBalances, toBase } from "../src/lib/finance";

const st = useData.getState;
const data = createDemoData();
st().replaceAll({ ...data, transactions: [], plans: [] });
const nov = "2026-11-17", dec = "2026-12-03";
const month = (day: string) => monthIncomes(st().plans, st().transactions, st().wallets, st().settings, day, day);
const balances = () => computeBalances(st().wallets, st().transactions);
const start = balances();
const id = st().addPlan({ title: "Зарплата", amount: 900000, kind: "income", date: nov, walletId: "w-main", parts: [
  { id: "n", date: nov, amount: 500000 }, { id: "d", date: dec, amount: 400000 }
] });
assert.deepEqual(balances(), start);
assert.equal(month(nov).expected, 500000);
assert.equal(month(dec).expected, 400000);
assert.equal(month(dec).carry, true);
assert.equal(st().receivePlan(id, 260000, { additional: [{ walletId: "w-usd", amount: 5000 }] }), undefined);
assert.equal(st().transactions.length, 0);
st().receivePlan(id, 130000, { partId: "d", date: dec+"T09:00", additional: [{ walletId: "w-cash", amount: 70000 }] });
assert.equal(month(nov).received, 0);
assert.equal(month(dec).received, 200000);
assert.equal(month(dec).next?.slot.id, "n");
assert.equal(st().transactions.length, 2);
assert.equal(balances()["w-cash"] - start["w-cash"], 70000);
st().updatePlan(id, { parts: [{ id: "n", date: "2026-12-11", amount: 500000 }, { id: "d", date: dec, amount: 400000 }], date: dec });
assert.equal(month(nov).expected, 0);
assert.equal(month(dec).left, 700000);
assert.equal(month(dec).next?.slot.id, "d");
const finalReceipt = st().completePlan(id);
assert.ok(finalReceipt);
// completePlan uses the device clock. Date the fixture in the test period.
st().updateTransaction(finalReceipt, {date: dec+"T10:00"});
assert.equal(month(dec).left, 0);
assert.equal(st().completePlan(id), undefined);
assert.equal(st().receivePlan(id, 1), undefined);
assert.equal(st().transactions.length, 3);
const fx = st().addPlan({ title: "USD", amount: 10000, kind: "income", date: nov, walletId: "w-usd" });
assert.equal(month(nov).expected, Math.round(10000 * st().settings.rates.USD));
assert.equal(st().receivePlan(fx, 5000, { walletId: "w-main" }), undefined);
st().updateSettings({ rates: {} });
assert.deepEqual(month(nov).missing, ["USD"]);
assert.equal(month(nov).expected, 0);
assert.equal(month(nov).next?.currency, "USD");
console.log("Income periods, FX, split receipts, moved dates, duplicate prevention passed");

// A real receipt can exceed the planned salary, without rewriting the plan or
// closing unrelated work still owed. All amounts are integer minor units.
st().replaceAll({...data,transactions:[],plans:[]});
const salaryId = st().addPlan({title:"Зарплата",kind:"income",amount:52_000_00,date:nov,walletId:"w-main"});
const salaryStart = balances()["w-main"];
const postedId = st().receivePlan(salaryId,70_000_00,{date:nov+"T11:00"});
assert.ok(postedId);
const metrics = (m:ReturnType<typeof monthIncomes>) => [m.expected,m.received,m.covered,m.surplus,m.left];
assert.deepEqual(metrics(month(nov)),[52_000_00,70_000_00,52_000_00,18_000_00,0]);
assert.equal(month(nov).next,undefined);
assert.equal(st().plans[0].amount,52_000_00);
assert.equal(st().plans[0].status,"done");
assert.equal(st().receivePlan(salaryId,70_000_00,{date:nov+"T11:00"}),undefined);
assert.equal(st().transactions.length,1);
assert.equal(balances()["w-main"] - salaryStart,70_000_00);
const bonusId = st().addPlan({title:"Подработка",kind:"income",amount:10_000_00,date:nov,walletId:"w-cash"});
assert.deepEqual(metrics(month(nov)),[62_000_00,70_000_00,52_000_00,18_000_00,10_000_00]);
assert.equal(month(nov).next?.plan.id,bonusId);
st().updateTransaction(postedId,{amount:42_000_00});
assert.deepEqual(metrics(month(nov)),[62_000_00,42_000_00,42_000_00,0,20_000_00]);
st().deleteTransaction(postedId);
assert.deepEqual(metrics(month(nov)),[62_000_00,0,0,0,62_000_00]);

const plan:Plan = {title:"Зарплата",id:"p",kind:"income",status:"done",amount:52_000_00,
  walletId:"w-main",date:nov,createdAt:nov};
const tx:Transaction = {id:"t",kind:"income",amount:70_000_00,planId:plan.id,walletId:plan.walletId,
  tags:[],date:nov+"T23:59",createdAt:nov};
const summary = (plans:Plan[],transactions:Transaction[],period=nov,today=nov,settings=data.settings) =>
  monthIncomes(plans,transactions,data.wallets,settings,period,today);
const irrelevant:Transaction[] = [
  {...tx,planId:undefined}, {...tx,kind:"expense"}, {...tx,kind:"transfer"},
  {...tx,date:"2026-11-18T00:00"}, {...tx,date:"2026-02-31"}, {...tx,amount:0}
];
assert.deepEqual(postedPlanIncomes([...irrelevant,tx],nov),[tx]);
assert.deepEqual(metrics(summary([plan],[...irrelevant,{...tx,planId:"unknown"}])),[52_000_00,0,0,0,0]);
const under = summary([plan],[{...tx,amount:25_000_00}]);
assert.deepEqual(metrics(under),[52_000_00,25_000_00,25_000_00,0,0]);
assert.equal(under.next,undefined);
assert.deepEqual(metrics(summary([{...plan,status:"planned"}],[{...tx,date:dec}])),[52_000_00,0,0,0,52_000_00]);
const settledLate = summary([plan],[{...tx,date:dec}],nov,dec);
assert.deepEqual(metrics(settledLate),[52_000_00,0,52_000_00,0,0]);
assert.equal(settledLate.late,52_000_00);
const unplanned = summary([plan],[{...tx,date:dec}],dec,dec);
assert.deepEqual(metrics(unplanned),[0,70_000_00,0,18_000_00,0]);
assert.equal(unplanned.towardsPast,52_000_00);
assert.equal(unplanned.rows[0].receipts[0].id,tx.id);
assert.deepEqual(metrics(summary([{...plan,status:"skipped"}],[tx])),[0,0,0,0,0]);

const across:Plan = {...plan,parts:[{date:dec,id:"b",amount:32_000_00},{date:nov,id:"a",amount:20_000_00}]};
const multi:Transaction[] = [
  {...tx,id:"b",amount:38_000_00,planPartId:"b",walletId:"w-cash"},
  {...tx,id:"a",amount:32_000_00,planPartId:"a"}
];
const untouched=JSON.stringify([across,multi]);
const november = summary([across],multi,nov,dec);
const december = summary([across],multi,dec,dec);
assert.deepEqual(metrics(november),[20_000_00,70_000_00,20_000_00,18_000_00,0]);
assert.deepEqual(metrics(december),[32_000_00,0,32_000_00,0,0]);
assert.equal(november.received+december.received,70_000_00);
assert.equal(december.carry,false);
assert.equal(JSON.stringify([across,multi]),untouched);
const pending = summary([{...across,status:"planned"}],[{...tx,amount:18_000_00,planPartId:"b"}],dec,dec);
assert.deepEqual(metrics(pending),[32_000_00,0,18_000_00,0,14_000_00]);
assert.equal(pending.advance,18_000_00);
assert.equal(pending.carry,true);
assert.equal(pending.next?.slot.id,"a");
assert.equal(pending.next?.slot.left,20_000_00);

const usd = {...plan,walletId:"w-usd"};
const usdTx = {...tx,walletId:"w-usd"};
const settings = {...data.settings,rates:{USD:92.456}};
const dollars = summary([usd],[usdTx],nov,nov,settings);
assert.equal(dollars.received,toBase(tx.amount,"USD",settings));
assert.equal(dollars.expected,toBase(plan.amount,"USD",settings));
assert.equal(dollars.surplus,dollars.received-dollars.covered);
const absent = summary([usd],[usdTx],nov,nov,{...settings,rates:{}});
assert.deepEqual(absent.missing,["USD"]);
assert.deepEqual(metrics(absent),[0,0,0,0,0]);
const huge = Number.MAX_SAFE_INTEGER;
const excessive = [
  summary([plan],[{...tx,amount:huge},{...tx,id:"other",amount:1}]),
  summary([usd],[{...usdTx,amount:huge}],nov,nov,settings),
  summary([plan,{...plan,id:"p2"}],[{...tx,amount:huge},{...tx,id:"t2",planId:"p2",amount:1}])
];
for (const m of excessive) {
  assert.equal(m.overflow,true);
  assert.ok(metrics(m).every(Number.isSafeInteger));
}
console.log("Salary 70,000/52,000; surplus 18,000; partial closures, future rows, rollover, rates and overflow passed");

// Regression: a 44k + 8k salary with a 70k December payment used to
// report 26k in January (8k slot + 18k surplus) on a 108k combined plan.
const endYear = "2026-12-31", jan = "2027-01-01";
const salary:Plan = {...plan, date:endYear, parts:[
  {date:endYear,id:"current",amount:44_000_00},{date:jan,id:"advance",amount:8_000_00}
]};
const januaryPlan:Plan = {...plan,id:"new",status:"planned",date:jan,amount:100_000_00};
const decemberPost = {...tx,date:endYear+"T23:59"};
const endOfYear = summary([salary,januaryPlan],[decemberPost],endYear,endYear);
const future = summary([salary,januaryPlan],[decemberPost],jan,endYear);
assert.deepEqual(metrics(endOfYear),[44_000_00,70_000_00,44_000_00,18_000_00,0]);
assert.equal(endOfYear.towardsFuture,8_000_00);
assert.deepEqual(metrics(future),[108_000_00,0,8_000_00,0,100_000_00]);
assert.equal(future.advance,8_000_00);
assert.equal(future.next?.plan.id,januaryPlan.id);
assert.deepEqual(future.rows.map(r => [r.expected,r.received,r.advance]),[[100_000_00,0,0],[8_000_00,0,8_000_00]]);
assert.deepEqual(metrics(summary([januaryPlan],[decemberPost],jan,endYear)),[100_000_00,0,0,0,100_000_00]);
const janReceipt = {...tx,id:"j",planId:"new",amount:26_000_00,date:jan+"T00:00"};
assert.deepEqual(metrics(summary([salary,januaryPlan],[decemberPost,janReceipt],jan,endYear)),metrics(future));
assert.deepEqual(metrics(summary([salary,januaryPlan],[decemberPost,janReceipt],jan,jan)),[108_000_00,26_000_00,34_000_00,0,74_000_00]);
assert.deepEqual(metrics(summary([salary,januaryPlan],[janReceipt,decemberPost],endYear,jan)),metrics(endOfYear));

// Explicit instalment assignment takes priority when the actual dates differ.
const split = {...salary,status:"planned" as const};
const early = {...decemberPost,amount:10_000_00};
const specific = {...janReceipt,planId:salary.id,planPartId:"current",amount:44_000_00};
const reassigned = summary([split],[specific,early],jan,jan);
assert.equal(reassigned.advance,8_000_00);
assert.equal(reassigned.received,44_000_00);
assert.equal(reassigned.surplus,2_000_00);
assert.equal(reassigned.left,0);
assert.equal(reassigned.towardsPast,42_000_00);
assert.equal(reassigned.towardsPast + reassigned.surplus,reassigned.received);
console.log("Calendar year boundary, future payments, prepayment, settlement and excess passed");
