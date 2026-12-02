import { describe, it, expect } from "vitest";
import { WallRunnerGame } from "@/games/wallRunner/WallRunnerGame";
import { createMockContext } from "../helpers/mockContext";

describe("Wall Runner — Slash Cooldown, Wall Hazards & Outcomes", () => {
  it("enforces slash cooldown, tracks telemetry, and calls endSession('lost') on death", () => {
    const game = new WallRunnerGame();
    const ctx = createMockContext(808);
    game.init(ctx);
    expect(game.getTelemetry().length).toBeGreaterThan(0);

    game.performKatanaSlash();
    expect((game as any).slashCooldown).toBeGreaterThan(0);

    game.jumpToRight();
    for (let i = 0; i < 60; i++) game.update(1 / 60);
    expect((game as any).currentWall).toBe("right");

    (game as any).health = 1;
    (game as any).invulnTimer = 0;
    (game as any).parryTimer = 0;
    (game as any).takeDamage();
    expect(ctx.session.endSession).toHaveBeenCalledWith("lost");
  });
});
