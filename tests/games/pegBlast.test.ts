import { describe, it, expect } from "vitest";
import { PegBlastGame } from "@/games/pegBlast/PegBlastGame";
import { createMockContext } from "../helpers/mockContext";

describe("Peg Blast — Determinism, Aiming & Win/Loss Outcomes", () => {
  it("generates deterministic peg layouts and reports won/lost outcomes", () => {
    const g1 = new PegBlastGame();
    const g2 = new PegBlastGame();
    const ctx1 = createMockContext(333);
    const ctx2 = createMockContext(333);
    g1.init(ctx1);
    g2.init(ctx2);

    expect((g1 as any).pegs.length).toBe((g2 as any).pegs.length);
    expect(g1.getTelemetry().length).toBeGreaterThan(0);

    // Launch via pointer click
    (ctx1.input.getPointer as any).mockReturnValueOnce({
      x: 400, y: 300, isDown: true, justPressed: true, justReleased: false, button: 0, isInside: true,
    });
    g1.update(1 / 60);
    expect((g1 as any).ballActive).toBe(true);

    // Lose when balls run out and turn ends
    (g1 as any).ballsLeft = 0;
    (g1 as any).endBall();
    expect(ctx1.session.endSession).toHaveBeenCalledWith("lost");
  });
});
