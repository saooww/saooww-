import assert from "node:assert/strict";
import { flight, pose } from "../src/features/home/nightfall/scene.mjs";

// A fixed lens sample removes the fine breathing motion from the rail test.
// Five stationary points cover the sign, the deck and the lower wall.
function screen(rail: number) {
  const [s, c, d, h, k, j, x, y, f] = pose(rail, 0);
  const pts = [[-250, 560, -75], [90, 460, -120], [220, 1300, 20], [-160, 900, 0], [10, 1150, 30]];
  return pts.flatMap(([X, Y, Z]) => {
    const z = d + s * X + c * Z;
    const depth = z * j + (Y - h) * k;
    assert.ok(depth > 0);
    return [x + (c * X - s * Z) * f / depth, y + ((Y - h) * j - z * k) * f / depth];
  });
}
function peak(start: number, end: number, tour: boolean) {
  const route = flight(start, end, 0, tour);
  const dt = route.duration / 1200;
  let previous = screen(start), max = 0;
  for (let i = 1; i <= 1200; i++) {
    const [position] = route.sample(dt * i);
    const next = screen(position);
    max = Math.max(max, Math.hypot(...next.map((p, index) => p - previous[index])) / dt);
    previous = next;
  }
  return max;
}

// Moving at a constant rail speed used to exceed 2.9 on a skip across
// six accounts and 1.1 on a full turn. Check both directions and the seam.
for (const offset of [-4, 0, 4]) {
  assert.ok(peak(offset, offset + 1.75, false) < 2.45);
  assert.ok(peak(offset + 1.75, offset, false) < 2.45);
  assert.ok(peak(offset, offset + 4, true) < .85);
}
for (const from of [-.01, .01, .224, .35, .50, .66, .7, .784, 1.14, 3.99]) {
  for (const inherited of [-1.3, -.37, .81, 1.3]) {
    const to = from - Math.sign(inherited) * .63;
    const hop = flight(from, to, inherited);
    assert.ok(Math.abs(hop.sample(0)[1] - inherited) < 1e-8);
    assert.deepEqual(hop.sample(hop.duration), [to, 0]);
    for (let i = 1; i < 100; i++) {
      const t = i * hop.duration / 100;
      const actual = (hop.sample(t + .00001)[0] - hop.sample(t - .00001)[0]) / .00002;
      assert.ok(Math.abs(actual - hop.sample(t)[1]) < 1e-5);
    }
  }
}
console.log("Nightfall optical pacing, reverse handoff and loop continuity passed");
