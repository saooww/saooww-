import "./setup";
import assert from "node:assert/strict";
import { createDemoData, createEmptyData } from "../src/store/seed";
import type { AppData } from "../src/store/types";
import { dayOf, diffDays } from "../src/lib/dates";
import { buildLedger, computeBalances } from "../src/lib/finance";
import { capitalForecast } from "../src/lib/analytics";
import { outlook, type Horizon, type Scenario } from "../src/lib/outlook35";

const today = "2028-01-31";
const at = today+"T07:30";
const run = (d:AppData, mode:Scenario="usual", day=today, months:Horizon=3) =>
  outlook(d,computeBalances(d.wallets,d.transactions),buildLedger(d).entries,day,months,mode);
const d = createEmptyData();
const card = d.wallets[0];
card.openingBalance = 2_000_00;
const walletId=card.id;
d.wallets.push({...card,id:"reserve",kind:"savings",openingBalance:10_000_00},
  {...card,id:"outside",includeInTotal:false,openingBalance:90_000_00});
const loan = {id:"loan",currency:"RUB",amount:5_000_00,date:"2028-01-02",counterparty:"P",
  direction:"i_owe",dueDate:today,createdAt:at} as const;
d.debts.push(loan,{...loan,id:"friend",amount:2_000_00,dueDate:"2028-02-29",direction:"owed_to_me"});
d.transactions.push(
  {id:"tx1",walletId,date:at,amount:1_000_00,kind:"debt",flow:"out",debtId:loan.id,debtRole:"payment",createdAt:at,tags:[]},
  {id:"tx2",walletId,date:at,amount:4_000_00,kind:"income",planId:"pay",planPartId:"A",createdAt:at,tags:[]}
);
const plan = {id:"pay",walletId,date:today,kind:"income",amount:12_000_00,title:"Pay",createdAt:at,status:"planned"} as const;
d.plans.push(
  {...plan,parts:[{id:"A",amount:6_000_00,date:today},{id:"B",amount:6_000_00,date:"2028-02-29"}]},
  {...plan,id:"rent",amount:2_000_00,kind:"expense"},
  {...plan,id:"old",date:"2028-01-29",amount:7_000_00},
  {...plan,id:"horizon",amount:800_00,date:"2028-04-30"}
);
const internal = {id:"save",walletId,kind:"transfer",toWalletId:"reserve",amount:500_00,title:"To savings",
  freq:"year",interval:1,anchorDay:2,nextDate:"2028-02-02",autoPost:false,isSubscription:false,active:true,createdAt:at} as const;
d.recurring.push(internal,{...internal,id:"external",toWalletId:"outside",amount:100_00});
const before=JSON.stringify(d);
const normal=run(d).result!;
assert.equal(normal.until,"2028-04-30");
assert.equal(normal.reserveMonths,null);
assert.equal(normal.reserve,10_000_00);
assert.equal(normal.overdueIncome,7_000_00);
assert.equal(normal.debtDue,4_000_00);
assert.equal(normal.worth.total,13_000_00);
assert.deepEqual(normal.days.filter(v=>v.day===today).map(v=>[v.cash,v.accounts,v.value]),[[1_000_00,11_000_00,13_000_00]]);
assert.equal(normal.days.find(v=>v.day==="2028-02-02")!.cash,400_00);
assert.equal(normal.transferNet,-100_00);
assert.equal(normal.gap,undefined);
assert.equal(normal.end.value,19_700_00);
assert.equal(normal.end.accounts,19_700_00);
assert.equal(normal.end.cash,9_200_00);
const delayed=run(d,"late").result!;
assert.deepEqual(delayed.gap,{day:today,amount:1_000_00});
assert.equal(delayed.days.find(v=>v.day==="2028-02-14")!.cash,400_00);
assert.equal(delayed.days.find(v=>v.day==="2028-02-29")!.incoming,0);
assert.equal(delayed.days.find(v=>v.day==="2028-03-14")!.incoming,8_000_00);
assert.equal(delayed.end.value,18_900_00);
assert.equal(delayed.income,10_000_00);
assert.equal(JSON.stringify(d),before);

const reserve=createEmptyData();
reserve.wallets.push({...card,id:"safe",openingBalance:30_000_00,kind:"savings"});
reserve.transactions.push({id:"old",amount:10_000_00,date:"2027-10-01",createdAt:at,tags:[],kind:"expense",walletId});
assert.equal(run(reserve).result!.reserveMonths,3);
reserve.wallets.push({...card,id:"unused",archived:true,currency:"CAD"});
reserve.transactions.push({id:"exchange",amount:2500,date:"2027-09-30",createdAt:at,tags:[],kind:"expense",walletId:"unused"});
assert.equal(run(reserve).result?.reserveMonths,3);
reserve.transactions[1].date="2027-10-01";
assert.deepEqual(run(reserve).missing,["CAD"]);
reserve.settings.rates.CAD=80;
assert.equal(run(reserve).result!.avg,12_000_00);
reserve.debts.push({...loan,currency:"JPY",dueDate:undefined});
assert.deepEqual(run(reserve).missing,["JPY"]);
reserve.debts.splice(0,1,{...loan,dueDate:"2028-02-29",amount:500_01});
assert.equal(run(reserve).result!.debtRows[0].monthly,250_01);
reserve.debts[0].dueDate="2028-02-28";
assert.equal(run(reserve).result!.debtRows[0].monthly,500_01);

for(const day of ["2026-12-31","2028-02-29"]) {
  const demo=createDemoData(day);
  for(const months of [3,6,12] as const) {
    for(const mode of ["usual","save","late"] as const) {
      const o=run(demo,mode,day,months).result!;
      const canonical=capitalForecast(demo,computeBalances(demo.wallets,demo.transactions),buildLedger(demo).entries,day,o.until);
      assert.equal(o.days.length,diffDays(o.until,day)+1);
      assert.equal(o.end.value,o.worth.total+o.income-o.everyday-o.obligations+o.transferNet+o.outstandingChange);
      assert.ok(o.days.every(p=>Number.isSafeInteger(p.value) && Number.isSafeInteger(p.cash) && p.events.every(e=>dayOf(e.date)===p.day)));
      if(mode==="usual") {
        assert.equal(o.end.accounts,canonical.end);
        assert.equal(o.end.cash,canonical.cashEnd);
      }
      if(mode==="save") assert.equal(o.end.accounts,canonical.end+canonical.everyday-o.everyday);
    }
  }
}
console.log("Outlook · partial income, debt settlement, cash gaps, transfers, FX, scenarios and leap dates passed");
