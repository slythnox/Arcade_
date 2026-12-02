import { describe, it, expect } from "vitest";
import { SudokuGame } from "@/games/sudoku/SudokuGame";
import { createMockContext } from "../helpers/mockContext";

describe("Sudoku — Real Puzzle Permutations, Notes & Win/Loss Outcomes", () => {
  it("generates distinct permuted solutions across seeds, supports notes & win/loss", () => {
    const g1 = new SudokuGame();
    const g2 = new SudokuGame();
    const ctx1 = createMockContext(11);
    const ctx2 = createMockContext(999);
    g1.init(ctx1);
    g2.init(ctx2);

    expect((g1 as any).solution).not.toEqual((g2 as any).solution);
    expect(g1.getTelemetry().length).toBeGreaterThan(0);

    // Pencil marks mode
    g1.handleInput("ACTION_SECONDARY", true);
    expect((g1 as any).notesMode).toBe(true);
    g1.placeDigit(4);
    const { row, col } = (g1 as any).cursor;
    expect((g1 as any).pencilMarks[row][col].has(4)).toBe(true);
    g1.handleInput("ACTION_SECONDARY", true);

    // Solving all empty cells calls endSession("won")
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        (g1 as any).playerGrid[r][c] = (g1 as any).solution[r][c];
      }
    }
    (g1 as any).checkWin();
    expect(ctx1.session.endSession).toHaveBeenCalledWith("won");

    // 5 wrong entries trigger endSession("lost")
    for (let i = 0; i < 5; i++) {
      const { row: r, col: c } = (g2 as any).cursor;
      const wrong = ((g2 as any).solution[r][c] % 9) + 1;
      g2.placeDigit(wrong);
    }
    expect(ctx2.session.endSession).toHaveBeenCalledWith("lost");
  });
});
