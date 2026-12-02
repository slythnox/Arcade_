import { describe, it, expect, beforeEach } from "vitest";
import { RicochetGame } from "@/games/ricochet/RicochetGame";
import { createMockContext } from "../helpers/mockContext";

describe("Ricochet — Sub-Stepped Reflections, Multi-Level Progression & Session Outcomes", () => {
  let game: RicochetGame;
  let ctx: ReturnType<typeof createMockContext>;

  beforeEach(() => {
    ctx = createMockContext(314);
    game = new RicochetGame();
    game.init(ctx);
  });

  it("advances cleanly through multiple levels and ends session when out of ammo", () => {
    for (const t of (game as any).targets) t.hit = true;
    (game as any).bulletPos = { x: 100, y: 100 };
    (game as any).bulletVel = { x: 0, y: 0 };
    game.update(1 / 60);

    expect((game as any).isWon).toBe(true);
    for (let i = 0; i < 100; i++) game.update(1 / 60);
    expect(game.getLevel()).toBe(2);

    // Exhaust ammo with zero targets hit -> loss
    (game as any).shotsRemaining = 0;
    (game as any).bulletPos = { x: 20, y: 100 };
    (game as any).bulletVel = { x: -720, y: 0 };
    (game as any).bulletBounces = 9;
    game.update(1 / 60);
    expect(ctx.session.endSession).toHaveBeenCalledWith("lost");
  });
});
