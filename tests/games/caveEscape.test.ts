import { describe, it, expect } from "vitest";
import { CaveEscapeGame } from "@/games/caveEscape/CaveEscapeGame";
import { createMockContext } from "../helpers/mockContext";

describe("Sonar Echo (Slot: cave-escape) — Acoustic Stealth & Decoys", () => {
  it("reveals terrain via sonar pings, tosses decoys, and detects won/lost", () => {
    const g = new CaveEscapeGame();
    const ctx = createMockContext(505);
    g.init(ctx);
    expect(g.getTelemetry().length).toBeGreaterThan(0);

    g.triggerPing();
    expect((g as any).pips.length).toBeGreaterThan(0);

    const beforeDecoys = (g as any).decoyCount;
    g.tossDecoy();
    expect((g as any).decoyCount).toBe(beforeDecoys - 1);

    // Collect beacons & step on exit at Trench 6 -> won
    (g as any).level = 6;
    for (const b of (g as any).beacons) b.collected = true;
    (g as any).playerPos.x = (g as any).exitCell.x + 0.5;
    (g as any).playerPos.y = (g as any).exitCell.y + 0.5;
    g.update(1 / 60);
    expect(ctx.session.endSession).toHaveBeenCalledWith("won");
  });
});
