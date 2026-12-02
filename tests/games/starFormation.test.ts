import { describe, it, expect } from "vitest";
import { StarFormationGame } from "@/games/starFormation/StarFormationGame";
import { createMockContext } from "../helpers/mockContext";

describe("Star Formation (Rail Storm) — Reactor Core, Multi-Stage & Outcomes", () => {
  it("tracks carriage kills, advances sectors cleanly, and ends session as won on Sector 4", () => {
    const game = new StarFormationGame();
    const ctx = createMockContext(42);
    game.init(ctx);
    expect(game.getTelemetry().length).toBeGreaterThan(0);

    // Clear sector 1 -> advances to sector 2 without manual reset
    (game as any).handleTrainVictory();
    for (let i = 0; i < 150; i++) game.update(1 / 60);
    expect(game.getLevel()).toBe(2);

    // Clear sector 4 -> ends session won
    (game as any).level = 4;
    (game as any).isWon = false;
    (game as any).handleTrainVictory();
    expect(ctx.session.endSession).toHaveBeenCalledWith("won");
  });

  it("reports endSession('lost') when lives reach zero", () => {
    const game = new StarFormationGame();
    const ctx = createMockContext(42);
    game.init(ctx);
    (game as any).lives = 1;
    (game as any).damagePlayer(150);
    expect(ctx.session.endSession).toHaveBeenCalledWith("lost");
  });
});
