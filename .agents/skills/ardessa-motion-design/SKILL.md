---
name: ardessa-motion-design
description: "Tune ARDESSA tab motion, sheet gestures, the NIGHTFALL camera and interrupted account transitions."
---

# ARDESSA Motion Design

Keep the tower readable in .nf-head. Account artwork and its editor belong in Деньги → Счета. Use src/ui/motion.ts for UI motion. For a camera handoff, seed from current pose, unwrap angle, preserve direction where intentional, and damp velocity so a second swipe cannot snap the skyline. Test release, swipe cancellation and opening the same form twice. Preserve reduced motion and the low-power poster.

For geometry changes use tests/nightfall.test.mjs and review the fallback frames against live WebGL. Check touch, keyboard, sudden reversal, idle CPU and a long balance. Distinguish frame timings on a desktop browser from iPhone results.
