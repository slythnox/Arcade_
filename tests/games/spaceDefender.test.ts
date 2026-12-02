import { describe, it, expect } from "vitest";
import { SpaceDefenderGame } from "@/games/spaceDefender/SpaceDefenderGame";
import { createMockContext } from "../helpers/mockContext";

describe("Harmonic Lock (Slot: space-defender) — Fourier Superposition & Outcomes", () => {
  it("computes wave alignment, advances vaults when matched, and emits won/lost", () => {
    const g = new SpaceDefenderGame();
    const ctx = createMockContext(101);
    g.init(ctx);
    expect(g.getTelemetry().length).toBeGreaterThan(0);

    // Wrong guess consumes capacitor attempt
    g.handleInput("ACTION_PRIMARY", true);
    expect(g.getLives()).toBe(3);

    // Match player harmonic exactly to target -> 100% alignment -> unlocks vault 1
    (g as any).playerChannels = (g as any).targetChannels.map((c: any) => ({ ...c }));
    g.handleInput("ACTION_PRIMARY", true);
    for (let i = 0; i < 100; i++) g.update(1 / 60);
    expect(g.getLevel()).toBe(2);

    // Vault 10 solve calls endSession("won")
    (g as any).level = 10;
    (g as any).generateVault(10);
    (g as any).playerChannels = (g as any).targetChannels.map((c: any) => ({ ...c }));
    g.handleInput("ACTION_PRIMARY", true);
    expect(ctx.session.endSession).toHaveBeenCalledWith("won");
  });

  it("reports endSession('lost') when capacitor attempts run out", () => {
    const g = new SpaceDefenderGame();
    const ctx = createMockContext(101);
    g.init(ctx);
    for (let i = 0; i < 4; i++) g.handleInput("ACTION_PRIMARY", true);
    expect(ctx.session.endSession).toHaveBeenCalledWith("lost");
  });
});
