import "./setup";
import assert from "node:assert/strict";
import { createDemoData, createEmptyData } from "../src/store/seed";
import type { Transaction } from "../src/store/types";
import { makeReport } from "../src/features/reports/statement";
import { workbook } from "../src/features/reports/xlsx";

const d=createEmptyData();
const card=d.wallets[0];
d.wallets.push({...card,id:"usd",currency:"USD",includeInTotal:false});
d.settings.rates.USD=90.5;
const day="2028-03-01";
const report=()=>makeReport(d,day,"month",0);
const tx=(kind:Transaction["kind"], amount:number, fields:Partial<Transaction>={})=>{
  const row:Transaction={id:String(d.transactions.length+1),walletId:card.id,date:day+"T08:00",kind,amount,
    tags:["PRIVATE-TAG"],note:"PRIVATE-NOTE",createdAt:day,...fields};
  d.transactions.push(row);
  return row;
};
assert.deepEqual(report(),{state:"empty"});
const formulaName="=1+2 & <coffee>";
d.categories.push({id:"test",name:formulaName,kind:"expense",color:"#555",icon:"Coffee"});
tx("expense",700_00,{date:"2028-02-01"});
tx("expense",5_00,{date:"2028-02-29"});
tx("income",300_00,{date:"2028-02-02"});
tx("income",50_000_00);
tx("expense",2_50,{walletId:"usd",categoryId:"test",splitId:"lunch"});
tx("expense",4_00,{walletId:"usd",splitId:"lunch"});
tx("expense",1_00,{date:"2028-03-02"});
tx("transfer",500_00,{toWalletId:"usd",toAmount:5_53});
tx("debt",100_00,{flow:"out"});
tx("goal",300_00,{flow:"out"});
tx("adjustment",200_00,{flow:"in"});
const snapshot=JSON.stringify(d);
const current=report();
assert.equal(current.state,"ready");
if(current.state!=="ready") throw new Error("Missing report");
assert.deepEqual(current.current,{income:50_000_00,expense:588_25,net:49_411_75});
assert.deepEqual(current.previous,{income:0,expense:700_00,net:-700_00});
assert.equal(current.series.length,1);
assert.deepEqual(current.expense.map(r=>[r.amount,r.previous]),[[362_00,700_00],[226_25,0]]);
assert.equal(current.series[0].expense,current.current.expense);
const bytes=new TextDecoder().decode(workbook(current));
assert.ok(bytes.includes("=1+2 &amp; &lt;coffee&gt;"));
assert.ok(!bytes.includes("<f>=1+2") && !bytes.includes("PRIVATE-"));
assert.ok(bytes.includes("<v>49411.75</v>") && bytes.includes("<f>ROUND("));
assert.equal(JSON.stringify(d),snapshot);
const last=makeReport(d,day,"month",-1);
assert.equal(last.state,"ready");
if(last.state==="ready") {
  assert.equal(last.series.length,29);
  assert.equal(last.current.expense,705_00);
  assert.equal(last.current.income,300_00);
  assert.equal(last.end,"2028-02-29");
}
d.settings.hideAmounts=true;
assert.deepEqual(report(),{state:"private"});
d.settings.hideAmounts=false;
delete d.settings.rates.USD;
assert.deepEqual(report(),{state:"rates"});
d.settings.rates.USD=90.5;
const orphan=tx("expense",100,{walletId:"absent",date:"2028-02-01"});
const noHistory=report();
assert.ok(noHistory.state==="ready" && noHistory.previous===null && noHistory.priorState==="wallet");
assert.ok(noHistory.expense.every(row=>row.previous===null));
orphan.date=day;
assert.deepEqual(report(),{state:"wallet"});

// Neither an individual total nor a formula result may exceed the spreadsheet's
// 15 significant digits. Preserve this period if only the comparison overflows.
d.transactions=[];
tx("expense",500_000_000_000_001,{date:"2028-02-01"});
const receipt=tx("income",500_000_000_000_002);
const large=report();
assert.ok(large.state==="ready" && large.previous===null && large.priorState==="overflow");
receipt.amount=1_000_000_000_000_000;
assert.deepEqual(report(),{state:"overflow"});

for(const asOf of ["2026-12-31","2028-02-29","2027-01-01"]) {
  const demo=createDemoData(asOf);
  for(const period of ["week","month","year"] as const) {
    for(const offset of [0,-1]) {
      const row=makeReport(demo,asOf,period,offset);
      if(row.state==="empty") continue;
      assert.equal(row.state,"ready");
      if(row.state!=="ready") throw new Error("Unexpected report state");
      assert.equal(row.series[0].from,row.start);
      assert.equal(row.series.at(-1)?.to,row.end);
      assert.ok(row.end<=asOf);
      for(const flow of ["income","expense"] as const) {
        assert.equal(row.series.reduce((sum,p)=>sum+p[flow],0),row.current[flow]);
        assert.equal(row[flow].reduce((sum,p)=>sum+p.amount,0),row.current[flow]);
        if(row.previous) assert.equal(row[flow].reduce((sum,p)=>sum+(p.previous??0),0),row.previous[flow]);
      }
    }
  }
}
console.log("Reports · split receipts, FX, categories, hidden balances, spreadsheet precision and period boundaries passed");
