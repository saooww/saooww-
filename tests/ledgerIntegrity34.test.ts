import "./setup";
import assert from "node:assert/strict";
import { createEmptyData } from "../src/store/seed";
import { useData } from "../src/store/store";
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
