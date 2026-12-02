import { describe, it, expect } from "vitest";
import { AsteroidFieldGame } from "@/games/asteroidField/AsteroidFieldGame";
import { createMockContext } from "../helpers/mockContext";

describe("Tidal Shear (Slot: asteroid-field) — Roche Shredding & Outcomes", () => {
  it("shreds boulders inside Roche limit into harvestable shards and ends won/lost", () => {
    const g = new AsteroidFieldGame();
    const ctx = createMockContext(202);
    g.init(ctx);
    expect(g.getTelemetry().length).toBeGreaterThan(0);

    // Place boulder right inside star's Roche radius with high stress -> shreds into shard
    const star = (g as any).stars[0];
    (g as any).boulders = [{
      id: 99,
      pos: { x: star.x + star.rocheRadius * 0.6, y: star.y },
      vel: { x: 0, y: 0 },
      radius: 15,
      tidalStress: 0.99,
    }];
    g.update(0.1);
    expect((g as any).shards.length).toBeGreaterThan(0);

    // Collecting final shard on Sector 8 -> won
    (g as any).level = 8;
    (g as any).shardsCollected = (g as any).quota - 1;
    const sh = (g as any).shards[0];
    sh.pos.x = (g as any).probePos.x;
    sh.pos.y = (g as any).probePos.y;
    g.update(1 / 60);
    expect(ctx.session.endSession).toHaveBeenCalledWith("won");

    // Depleting hull -> lost
    g.reset(202);
    (g as any).hull = 1;
    (g as any).invulnTimer = 0;
    (g as any).damageHull("TEST");
    expect(ctx.session.endSession).toHaveBeenCalledWith("lost");
  });
});
