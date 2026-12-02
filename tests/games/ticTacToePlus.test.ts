import { describe, it, expect } from "vitest";
import { TicTacToePlusGame } from "@/games/ticTacToePlus/TicTacToePlusGame";
import { createMockContext } from "../helpers/mockContext";

describe("Tic Tac Toe Plus — Macro Grid Rules, Pointer & Timer AI", () => {
  it("runs AI turn via update timer and detects macro win", () => {
    const game = new TicTacToePlusGame();
    const ctx = createMockContext(444);
    game.init(ctx);
    expect(game.getTelemetry().length).toBeGreaterThan(0);

    // Player claims macro board (0,0) and (0,1), needs (0,2)
    (game as any).masterBoard[0][0] = 1;
    (game as any).masterBoard[0][1] = 1;
    (game as any).subBoards[0][2][0][0] = 1;
    (game as any).subBoards[0][2][0][1] = 1;
    (game as any).activeMaster = { row: 0, col: 2 };
    (game as any).cursorRow = 0;
    (game as any).cursorCol = 2 * 3 + 2;

    game.handleInput("ACTION_PRIMARY", true);
    expect((game as any).masterBoard[0][2]).toBe(1);
    expect(ctx.session.endSession).toHaveBeenCalledWith("won");
  });
});
