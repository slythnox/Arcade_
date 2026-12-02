import { describe, it, expect } from "vitest";
import { DonkeyClimbGame } from "@/games/donkeyClimb/DonkeyClimbGame";
import { createMockContext } from "../helpers/mockContext";

describe("Donkey Climb — Deterministic Progression & Campaign Victory", () => {
  it("advances smoothly between stages via update(dt) without setTimeout and ends campaign on Level 4", () => {
    const ctx = createMockContext(707);
    const game = new DonkeyClimbGame();
    game.init(ctx);

    (game as any).handleLevelVictory();
    expect((game as any).isWon).toBe(true);

    for (let i = 0; i < 130; i++) game.update(1 / 60);
    expect(game.getLevel()).toBe(2);

    // Clearing Level 4 ends session as won
    (game as any).level = 4;
    (game as any).setupLevel(4);
    (game as any).handleLevelVictory();
    expect(ctx.session.endSession).toHaveBeenCalledWith("won");
  });
});
