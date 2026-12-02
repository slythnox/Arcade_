import { describe, it, expect } from "vitest";
import { TowerDefenseGame } from "@/games/towerDefense/TowerDefenseGame";
import { createMockContext } from "../helpers/mockContext";

describe("Tower Defense — Pointer Placement, Telemetry & Game Over", () => {
  it("supports turret placement on buildable tile and reports endSession('lost') when core leaks", () => {
    const game = new TowerDefenseGame();
    const ctx = createMockContext(99);
    game.init(ctx);

    expect(game.getTelemetry().length).toBeGreaterThan(0);

    // Place turret via pointer on (col=0, row=0) -> x=60, y=96
    const beforeGold = (game as any).gold;
    (ctx.input.getPointer as any).mockReturnValueOnce({
      x: 60, y: 96, isDown: true, justPressed: true, justReleased: false, button: 0, isInside: true,
    });
    game.update(1 / 60);
    expect((game as any).towers.length).toBe(1);
    expect((game as any).gold).toBeLessThan(beforeGold);

    // Spawn a creep at last waypoint with 1 life -> triggers endSession("lost")
    (game as any).lives = 1;
    const waypoints = (game as any).waypoints;
    const exitPt = waypoints[waypoints.length - 1];
    (game as any).creeps.push({
      pos: { x: exitPt.x, y: exitPt.y },
      waypointIdx: waypoints.length - 1,
      health: 50,
      maxHealth: 50,
      speed: 200,
      type: "grunt",
    });
    game.update(0.1);
    expect(ctx.session.endSession).toHaveBeenCalledWith("lost");
  });
});
