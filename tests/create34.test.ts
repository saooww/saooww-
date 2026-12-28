import "./setup";
import assert from "node:assert/strict";
import { recentDrafts } from "../src/features/create/recent";
import { createDemoData } from "../src/store/seed";
import type { Transaction } from "../src/store/types";

const {wallets, categories} = createDemoData();
const w = wallets[0];
const cat = categories.find(c=>c.kind==="expense" && !c.archived)!;
const tx:Transaction = {id:"1", kind:"expense", amount:5100, walletId:w.id, categoryId:cat.id, note:"Кофе", tags:["work"], photos:["secret"], date:"2026-01-05T12:00", createdAt:"2026-01-05T12:00"};
const list = [tx,{...tx,note:"кофе",amount:5555,date:"2026-01-08T12:00"}];
assert.deepEqual(recentDrafts(w,list,categories),[{kind:"expense", amount:5555, walletId:w.id, categoryId:cat.id,note:"кофе"}]);
assert.deepEqual(recentDrafts({...w,archived:true},list,categories),[]);
assert.deepEqual(recentDrafts(w,list,[{...cat,archived:true}]),[]);
for (const patch of [{splitId:"a"},{planId:"a"},{recurringId:"a"},{goalId:"a"},{debtId:"a"},{walletId:"missing"},{amount:1.5}]) {
  assert.deepEqual(recentDrafts(w,[{...tx,...patch}],categories),[]);
}
console.log("Repeat drafts isolate wallet, categories, links and attachments.");
