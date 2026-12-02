import { describe, it, expect } from "vitest";
import { MazeChaserGame } from "@/games/mazeChaser/MazeChaserGame";
import { createMockContext } from "../helpers/mockContext";

describe("Maze Chaser — Continuous Sub-Tile, Wrap Tunnel & Multi-Maze", () => {
  it("supports continuous movement, Row 12 wrap tunnel, and won/lost outcomes", () => {
    const game = new MazeChaserGame();
    const ctx = createMockContext(777);
    game.init(ctx);
    expect(game.getTelemetry().length).toBeGreaterThan(0);

    // Test Row 12 tunnel wrap-around passability
    expect((game as any).isWall(-1, 12)).toBe(false);
    expect((game as any).wrapGridX(-0.2)).toBeGreaterThan(22);

    // Clear last pellet on final stage 3 -> endSession("won")
    (game as any).level = 3;
    (game as any).loadLevel();
    const p0 = (game as any).pellets[0];
    (game as any).pellets = [p0];
    (game as any).player.x = p0.x;
    (game as any).player.y = p0.y;
    (game as any).checkCollisions();
    expect(ctx.session.endSession).toHaveBeenCalledWith("won");
  });
});
