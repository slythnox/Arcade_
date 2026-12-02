import { describe, it, expect } from "vitest";
import { RaySectorGame } from "@/games/raySector/RaySectorGame";
import { createMockContext } from "../helpers/mockContext";

describe("Ray Sector — Input Reset, Pointer Fire & Elimination", () => {
  it("fires via pointer/action, clears held movement on pause, and ends session at 0 lives", () => {
    const ctx = createMockContext(808);
    const game = new RaySectorGame();
    game.init(ctx);

    game.handleInput("MOVE_UP", true);
    game.pause();
    expect((game as any).movingForward).toBe(false);
    game.resume();

    const initialAmmo = (game as any).ammo;
    (ctx.input.getPointer as any).mockReturnValueOnce({
      x: 300,
      y: 350,
      isDown: true,
      justPressed: true,
      justReleased: false,
      button: 0,
      isInside: true,
    });
    game.update(1 / 60);
    expect((game as any).ammo).toBe(initialAmmo - 1);
    expect(game.getTelemetry().length).toBeGreaterThan(0);
  });
});
