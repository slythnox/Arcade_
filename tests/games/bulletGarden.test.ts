import { describe, it, expect, beforeEach } from "vitest";
import { BulletGardenGame } from "@/games/bulletGarden/BulletGardenGame";
import { createMockContext, createMockRenderer } from "../helpers/mockContext";

describe("Bullet Garden — Determinism, Loop Capture & Reset Integrity", () => {
  let game: BulletGardenGame;
  let ctx: ReturnType<typeof createMockContext>;

  beforeEach(() => {
    ctx = createMockContext(4242);
    game = new BulletGardenGame();
    game.init(ctx);
  });

  it("resets gardenTier back to 1 on reset() after advancing tiers", () => {
    (game as any).gardenTier = 4;
    (game as any).score = 50000;
    game.reset(4242);
    expect(game.getLevel()).toBe(1);
    expect(game.getScore()).toBe(0);
    expect(game.getLives()).toBe(3);
  });

  it("consumes empty silk loops cleanly instead of re-evaluating stale polygons", () => {
    // Feed a closed loop with zero enclosed seeds
    const trail = Array.from({ length: 18 }, (_, i) => {
      const a = (i / 17) * Math.PI * 2;
      return { x: 300 + Math.cos(a) * 40, y: 500 + Math.sin(a) * 40 };
    });
    trail.push({ x: trail[0].x, y: trail[0].y });
    (game as any).silkTrail = trail;
    (game as any).seeds = [];
    (game as any).checkSilkLoopEnclosure();

    // Trail must be trimmed even when bloomedInThisLoop === 0
    expect((game as any).silkTrail.length).toBeLessThan(10);
  });

  it("grants shield micro-i-frames on hit so one tick wave does not drain full shield", () => {
    (game as any).invulnTimer = 0;
    const py = Math.min(ctx.renderer.getHeight() - 50, 560);
    (game as any).seeds = [
      { id: 1, x: 300, y: py, vx: 0, vy: 0, color: "#fff", glowColor: "#fff", size: 4, type: "sakura" },
      { id: 2, x: 300, y: py, vx: 0, vy: 0, color: "#fff", glowColor: "#fff", size: 4, type: "sakura" },
    ];
    game.update(1 / 60);
    expect((game as any).shield).toBe(75);
    expect((game as any).invulnTimer).toBeGreaterThan(0);
  });

  it("replays identically across 120 ticks with same seed and inputs", () => {
    const g1 = new BulletGardenGame();
    const g2 = new BulletGardenGame();
    g1.init(createMockContext(999));
    g2.init(createMockContext(999));

    for (let i = 0; i < 120; i++) {
      if (i === 10) {
        g1.handleInput("MOVE_UP", true);
        g2.handleInput("MOVE_UP", true);
      }
      if (i === 40) {
        g1.handleInput("MOVE_LEFT", true);
        g2.handleInput("MOVE_LEFT", true);
      }
      g1.update(1 / 60);
      g2.update(1 / 60);
    }

    expect(g1.getScore()).toBe(g2.getScore());
    expect(g1.getLevel()).toBe(g2.getLevel());
    g1.render(createMockRenderer());
    g1.destroy();
    g2.destroy();
  });
});
