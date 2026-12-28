import "./setup";
import assert from "node:assert/strict";
import { confirmationCue, effects, setSounds, useSounds } from "../src/lib/interfaceSounds";
import { useUI } from "../src/store/ui";
import { useData } from "../src/store/store";

assert.equal(useSounds.getState().enabled, false);
const neutral = {id:"1",text:"demo"};
const undoable = {...neutral,action:{label:"undo",run:()=>{}}};
assert.equal(confirmationCue("composer",neutral), undefined);
assert.equal(confirmationCue("composer",undoable), "save");
assert.equal(confirmationCue("composer",{...undoable,tone:"warning"}), undefined);
assert.equal(confirmationCue("goal",{...neutral,tone:"positive"}), "goal");
assert.equal(confirmationCue("goalMoney",undoable), "goal");
assert.equal(confirmationCue("confirm",undoable), undefined);
assert.equal(confirmationCue("receive",undoable), "save");
assert.equal(confirmationCue(undefined,undoable), undefined);
for(const {layers} of Object.values(effects)) {
  assert.ok(layers.reduce((n,v)=>n+v.gain,0)<.18);
  for(const l of layers) {
    assert.ok(l.envelope.attack>0 && l.envelope.decay>0);
    assert.ok(l.delay+l.envelope.attack+l.envelope.decay<.2);
  }
}
const data=useData.getState();
useUI.setState({booted:true});
(globalThis as any).document={hidden:false};
let requests=0;
(globalThis as any).window = {AudioContext:class {constructor(){ requests++; throw Error("blocked"); }}};
useUI.setState({locked:true});
setSounds(true);
assert.equal(requests,0);
useUI.setState({locked:false});
useData.setState({settings:{...data.settings,hideAmounts:true}});
setSounds(true);
assert.equal(requests,0);
useData.setState({settings:{...data.settings,hideAmounts:false}});
setSounds(true);
assert.equal(requests,1);
setSounds(false);
assert.equal(useSounds.getState().enabled,false);
assert.equal(localStorage.getItem("ardessa-interface-sounds-v1"),null);
console.log("Optional confirmation sounds: cue routing, duration, levels, privacy, disabled device passed");
