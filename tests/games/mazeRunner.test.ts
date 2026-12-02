import { describe, it, expect } from "vitest";
import { MazeRunnerGame } from "@/games/mazeRunner/MazeRunnerGame";
import { createMockContext, createMockRenderer } from "../helpers/mockContext";

describe("Maze Runner — Deterministic DFS & Exit Progression", () => {
  it("requires CONFIRM/ACTION_PRIMARY (not MOVE_RIGHT) to advance level on win", () => {
    const ctx = createMockContext(444);
    const game = new MazeRunnerGame();
    game.init(ctx);

    // Place player beside goal and clear walls for deterministic check
    const goal = (game as any).goalPos;
    (game as any).maze[goal.row][goal.col - 1].rightWall = false;
    (game as any).playerPos = { col: goal.col - 1, row: goal.row };
    game.handleInput("MOVE_RIGHT", true);
    expect((game as any).isWon).toBe(true);
    expect(game.getLevel()).toBe(1);

    // Repeated MOVE_RIGHT should not skip victory overlay
    game.handleInput("MOVE_RIGHT", true);
    expect(game.getLevel()).toBe(1);

    // CONFIRM advances cleanly
    game.handleInput("CONFIRM", true);
    expect(game.getLevel()).toBe(2);
    expect(ctx.session.status).not.toBe("ready");
    game.render(createMockRenderer());
    game.destroy();
  });
});
