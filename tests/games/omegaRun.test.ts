import { describe, it, expect } from "vitest";
import { OmegaRunGame } from "@/games/omegaRun/OmegaRunGame";
import { createMockContext } from "../helpers/mockContext";

describe("Omega Run — Determinism, Controls & Loss Outcome", () => {
  it("runs deterministically with identical seeds and reports endSession('lost') on crash", () => {
    const g1 = new OmegaRunGame();
    const g2 = new OmegaRunGame();
    const ctx1 = createMockContext(555);
    const ctx2 = createMockContext(555);
    g1.init(ctx1);
    g2.init(ctx2);

    for (let i = 0; i < 60; i++) {
      g1.update(1 / 60);
      g2.update(1 / 60);
    }
    expect(g1.getScore()).toBe(g2.getScore());
    expect(g1.getTelemetry().length).toBeGreaterThan(0);

    (g1 as any).handleCrash();
    expect(ctx1.session.endSession).toHaveBeenCalledWith("lost");
  });
});
