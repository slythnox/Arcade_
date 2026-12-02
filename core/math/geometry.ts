import type { Rectangle, Circle, Point2D} from "../types/geometry";
import { Vector2 } from "./vector";
import { clamp } from "../utils";

/**
 * Axis-Aligned Bounding Box (AABB) & Geometric Intersection Tests.
 */
export class AABB implements Rectangle {
  public x: number;
  public y: number;
  public width: number;
  public height: number;

  constructor(x: number, y: number, width: number, height: number) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
  }

  get minX(): number {
    return this.x;
  }
  get maxX(): number {
    return this.x + this.width;
  }
  get minY(): number {
    return this.y;
  }
  get maxY(): number {
    return this.y + this.height;
  }
  get center(): Point2D {
    return { x: this.x + this.width / 2, y: this.y + this.height / 2 };
  }

  public intersectsAABB(other: Rectangle): boolean {
    return (
      this.x < other.x + other.width &&
      this.x + this.width > other.x &&
      this.y < other.y + other.height &&
      this.y + this.height > other.y
    );
  }

  public containsPoint(p: Point2D): boolean {
    return (
      p.x >= this.x &&
      p.x <= this.x + this.width &&
      p.y >= this.y &&
      p.y <= this.y + this.height
    );
  }

  public intersectsCircle(circle: Circle): boolean {
    // Find closest point on AABB to circle center
    const closestX = clamp(circle.x, this.minX, this.maxX);
    const closestY = clamp(circle.y, this.minY, this.maxY);

    const dx = circle.x - closestX;
    const dy = circle.y - closestY;
    return dx * dx + dy * dy < circle.radius * circle.radius;
  }
}

/**
 * Circle-to-Circle collision check.
 */
export function circleIntersectsCircle(c1: Circle, c2: Circle): boolean {
  const dx = c1.x - c2.x;
  const dy = c1.y - c2.y;
  const rSum = c1.radius + c2.radius;
  return dx * dx + dy * dy < rSum * rSum;
}

/**
 * Circle-to-AABB collision check with contact normal resolution.
 */
export function circleIntersectsAABB(
  circle: Circle,
  rect: Rectangle
): { hit: boolean; normal: Vector2; penetration: number } {
  const closestX = clamp(circle.x, rect.x, rect.x + rect.width);
  const closestY = clamp(circle.y, rect.y, rect.y + rect.height);

  const dx = circle.x - closestX;
  const dy = circle.y - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq >= circle.radius * circle.radius) {
    return { hit: false, normal: Vector2.zero(), penetration: 0 };
  }

  const dist = Math.sqrt(distSq);
  if (dist === 0) {
    // Circle center is inside rectangle
    return { hit: true, normal: Vector2.up(), penetration: circle.radius };
  }

  return {
    hit: true,
    normal: new Vector2(dx / dist, dy / dist),
    penetration: circle.radius - dist,
  };
}

/**
 * Continuous Swept AABB-vs-AABB time-of-impact check along velocity (vx * dt, vy * dt).
 * Returns hit flag, normalized entry time toi in [0, 1], and surface contact normal.
 */
export function sweptAABB(
  moving: Rectangle,
  vx: number,
  vy: number,
  target: Rectangle,
  dt: number = 1
): { hit: boolean; toi: number; normal: Vector2 } {
  const dx = vx * dt;
  const dy = vy * dt;

  // Handle already overlapping case
  if (
    moving.x < target.x + target.width &&
    moving.x + moving.width > target.x &&
    moving.y < target.y + target.height &&
    moving.y + moving.height > target.y
  ) {
    return { hit: true, toi: 0, normal: Vector2.zero() };
  }

  let xInvEntry: number;
  let xInvExit: number;
  if (dx > 0) {
    xInvEntry = target.x - (moving.x + moving.width);
    xInvExit = target.x + target.width - moving.x;
  } else {
    xInvEntry = target.x + target.width - moving.x;
    xInvExit = target.x - (moving.x + moving.width);
  }

  let yInvEntry: number;
  let yInvExit: number;
  if (dy > 0) {
    yInvEntry = target.y - (moving.y + moving.height);
    yInvExit = target.y + target.height - moving.y;
  } else {
    yInvEntry = target.y + target.height - moving.y;
    yInvExit = target.y - (moving.y + moving.height);
  }

  const xEntry = dx === 0 ? (moving.x + moving.width <= target.x || moving.x >= target.x + target.width ? Infinity : -Infinity) : xInvEntry / dx;
  const xExit = dx === 0 ? (moving.x + moving.width <= target.x || moving.x >= target.x + target.width ? -Infinity : Infinity) : xInvExit / dx;
  const yEntry = dy === 0 ? (moving.y + moving.height <= target.y || moving.y >= target.y + target.height ? Infinity : -Infinity) : yInvEntry / dy;
  const yExit = dy === 0 ? (moving.y + moving.height <= target.y || moving.y >= target.y + target.height ? -Infinity : Infinity) : yInvExit / dy;

  const entryTime = Math.max(xEntry, yEntry);
  const exitTime = Math.min(xExit, yExit);

  if (entryTime > exitTime || (xEntry < 0 && yEntry < 0) || entryTime > 1 || entryTime < 0) {
    return { hit: false, toi: 1, normal: Vector2.zero() };
  }

  if (xEntry > yEntry) {
    return { hit: true, toi: entryTime, normal: new Vector2(dx > 0 ? -1 : 1, 0) };
  }
  return { hit: true, toi: entryTime, normal: new Vector2(0, dy > 0 ? -1 : 1) };
}

