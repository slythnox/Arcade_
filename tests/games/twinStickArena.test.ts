import { describe, it, expect } from "vitest";
import { TwinStickArenaGame } from "@/games/twinStickArena/TwinStickArenaGame";
import { createMockContext } from "../helpers/mockContext";

describe("Symbiosis (Slot: twin-stick-arena) — Trophic Stewardship & Hijacking", () => {
  it("allows ejecting/hijacking hosts and detects biome win vs extinction loss", () => {
    const g = new TwinStickArenaGame();
    const ctx = createMockContext(404);
    g.init(ctx);
    expect(g.getTelemetry().length).toBeGreaterThan(0);
    expect((g as any).hostId).not.toBeNull();

    g.latchOrEject();
    expect((g as any).hostId).toBeNull();
    g.latchOrEject();
    expect((g as any).hostId).not.toBeNull();

    // Completing Biome 6 cycle -> won
    (g as any).level = 6;
    (g as any).cycleTimer = 0.01;
    g.update(0.05);
    expect(ctx.session.endSession).toHaveBeenCalledWith("won");

    // Removing predators -> extinction loss
    g.reset(404);
    (g as any).organisms = (g as any).organisms.filter((o: any) => o.tier !== "predator");
    g.update(1 / 60);
    expect(ctx.session.endSession).toHaveBeenCalledWith("lost");
  });
});
