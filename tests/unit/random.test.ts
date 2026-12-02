import { describe, it, expect } from "vitest";
import { RandomSource, createRandom, seedFromDateString } from "@/core/math/random";

describe("RandomSource — deterministic PRNG baseline", () => {
  it("generates identical sequences across separate instances with the same seed", () => {
    const a = createRandom(424242);
    const b = createRandom(424242);

    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());

    expect(seqA).toEqual(seqB);
  });

  it("produces divergent sequences for distinct seeds", () => {
    const a = new RandomSource(1337);
    const b = new RandomSource(1338);

    const seqA = Array.from({ length: 10 }, () => a.nextFloat());
    const seqB = Array.from({ length: 10 }, () => b.nextFloat());

    expect(seqA).not.toEqual(seqB);
  });

  it("resets cleanly to replay initial sequence or switch seed", () => {
    const rng = new RandomSource(9001);
    const firstPass = [rng.nextFloat(), rng.nextInt(1, 100), rng.nextBool(0.5)];

    rng.reset();
    const secondPass = [rng.nextFloat(), rng.nextInt(1, 100), rng.nextBool(0.5)];
    expect(secondPass).toEqual(firstPass);

    rng.reset(777);
    expect(rng.getSeed()).toBe(777);
    expect(rng.nextFloat()).toBe(new RandomSource(777).nextFloat());
  });

  it("respects numeric bounds for nextFloat, nextInt, nextBool, choice, and shuffle", () => {
    const rng = new RandomSource(2026);
    for (let i = 0; i < 200; i++) {
      const f = rng.nextFloat();
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);

      const n = rng.nextInt(-3, 3);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(-3);
      expect(n).toBeLessThanOrEqual(3);
    }

    expect(rng.nextBool(0)).toBe(false);
    expect(rng.nextBool(1)).toBe(true);
    expect(() => rng.choice([])).toThrow();

    const original = [1, 2, 3, 4, 5, 6] as const;
    const shuffled = new RandomSource(55).shuffle(original);
    expect(shuffled).toHaveLength(original.length);
    expect([...shuffled].sort((x, y) => x - y)).toEqual([...original]);
    expect(shuffled).toEqual(new RandomSource(55).shuffle(original));
  });

  it("derives stable non-zero integer seeds from date strings", () => {
    const s1 = seedFromDateString("2026-12-02");
    const s2 = seedFromDateString("2026-12-02");
    const s3 = seedFromDateString("2026-12-03");

    expect(s1).toBe(s2);
    expect(s1).not.toBe(s3);
    expect(s1).toBeGreaterThan(0);
  });
});
