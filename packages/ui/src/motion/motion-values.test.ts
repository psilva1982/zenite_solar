import { delayOf, springs, staggers } from "./motion-values";

test("every spring goes a little too far and comes back, in the same way", () => {
  for (const { mass, stiffness, damping } of Object.values(springs)) {
    expect(damping / (2 * Math.sqrt(stiffness * mass))).toBeCloseTo(0.5, 2);
  }
});

test("the last of a sequence does not wait too long", () => {
  expect([delayOf(0, staggers.page), delayOf(2, staggers.page), delayOf(9, staggers.opening)]).toEqual([0, 70, 450]);
});
