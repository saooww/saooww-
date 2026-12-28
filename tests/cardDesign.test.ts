import "./setup";
import assert from "node:assert/strict";
import { createDemoData } from "../src/store/seed";
import { ARTWORK, defaultCardArt, materialFor, withCardArtwork } from "../src/store/catalog";
import { encodeBackup, decodeBackup, remapBackupPhotos } from "../src/lib/backupArchive";
import { withoutPhotos } from "../src/lib/protectedBackup";
import { computeBalances } from "../src/lib/finance";

const demo = createDemoData(), original = computeBalances(demo.wallets,demo.transactions);
assert.equal(new Set(ARTWORK.map(item => materialFor({style:"graphite",design:{art:item.id}}).background)).size, ARTWORK.length);
assert.equal(new Set(demo.wallets.map(w=>w.design?.art)).size, demo.wallets.length);
assert.equal(materialFor({style:"forest"}).id, "graphite");
assert.ok(!materialFor({style:"ardessa",customColor:"url(https://invalid.example)",design:{art:"url(https://invalid.example)"}}).background.includes("url("));
// Adding covers must not reorder the defaults used by new wallets.
const rotation = ["ivory","koi","midnight","silk","fuji","wave","panther","aurora","crane","veloce","orbit","opal","tower","metal"];
assert.deepEqual(Array.from({length:28},(_,count)=>defaultCardArt(count)), [...rotation,...rotation]);
assert.deepEqual(demo.wallets.map(w=>w.design?.art), ["fuji","panther","wave","orbit","crane"]);
const covers = { horse:"Мустанг", falcon:"Сапсан", summit:"Вершина", whale:"Глубина" };
const custom = createDemoData();
for (const [index,[id,name]] of Object.entries(covers).entries()) {
  const item = ARTWORK.find(a=>a.id===id)!;
  assert.equal(item.name,name);
  const look = withCardArtwork({style:"ivory"},item);
  const auto = materialFor(look);
  assert.equal(auto.light,false);
  assert.equal(auto.ink,"#ffffff");
  assert.equal(auto.accent,item.color);
  assert.equal(auto.pattern,"none");
  assert.ok(auto.background.includes("var(--art-"+id+")"));
  const previous = {style:"ivory",pattern:"dots",customColor:"#fff000",design:{
    photo:"p-old",crop:64,layout:"classic",finish:"foil",accent:"#778899"
  }} as const;
  const next = withCardArtwork(previous,item);
  assert.equal(next.customColor,undefined);
  assert.equal(next.design?.photo,undefined);
  assert.equal(next.design?.crop,undefined);
  assert.equal(previous.design.photo,"p-old");
  assert.equal(materialFor(next).accent,"#778899");
  assert.equal(materialFor(next).pattern,"dots");
  custom.wallets[index] = {...custom.wallets[index],...next};
}
const exported = await encodeBackup(custom,new Date().toISOString(),async()=>assert.fail("Bundled covers do not need a photo"));
const restored = decodeBackup(JSON.parse(exported))!;
assert.equal(restored.photos.size,0);
for (const [index,id] of Object.keys(covers).entries()) {
  const wallet = restored.data.wallets[index];
  assert.deepEqual(wallet.design,{art:id,layout:"classic",finish:"foil",accent:"#778899"});
  assert.equal(wallet.pattern,"dots");
  assert.equal(wallet.ident,demo.wallets[index].ident);
}
assert.deepEqual(restored.data.wallets.at(-1),demo.wallets.at(-1));
assert.deepEqual(computeBalances(restored.data.wallets,restored.data.transactions),original);

const image = new Blob([new Uint8Array([33,23,11])],{type:"image/jpeg"});
const w = demo.wallets[0];
w.design = {photo:"p-cover33",crop:64,finish:"foil"};
const file = await encodeBackup(demo,new Date().toISOString(),async id=>id==="p-cover33" ? image : undefined);
const parsed = decodeBackup(JSON.parse(file))!;
const {data,photos} = remapBackupPhotos(parsed);
const design = data.wallets[0].design!;
assert.notEqual(design.photo,w.design.photo);
assert.deepEqual({...design,photo:w.design.photo},w.design);
assert.equal(photos.get(design.photo!)!.size,3);
assert.deepEqual(computeBalances(data.wallets,data.transactions),original);
assert.equal(withoutPhotos(data).wallets[0].design?.photo,undefined);
assert.equal(demo.wallets[0].design?.photo,"p-cover33");
const bad = JSON.parse(file);
bad.data.wallets[0].design.photo="https://invalid.example";
assert.throws(()=>decodeBackup(bad));
console.log("Card designs: unique artwork, isolated references, balances, backup and redaction passed");
