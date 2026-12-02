import { describe, it, expect } from "vitest";
import { LightsOutGame } from "@/games/lightsOut/LightsOutGame";
import { createMockContext } from "../helpers/mockContext";

describe("Lights Out — Guaranteed Non-Solved Start & Multi-Stage Constraints", () => {
  it("never starts pre-solved across seeds, advances stages, and calls endSession('won')", () => {
    for (const seed of [1, 7, 42, 999, 2026]) {
      const g = new LightsOutGame();
      g.init(createMockContext(seed));
      expect((g as any).countLit()).toBeGreaterThan(0);
    }

    const game = new LightsOutGame();
    const ctx = createMockContext(42);
    game.init(ctx);
    expect(game.getTelemetry().length).toBeGreaterThan(0);

    // Clear stage 0 -> advances cleanly to stage 1 (toroidal wrap)
    (game as any).grid = Array.from({ length: 5 }, () => Array(5).fill(0));
    (game as any).checkWin();
    for (let i = 0; i < 120; i++) game.update(1 / 60);
    expect(game.getLevel()).toBe(2);

    // Clear final stage -> endSession("won")
    (game as any).loadStage(4);
    (game as any).grid = Array.from({ length: 6 }, () => Array(6).fill(0));
    (game as any).checkWin();
    expect(ctx.session.endSession).toHaveBeenCalledWith("won");
  });
});
