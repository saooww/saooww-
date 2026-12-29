import "./setup";
import assert from "node:assert/strict";
import { duplicateReceipt, parseReceipt, suggestReceiptCategory, validReceiptDay } from "../src/features/receipt/receipt";
import type { Category, Transaction } from "../src/store/types";

const receipt = parseReceipt("Пятёрочка\r\nКАССОВЫЙ ЧЕК\n12.04.2026 18:30\nСкидка 35,00\nИТОГО К ОПЛАТЕ: 1 230,45 ₽\nНаличными 2 000,00\nСдача 769,55");
assert.deepEqual(receipt, { merchant: "Пятёрочка", day: "2026-04-12", amount: 123045, currency: "RUB", isReturn: false });
assert.equal(parseReceipt("К оплате\n1 234.00 руб.").amount, 123400);
assert.equal(parseReceipt("ИТОГ = 119,05\nК оплате 119,05").amount, 11905);
assert.equal(parseReceipt("Промежуточный итог 200\nМолоко 89,90\nСдача 30\nНДС 12").amount, null);
assert.equal(parseReceipt("Итого 110\nК оплате 100").amount, null);
assert.equal(parseReceipt("Итого 110 ₽\nTotal $110").amount, null);
assert.equal(parseReceipt("Возврат прихода\nИтого: 123 ₽").amount, null);
assert.equal(parseReceipt("Subtotal 30\nTax 1.00\nGrand total $1,230.45\n2026-04-12").amount, 123045);
assert.equal(parseReceipt("Total: €1.234,56").currency, "EUR");
assert.equal(parseReceipt("Итого 23,09 ₽\n30.02.2026").day, "");
assert.equal(parseReceipt("Дата 31.12.26").day, "2026-12-31");
assert.equal(parseReceipt("2026-04-12\n13.04.2026").day, "");
assert.equal(validReceiptDay("2024-02-29"), true);
assert.equal(validReceiptDay("2025-02-29"), false);
for (const value of ["0", "99999999999999999", "13,456", "1 00", "-19,89", "30.0.5", "31.12.2026", "руб."]) {
  assert.equal(parseReceipt("ИТОГО: " + value).amount, null, value);
}

const purchase: Transaction = {
  id: "p", walletId: "card", kind: "expense", amount: 123045,
  date: "2026-04-12T19:00", tags: [], createdAt: "2026-04-12T19:00",
  note: "ПЯТЁРОЧКА", categoryId: "custom"
};
const duplicate = (txs: Transaction[]) => duplicateReceipt(txs, "card", receipt.day, receipt.amount);
assert.equal(duplicate([purchase]), purchase);
assert.equal(duplicate([{ ...purchase, kind: "income" }, { ...purchase, walletId: "cash" }, { ...purchase, date: "2026-04-11T19:00" }]), undefined);
const first = { ...purchase, amount: 100000, splitId: "split" };
const second = { ...purchase, id: "p2", amount: 23045, splitId: "split" };
assert.equal(duplicate([first, second]), first);
assert.equal(duplicateReceipt([first, second], "card", receipt.day, first.amount), undefined);

const category: Category = { id: "c-groceries", name: "Продукты", icon: "Tag", color: "red", kind: "expense" };
const custom = { ...category, id: "custom" };
assert.equal(suggestReceiptCategory(receipt.merchant, [category, custom], [purchase]), "custom");
assert.equal(suggestReceiptCategory(receipt.merchant, [category, { ...custom, archived: true }], [purchase]), "c-groceries");
assert.equal(suggestReceiptCategory("Кофейня", [category], []), "");
console.log("Receipt 3.6 · totals, dates, duplicates, category hints ✓");
assert.equal(parseReceipt("Лятёрочка\n10.11.2025 18:02\nКасса 02\nПродукты\nИТОГО: 123,20").merchant, "Пятёрочка");
assert.equal(parseReceipt("Лятёрочка Люкс\nИТОГО: 123,20").merchant, "Лятёрочка Люкс");
