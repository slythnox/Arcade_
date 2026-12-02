import { describe, it, expect } from "vitest";
import { SpatialHash, type Positioned } from "@/core/algorithms/spatialHash";

interface TestEntity extends Positioned {
  id: string;
}

describe("SpatialHash — boundaries & negative-coordinate safety", () => {
  it("resolves exact positive cell boundaries consistently via floor(coord / cellSize)", () => {
    const hash = new SpatialHash<TestEntity>(100);
    const eInside: TestEntity = { id: "in", x: 99.99, y: 0 };
    const eEdge: TestEntity = { id: "edge", x: 100, y: 0 };

    hash.insert(eInside);
    hash.insert(eEdge);

    expect(hash.cellCount).toBe(2);
    expect(hash.query(99, 0, 5)).toEqual(expect.arrayContaining([eInside, eEdge]));
    expect(hash.query(99, 0, 0.5)).toEqual([]);
  });

  it("resolves negative cell boundaries (-0.01 vs -100 vs 0) accurately", () => {
    const hash = new SpatialHash<TestEntity>(100);
    const eZero: TestEntity = { id: "zero", x: 0, y: 0 };
    const eNegOne: TestEntity = { id: "neg-one", x: -0.01, y: -1 };
    const eNegTwo: TestEntity = { id: "neg-two", x: -100.01, y: -1 };

    hash.insert(eZero);
    hash.insert(eNegOne);
    hash.insert(eNegTwo);

    const nearbyBoundary = hash.query(0, 0, 2);
    expect(nearbyBoundary).toContain(eZero);
    expect(nearbyBoundary).toContain(eNegOne);
    expect(nearbyBoundary).not.toContain(eNegTwo);
  });

  it("supports remove() and clear() cleanly", () => {
    const hash = new SpatialHash<TestEntity>(50);
    const a: TestEntity = { id: "a", x: 10, y: 10 };
    const b: TestEntity = { id: "b", x: 15, y: 15 };

    hash.insert(a);
    hash.insert(b);
    expect(hash.query(12, 12, 10)).toHaveLength(2);

    hash.remove(a);
    expect(hash.query(12, 12, 10)).toEqual([b]);

    hash.clear();
    expect(hash.cellCount).toBe(0);
    expect(hash.query(12, 12, 100)).toEqual([]);
  });

  it("assigns distinct cell buckets to negative vs positive grid coordinates without Cantor collision", () => {
    const hash = new SpatialHash<TestEntity>(100);
    // Distinct cells: (0, 0), (-1, 0), (1, 0), (-2, 0)
    // Pre-existing Cantor pairing collapses (-1, 0) -> 0 == (0, 0) and (-2, 0) -> 1 == (1, 0).
    hash.insert({ id: "c00", x: 10, y: 10 });
    hash.insert({ id: "cn10", x: -50, y: 10 });
    hash.insert({ id: "c10", x: 110, y: 10 });
    hash.insert({ id: "cn20", x: -150, y: 10 });

    expect(hash.cellCount).toBe(4);
  });

  it("maintains unique buckets across a full signed 2D grid (-10..10) x (-10..10)", () => {
    const hash = new SpatialHash<TestEntity>(32);
    let expectedCells = 0;

    for (let cx = -10; cx <= 10; cx++) {
      for (let cy = -10; cy <= 10; cy++) {
        hash.insert({ id: `${cx},${cy}`, x: cx * 32 + 16, y: cy * 32 + 16 });
        expectedCells++;
      }
    }

    expect(hash.cellCount).toBe(expectedCells);
    const hit = hash.query(-5 * 32 + 16, -7 * 32 + 16, 4);
    expect(hit).toHaveLength(1);
    expect(hit[0].id).toBe("-5,-7");
  });

  it("supports large negative coordinates and cross-quadrant queries without interference", () => {
    const hash = new SpatialHash<TestEntity>(64);
    const eNeg: TestEntity = { id: "far-neg", x: -64000, y: -64000 };
    const ePos: TestEntity = { id: "far-pos", x: 64000, y: 64000 };

    hash.insert(eNeg);
    hash.insert(ePos);

    expect(hash.cellCount).toBe(2);
    expect(hash.query(-64000, -64000, 10)).toEqual([eNeg]);
    expect(hash.query(64000, 64000, 10)).toEqual([ePos]);

    hash.remove(eNeg);
    expect(hash.cellCount).toBe(1);
    expect(hash.query(64000, 64000, 10)).toEqual([ePos]);
  });
});
