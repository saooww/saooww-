import "./setup";
import assert from "node:assert/strict";
import { allocationContext, allocationReceipt, postedIncomes } from "../src/lib/allocation36";
import { validateBackupData } from "../src/lib/backupArchive";
import { addDays, todayKey } from "../src/lib/dates";
import { computeBalances, goalEnvelopes, netWorth } from "../src/lib/finance";
import { createEmptyData } from "../src/store/seed";
import { pickData, useData } from "../src/store/store";
import { useUI } from "../src/store/ui";
import { undoable } from "../src/store/undo";

const today = todayKey();
const state = useData.getState;
const data = createEmptyData();
const walletId = data.wallets[0].id;
const balances = () => computeBalances(state().wallets, state().transactions);
const worth = () => netWorth(state(), balances(), today).total;
state().replaceAll(data);
assert.deepEqual(postedIncomes(state(), today), []);
const savings = state().addWallet({ name: "Savings", kind: "savings", currency: "RUB", balance: 0, style: "ardessa", includeInTotal: true });
const usd = state().addWallet({ name: "USD", kind: "savings", currency: "USD", balance: 0, style: "ardessa", includeInTotal: true });
const goalId = state().addGoal({name: "Trip", target: 200_00, currency: "RUB", icon: "Star", primary: true});
const linked = state().addGoal({name: "Fund", target: 500_00, currency: "RUB", icon: "Star", walletId: savings});
const future = state().addTransaction({kind: "income", amount: 500_00, walletId: usd, date: addDays(today, 1)});
assert.equal(allocationContext(state(), future, today), null);
state().deleteTransaction(future);
const planId = state().addPlan({ title: "Rent", walletId, kind: "expense", amount: 110_00, date: today });
state().addPlan({ title: "Late", walletId, kind: "expense", amount: 10_00, date: addDays(today, 30) });
state().addPlan({ title: "Expected", walletId, kind: "income", amount: 15_00, date: today });
state().addTransaction({ kind: "expense", amount: 10_00, walletId, planId, date: today });
const incomeId = state().addTransaction({ kind: "income", amount: 1010_09, walletId, date: today });
const context = () => allocationContext(state(), incomeId, today);
const draft = context()!.suggestion;
assert.equal(postedIncomes(state(), today).length, 1);
assert.equal(draft.total, 1000_09);
assert.equal(draft.payments, 100_00);
assert.equal(draft.reserve, 90_00);
assert.equal(draft.goal, 90_00);
assert.equal(draft.reserveId, savings);
assert.equal(draft.goalId, goalId);

const before = pickData(state());
const total = worth();
for (const patch of [
  {reserve: NaN}, {payments: -1}, {goal: 2.5}, {total: 999_99}, {reserve: 1000_09},
  {goal: 201_00}, {goalId: "missing"}, {reserveId: walletId}, {reserveId: usd},
  {goalId: linked, goalWalletId: savings}, {goalWalletId: savings}, {incomeAmount: 1}
]) {
  assert.equal(state().allocateIncome({...draft, ...patch}), false);
  assert.equal(state().transactions, before.transactions);
}
Object.assign(globalThis, {window: {setTimeout: () => 0}});
assert.equal(undoable("Split", () => state().allocateIncome(draft)), true);
assert.equal(state().transactions.length, before.transactions.length + 2);
assert.equal(state().transactions.filter(t => t.kind === "income").length, 1);
assert.equal(state().transactions.filter(t => t.kind === "expense").length, 1);
assert.equal(state().plans.find(p => p.id === planId)?.status, "planned");
assert.equal(worth(), total);
assert.equal(balances()[walletId], 820_09);
assert.equal(balances()[savings], 90_00);
assert.equal(goalEnvelopes(state().transactions)[goalId], 90_00);
assert.equal(state().allocateIncome(draft), false);
assert.equal(context(), null);
const restored = validateBackupData(JSON.parse(JSON.stringify(pickData(state()))));
assert.equal(allocationReceipt(restored.transactions.find(t => t.id === incomeId)!)?.payments, 100_00);
assert.equal(allocationContext(restored, incomeId, today), null);
useUI.getState().toasts.at(-1)!.action!.run();
assert.deepEqual(pickData(state()), before);

assert.equal(state().allocateIncome({...draft, reserve: 0, goalId: linked, goalWalletId: savings}), true);
assert.equal(state().transactions[0].kind, "transfer");
assert.equal(state().transactions[0].goalId, linked);
assert.equal(worth(), total);
state().replaceAll(before);
assert.equal(state().allocateIncome({...draft, reserve: 0, goal: 0}), true);
assert.equal(state().transactions.length, before.transactions.length);
assert.equal(state().allocateIncome(draft), false);
state().replaceAll(before);
state().addTransaction({kind: "expense", amount: 950_00, date: today, walletId});
assert.equal(state().allocateIncome(draft), false);
assert.equal(context()!.suggestion.payments, 50_09);
state().addTransaction({kind:"income", walletId, amount:1000_00, date:addDays(today,1)});
assert.equal(context()!.total, 50_09);
assert.equal(state().allocateIncome(draft), false);
state().addTransaction({kind:"expense", walletId, amount:10_00, date:addDays(today,1)});
assert.equal(context()!.total, 40_09);
state().replaceAll({...before, settings: {...before.settings, hideAmounts: true}});
assert.equal(state().allocateIncome(draft), false);
// A stale undo button must never discard newer transactions.
undoable("Income", () => state().addTransaction({ kind:"income", amount:700, walletId, date:today }));
const oldUndo = useUI.getState().toasts.at(-1)!.action!;
const latest = state().addTransaction({ kind:"expense", amount:350, walletId, date:today });
oldUndo.run();
assert.ok(state().transactions.some(t => t.id === latest));

console.log("Allocation 3.6 • posted income, forecasts, duplicate prevention, atomic undo, privacy and balances OK");
