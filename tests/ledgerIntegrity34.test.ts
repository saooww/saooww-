import "./setup";
import assert from "node:assert/strict";
import { createEmptyData } from "../src/store/seed";
import { exportJSON, parseImport, useData } from "../src/store/store";
import { monthlySource, monthOnlyTemplate } from "../src/lib/plans";
import type { Plan } from "../src/store/types";
import { useUI } from "../src/store/ui";
import { undoable } from "../src/store/undo";
import { computeBalances, goalEnvelopes, netWorth } from "../src/lib/finance";

const state = useData.getState;
const data = createEmptyData();
const walletId = data.wallets[0].id;
const balance = () => computeBalances(state().wallets, state().transactions);
const worth = () => netWorth(state(), balance(), "2026-12-27").total;
data.wallets[0].openingBalance = 1000_00;
state().replaceAll(data);

// A withdrawn amount cannot be credited again by removing its original deposit.
const goalId = state().addGoal({name:"One", target:2000_00, currency:"RUB", icon:"Star"});
state().moveGoalMoney(goalId, walletId, 1000_00, "deposit");
const first = state().transactions[0];
state().moveGoalMoney(goalId, walletId, 600_00, "withdraw");
const withdrawal = state().transactions[0];
assert.equal(worth(),1000_00);
state().deleteTransaction(first.id);
assert.equal(balance()[walletId],600_00);
assert.equal(worth(),1000_00);
assert.equal(goalEnvelopes(state().transactions)[goalId],400_00);
state().moveGoalMoney(goalId, walletId, 100_00, "deposit");
state().deleteTransaction(state().transactions[0].id);
assert.equal(balance()[walletId],600_00);
state().deleteTransaction(withdrawal.id);
state().deleteTransaction(first.id);
assert.equal(state().transactions.length,0);
assert.equal(balance()[walletId],1000_00);
state().moveGoalMoney(goalId, walletId, 700_00, "deposit");
state().moveGoalMoney(goalId, walletId, 400_00, "withdraw");
state().deleteGoal(goalId);
assert.equal(state().transactions.length,0);
assert.equal(balance()[walletId],1000_00);

// Removing this and future plans must also remove pre-generated future dates,
// keeping the posted parts as unlinked income and leaving earlier months intact.
const december = state().addPlan({title:"Salary", kind:"income", amount:700_00, date:"2026-12-21",
  walletId, repeat:"month",parts:[{id:"A",date:"2026-12-21",amount:300_00},{id:"B",date:"2026-12-22",amount:400_00}]});
const [january,february] = state().rollPlans("2027-01-15");
const other = state().addPlan({title:"Bonus", kind:"income", amount:100_00, date:"2027-02-02", walletId});
const plan = (id:string) => state().plans.find(x=>x.id===id)!;
state().receivePlan(december,300_00,{walletId,partId:"A"});
state().receivePlan(january,250_00,{walletId,partId:plan(january).parts![0].id});
state().receivePlan(february,50_00,{walletId,partId:plan(february).parts![0].id});
state().addNote({title:"Pending",body:"",pinned:false,tags:[], links:[december,january,february,other].map(id=>({type:"plan",id}))});
const before = balance()[walletId];
state().removePlan(january,true);
assert.deepEqual(state().plans.map(p=>p.id),[december,other]);
assert.equal(plan(december).repeat,undefined);
assert.deepEqual(state().rollPlans("2027-02-15"),[]);
assert.equal(balance()[walletId],before);
assert.equal(state().transactions.length,3);
assert.equal(state().transactions.filter(tx=>tx.planId || tx.planPartId).length,1);
assert.deepEqual(state().notes[0].links.map(x=>x.id),[december,other]);

// Posting a rejected expense must not announce success or offer stale undo.
const expense = state().addPlan({title:"Electricity",kind:"expense",amount:200_00,date:"2026-12-21",walletId});
state().updateWallet(walletId,{archived:true});
assert.equal(undoable("Posted",()=>state().completePlan(expense)),false);
assert.equal(useUI.getState().toasts.length,0);
assert.equal(plan(expense).status,"planned");
assert.equal(balance()[walletId],before);
state().updateWallet(walletId,{archived:false});
assert.ok(state().completePlan(expense));
assert.equal(plan(expense).status,"done");
assert.equal(balance()[walletId],before-200_00);
console.log("Envelope deletion, monthly removal, preserved receipts and rejected plan completion passed");

