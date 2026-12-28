import "./setup";
import assert from "node:assert/strict";
import { conversations, listeningRound, localEnglish } from "../src/features/english/dialogues";
import { phrases } from "../src/lib/travelEnglish";

const deck = conversations();
const snapshot = JSON.stringify([deck, phrases]);
assert.equal(new Set(deck.map(s => s.title)).size, 8);
for (const scene of deck) {
  assert.equal(scene.lines.length, 4);
  for (const [en, ru] of scene.lines) {
    assert.ok(/[a-z]/i.test(en) && /[а-я]/i.test(ru));
    assert.ok(en.length <= 160);
  }
  assert.equal(scene.quiz.line % 2, 1);
  assert.equal(new Set(scene.quiz.answers).size, 3);
}
for (const n of [0, .35, .99999]) {
  const round = listeningRound(deck, () => n);
  assert.equal(round.length, 5);
  assert.equal(new Set(round.map(q => q.title)).size, 5);
  for (const q of round) {
    const source = deck.find(d => d.title === q.title)!;
    assert.equal(q.prompt, source.lines[source.quiz.line]);
    assert.equal(q.correct, source.quiz.answers[0]);
    assert.deepEqual(new Set(q.options), new Set(source.quiz.answers));
  }
}
assert.equal(JSON.stringify([deck, phrases]), snapshot);
const remote = { lang: "en-US", localService: false };
const other = { lang: "fr-FR", localService: true };
const english = { lang: "en-GB", localService: true };
assert.deepEqual(localEnglish([remote,other,english]), [english]);
assert.deepEqual(localEnglish([other, remote]), []);
console.log("Eight offline dialogues, listening rounds and on-device-only English voices passed");
