import { describe, it, expect } from "vitest";
import { BrickStackGame } from "@/games/brickStack/BrickStackGame";
import { createMockContext, createMockRenderer } from "../helpers/mockContext";

describe("Brick Stack — Perfect Lock, Miss Loss & Restart", () => {
  it("rewards perfect lock combos and resets cleanly on SPACE after game-over", () => {
    const ctx = createMockContext(333);
    const game = new BrickStackGame();
    game.init(ctx);

    // Align perfectly with base layer (x = 180)
    (game as any).currentX = 180;
    game.handleInput("ACTION_PRIMARY", true);
    expect(game.getScore()).toBe(500);
    expect(game.getLevel()).toBe(2);

    // Total miss (past right edge 180 + 240 = 420)
    (game as any).currentX = 430;
    game.handleInput("ACTION_PRIMARY", true);
    expect(ctx.session.outcome).toBe("lost");

    // SPACE resets cleanly on game over
    game.handleInput("ACTION_PRIMARY", true);
    expect(game.getScore()).toBe(0);
    expect(game.getLevel()).toBe(1);
    game.render(createMockRenderer());
    game.destroy();
  });
});
