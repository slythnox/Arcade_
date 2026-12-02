import { describe, it, expect } from "vitest";
import { PoolSimulatorGame } from "@/games/poolSimulator/PoolSimulatorGame";
import { createMockContext } from "../helpers/mockContext";

describe("Pool Simulator — Dt-Invariant Physics, Pointer Shot & Scratch Timer", () => {
  it("shoots via pointer drag release and handles scratch timer without setTimeout", () => {
    const game = new PoolSimulatorGame();
    const ctx = createMockContext(808);
    game.init(ctx);
    expect(game.getTelemetry().length).toBeGreaterThan(0);

    // Aim & fire via pointer drag start + hold + release
    (ctx.input.getPointer as any).mockReturnValueOnce({
      x: 300, y: 500, isDown: true, justPressed: true, justReleased: false, button: 0, isInside: true,
    });
    game.update(1 / 60);
    (ctx.input.getPointer as any).mockReturnValueOnce({
      x: 300, y: 600, isDown: true, justPressed: false, justReleased: false, button: 0, isInside: true,
    });
    game.update(1 / 60);
    (ctx.input.getPointer as any).mockReturnValueOnce({
      x: 300, y: 600, isDown: false, justPressed: false, justReleased: true, button: 0, isInside: true,
    });
    game.update(1 / 60);
    const cue = (game as any).balls.find((b: any) => b.isCue);
    expect(Math.hypot(cue.vel.x, cue.vel.y)).toBeGreaterThan(0);

    // Simulate scratch respawn timer deterministically via update(dt)
    cue.potted = true;
    cue.vel.x = 0;
    cue.vel.y = 0;
    (game as any).scratchTimer = 0.2;
    for (let i = 0; i < 20; i++) game.update(1 / 60);
    expect(cue.potted).toBe(false);
  });
});
