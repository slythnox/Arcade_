import { describe, it, expect } from "vitest";
import { PipeConnectGame } from "@/games/pipeConnect/PipeConnectGame";
import { createMockContext } from "../helpers/mockContext";

describe("Pipe Connect — Constructive Solvability & Click-to-Rotate", () => {
  it("generates unsolved starting boards with valid openings across 50 seeds", () => {
    const ctx = createMockContext(1);
    const game = new PipeConnectGame();
    game.init(ctx);

    for (let seed = 1; seed <= 50; seed++) {
      game.reset(seed * 97);
      const grid = (game as any).grid;
      expect((game as any).isWon).toBe(false);
      // Source (0,0) and sink (5,5) must each have at least one opening
      expect(grid[0][0].openings.some(Boolean)).toBe(true);
      expect(grid[5][5].openings.some(Boolean)).toBe(true);
    }
  });

  it("rotates clicked tiles via pointer input and protects locked terminals", () => {
    const ctx = createMockContext(42);
    const game = new PipeConnectGame();
    game.init(ctx);

    const grid = (game as any).grid;
    const beforeSource = [...grid[0][0].openings];
    // offX = 60, offY = 110, cellSize = 80 -> (0,0) is at (100, 150)
    (ctx.input.getPointer as any).mockReturnValueOnce({
      x: 100,
      y: 150,
      isDown: true,
      justPressed: true,
      justReleased: false,
      button: 0,
      isInside: true,
    });
    game.update(1 / 60);
    expect(grid[0][0].openings).toEqual(beforeSource);

    // Tile (1, 1) at (180, 230) must rotate when clicked
    const beforeTile = [...grid[1][1].openings];
    (ctx.input.getPointer as any).mockReturnValueOnce({
      x: 180,
      y: 230,
      isDown: true,
      justPressed: true,
      justReleased: false,
      button: 0,
      isInside: true,
    });
    game.update(1 / 60);
    expect((game as any).moves).toBe(1);
    expect(grid[1][1].openings).toEqual([beforeTile[3], beforeTile[0], beforeTile[1], beforeTile[2]]);
  });
});
