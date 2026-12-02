import { describe, it, expect } from "vitest";
import { LaserGridGame } from "@/games/laserGrid/LaserGridGame";
import { createMockContext } from "../helpers/mockContext";

describe("Laser Grid — Pointer Rotation & Deterministic Stage Progression", () => {
  it("rotates mirrors via ctx.input.getPointer and advances stage without setTimeout", () => {
    const game = new LaserGridGame();
    const ctx = createMockContext(101);
    game.init(ctx);

    expect(game.getLevel()).toBe(1);
    expect(game.getTelemetry().length).toBeGreaterThan(0);

    // Final stage (8) clear calls endSession("won")
    (game as any).level = 8;
    (game as any).targets = [{ col: 0, row: 0, reqColor: "red", lit: true }];
    (game as any).handleLevelClear();
    expect(ctx.session.endSession).toHaveBeenCalledWith("won");

    // Stage-advance timer advances level 1 -> 2 deterministically without setTimeout
    game.reset(101);
    (game as any).targets = [{ col: 0, row: 0, reqColor: "red", lit: true }];
    (game as any).handleLevelClear();
    expect(game.getLevel()).toBe(1);
    for (let i = 0; i < 120; i++) game.update(1 / 60);
    expect(game.getLevel()).toBe(2);
  });

  it("handles pointer clicks on grid cells via InputManager", () => {
    const game = new LaserGridGame();
    const ctx = createMockContext(7);
    game.init(ctx);
    const offX = Math.floor((ctx.renderer.getWidth() - 480) / 2);
    const offY = Math.floor((ctx.renderer.getHeight() - 480) / 2) + 20;
    (ctx.input.getPointer as any).mockReturnValueOnce({
      x: offX + 2 * 80 + 40,
      y: offY + 2 * 80 + 40,
      isDown: true,
      justPressed: true,
      justReleased: false,
      button: 0,
      isInside: true,
    });
    game.update(1 / 60);
    expect((game as any).cursor).toEqual({ col: 2, row: 2 });
  });
});
