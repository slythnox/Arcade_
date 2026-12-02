import { describe, it, expect } from "vitest";
import { ReversiGame } from "@/games/reversi/ReversiGame";
import { createMockContext } from "../helpers/mockContext";

describe("Reversi — Pointer Placement & End Session", () => {
  it("places discs on valid cells via pointer and reports endSession on completion", () => {
    const game = new ReversiGame();
    const ctx = createMockContext(888);
    game.init(ctx);
    expect(game.getTelemetry().length).toBeGreaterThan(0);

    // Valid opening move for Black (player 1): row 2, col 3
    const offX = Math.floor((600 - 8 * 62) / 2);
    const offY = 110;
    (ctx.input.getPointer as any).mockReturnValueOnce({
      x: offX + 3 * 62 + 20, y: offY + 2 * 62 + 20, isDown: true, justPressed: true, justReleased: false, button: 0, isInside: true,
    });
    game.update(1 / 60);
    expect((game as any).board[2][3]).toBe(1);

    // Trigger end game directly with player advantage -> won
    (game as any).board = Array.from({ length: 8 }, () => Array(8).fill(1));
    (game as any).board[0][0] = 2;
    (game as any).checkEndGame();
    expect(ctx.session.endSession).toHaveBeenCalledWith("won");
  });
});
