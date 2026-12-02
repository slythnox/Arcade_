import { describe, it, expect } from "vitest";
import {
  AABB,
  circleIntersectsAABB,
  circleIntersectsCircle,
  sweptAABB,
  segmentIntersectsSegment,
  pointInPolygon,
  raycastGrid,
} from "../../core/math/geometry";
import type { Circle } from "../../core/types/geometry";

describe("Geometry", () => {
  describe("AABB", () => {
    it("containsPoint edge cases", () => {
      const box = new AABB(0, 0, 10, 10);
      expect(box.containsPoint({ x: 5, y: 5 })).toBe(true);
      expect(box.containsPoint({ x: 0, y: 5 })).toBe(true);
      expect(box.containsPoint({ x: 10, y: 10 })).toBe(true);
      expect(box.containsPoint({ x: -1, y: 5 })).toBe(false);
      expect(box.containsPoint({ x: 5, y: 11 })).toBe(false);
    });

    it("intersectsAABB", () => {
      const box1 = new AABB(0, 0, 10, 10);
      const box2 = new AABB(5, 5, 10, 10); // Overlapping
      const box3 = new AABB(10, 0, 10, 10); // Touching edges
      const box4 = new AABB(11, 0, 10, 10); // Separated

      expect(box1.intersectsAABB(box2)).toBe(true);
      expect(box1.intersectsAABB(box3)).toBe(false);
      expect(box1.intersectsAABB(box4)).toBe(false);
    });
  });

  describe("Circle vs AABB", () => {
    it("normal directions", () => {
      const rect = new AABB(10, 10, 10, 10);
      
      // Circle on left
      const cLeft: Circle = { x: 5, y: 15, radius: 6 };
      let res = circleIntersectsAABB(cLeft, rect);
      expect(res.hit).toBe(true);
      expect(res.normal.x).toBeCloseTo(-1);
      expect(res.normal.y).toBeCloseTo(0);

      // Circle on right
      const cRight: Circle = { x: 25, y: 15, radius: 6 };
      res = circleIntersectsAABB(cRight, rect);
      expect(res.hit).toBe(true);
      expect(res.normal.x).toBeCloseTo(1);
      expect(res.normal.y).toBeCloseTo(0);

      // Circle above
      const cAbove: Circle = { x: 15, y: 5, radius: 6 };
      res = circleIntersectsAABB(cAbove, rect);
      expect(res.hit).toBe(true);
      expect(res.normal.x).toBeCloseTo(0);
      expect(res.normal.y).toBeCloseTo(-1);

      // Circle below
      const cBelow: Circle = { x: 15, y: 25, radius: 6 };
      res = circleIntersectsAABB(cBelow, rect);
      expect(res.hit).toBe(true);
      expect(res.normal.x).toBeCloseTo(0);
      expect(res.normal.y).toBeCloseTo(1);
    });

    it("penetration depth calculation", () => {
      const rect = new AABB(10, 10, 10, 10);
      const cLeft: Circle = { x: 8, y: 15, radius: 4 }; // overlaps by 2
      const res = circleIntersectsAABB(cLeft, rect);
      expect(res.hit).toBe(true);
      expect(res.penetration).toBeCloseTo(2);
    });
  });

  describe("Circle vs Circle", () => {
    it("touching and overlapping", () => {
      const c1: Circle = { x: 0, y: 0, radius: 5 };
      const c2: Circle = { x: 10, y: 0, radius: 5 }; // touching exactly
      const c3: Circle = { x: 8, y: 0, radius: 5 }; // overlapping

      expect(circleIntersectsCircle(c1, c2)).toBe(false);
      expect(circleIntersectsCircle(c1, c3)).toBe(true);
    });
  });

  describe("Swept AABB, Segments, Polygons & Grid Raycast", () => {
    it("detects continuous sweptAABB time-of-impact and prevents fast tunneling", () => {
      const ball = { x: 0, y: 10, width: 10, height: 10 };
      const thinWall = { x: 50, y: 0, width: 4, height: 40 };

      // Fast velocity (vx=100, dt=1) crosses x=50 at toi = (50 - 10)/100 = 0.4
      const hit = sweptAABB(ball, 100, 0, thinWall, 1);
      expect(hit.hit).toBe(true);
      expect(hit.toi).toBeCloseTo(0.4);
      expect(hit.normal.x).toBe(-1);
      expect(hit.normal.y).toBe(0);

      const miss = sweptAABB(ball, 20, 0, thinWall, 1);
      expect(miss.hit).toBe(false);
    });

    it("computes segmentIntersectsSegment intersection points accurately", () => {
      const cross = segmentIntersectsSegment({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 });
      expect(cross.hit).toBe(true);
      expect(cross.point!.x).toBeCloseTo(5);
      expect(cross.point!.y).toBeCloseTo(5);

      const parallel = segmentIntersectsSegment({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 5 }, { x: 10, y: 5 });
      expect(parallel.hit).toBe(false);
    });

    it("determines pointInPolygon cleanly including concave shapes", () => {
      const lShape = [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 40 },
        { x: 40, y: 40 },
        { x: 40, y: 100 },
        { x: 0, y: 100 },
      ];
      expect(pointInPolygon({ x: 20, y: 80 }, lShape)).toBe(true);
      expect(pointInPolygon({ x: 70, y: 70 }, lShape)).toBe(false);
    });

    it("traces raycastGrid DDA steps and surface normals cleanly", () => {
      const solid = (col: number, row: number) => col === 3 && row === 1;
      const hit = raycastGrid(15, 15, 1, 0, 200, solid, 10);
      expect(hit.hit).toBe(true);
      expect(hit.col).toBe(3);
      expect(hit.row).toBe(1);
      expect(hit.distance).toBeCloseTo(15);
      expect(hit.normal).toEqual({ x: -1, y: 0 });
    });
  });
});
