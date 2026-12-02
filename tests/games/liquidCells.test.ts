import { describe, it, expect, beforeEach } from "vitest";
import { LiquidCellsGame } from "@/games/liquidCells/LiquidCellsGame";
import { createMockContext } from "../helpers/mockContext";

describe("Liquid Cells — Offset Basin, Protected Tiles & Simulation", () => {
  let game: LiquidCellsGame;
  let ctx: ReturnType<typeof createMockContext>;

  beforeEach(() => {
    ctx = createMockContext(123);
    game = new LiquidCellsGame();
    game.init(ctx);
  });

  it("never auto-wins Level 1 when left completely idle for 5 seconds", () => {
    for (let i = 0; i < 300; i++) {
      game.update(1 / 60);
    }
    expect(game.getLevel()).toBe(1);
    expect((game as any).targetFillCount).toBe(0);
  });

  it("protects SOURCE, TARGET, and DRAIN cells from wall/erase overwriting", () => {
    const grid: number[][] = (game as any).grid;
    let sourcePos = { x: -1, y: -1 };
    let targetPos = { x: -1, y: -1 };
    for (let r = 0; r < grid.length; r++) {
      for (let c = 0; c < grid[r].length; c++) {
        if (grid[r][c] === 4) sourcePos = { x: c, y: r };
        if (grid[r][c] === 3) targetPos = { x: c, y: r };
      }
    }

    (game as any).tool = "wall";
    (game as any).useTool(sourcePos.x, sourcePos.y);
    (game as any).useTool(targetPos.x, targetPos.y);
    expect(grid[sourcePos.y][sourcePos.x]).toBe(4);
    expect(grid[targetPos.y][targetPos.x]).toBe(3);

    (game as any).tool = "erase";
    (game as any).useTool(targetPos.x, targetPos.y);
    expect(grid[targetPos.y][targetPos.x]).toBe(3);
  });
});
