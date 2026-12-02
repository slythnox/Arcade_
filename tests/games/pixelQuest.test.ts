import { describe, it, expect } from "vitest";
import { PixelQuestGame } from "@/games/pixelQuest/PixelQuestGame";
import { createMockContext } from "../helpers/mockContext";

describe("Pixel Quest — Full Reset, Pause & Campaign Outcomes", () => {
  it("resets coins, powerups, and input cleanly and notifies session on loss/victory", () => {
    const ctx = createMockContext(42);
    const game = new PixelQuestGame();
    game.init(ctx);

    (game as any).coinsCollected = 12;
    (game as any).powerState = "fire";
    game.handleInput("MOVE_RIGHT", true);
    game.pause();
    expect((game as any).inputX).toBe(0);

    game.reset(42);
    expect((game as any).coinsCollected).toBe(0);
    expect((game as any).powerState).toBe("small");

    (game as any).lives = 1;
    (game as any).die(true);
    expect(ctx.session.endSession).toHaveBeenCalledWith("lost");

    const ctxWin = createMockContext(42);
    const winGame = new PixelQuestGame();
    winGame.init(ctxWin);
    (winGame as any).loadLevel(999);
    expect(ctxWin.session.endSession).toHaveBeenCalledWith("won");
  });
});
