import "./setup";
import assert from "node:assert/strict";
import { createDemoData } from "../src/store/seed";
import { closestGoal, frequentExpense, readPersonal } from "../src/features/more/personalActions";
import type { Category, Goal, Wallet, Transaction } from "../src/store/types";

assert.deepEqual(readPersonal(null), ["expense","payment","goal"]);
assert.deepEqual(readPersonal(""), []);
assert.deepEqual(readPersonal("goal,other,goal"), ["goal"]);

const today = "2026-03-01";
const data = createDemoData(today);
data.settings.hideAmounts = false;
data.wallets = [{id:"a",currency:"RUB"},{id:"b",currency:"USD"},{id:"c",currency:"RUB",archived:true}] as Wallet[];
data.categories = [{id:"tea",kind:"expense",name:"Tea"},{id:"bus",kind:"expense",name:"Bus"},
  {id:"old",kind:"expense",name:"Old",archived:true}] as Category[];
const expense = (categoryId:string, day:string, extra:Partial<Transaction>={}) => ({
  kind:"expense",categoryId,walletId:"a",amount:1100,note:"Never copy the note",date:day+"T08:03",...extra
} as Transaction);
data.transactions = [
  expense("tea","2026-01-30"), expense("tea","2026-02-20"),expense("tea","2026-02-20"),
  expense("tea","2026-03-02"),expense("tea","2026-02-25",{splitId:"s"}),
  expense("tea","2026-02-25",{recurringId:"r"}),expense("tea","2026-02-26",{planId:"p"}),
  expense("tea","2026-02-25",{walletId:"b"}),expense("tea","2026-02-25",{amount:0}),
  expense("old","2026-02-27"),expense("old","2026-02-28"),
  expense("tea","2026-02-25",{walletId:"c"}),expense("tea","2026-02-26",{walletId:"c"})
];
assert.equal(frequentExpense(data,today),undefined);
data.transactions.push(expense("bus","2026-01-31"),expense("bus","2026-02-05"));
assert.deepEqual(frequentExpense(data,today),{name:"Bus",walletId:"a",categoryId:"bus"});
data.transactions.push(expense("tea",today));
assert.deepEqual(frequentExpense(data,today),{name:"Tea",walletId:"a",categoryId:"tea"});
data.goals = [
  {id:"done",currency:"RUB",target:15},{id:"old",currency:"RUB",target:300,archived:true},
  {id:"blocked",currency:"RUB",target:200,walletId:"c"}, {id:"self",currency:"USD",target:300,walletId:"b"},
  {id:"first",currency:"RUB",target:100,name:"First"},{id:"second",currency:"USD",target:8000,name:"Second"}
] as Goal[];
const env={done:15,old:299,first:85,second:5800};
const balances={a:299,b:295,c:197};
const snapshot=JSON.stringify(data);
assert.equal(closestGoal(data,balances,env)?.id,"first");
assert.equal(closestGoal(data,{...balances,a:0},env)?.id,"second");
assert.equal(closestGoal(data,{...balances,a:0,b:0},env),undefined);
assert.equal(JSON.stringify(data),snapshot);
data.settings.hideAmounts=true;
assert.equal(frequentExpense(data,today),undefined);
assert.equal(closestGoal(data,balances,env),undefined);
console.log("Personal suggestions · privacy, time windows, eligible accounts, no side effects passed");
