import { describe, it, expect } from "vitest";
import { SlidingPuzzleGame } from "@/games/slidingPuzzle/SlidingPuzzleGame";
import { createMockContext } from "../helpers/mockContext";

describe("Sliding Puzzle — Pointer Start, Determinism & Win Outcome", () => {
  it("starts from menu deterministically, slides tiles, and ends session as won when solved", () => {
    const g1 = new SlidingPuzzleGame();
    const g2 = new SlidingPuzzleGame();
    const ctx1 = createMockContext(15);
    const ctx2 = createMockContext(15);
    g1.init(ctx1);
    g2.init(ctx2);

    // Click 3x3 preset button at x=180, y=380
    (ctx1.input.getPointer as any).mockReturnValueOnce({
      x: 180, y: 380, isDown: true, justPressed: true, justReleased: false, button: 0, isInside: true,
    });
    g1.update(1 / 60);

    g2.handleInput("MOVE_LEFT", true);
    g2.handleInput("CONFIRM", true);

    expect((g1 as any).size).toBe(3);
    expect((g2 as any).size).toBe(3);
    expect((g1 as any).grid).toEqual((g2 as any).grid);
    expect(g1.getTelemetry().length).toBeGreaterThan(0);

    // Set solved board 1 move away and slide last tile into place
    (g1 as any).grid = [
      [1, 2, 3],
      [4, 5, 6],
      [7, 0, 8],
    ];
    (g1 as any).emptyPos = { col: 1, row: 2 };
    (g1 as any).cursor = { col: 2, row: 2 };
    g1.handleInput("CONFIRM", true);
    for (let i = 0; i < 20; i++) g1.update(1 / 60);

    expect(ctx1.session.endSession).toHaveBeenCalledWith("won");
  });
});
