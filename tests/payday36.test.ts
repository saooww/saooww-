import "./setup";
import assert from "node:assert/strict";
import { createDemoData } from "../src/store/seed";
import { buildLedger, computeBalances } from "../src/lib/finance";
import { addDays } from "../src/lib/dates";
import { nearestPayday, paydayChoices, paydayProjection } from "../src/lib/payday36";
import type { AppData, Plan, Transaction } from "../src/store/types";

const today = "2028-02-27";
const at = (n: number) => addDays(today,n);
const demo = createDemoData(today);
const wallet = {...demo.wallets.find(w=>w.id==="w-main")!, openingBalance:10_000};
const pay: Plan = {id:"salary",kind:"income",title:"Зарплата",categoryId:"i-salary",date:at(5),amount:100_000,
  status:"planned",walletId:wallet.id,createdAt:today};
const bill: Plan = {...pay, id:"bill",kind:"expense",amount:2_000,title:"Связь"};
const tx: Transaction = {id:"tx", amount:1_200,walletId:wallet.id,date:today+"T10:00",kind:"expense",tags:[],createdAt:today};
const base: AppData = {...demo, wallets:[wallet],transactions:[],plans:[pay,bill],recurring:[],debts:[],budgets:[]};
function calculate(data:AppData, delay=0, parts=true, date=today) {
  const choices = paydayChoices(data);
  const target = choices[choices.length-1];
  return paydayProjection(data, computeBalances(data.wallets,data.transactions),buildLedger(data).entries,date,target,choices,delay,parts);
}
function ready(data:AppData, delay=0, parts=true, date=today) {
  const r = calculate(data,delay,parts,date);
  assert.equal(r.status, "ready");
  if (r.status !== "ready") throw new Error(r.status);
  return r;
}
const baseline = ready(base);
const future: Transaction = {...tx, kind:"income", amount:700_00, date:at(1)};
assert.equal(ready({...base,transactions:[future]}).opening,baseline.opening);
assert.equal(ready({...base,transactions:[future,{...tx,date:at(2)}]}).opening,baseline.opening-tx.amount);
const second = {...wallet,id:"second",openingBalance:0};
const transfer: Transaction = {...future, kind:"transfer", toWalletId:second.id, amount:1000};
assert.equal(ready({...base,wallets:[wallet,second],transactions:[transfer]}).opening, baseline.opening);
assert.equal(baseline.rows.length,6);
assert.equal(baseline.rows[0].limit,1_600);
assert.equal(baseline.rows[5].balance,0);
assert.equal(baseline.rows[2].date,"2028-02-29");
assert.equal(ready(base,3).rows[0].limit,1_000);
assert.equal(ready(base,0,true,at(1)).rows[0].limit,2_000);
assert.equal(ready({...base,transactions:[tx]}).rows[0].limit,400);
const spent = ready({...base,transactions:[{...tx,amount:6_000}]});
assert.equal(spent.rows[0].limit,0);
assert.equal(spent.rows[1].limit,500);
assert.equal(spent.minimum.balance,0);
assert.equal(ready({...base,plans:[pay,{...bill,date:at(-1)}]}).rows[0].payments.length,1);
const paid = ready({...base,transactions:[{...tx,planId:bill.id,amount:2_000}]});
assert.equal(paid.spent,0);
assert.equal(paid.reserved,0);
assert.equal(paid.rows[0].limit,1_600);
const split = {...pay,date:at(2),parts:[
  {id:"advance",date:at(2),amount:8_000}, {id:"second",date:at(5),amount:92_000}
]};
const data = {...base,plans:[split,{...bill,amount:11_000}]};
const snapshot = JSON.stringify(data);
const advance = ready(data);
assert.deepEqual(advance.periods.map(p=>p.days),[2,3]);
assert.equal(advance.rows[0].limit,3_500);
assert.equal(advance.rows[2].beforeIncome,3_000);
assert.equal(advance.rows[2].income,8_000);
assert.equal(advance.minimum.balance,0);
assert.equal(ready(data,0,false).shortfall,at(5));
assert.equal(ready({...data,plans:[split,{...bill,date:at(2),amount:11_000}]}).shortfall,at(2));
assert.equal(ready({...data,plans:[{...split,estimate:true},bill]}).periods.length,1);
const partial = {...data, transactions:[{...tx,kind:"income" as const,planId:split.id,planPartId:"advance",amount:3_000}]};
assert.equal(paydayChoices(partial)[0].left,5_000);
assert.equal(ready(partial).rows[2].income,5_000);
assert.equal(ready(partial).opening,13_000);
assert.equal(JSON.stringify(data),snapshot);
assert.equal(calculate({...base,plans:[{...pay,date:at(-1)}]}).status,"overdue");
assert.equal(calculate({...base,plans:[{...pay,date:at(366)}]}).status,"distant");
assert.equal(ready({...base,plans:[{...pay,date:today}]}).rows[0].limit,10_000);
assert.equal(calculate({...base, wallets:[{...wallet,currency:"ZZZ"}]}).status,"rates");
assert.equal(paydayChoices({...base, wallets:[{...wallet,kind:"savings"}]}).length,0);
assert.equal(paydayChoices({...base,plans:[{...pay,status:"done"}]}).length,0);
assert.equal(nearestPayday(paydayChoices(demo), today)?.source, "recurring");
assert.equal(nearestPayday([],today),undefined);
const reserve = {...wallet,id:"safe",kind:"savings" as const};
const recurring = {...demo.recurring[0],kind:"transfer" as const,walletId:wallet.id,toWalletId:reserve.id,
  amount:1_000,nextDate:today,freq:"month" as const,active:true};
const transferData = {...base,wallets:[wallet,reserve],recurring:[recurring]};
assert.equal(ready(transferData).reserved,3_000);
assert.equal(ready(transferData).opening,10_000);
for (let delay = 0; delay < 15; delay++) {
  for (const amount of [0,1,1_999,2_001,5_000,9_999,10_001,22_000]) {
    const scenario = ready({...data,transactions:[{...tx,amount}]},delay);
    for (const day of scenario.rows) {
      assert.ok(Number.isSafeInteger(day.limit) && day.limit>=0);
      if (amount<=7_000) assert.ok(day.balance >= 0);
    }
  }
}
const loan = {id:"loan",direction:"i_owe" as const,counterparty:"Банк",amount:3_000,currency:"RUB",date:at(-10),dueDate:at(2),createdAt:today};
const beforeLoan = ready({...base,debts:[loan]});
const postLoan = ready({...base,debts:[loan],transactions:[{...tx,kind:"debt",debtId:loan.id,debtRole:"payment",flow:"out"}]});
assert.equal(beforeLoan.reserved,5_000);
assert.equal(postLoan.reserved,3_800);
assert.equal(beforeLoan.rows[0].limit,postLoan.rows[0].limit);
assert.equal(calculate({...base,debts:[{...loan,currency:"ZZZ"}]}).status,"rates");
const capped = ready({...base,budgets:[{id:"all",categoryId:null,limit:900,createdAt:today}]});
assert.equal(capped.budgetBinds,true);
assert.equal(capped.rows[0].limit,300);
assert.equal(capped.rows[3].limit,1_600);
console.log("Payday 3.6: split pay, carry, delays, reservations, minimum, FX, loan, budget and rollover passed");
