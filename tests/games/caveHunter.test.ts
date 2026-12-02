import { describe, it, expect, beforeEach } from "vitest";
import { CaveHunterGame } from "@/games/caveHunter/CaveHunterGame";
import { createMockContext } from "../helpers/mockContext";

describe("Cave Hunter — Level Progression & Deterministic State Reset", () => {
  let game: CaveHunterGame;
  let ctx: ReturnType<typeof createMockContext>;

  beforeEach(() => {
    ctx = createMockContext(404);
    game = new CaveHunterGame();
    game.init(ctx);
  });

  it("advances smoothly to Level 2 with isWon reset via deterministic timer (no setTimeout freeze)", () => {
    (game as any).enemies = [];
    game.update(1 / 60);
    expect((game as any).isWon).toBe(true);

    // After 1.6s update ticks, Level 2 must load with isWon === false and fresh enemies
    for (let i = 0; i < 100; i++) game.update(1 / 60);
    expect(game.getLevel()).toBe(2);
    expect((game as any).isWon).toBe(false);
    expect((game as any).enemies.length).toBeGreaterThan(0);
  });

  it("calls endSession('lost') when miner loses all 3 lives", () => {
    (game as any).lives = 1;
    (game as any).hurtPlayer();
    expect(ctx.session.endSession).toHaveBeenCalledWith("lost");
  });
});
