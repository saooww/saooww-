import "./setup";
import assert from "node:assert/strict";
import { previewSelection, stageStatement, readStatement, reconcileStatement, suggestColumns } from "../src/lib/statement";
import type { Wallet, Transaction } from "../src/store/types";

const wallet: Wallet = {
  id:"card", name:"A", currency:"RUB", openingBalance:100_000, kind:"card",
  style:"graphite", includeInTotal:true, createdAt:"2026-01-01"
};
const tx = (id: string, amount: number, patch: Partial<Transaction>): Transaction => ({
  kind:"expense", amount, walletId:wallet.id, date:"2026-11-11T12:00", createdAt:"2026-11-11", tags:[], id, ...patch
});
const ledger = [
  tx("a", 2200, {splitId:"lunch"}),
  tx("b", 1800, {splitId:"lunch"}),
  tx("c", 2_500, {walletId:"usd", toWalletId:"card", toAmount:240_001, kind:"transfer"}),
  tx("d", 50_115, {date:"2026-11-12"}),
  tx("e", 4_000, {walletId:"elsewhere"})
];
const before = JSON.stringify([wallet,ledger]);
const file = readStatement('\uFEFFДата;Описание;Сумма;Остаток;Валюта\r\n11.11.2026;"Кафе; ""Этаж""";−40;960;RUB\r\n11.11.2026;"Кафе; ""Этаж""";-40;920;RUB\r\n2026-11-11T15:00;Перевод;+2 400,01;3 320,01;RUB\r\n')!;
assert.equal(file.rows[0][1],'Кафе; "Этаж"');
const columns = suggestColumns(file.header);
const r = reconcileStatement(file, columns, wallet, ledger, false);
assert.ok(!r.error);
assert.equal(r.matched, 2);
assert.equal(r.duplicates, 1);
assert.deepEqual(r.rows.map(x => x.matched), [true,false,true]);
assert.equal(r.income, 240_001);
assert.equal(r.expense, 8_000);
assert.equal(r.statement,332_001);
assert.equal(r.actual,336_001);
assert.equal(r.difference,-4_000);
assert.equal(reconcileStatement({...file,rows:[...file.rows].reverse()}, columns, wallet, ledger, true).difference, -4_000);
assert.equal(reconcileStatement(file, {...columns, balance:-1}, wallet, ledger, false).difference, null);
assert.equal(reconcileStatement(file, {...columns, description:0}, wallet, ledger, false).error, "columns");
assert.equal(reconcileStatement(file, columns, {...wallet,currency:"USD"}, ledger, false).error, "row");
assert.equal(reconcileStatement(file, columns, {...wallet,openingBalance:Number.MAX_SAFE_INTEGER}, ledger, false).error,"overflow");
assert.equal(JSON.stringify([wallet,ledger]),before);
for (const malformed of [
  "Date,Description,Amount\n01.01.2026,empty", 'Date;Description;Amount\n01.01.2026;"missing;-4',
  'Date;Description;Amount\n01.01.2026;"x"a;-4', "Date,Description,Amount", "A,B,C\n11,22,\u0000"
]) assert.equal(readStatement(malformed), null);
for (const broken of ["29.02.2026,a,-1", "2024-01-10,a,", "2024-01-01,a,-1.333", "2024-01-01,a,-90071992547409.92"]) {
  const csv = readStatement("Date,Description,Amount\n"+broken)!;
  assert.equal(reconcileStatement(csv,suggestColumns(csv.header),wallet,ledger,false).error, "row");
}
const multiline = readStatement('Amount\tDate\tDetails\n"1,000.01"\t29.02.2024\t"line 1\nline 2"')!;
assert.equal(reconcileStatement(multiline,suggestColumns(multiline.header),wallet,ledger,false).income,100_001);
console.log("  ✓ локальная сверка выписки, переводы, части чека, повторы, формат, точность и неизменность данных");

const importFile = readStatement("Date;Description;Amount;Currency;Balance\n" + [
  "11.11.2026 10:50:01;A;-40;RUB;960",       // existing split
  "11.11.2026;B;-10,05;RUB;949,95",          // two different labels, same amount
  "11.11.2026;C;-10,05;RUB;939,90",
  "11.11.2026;D;4,21;RUB;944,11",
  "11.11.2026 18:12;E;-1,05;RUB;943,06",
  "11.11.2026;Перевод на карту;-8;RUB;935,06",
  "12.11.2026;F;-9;RUB;926,06"               // future
].join("\n"))!;
const mapping = suggestColumns(importFile.header);
const importedAt = "2026-11-11T19:00";
const stage = (...ids: number[]) => stageStatement(importFile, mapping, wallet, ledger, false, new Set(ids), importedAt);
for (const invalid of [0,1,2,3,4,7,8,9]) assert.equal(stage(5,invalid), null);
assert.equal(stage(), null);
assert.equal(stageStatement(importFile,{...mapping,currency:-1},wallet,ledger,false,new Set([5]),importedAt),null);
assert.equal(stageStatement(importFile,mapping,{...wallet, archived:true},ledger,false,new Set([5]),importedAt),null);
assert.equal(stageStatement(file,columns,wallet,[],false,new Set([2]),importedAt),null);
const selection = new Set([5,6]);
const after = stage(...selection)!;
assert.deepEqual(after.slice(2), ledger);
assert.deepEqual(after.slice(0,2).map(t => [t.amount,t.kind,t.note,t.walletId,t.date,t.tags]), [
  [105,"expense","E","card","2026-11-11T18:12",["CSV"]],
  [421,"income","D","card","2026-11-11",["CSV"]]
]);
assert.equal(stageStatement(importFile, mapping, wallet, after, false, selection, importedAt), null);
const checked = reconcileStatement(importFile,mapping,wallet,ledger,false);
assert.ok(!checked.error);
const preview = previewSelection(checked,selection,"2026-11-11")!;
assert.equal(preview.balance, checked.actual + 316);
assert.equal(preview.difference, checked.difference! - 316);
assert.equal(preview.balance,reconcileStatement(importFile,mapping,wallet,after,false).actual);
assert.equal(JSON.stringify([wallet,ledger]),before);
console.log("  ✓ выбор строк CSV, повторная сверка, проверка валюты, пропуск дублей, переводов и будущих дат");
