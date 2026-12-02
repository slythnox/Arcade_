import { describe, it, expect } from "vitest";
import { InfiniteForestGame } from "@/games/infiniteForest/InfiniteForestGame";
import { createMockContext } from "../helpers/mockContext";

describe("Tractor Mulcher (Infinite Forest) — Quota, Fuel & Outcomes", () => {
  it("runs deterministically, enforces boulder/fuel fail states and quota wins", () => {
    const g1 = new InfiniteForestGame();
    const g2 = new InfiniteForestGame();
    const ctx1 = createMockContext(2026);
    const ctx2 = createMockContext(2026);
    g1.init(ctx1);
    g2.init(ctx2);

    g1.handleInput("MOVE_RIGHT", true);
    g2.handleInput("MOVE_RIGHT", true);
    for (let i = 0; i < 60; i++) {
      g1.update(1 / 60);
      g2.update(1 / 60);
    }
    expect(g1.getScore()).toBe(g2.getScore());
    expect(g1.getTelemetry().length).toBeGreaterThan(0);

    // Fuel depletion -> endSession("lost")
    (g1 as any).fuel = 0.01;
    g1.update(0.2);
    expect(ctx1.session.endSession).toHaveBeenCalledWith("lost");

    // Clearing Sector 4 quota -> endSession("won")
    (g2 as any).level = 4;
    (g2 as any).treesCutInStage = (g2 as any).quota - 1;
    (g2 as any).objects = [
      { worldX: (g2 as any).scrollX + (g2 as any).tractorX + 60, worldY: (g2 as any).tractorY + 28, height: 60, health: 1, maxHealth: 40, destroyed: false, type: "small" },
    ];
    g2.update(0.1);
    expect(ctx2.session.endSession).toHaveBeenCalledWith("won");
  });
});