// Editing the newest estimate must not silently change the following salary.
state().replaceAll(createEmptyData());
const single = state().addPlan({title:"Salary",kind:"income",amount:70_000_00,date:"2028-01-31",walletId,repeat:"month"});
const [leap] = state().rollPlans("2028-01-10");
const editMonth = (id:string, patch:Partial<Plan>, only=true) => {
  const old = plan(id);
  const seriesTemplate = only ? monthOnlyTemplate(old,{...old,...patch}) : undefined;
  state().updatePlan(id,{...patch,seriesTemplate});
  state().syncPlan(id);
};
assert.equal(plan(leap).date,"2028-02-29");
editMonth(leap,{amount:90_000_00});
assert.deepEqual(plan(leap).seriesTemplate,{amount:70_000_00});
editMonth(leap,{amount:95_000_00,date:"2028-03-01",note:"One occurrence"});
assert.equal(plan(single).amount,70_000_00);
assert.deepEqual(state().rollPlans("2028-01-20"),[]);
state().replaceAll(parseImport(exportJSON()));
const [march] = state().rollPlans("2028-02-01");
assert.equal(plan(leap).amount,95_000_00);
assert.equal(plan(march).date,"2028-03-31");
assert.equal(plan(march).amount,70_000_00);
assert.equal(plan(march).note,undefined);
assert.equal(plan(march).seriesTemplate,undefined);
assert.deepEqual(state().rollPlans("2028-02-10"),[]);
assert.equal(state().transactions.length,0);
editMonth(march,{amount:80_000_00});
editMonth(march,{amount:82_000_00},false);
const [april] = state().rollPlans("2028-03-01");
assert.equal(plan(april).amount,82_000_00);
assert.equal(plan(april).date,"2028-04-30");
editMonth(april,{parts:[{id:"x",date:"2028-04-30",amount:40_000_00},{id:"y",date:"2028-05-01",amount:42_000_00}]});
assert.equal(plan(april).seriesTemplate?.parts,null);
state().removePlan(april,false);
const [may] = state().rollPlans("2028-04-10");
assert.equal(plan(may).parts,undefined);
assert.equal(plan(may).date,"2028-05-31");
assert.equal(plan(april).status,"skipped");
assert.deepEqual(state().rollPlans("2028-04-11"),[]);

// February was deferred to March's payday. May was brought forward to
// February. Truncating at March must preserve February's linked receipt
// and remove May, irrespective of how those two one-off dates now sort.
editMonth(leap,{date:"2028-03-31"});
editMonth(may,{date:"2028-02-25"});
assert.ok(state().receivePlan(leap,20_000_00,{walletId,date:"2028-03-31T12:00"}));
const posted = JSON.stringify(state().transactions);
state().removePlan(march,true);
assert.deepEqual(state().plans.map(p=>p.id).sort(),[single,leap].sort());
assert.equal(plan(leap).repeat,undefined);
assert.equal(plan(leap).date,"2028-03-31");
assert.equal(state().transactions[0].planId,leap);
assert.equal(JSON.stringify(state().transactions),posted);
assert.deepEqual(state().rollPlans("2028-06-01"),[]);

// The first month anchors the dates, even if its own one-off edit moved
// a part. Repeated changes to the latest copy preserve posted instalments.
state().replaceAll(createEmptyData());
const root = state().addPlan({title:"Salary",kind:"income",walletId,repeat:"month",amount:700_00,date:"2027-01-08",parts:[
  {id:"a",date:"2027-01-08",amount:200_00,label:"Advance"},{id:"b",date:"2027-01-31",amount:500_00}
]});
const [copy] = state().rollPlans("2027-01-01");
editMonth(root,{parts:[plan(root).parts![0],{...plan(root).parts![1],date:"2027-01-27"}]});
const original = plan(copy);
const advance = original.parts![0];
state().receivePlan(copy,100_00,{walletId,partId:advance.id,date:"2027-02-08T10:00"});
const receipt = JSON.stringify(state().transactions);
editMonth(copy,{amount:900_00,parts:[advance,{...original.parts![1],amount:700_00}]});
editMonth(copy,{amount:920_00,parts:undefined,title:"February only"});
assert.equal(monthOnlyTemplate(plan(copy),original),undefined);
state().replaceAll(parseImport(exportJSON()));
const [next] = state().rollPlans("2027-02-09");
assert.deepEqual(plan(next).parts?.map(p=>[p.date,p.amount,p.label]),[
  ["2027-03-08",200_00,"Advance"],["2027-03-31",500_00,undefined]
]);
assert.notEqual(plan(next).parts![0].id,advance.id);
assert.equal(plan(next).amount,700_00);
assert.equal(plan(next).title,"Salary");
assert.equal(plan(copy).amount,920_00);
assert.equal(JSON.stringify(state().transactions),receipt);
assert.equal(monthlySource({...plan(copy),seriesTemplate:{amount:-1}}).amount,920_00);
console.log("Monthly exceptions, edited templates, skipped copies, leap dates and backup round-trip passed");
