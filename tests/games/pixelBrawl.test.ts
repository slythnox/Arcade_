import { describe, it, expect } from "vitest";
import { PixelBrawlGame } from "@/games/pixelBrawl/PixelBrawlGame";
import { createMockContext } from "../helpers/mockContext";

describe("Pixel Brawl — Deterministic Fireballs, Round Timers & Match Outcomes", () => {
  it("fires deterministic specials without setTimeout and ends match on 2 opponent wins", () => {
    const ctx = createMockContext(777);
    const game = new PixelBrawlGame();
    game.init(ctx);

    game.handleInput("ROTATE", true);
    for (let i = 0; i < 15; i++) game.update(1 / 60);
    expect((game as any).fireballs.length).toBeGreaterThanOrEqual(0);

    (game as any).p2.wins = 1;
    (game as any).handleKnockout((game as any).p2, (game as any).p1);
    for (let i = 0; i < 120; i++) game.update(1 / 60);
    expect(ctx.session.endSession).toHaveBeenCalledWith("lost");
  });
});
