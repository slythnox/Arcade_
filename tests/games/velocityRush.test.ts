import { describe, it, expect } from "vitest";
import { VelocityRushGame } from "@/games/velocityRush/VelocityRushGame";
import { createMockContext } from "../helpers/mockContext";

describe("Chromatic Shift (Slot: velocity-rush) — RGB Light Masking", () => {
  it("phases out matching color walls and detects Chamber 8 won / hazard lost", () => {
    const g = new VelocityRushGame();
    const ctx = createMockContext(707);
    g.init(ctx);
    expect(g.getTelemetry().length).toBeGreaterThan(0);

    // Red barrier is lethal under green light, phases out when cycling light to red
    const redBarrier = { x: 0, y: 0, w: 10, h: 10, color: "red" as const, lethal: true };
    expect((g as any).isSolid(redBarrier)).toBe(true);
    g.cycleLight(); // green -> blue
    g.cycleLight(); // blue -> red
    expect((g as any).isSolid(redBarrier)).toBe(false);

    (g as any).level = 8;
    (g as any).playerX = (g as any).exitX;
    (g as any).playerY = (g as any).exitY;
    g.update(1 / 60);
    expect(ctx.session.endSession).toHaveBeenCalledWith("won");

    g.reset(707);
    (g as any).lives = 1;
    (g as any).handleHazard();
    expect(ctx.session.endSession).toHaveBeenCalledWith("lost");
  });
});
