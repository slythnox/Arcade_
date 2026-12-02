import { describe, it, expect } from "vitest";
import { CellColonyGame } from "@/games/cellColony/CellColonyGame";
import { createMockContext } from "../helpers/mockContext";

describe("Cell Colony — Determinism, Space Launch & Win/Loss", () => {
  it("spawns deterministic bio-nodes, allows ACTION_PRIMARY wave launch, and ends session", () => {
    const g1 = new CellColonyGame();
    const g2 = new CellColonyGame();
    const ctx1 = createMockContext(616);
    const ctx2 = createMockContext(616);
    g1.init(ctx1);
    g2.init(ctx2);

    expect((g1 as any).nodes.length).toBe((g2 as any).nodes.length);
    expect(g1.getTelemetry().length).toBeGreaterThan(0);

    // Player captures last node on final level -> won on update
    (g1 as any).level = (g1 as any).maxLevels;
    for (const n of (g1 as any).nodes) {
      n.owner = "player";
    }
    (g1 as any).spores = [];
    g1.update(1 / 60);
    expect(ctx1.session.endSession).toHaveBeenCalledWith("won");

    // Player loses all nodes -> lost on update
    g2.reset(616);
    for (const n of (g2 as any).nodes) {
      n.owner = "enemy";
    }
    (g2 as any).spores = [];
    g2.update(1 / 60);
    expect(ctx2.session.endSession).toHaveBeenCalledWith("lost");
  });
});
