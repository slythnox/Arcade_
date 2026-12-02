interface ScheduledTimer {
  id: number;
  remaining: number;
  interval: number | null;
  callback: () => void;
  cancelled: boolean;
}

/**
 * Deterministic tick-driven timer scheduler.
 * Advances exclusively inside fixed GameEngine update(dt) ticks so timers pause and reset cleanly.
 */
export class TimerManager {
  private nextId: number = 1;
  private timers: ScheduledTimer[] = [];

  public after(delaySec: number, callback: () => void): number {
    const id = this.nextId++;
    this.timers.push({
      id,
      remaining: Math.max(0, delaySec),
      interval: null,
      callback,
      cancelled: false,
    });
    return id;
  }

  public every(intervalSec: number, callback: () => void): number {
    const safeInterval = Math.max(1e-4, intervalSec);
    const id = this.nextId++;
    this.timers.push({
      id,
      remaining: safeInterval,
      interval: safeInterval,
      callback,
      cancelled: false,
    });
    return id;
  }

  public cancel(id: number): boolean {
    const timer = this.timers.find((t) => t.id === id && !t.cancelled);
    if (!timer) return false;
    timer.cancelled = true;
    return true;
  }

  public update(dt: number): void {
    if (dt <= 0 || this.timers.length === 0) return;

    // Iterate over a snapshot index bound so timers added during callbacks start next tick
    const count = this.timers.length;
    for (let i = 0; i < count; i++) {
      const timer = this.timers[i];
      if (timer.cancelled) continue;

      timer.remaining -= dt;
      if (timer.interval !== null) {
        while (!timer.cancelled && timer.remaining <= 0) {
          timer.remaining += timer.interval;
          timer.callback();
        }
      } else if (timer.remaining <= 0) {
        timer.cancelled = true;
        timer.callback();
      }
    }

    for (let i = this.timers.length - 1; i >= 0; i--) {
      if (this.timers[i].cancelled) {
        this.timers.splice(i, 1);
      }
    }
  }

  public clear(): void {
    for (const timer of this.timers) {
      timer.cancelled = true;
    }
    this.timers.length = 0;
  }

  public getActiveCount(): number {
    return this.timers.filter((t) => !t.cancelled).length;
  }
}
