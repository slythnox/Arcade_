import { describe, it, expect, vi } from "vitest";
import { TimerManager } from "@/engine/time/TimerManager";
import { TweenManager } from "@/engine/time/TweenManager";
import { easeOutQuad } from "@/core/math/easing";

describe("TimerManager — fixed-timestep deterministic timers", () => {
  it("fires after() once after elapsed dt and cleans up", () => {
    const timers = new TimerManager();
    const cb = vi.fn();

    timers.after(0.5, cb);
    expect(timers.getActiveCount()).toBe(1);

    timers.update(0.25);
    expect(cb).not.toHaveBeenCalled();

    timers.update(0.25);
    expect(cb).toHaveBeenCalledTimes(1);
    expect(timers.getActiveCount()).toBe(0);

    timers.update(1.0);
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it("fires every() repeatedly and supports cancel() & clear()", () => {
    const timers = new TimerManager();
    const tick = vi.fn();
    const id = timers.every(0.1, tick);

    timers.update(0.35);
    expect(tick).toHaveBeenCalledTimes(3);

    expect(timers.cancel(id)).toBe(true);
    timers.update(0.5);
    expect(tick).toHaveBeenCalledTimes(3);

    timers.after(1.0, tick);
    timers.clear();
    expect(timers.getActiveCount()).toBe(0);
  });
});

describe("TweenManager — deterministic eased property interpolation", () => {
  it("interpolates properties over fixed ticks and triggers onComplete", () => {
    const tweens = new TweenManager();
    const box = { x: 0, y: 100 };
    const done = vi.fn();

    tweens.to(box, { x: 100, y: 200 }, 1.0, easeOutQuad, done);
    expect(tweens.getActiveCount()).toBe(1);

    tweens.update(0.5); // easeOutQuad(0.5) = 0.75
    expect(box.x).toBeCloseTo(75);
    expect(box.y).toBeCloseTo(175);
    expect(done).not.toHaveBeenCalled();

    tweens.update(0.5);
    expect(box.x).toBe(100);
    expect(box.y).toBe(200);
    expect(done).toHaveBeenCalledTimes(1);
    expect(tweens.getActiveCount()).toBe(0);
  });

  it("handles zero duration and cancel()/clear() cleanly", () => {
    const tweens = new TweenManager();
    const obj = { alpha: 0 };
    const done = vi.fn();

    tweens.to(obj, { alpha: 1 }, 0, undefined, done);
    expect(obj.alpha).toBe(1);
    expect(done).toHaveBeenCalledTimes(1);

    const id = tweens.to(obj, { alpha: 0 }, 2.0);
    expect(tweens.cancel(id)).toBe(true);
    tweens.update(1.0);
    expect(obj.alpha).toBe(1);
  });
});
