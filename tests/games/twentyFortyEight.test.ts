import { describe, it, expect } from "vitest";
import { TwentyFortyEightGame } from "@/games/twentyFortyEight/TwentyFortyEightGame";
import { createMockContext } from "../helpers/mockContext";

describe("2048 — Determinism, Telemetries & Win/Loss Outcomes", () => {
  it("spawns identically with same seed, supports restart after win/loss, and emits endSession", () => {
    const g1 = new TwentyFortyEightGame();
    const g2 = new TwentyFortyEightGame();
    const ctx1 = createMockContext(2048);
    const ctx2 = createMockContext(2048);
    g1.init(ctx1);
    g2.init(ctx2);

    expect((g1 as any).grid).toEqual((g2 as any).grid);
    expect(g1.getTelemetry().length).toBeGreaterThan(0);

    // Trigger game-over via full unmergeable board
    (g1 as any).grid = [
      [2, 4, 2, 4],
      [4, 2, 4, 2],
      [2, 4, 2, 4],
      [4, 2, 4, 2],
    ];
    (g1 as any).checkGameOver();
    expect(ctx1.session.endSession).toHaveBeenCalledWith("lost");

    // Restart after game over should reset state cleanly
    g1.handleInput("RESTART", true);
    expect((g1 as any).gameOver).toBe(false);
    expect(g1.getScore()).toBe(0);
  });

  it("calls endSession('won') when merging to 2048", () => {
    const game = new TwentyFortyEightGame();
    const ctx = createMockContext(42);
    game.init(ctx);
    (game as any).grid = [
      [1024, 1024, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ];
    game.handleInput("MOVE_LEFT", true);
    expect((game as any).isWon).toBe(true);
    expect(ctx.session.endSession).toHaveBeenCalledWith("won");
  });
});
