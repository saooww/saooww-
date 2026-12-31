import assert from "node:assert/strict";
import { goalCover, goalPercent, travelGoal } from "../src/features/goals/presentation";
import { nearestDebt, afterRepayment } from "../src/features/debts/presentation";
import { goalInfo } from "../src/lib/finance";
import { debtPeople } from "../src/lib/debts";
import type { Debt, Goal, Transaction } from "../src/store/types";

const createdAt = "2026-11-01T10:00";
const goal:Goal = {
  id:"test", name:"Билет в Сербию", icon:"Plane", currency:"RUB",
  createdAt, target:25_000_000, deadline:"2027-01-27"
};
assert.equal(travelGoal(goal),true);
assert.equal(goalCover(goal),"none");
for (const name of ["Билеты в Белград","Отпуск","Билет в театр","Страховка авто","Travel","Flight to Lisbon","Автошкола"]) {
  assert.equal(goalCover({...goal,name}),"none", name);
}
assert.equal(goalCover({...goal, name:"Отпуск в Японии"}),"trip");
assert.equal(goalCover({...goal, name:"Новый автомобиль"}),"car");
assert.equal(goalCover({...goal, name:"Дом"}),"home");
for (const cover of ["trip","home","goal","car","none"] as const) {
  assert.equal(goalCover({...goal,cover}),cover);
}
const progress = goalInfo(goal,2_500_000,"2026-11-11");
assert.equal(goalPercent(progress.progress),"10%");
assert.equal(progress.remaining,22_500_000);

const loan:Debt = {
  id:"older", counterparty:"Илья", direction:"i_owe", amount:30_000, currency:"RUB",
  date:"2026-11-01", dueDate:"2026-11-05", createdAt
};
const payment:Transaction = {
  id:"pay",kind:"debt",flow:"in", walletId:"card", debtRole:"payment",debtId:"newer",
  amount:5_000,date:"2026-11-10T12:00",tags:[],createdAt
};
const people = debtPeople([loan,
  {...loan,id:"newer",direction:"owed_to_me",dueDate:"2026-11-14"},
  {...loan,id:"closed",dueDate:"2026-11-01",closedAt:createdAt}
], [payment], "2026-11-11");
assert.equal(nearestDebt(people,"all")?.debt.id,"older");
assert.equal(nearestDebt(people,"week")?.debt.id,"newer");
assert.equal(nearestDebt(people,"partial")?.debt.id,"newer");
assert.equal(nearestDebt(people,"owed_to_me")?.debt.id,"newer");
assert.equal(nearestDebt(people,"closed"),undefined);
assert.equal(nearestDebt(people,"undated"),undefined);
assert.equal(afterRepayment(10_000,"card",7_000,payment),12_000);
assert.equal(afterRepayment(10_000,"other",7_000,payment),17_000);
assert.equal(afterRepayment(10_000,"card",-7_000,{...payment,flow:"out"}),8_000);
assert.equal(afterRepayment(10_000,"card",-7_000),3_000);
