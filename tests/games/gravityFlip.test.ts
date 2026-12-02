import { describe, it, expect } from "vitest";
import { GravityFlipGame } from "@/games/gravityFlip/GravityFlipGame";
import { createMockContext } from "../helpers/mockContext";

describe("Gravity Flip — Validated Chambers & Pointer/Keyboard Flip", () => {
  it("runs deterministically with validated chambers and ends lost on hazard collision", () => {
    const g1 = new GravityFlipGame();
    const g2 = new GravityFlipGame();
    const ctx1 = createMockContext(123);
    const ctx2 = createMockContext(123);
    g1.init(ctx1);
    g2.init(ctx2);

    g1.handleInput("ACTION_PRIMARY", true);
    g2.handleInput("ACTION_PRIMARY", true);
    for (let i = 0; i < 60; i++) {
      g1.update(1 / 60);
      g2.update(1 / 60);
    }
    expect(g1.getScore()).toBe(g2.getScore());
    expect(g1.getTelemetry().length).toBeGreaterThan(0);

    // Force laser_gate hit -> endSession("lost")
    (g1 as any).obstacles.push({
      id: 99, x: (g1 as any).playerX, y: (g1 as any).playerY - 10, width: 30, height: 60, isCeiling: false, type: "laser_gate",
    });
    g1.update(1 / 60);
    expect(ctx1.session.endSession).toHaveBeenCalledWith("lost");
  });
});
