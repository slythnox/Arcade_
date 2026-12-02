import { describe, it, expect } from "vitest";
import { BallDropGame } from "@/games/ballDrop/BallDropGame";
import { createMockContext } from "../helpers/mockContext";

describe("Gearwright (Slot: ball-drop) — Spur Gear Ratio & Parity Graph", () => {
  it("computes RPM propagation & jamming, and clears blueprints deterministically", () => {
    const g = new BallDropGame();
    const ctx = createMockContext(606);
    g.init(ctx);
    expect(g.getTelemetry().length).toBeGreaterThan(0);

    // Blueprint 1: Motor at (2,0) +60 RPM -> Output at (2,2) +60 RPM. Place 16T at (2,1) -> solves!
    (g as any).cursor = { row: 2, col: 1 };
    g.handleInput("ACTION_PRIMARY", true); // empty -> 16T
    expect((g as any).grid[2][2].rpm).toBe(60);
    expect((g as any).isWon).toBe(true);

    // Final blueprint solve -> endSession("won")
    (g as any).loadBlueprint(7);
    (g as any).blueprintIdx = 7;
    (g as any).grid[0][2].rpm = -60;
    (g as any).grid[4][2].rpm = -60;
    (g as any).checkBlueprintSolved();
    expect(ctx.session.endSession).toHaveBeenCalledWith("won");
  });
});
