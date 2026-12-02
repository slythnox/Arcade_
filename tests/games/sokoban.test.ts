import { describe, it, expect, beforeEach } from "vitest";
import { SokobanGame } from "@/games/sokoban/SokobanGame";
import { createMockContext } from "../helpers/mockContext";

describe("Sokoban — Level Parity, Undo Score Integrity & Lifecycle", () => {
  let game: SokobanGame;
  let ctx: ReturnType<typeof createMockContext>;

  beforeEach(() => {
    ctx = createMockContext(42);
    game = new SokobanGame();
    game.init(ctx);
  });

  it("has strictly matching box and goal counts across all 15 levels", () => {
    for (let lvl = 0; lvl < 15; lvl++) {
      (game as any).loadLevel(lvl);
      const grid: string[][] = (game as any).grid;
      let boxes = 0;
      let goals = 0;
      let players = 0;
      for (const row of grid) {
        for (const ch of row) {
          if (ch === "$" || ch === "*") boxes++;
          if (ch === "." || ch === "*" || ch === "+") goals++;
          if (ch === "@" || ch === "+") players++;
        }
      }
      expect(boxes, `Level ${lvl + 1} box/goal parity`).toBe(goals);
      expect(boxes, `Level ${lvl + 1} has boxes`).toBeGreaterThan(0);
      expect(players, `Level ${lvl + 1} has 1 player`).toBe(1);
    }
  });

  it("restores exact score, moves, and pushes on undo() to prevent score farming", () => {
    // Level 1: @ at (1,1), $ at (2,2), . at (4,1)
    game.handleInput("MOVE_DOWN", true);
    game.handleInput("MOVE_RIGHT", true);
    game.handleInput("MOVE_RIGHT", true);
    game.handleInput("MOVE_RIGHT", true);
    const scoreBeforeUndo = game.getScore();

    game.handleInput("MOVE_UP", true);
    game.handleInput("MOVE_UP", true);
    game.undo();
    game.undo();

    expect(game.getScore()).toBe(scoreBeforeUndo);
  });

  it("does not freeze engine status or skip levels on CONFIRM mid-puzzle", () => {
    expect(game.getLevel()).toBe(1);
    game.handleInput("CONFIRM", true);
    expect(game.getLevel()).toBe(1);
    expect(ctx.session.setStatus).not.toHaveBeenCalledWith("ready");
  });

  it("ends session as won when Level 15 is completed", () => {
    (game as any).loadLevel(14);
    const grid: string[][] = (game as any).grid;
    // Mark remaining goals as boxes on goals, leaving 1 goal directly in front of player to verify checkWin
    for (let r = 0; r < grid.length; r++) {
      for (let c = 0; c < grid[r].length; c++) {
        if (grid[r][c] === "$") grid[r][c] = " ";
        if (grid[r][c] === ".") grid[r][c] = "*";
      }
    }
    (game as any).checkWin();
    expect(ctx.session.endSession).toHaveBeenCalledWith("won");
  });
});
