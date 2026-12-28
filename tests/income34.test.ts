import "./setup";
import assert from "node:assert/strict";
import { incomeDraft, incomeExamples, isIncomeDate, receiptAmounts, shareIncome } from "../src/lib/incomeDraft";
import { monthIncomes } from "../src/lib/monthIncomes";
import { createDemoData } from "../src/store/seed";
import type { Plan } from "../src/store/types";

const {wallets, settings} = createDemoData();
const jan: Plan = {
  id:"j", kind:"income", walletId:"w-main", amount:101, date:"2028-01-31", status:"done", createdAt:"2028-01-01T12:00",
  repeat:"month", seriesId:"j", txId:"tx", title:"Зарплата", note:"Private", parts:[
    {id:"p",date:"2028-01-31",amount:51,label:"Аванс"}, {id:"r",date:"2028-02-02",amount:50}
  ]
};
const copy = incomeDraft(jan, "2028-02-14");
assert.equal(copy.date,"2028-02-29");
assert.deepEqual(copy.parts.map(p=>p.date),["2028-02-29","2028-03-02"]);
assert.equal(copy.parts[0].buf,"0,51");
assert.notEqual(copy.parts[0].id,"p");
assert.equal(jan.parts![0].id,"p");
for (const k of ["note","id","txId","status","seriesId","repeat"]) assert.ok(!(k in copy));
assert.deepEqual(incomeExamples([jan,{...jan,id:"d",title:" зарплата "},{...jan,id:"s",status:"skipped",title:"Подарок"},{...jan,id:"w",walletId:"missing"}],wallets),[jan]);
assert.deepEqual(shareIncome(501,2),[251,250]);
assert.deepEqual(shareIncome(2,3),[]);
assert.equal(isIncomeDate("2028-02-29"),true);
assert.equal(isIncomeDate("2027-02-29"),false);
const first = {walletId:"w-main",buf:"3,55"};
const next = {walletId:"w-cash",buf:"0.20"};
assert.equal(receiptAmounts([first,next],wallets,"RUB",100),375);
assert.equal(receiptAmounts([first,first],wallets,"RUB",0),null);
assert.equal(receiptAmounts([first,{...next,walletId:"w-usd"}],wallets,"RUB",0),null);
assert.equal(receiptAmounts([first,{...next,buf:"0.201"}],wallets,"RUB",0),null);
assert.equal(receiptAmounts([first,next],wallets,"RUB",Number.MAX_SAFE_INTEGER),null);
const huge = {...jan,parts:undefined,amount:Number.MAX_SAFE_INTEGER};
const model = monthIncomes([jan,huge],[],wallets,settings,jan.date,jan.date);
assert.equal(model.overflow,true);
assert.deepEqual(model.missing,[]);
console.log("Income drafts, leap years, minor units, split accounts, privacy and overflow passed");
