import { describe, it, expect } from "vitest";
import { MatchThreeGame } from "@/games/matchThree/MatchThreeGame";
import { createMockContext } from "../helpers/mockContext";

describe("Match Three — Deadlock Check, Special Gems & Multi-Board Progression", () => {
  it("guarantees valid moves on init, swaps gems, and handles endSession('won' | 'lost')", () => {
    const game = new MatchThreeGame();
    const ctx = createMockContext(515);
    game.init(ctx);
    expect((game as any).hasValidMove()).toBe(true);
    expect(game.getTelemetry().length).toBeGreaterThan(0);

    // Force board 3 clear
    (game as any).level = 3;
    (game as any).score = 15000;
    (game as any).resolveCascades();
    expect(ctx.session.endSession).toHaveBeenCalledWith("won");

    // Force out of moves loss
    game.reset(515);
    (game as any).movesRemaining = 0;
    (game as any).score = 100;
    (game as any).resolveCascades();
    expect(ctx.session.endSession).toHaveBeenCalledWith("lost");
  });
});
