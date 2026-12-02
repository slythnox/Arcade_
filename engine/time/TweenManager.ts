import { easeLinear } from "../../core/math/easing";

export type EasingFunction = (t: number) => number;

interface ActiveTween {
  id: number;
  target: Record<string, number>;
  keys: string[];
  starts: number[];
  ends: number[];
  duration: number;
  elapsed: number;
  easing: EasingFunction;
  onComplete?: () => void;
  cancelled: boolean;
}

/**
 * Deterministic fixed-timestep tween manager built atop core/math/easing.ts.
 */
export class TweenManager {
  private nextId: number = 1;
  private tweens: ActiveTween[] = [];

  public to<T extends Record<string, any>>(
    target: T,
    props: Partial<{ [K in keyof T]: number }>,
    durationSec: number,
    easing: EasingFunction = easeLinear,
    onComplete?: () => void
  ): number {
    const id = this.nextId++;
    const keys: string[] = [];
    const starts: number[] = [];
    const ends: number[] = [];

    for (const [key, endVal] of Object.entries(props)) {
      if (typeof endVal === "number" && Number.isFinite(endVal)) {
        const startVal = typeof target[key] === "number" ? target[key] : 0;
        keys.push(key);
        starts.push(startVal);
        ends.push(endVal);
      }
    }

    if (durationSec <= 0) {
      for (let i = 0; i < keys.length; i++) {
        (target as Record<string, number>)[keys[i]] = ends[i];
      }
      onComplete?.();
      return id;
    }

    this.tweens.push({
      id,
      target: target as Record<string, number>,
      keys,
      starts,
      ends,
      duration: durationSec,
      elapsed: 0,
      easing,
      onComplete,
      cancelled: false,
    });
    return id;
  }

  public cancel(id: number): boolean {
    const tween = this.tweens.find((tw) => tw.id === id && !tw.cancelled);
    if (!tween) return false;
    tween.cancelled = true;
    return true;
  }

  public update(dt: number): void {
    if (dt <= 0 || this.tweens.length === 0) return;

    const count = this.tweens.length;
    for (let i = 0; i < count; i++) {
      const tw = this.tweens[i];
      if (tw.cancelled) continue;

      tw.elapsed = Math.min(tw.duration, tw.elapsed + dt);
      const rawT = tw.elapsed / tw.duration;
      const easedT = tw.easing(rawT);

      for (let k = 0; k < tw.keys.length; k++) {
        tw.target[tw.keys[k]] = tw.starts[k] + (tw.ends[k] - tw.starts[k]) * easedT;
      }

      if (tw.elapsed >= tw.duration) {
        tw.cancelled = true;
        tw.onComplete?.();
      }
    }

    for (let i = this.tweens.length - 1; i >= 0; i--) {
      if (this.tweens[i].cancelled) {
        this.tweens.splice(i, 1);
      }
    }
  }

  public clear(): void {
    for (const tw of this.tweens) {
      tw.cancelled = true;
    }
    this.tweens.length = 0;
  }

  public getActiveCount(): number {
    return this.tweens.filter((tw) => !tw.cancelled).length;
  }
}
