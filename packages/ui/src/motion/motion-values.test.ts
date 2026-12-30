import { delayOf, springFor, springs, staggers } from "./motion-values";

test("every spring goes a little too far and comes back, in the same way", () => {
  for (const { mass, stiffness, damping } of Object.values(springs)) {
    expect(damping / (2 * Math.sqrt(stiffness * mass))).toBeCloseTo(0.5, 2);
  }
});

test("the last of a sequence does not wait too long", () => {
  expect([delayOf(0, staggers.page), delayOf(2, staggers.page), delayOf(9, staggers.opening)]).toEqual([0, 70, 450]);
});

test("a spring only gets firmer where it would go too far", () => {
  expect(springFor(springs.standard, 80, 16)).toEqual(springs.standard);
  expect(springFor(springs.standard, 0, 16)).toEqual(springs.standard);

  const firmer = springFor(springs.standard, -240, 16);
  expect(firmer).toEqual({ ...springs.standard, damping: expect.closeTo(29.2, 1) });
});
