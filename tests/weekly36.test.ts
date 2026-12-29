import "./setup";
import assert from "node:assert/strict";
import { createDemoData, createEmptyData } from "../src/store/seed";
import { addDays } from "../src/lib/dates";
import { buildLedger } from "../src/lib/finance";
import { nextWeeklyPayment, weeklyReview, weekWindow } from "../src/lib/weekly36";
import type { AppData, Transaction, Plan, Recurring, Debt } from "../src/store/types";

const today = "2025-01-01"; // Wednesday, first two days are in December
const at = (day:number) => addDays(today, day);
const empty = createEmptyData();
const wallet = empty.wallets[0];
const usd = {...wallet,id:"usd",currency:"USD"};
const archived = {...wallet,id:"archive",archived:true};
const category = empty.categories.find(c => c.kind === "expense")!;
const tx = (day:number, amount:number, extra:Partial<Transaction>={}):Transaction => ({
  id:day+"-"+amount, kind:"expense", amount, walletId:wallet.id, categoryId:category.id,
  tags:[], date:at(day)+"T23:59", createdAt:today, ...extra
});
const review = (data:AppData, offset=0) => weeklyReview(data,buildLedger(data).entries,today,offset)!;
assert.equal(review(empty).current.totals?.count,0);
assert.equal(review(empty).category,undefined);
assert.deepEqual(weekWindow(today,1),{from:"2024-12-30",to:"2025-01-01",end:"2025-01-05"});
for(let n=0;n<7;n++) {
  const d=at(n-2);
  const r=weeklyReview(empty,[],d)!;
  assert.equal(r.current.totals?.days.length,n+1);
  assert.equal(r.previous.totals?.days.length,n+1);
  assert.equal(r.previous.end,addDays(d,-7));
}
const data:AppData = {...empty, wallets:[wallet,usd,archived], settings:{...empty.settings,rates:{USD:95.25}}, transactions:[
  tx(-10,9000), tx(-9,100), tx(-7,50), tx(-6,4000), tx(-2,200), tx(-1,5,{walletId:usd.id}),
  tx(0,1700,{kind:"income"}), tx(1,9300), tx(0,700,{kind:"goal"}), tx(0,800,{kind:"adjustment"}),
  tx(0,900,{kind:"debt"}), tx(0,1300,{kind:"transfer",toWalletId:usd.id})
]};
const before = JSON.stringify(data);
const r = review(data);
assert.equal(r.current.totals?.income,1700);
assert.equal(r.current.totals?.expense,676);
assert.equal(r.current.totals?.net,1024);
assert.deepEqual(r.current.totals?.days.map(d=>d.expense),[200,476,0]);
assert.equal(r.previous.totals?.expense,150);
assert.equal(r.category?.previous,150);
assert.equal(r.category?.amount,676);
assert.equal(review(data,-1).current.totals?.expense,4150);
assert.equal(review(data,-1).previous.totals?.days.length,7);
assert.equal(JSON.stringify(data),before);

const missing = {...data,settings:{...data.settings,rates:{}}};
assert.deepEqual(review(missing).current.missing,["USD"]);
assert.equal(review(missing).current.totals,undefined);
assert.equal(review(missing).category,undefined);
const fx = (d:number)=>review({...missing,transactions:[tx(0,100),tx(d,1,{walletId:usd.id})]});
assert.equal(fx(-9).previous.totals,undefined);
assert.equal(fx(-9).category?.previous,null);
assert.deepEqual(fx(-6).previous.missing,[]);
assert.deepEqual(fx(1).current.missing,[]);
const history = review({...data,transactions:[tx(0,500,{walletId:archived.id})]});
assert.equal(history.current.totals?.expense,500);
assert.equal(history.category,undefined);
assert.equal(review({...data,categories:[{...category,archived:true}]}).category,undefined);
assert.equal(review({...data,settings:{...data.settings,hideAmounts:true}}),undefined);

const bill:Plan = {id:"bill",kind:"expense",amount:800,walletId:usd.id,date:today,
  status:"planned",createdAt:today,title:"Телефон"};
const subscription:Recurring = {id:"music",kind:"expense",title:"Музыка",amount:50,walletId:wallet.id,
  active:true,autoPost:false,isSubscription:true,nextDate:at(1),freq:"month",interval:1,anchorDay:2,createdAt:today};
const debt:Debt = {id:"bank",direction:"i_owe",counterparty:"Банк",currency:"RUB",
  amount:1800,date:at(-4),dueDate:at(6),createdAt:today};
const planned:AppData = {...missing,plans:[bill],recurring:[subscription],debts:[debt],transactions:[tx(0,700,{planId:bill.id,walletId:usd.id})]};
const pending=(d:AppData)=>nextWeeklyPayment(d,today);
assert.equal(pending(empty),undefined);
assert.equal(pending(planned)?.currency,"USD");
assert.equal(pending(planned)?.amount,100);
assert.equal(pending({...planned,plans:[{...bill,status:"done"}]})?.id,subscription.id);
assert.equal(pending({...planned,plans:[{...bill,walletId:archived.id}]})?.id,subscription.id);
assert.equal(pending({...planned,plans:[{...bill,walletId:undefined}]})?.id,subscription.id);
assert.equal(pending({...planned,settings:{...planned.settings,hideAmounts:true}}),undefined);
const paid = {...planned,transactions:[...planned.transactions,tx(0,100,{planId:bill.id,walletId:usd.id})]};
assert.equal(pending(paid)?.id,subscription.id);
paid.transactions.push(tx(1,50,{recurringId:subscription.id}),tx(0,1200,{kind:"debt",debtId:debt.id,debtRole:"payment"}));
assert.equal(pending(paid)?.amount,600);
assert.equal(pending({...paid,debts:[{...debt,dueDate:at(7)}]}),undefined);
paid.transactions.push(tx(0,600,{kind:"debt",debtId:debt.id,debtRole:"payment"}));
assert.equal(pending(paid),undefined);
assert.ok(review(createDemoData(today)).current.totals!.count>0);
assert.equal(review(empty).current.totals?.count,0);
console.log("Weekly review · matching weekdays, FX, archive, payments, privacy and local snapshots passed");
