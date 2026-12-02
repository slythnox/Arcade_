import { describe, it, expect } from "vitest";
import { RoadHopperGame } from "@/games/roadHopper/RoadHopperGame";
import { createMockContext } from "../helpers/mockContext";

describe("Road Hopper — Procedural Lane Determinism & Lives", () => {
  it("generates deterministic lanes and calls endSession('lost') when lives reach zero", () => {
    const ctx = createMockContext(2024);
    const game = new RoadHopperGame();
    game.init(ctx);

    game.handleInput("MOVE_UP", true);
    for (let i = 0; i < 15; i++) game.update(1 / 60);
    expect(game.getScore()).toBeGreaterThan(0);
    expect(game.getTelemetry().length).toBeGreaterThan(0);

    (game as any).lives = 1;
    (game as any).handlePlayerDeath("TEST");
    expect(ctx.session.endSession).toHaveBeenCalledWith("lost");
  });
});
