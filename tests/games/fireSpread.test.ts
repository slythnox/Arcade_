import { describe, it, expect } from "vitest";
import { FireSpreadGame } from "@/games/fireSpread/FireSpreadGame";
import { createMockContext, createMockRenderer } from "../helpers/mockContext";

describe("Inferno Strike (FireSpread) — Defeat Guard & Determinism", () => {
  it("never rewards idle burnout with victory and triggers defeat on critical burnout", () => {
    const ctx = createMockContext(777);
    const game = new FireSpreadGame();
    game.init(ctx);

    // Simulate all forest burning out / camps lost
    const grid = (game as any).grid;
    let marked = 0;
    for (let r = 0; r < grid.length; r++) {
      for (let c = 0; c < grid[r].length; c++) {
        if (grid[r][c].state === "forest" && marked < 900) {
          grid[r][c].state = "burnt";
          marked++;
        }
      }
    }
    game.update(1 / 60);
    expect((game as any).isGameOver).toBe(true);
    expect((game as any).isWon).toBe(false);
    expect(ctx.session.outcome).toBe("lost");
    game.destroy();
  });

  it("awards victory when fires are extinguished cleanly with camps intact", () => {
    const ctx = createMockContext(777);
    const game = new FireSpreadGame();
    game.init(ctx);

    const grid = (game as any).grid;
    for (let r = 0; r < grid.length; r++) {
      for (let c = 0; c < grid[r].length; c++) {
        if (grid[r][c].state === "burning") {
          grid[r][c].state = "water";
        }
      }
    }
    game.update(1 / 60);
    expect((game as any).isWon).toBe(true);
    expect(game.getScore()).toBeGreaterThan(4000);
    expect(game.getLives()).toBe(2);
    game.render(createMockRenderer());
    game.destroy();
  });
});
