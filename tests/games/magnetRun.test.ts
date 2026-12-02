import { describe, it, expect } from "vitest";
import { MagnetRunGame } from "@/games/magnetRun/MagnetRunGame";
import { createMockContext } from "../helpers/mockContext";

describe("Magnet Run — Safe Spawn, Slingshot Gates & Polarity", () => {
  it("spawns safely away from start position, boosts combo via sling gates, and ends on crash", () => {
    const game = new MagnetRunGame();
    const ctx = createMockContext(321);
    game.init(ctx);
    expect(game.getTelemetry().length).toBeGreaterThan(0);

    // Ensure no frame-1 crash during first second of idle run
    for (let i = 0; i < 60; i++) game.update(1 / 60);
    expect((game as any).gameOver).toBe(false);

    game.togglePolarity();
    expect((game as any).playerPolarity).toBe(-1);

    // Collect sling gate
    const gate = (game as any).gates[0];
    gate.x = (game as any).shipPos.x;
    gate.y = (game as any).shipPos.y;
    game.update(1 / 60);
    expect((game as any).comboCount).toBeGreaterThan(1);

    // Crash into pole -> endSession("lost")
    const pole = (game as any).poles[0];
    pole.pos.x = (game as any).shipPos.x;
    pole.pos.y = (game as any).shipPos.y;
    game.update(1 / 60);
    expect(ctx.session.endSession).toHaveBeenCalledWith("lost");
  });
});
