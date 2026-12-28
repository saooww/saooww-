import "./setup";
import assert from "node:assert/strict";
import { sortByAmount } from "../src/features/transactions/journal";
import type { Settings, Wallet, Transaction } from "../src/store/types";
const settings = {baseCurrency:"RUB",rates:{USD:95}} as Settings;
const wallets = [{id:"r",currency:"RUB"},{id:"u",currency:"USD"},{id:"x",currency:"EUR"}] as Wallet[];
const rows = [
  {id:"missing",kind:"income",walletId:"x",amount:23_000},
  {id:"usd",kind:"expense",walletId:"u",amount:200},
  {id:"rub",kind:"expense",walletId:"r",amount:17_000},
  {id:"transfer",kind:"transfer",walletId:"u",amount:500,toWalletId:"r",toAmount:16_000}
] as Transaction[];
const order = (direction:1|-1, wallet?:string) => sortByAmount([...rows],wallets,settings,direction,wallet).map(x=>x.id);
assert.deepEqual(order(-1),["transfer","usd","rub","missing"]);
assert.deepEqual(order(1),["rub","usd","transfer","missing"]);
assert.deepEqual(order(-1,"r"),["usd","rub","transfer","missing"]);
assert.deepEqual(order(1,"r"),["transfer","rub","usd","missing"]);
console.log("Journal · 4 currency and transfer sorting checks passed");