/**
 * 2D line-segment intersection test.
 */
export function segmentIntersectsSegment(
  a1: Point2D,
  a2: Point2D,
  b1: Point2D,
  b2: Point2D
): { hit: boolean; point: Point2D | null; t: number } {
  const rX = a2.x - a1.x;
  const rY = a2.y - a1.y;
  const sX = b2.x - b1.x;
  const sY = b2.y - b1.y;

  const denom = rX * sY - rY * sX;
  if (Math.abs(denom) < 1e-10) {
    return { hit: false, point: null, t: 1 };
  }

  const qpx = b1.x - a1.x;
  const qpy = b1.y - a1.y;
  const t = (qpx * sY - qpy * sX) / denom;
  const u = (qpx * rY - qpy * rX) / denom;

  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return {
      hit: true,
      point: { x: a1.x + t * rX, y: a1.y + t * rY },
      t,
    };
  }

  return { hit: false, point: null, t: 1 };
}

/**
 * Ray-casting point-in-polygon check (handles concave polygons).
 */
export function pointInPolygon(point: Point2D, polygon: ReadonlyArray<Point2D>): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersects = yi > point.y !== yj > point.y && point.x < ((xj - xi) * (point.y - yi)) / (yj - yi) + xi;
    if (intersects) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Fast DDA grid raycaster in world units.
 */
export function raycastGrid(
  originX: number,
  originY: number,
  dirX: number,
  dirY: number,
  maxDist: number,
  isSolid: (col: number, row: number) => boolean,
  cellSize: number = 1
): { hit: boolean; distance: number; col: number; row: number; point: Point2D; normal: Point2D } {
  const len = Math.hypot(dirX, dirY);
  if (len === 0 || maxDist <= 0 || cellSize <= 0) {
    return {
      hit: false,
      distance: 0,
      col: Math.floor(originX / (cellSize || 1)),
      row: Math.floor(originY / (cellSize || 1)),
      point: { x: originX, y: originY },
      normal: { x: 0, y: 0 },
    };
  }

  const dx = dirX / len;
  const dy = dirY / len;

  let col = Math.floor(originX / cellSize);
  let row = Math.floor(originY / cellSize);

  const stepX = dx >= 0 ? 1 : -1;
  const stepY = dy >= 0 ? 1 : -1;

  const tDeltaX = dx === 0 ? Infinity : Math.abs(cellSize / dx);
  const tDeltaY = dy === 0 ? Infinity : Math.abs(cellSize / dy);

  const nextBoundaryX = (col + (dx >= 0 ? 1 : 0)) * cellSize;
  const nextBoundaryY = (row + (dy >= 0 ? 1 : 0)) * cellSize;

  let tMaxX = dx === 0 ? Infinity : Math.abs((nextBoundaryX - originX) / dx);
  let tMaxY = dy === 0 ? Infinity : Math.abs((nextBoundaryY - originY) / dy);

  if (isSolid(col, row)) {
    return {
      hit: true,
      distance: 0,
      col,
      row,
      point: { x: originX, y: originY },
      normal: { x: 0, y: 0 },
    };
  }

  let dist = 0;
  let lastNormalX = 0;
  let lastNormalY = 0;

  while (dist <= maxDist) {
    if (tMaxX < tMaxY) {
      dist = tMaxX;
      tMaxX += tDeltaX;
      col += stepX;
      lastNormalX = -stepX;
      lastNormalY = 0;
    } else {
      dist = tMaxY;
      tMaxY += tDeltaY;
      row += stepY;
      lastNormalX = 0;
      lastNormalY = -stepY;
    }

    if (dist > maxDist) break;

    if (isSolid(col, row)) {
      return {
        hit: true,
        distance: dist,
        col,
        row,
        point: { x: originX + dx * dist, y: originY + dy * dist },
        normal: { x: lastNormalX, y: lastNormalY },
      };
    }
  }

  return {
    hit: false,
    distance: maxDist,
    col,
    row,
    point: { x: originX + dx * maxDist, y: originY + dy * maxDist },
    normal: { x: 0, y: 0 },
  };
}
