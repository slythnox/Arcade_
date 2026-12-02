import { describe, it, expect } from "vitest";
import { DroneSwarmGame } from "@/games/droneSwarm/DroneSwarmGame";
import { createMockContext } from "../helpers/mockContext";

describe("Drone Swarm — Twin-Stick Aim, Weapons & EMP Containment", () => {
  it("tracks manual pointer aim without auto-aim override, cycles weapons, and bounds boids", () => {
    const game = new DroneSwarmGame();
    const ctx = createMockContext(101);
    game.init(ctx);
    expect(game.getTelemetry().length).toBeGreaterThan(0);

    // Manual pointer aim to top-left corner should stay independent of enemy locations
    (ctx.input.getPointer as any).mockReturnValueOnce({
      x: 50, y: 50, isDown: true, justPressed: true, justReleased: false, button: 0, isInside: true,
    });
    game.update(1 / 60);
    expect((game as any).aimPos.x).toBe(50);
    expect((game as any).aimPos.y).toBe(50);

    game.handleInput("ROTATE", true);
    expect((game as any).weapon).toBe("scatter");

    game.triggerEMP();
    for (let i = 0; i < 30; i++) game.update(1 / 60);
    for (const d of (game as any).drones) {
      expect(d.pos.x).toBeGreaterThanOrEqual(30);
      expect(d.pos.x).toBeLessThanOrEqual(570);
    }

    (game as any).lives = 1;
    (game as any).damagePlayer();
    expect(ctx.session.endSession).toHaveBeenCalledWith("lost");
  });
});
