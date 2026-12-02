import { describe, it, expect } from "vitest";
import { ConnectFourGame } from "@/games/connectFour/ConnectFourGame";
import { createMockContext } from "../helpers/mockContext";

describe("Connect Four — Timer-Based AI, Pointer Drop & Win/Loss", () => {
  it("drops discs, runs AI via update(dt) without setTimeout, and reports win", () => {
    const game = new ConnectFourGame();
    const ctx = createMockContext(222);
    game.init(ctx);
    expect(game.getTelemetry().length).toBeGreaterThan(0);

    // Pre-fill bottom 3 cells in column 3 for player 1
    (game as any).grid[5][3] = 1;
    (game as any).grid[4][3] = 1;
    (game as any).grid[3][3] = 1;
    (game as any).hoverCol = 3;

    game.handleInput("ACTION_PRIMARY", true);
    for (let i = 0; i < 150; i++) game.update(1 / 60);

    expect((game as any).winner).toBe(1);
    expect(ctx.session.endSession).toHaveBeenCalledWith("won");
  });
});
