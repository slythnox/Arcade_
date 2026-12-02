import { describe, it, expect } from "vitest";
import { BreakoutGame } from "@/games/breakout/BreakoutGame";
import { createMockContext, createMockRenderer } from "../helpers/mockContext";

describe("Breakout — Ball Launch, Pause Hygiene & Loss Outcome", () => {
  it("clears paddleMoveDir on pause and ends session as lost at 0 lives", () => {
    const ctx = createMockContext(111);
    const game = new BreakoutGame();
    game.init(ctx);

    game.handleInput("MOVE_RIGHT", true);
    game.pause();
    expect((game as any).paddleMoveDir).toBe(0);
    game.resume();

    game.handleInput("ACTION_PRIMARY", true);
    expect((game as any).ballAttached).toBe(false);

    (game as any).lives = 1;
    (game as any).ballPos.y = 700;
    game.update(1 / 60);
    expect(ctx.session.outcome).toBe("lost");
    game.render(createMockRenderer());
    game.destroy();
  });
});
