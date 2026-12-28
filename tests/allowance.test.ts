import "./setup";
import assert from "node:assert/strict";
import { createEmptyData } from "../src/store/seed";
import { computeBalances, buildLedger } from "../src/lib/finance";
import { missingDailyRates, safeToSpend } from "../src/lib/safeToSpend";

const today = "2027-01-22";
const data = createEmptyData();
data.wallets[0].openingBalance = 300_00;
data.plans.push({
  id:"pay", kind:"income", amount:4_000_00, status:"planned", title:"Зарплата",
  walletId:"w-main", date:"2027-01-20", createdAt:today,
  parts:[{id:"old",date:"2027-01-20",amount:1_000_00},{id:"new",date:"2027-01-25",amount:3_000_00}]
});
const limit = (scenario: "planned" | "no-receipts" = "planned") =>
  safeToSpend(data,computeBalances(data.wallets,data.transactions),buildLedger(data).entries,today,scenario);
assert.equal(limit()!.overdueIncome,1_000_00);
assert.equal(limit()!.expected,3_000_00);
assert.equal(limit()!.today,100_00);
assert.equal(limit("no-receipts")!.today,30_00);
data.transactions.push({id:"tx",kind:"income",walletId:"w-main",planId:"pay",amount:300_00,tags:[],date:today,createdAt:today});
assert.equal(limit()!.overdueIncome,700_00);
assert.equal(limit()!.today,200_00);
assert.equal(limit("no-receipts")!.today,60_00);
data.plans.push({id:"bill",kind:"expense",amount:900_00,title:"Аренда",date:"2027-01-27",status:"planned",createdAt:today});
assert.equal(limit()!.shortfall,undefined);
assert.deepEqual(limit("no-receipts")!.shortfall,{day:"2027-01-27",amount:300_00});
data.wallets.push({...data.wallets[0],id:"fx",currency:"AUD",openingBalance:-50_00});
assert.equal(limit(),null);
assert.deepEqual(missingDailyRates(data,today),["AUD"]);
data.wallets[1].kind="savings";
assert.ok(limit());
data.budgets.push({id:"all",categoryId:null,limit:10_000_00});
data.transactions.push({id:"fx-bill",kind:"expense",walletId:"fx",amount:200_00,tags:[],date:today,createdAt:today});
assert.equal(limit(),null);
data.settings.rates.AUD=2;
assert.equal(limit()!.budgetLimit!.spentToday,400_00);
data.debts.push({id:"debt",currency:"CAD",amount:300_00,date:today,direction:"i_owe",counterparty:"Банк",dueDate:"2027-01-29",createdAt:today});
assert.deepEqual(missingDailyRates(data,today),["CAD"]);
console.log("Daily allowance · overdue instalments, delay, partial receipt, shortfall and missing rates OK");
