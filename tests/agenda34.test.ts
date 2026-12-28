import assert from "node:assert/strict";
import { agenda, minuteOfDay, timeColumns } from "../src/features/planner/agenda";
import type { CalEvent } from "../src/features/plans/Plans";
import type { Task } from "../src/store/types";

const task = (id:string, due:string, time?:string, done=false):Task => ({
  id, title:id, time, due, priority:0, repeat:"none", done, createdAt:"2028-02-28T07:00"
});
const today="2028-02-28", leap="2028-02-29", march="2028-03-01";
const tasks = [task("later", "2028-07-07"),task("leap",leap),task("morning",leap,"08:00"),
  task("done",march,"10:00",true), task("today",today),task("past","2028-01-31")];
const event = (kind:CalEvent["kind"],date=leap,done=false):CalEvent=>({
  key:kind,title:kind,kind,date,done,onOpen:()=>{}
});
const events:CalEvent[]=[event("task"),event("goal"),event("plan",leap,true),event("debt",today),
  {...event("recurring",march),currency:"USD",amount:12345}, {...event("debt",march),direction:"out",currency:"RUB",amount:100}];
const keep = new Set<string>();
const all = agenda(tasks,events,today,keep);
assert.equal(all.week.length,7);
assert.equal(all.week[0].day,leap);
assert.equal(all.week[6].day,"2028-03-06");
assert.deepEqual(all.days.map(d=>d.day),[leap,march,"2028-07-07"]);
assert.deepEqual(all.days[0].tasks.map(t=>t.id),["morning","leap"]);
assert.deepEqual(all.days[0].events.map(e=>e.key),["goal"]);
const due = agenda(tasks,events,today,keep,"payments").days;
assert.equal(due.length,1);
assert.deepEqual(due[0].events.map(e=>[e.currency,e.amount]),[["USD",12345],["RUB",100]]);
assert.equal(agenda(tasks,events,today,keep,"goals").days.length,1);
assert.equal(agenda(tasks,events,today,keep,"tasks").days.length,2);
assert.equal(agenda(tasks,events,today,new Set(["done"]),"tasks").days[1].tasks[0].id,"done");
assert.equal(minuteOfDay("00:00"),0);
assert.equal(minuteOfDay("23:59"),1439);
assert.equal(minuteOfDay("24:00"),undefined);
assert.equal(minuteOfDay("02:60"),undefined);
const chain=["10:00","10:30","11:00","11:30","13:00"].map(time=>task(time,today,time));
const layout=timeColumns(chain,55);
assert.deepEqual([...layout.values()].map(s=>[s.col,s.of]),[[0,2],[1,2],[0,2],[1,2],[0,1]]);
console.log("Agenda filters, calendar boundaries, separate currencies and overlapping appointments passed");
