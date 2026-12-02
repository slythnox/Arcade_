import type { Renderer } from "./Renderer";
import { RandomSource } from "../../core/math/random";

export interface CameraBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * 2D Viewport Camera with smooth follow, zoom, bounds clamping,
 * deterministic trauma-based shake, and world/screen coordinate transforms.
 */
export class Camera2D {
  public x: number;
  public y: number;
  public viewportWidth: number;
  public viewportHeight: number;

  private zoom: number = 1;
  private bounds: CameraBounds | null = null;
  private trauma: number = 0;
  private shakeDecayPerSec: number = 2.5;
  private maxShakeOffset: number = 12;
  private shakeOffsetX: number = 0;
  private shakeOffsetY: number = 0;
  private reducedMotion: boolean = false;
  private random: RandomSource;

  constructor(viewportWidth: number = 600, viewportHeight: number = 700, random?: RandomSource) {
    this.viewportWidth = Math.max(1, viewportWidth);
    this.viewportHeight = Math.max(1, viewportHeight);
    this.x = this.viewportWidth / 2;
    this.y = this.viewportHeight / 2;
    this.random = random ?? new RandomSource(1337);
  }

  public setRandom(random: RandomSource): void {
    this.random = random;
  }

  public setViewportSize(width: number, height: number): void {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    this.clampToBounds();
  }

  public setPosition(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.clampToBounds();
  }

  public follow(targetX: number, targetY: number, lerpFactor: number = 1): void {
    const t = Math.max(0, Math.min(1, lerpFactor));
    this.x += (targetX - this.x) * t;
    this.y += (targetY - this.y) * t;
    this.clampToBounds();
  }

  public setZoom(zoom: number): void {
    this.zoom = Math.max(0.1, zoom);
    this.clampToBounds();
  }

  public getZoom(): number {
    return this.zoom;
  }

  public setBounds(bounds: CameraBounds | null): void {
    this.bounds = bounds;
    this.clampToBounds();
  }

  public setReducedMotion(enabled: boolean): void {
    this.reducedMotion = enabled;
    if (enabled) {
      this.trauma = 0;
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
    }
  }

  public addShake(trauma: number): void {
    if (this.reducedMotion) return;
    this.trauma = Math.max(0, Math.min(1, this.trauma + Math.max(0, trauma)));
  }

  public getTrauma(): number {
    return this.trauma;
  }

  public update(dt: number): void {
    if (this.reducedMotion || this.trauma <= 0) {
      this.trauma = 0;
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
      return;
    }

    const shake = this.trauma * this.trauma;
    const magnitude = this.maxShakeOffset * shake;
    this.shakeOffsetX = (this.random.nextFloat() * 2 - 1) * magnitude;
    this.shakeOffsetY = (this.random.nextFloat() * 2 - 1) * magnitude;

    this.trauma = Math.max(0, this.trauma - this.shakeDecayPerSec * dt);
    if (this.trauma === 0) {
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
    }
  }

  public apply(renderer: Renderer): void {
    renderer.save();
    renderer.translate(this.viewportWidth / 2 + this.shakeOffsetX, this.viewportHeight / 2 + this.shakeOffsetY);
    if (this.zoom !== 1) {
      renderer.scale(this.zoom, this.zoom);
    }
    renderer.translate(-this.x, -this.y);
  }

  public reset(renderer: Renderer): void {
    renderer.restore();
  }

  public worldToScreen(wx: number, wy: number): { x: number; y: number } {
    return {
      x: (wx - this.x) * this.zoom + this.viewportWidth / 2 + this.shakeOffsetX,
      y: (wy - this.y) * this.zoom + this.viewportHeight / 2 + this.shakeOffsetY,
    };
  }

  public screenToWorld(sx: number, sy: number): { x: number; y: number } {
    return {
      x: (sx - this.viewportWidth / 2 - this.shakeOffsetX) / this.zoom + this.x,
      y: (sy - this.viewportHeight / 2 - this.shakeOffsetY) / this.zoom + this.y,
    };
  }

  public resetState(): void {
    this.x = this.viewportWidth / 2;
    this.y = this.viewportHeight / 2;
    this.zoom = 1;
    this.bounds = null;
    this.trauma = 0;
    this.shakeOffsetX = 0;
    this.shakeOffsetY = 0;
  }

  private clampToBounds(): void {
    if (!this.bounds) return;
    const halfViewW = this.viewportWidth / (2 * this.zoom);
    const halfViewH = this.viewportHeight / (2 * this.zoom);

    const minCenterX = this.bounds.minX + halfViewW;
    const maxCenterX = this.bounds.maxX - halfViewW;
    if (minCenterX <= maxCenterX) {
      this.x = Math.max(minCenterX, Math.min(maxCenterX, this.x));
    } else {
      this.x = (this.bounds.minX + this.bounds.maxX) / 2;
    }

    const minCenterY = this.bounds.minY + halfViewH;
    const maxCenterY = this.bounds.maxY - halfViewH;
    if (minCenterY <= maxCenterY) {
      this.y = Math.max(minCenterY, Math.min(maxCenterY, this.y));
    } else {
      this.y = (this.bounds.minY + this.bounds.maxY) / 2;
    }
  }
}
