import { describe, it, expect } from "vitest";
import { BossReactorGame } from "@/games/bossReactor/BossReactorGame";
import { createMockContext } from "../helpers/mockContext";

describe("Eigenvalue Mirror (Slot: boss-reactor) — 2x2 Matrix Control Warping", () => {
  it("applies 2x2 rotation/reflection basis transformations, supports undo, and detects outcomes", () => {
    const g = new BossReactorGame();
    const ctx = createMockContext(808);
    g.init(ctx);
    expect(g.getTelemetry().length).toBeGreaterThan(0);

    // Start (col 1, row 7), R90 tile at (col 1, row 4) -> 3 steps UP
    g.handleInput("MOVE_UP", true);
    g.handleInput("MOVE_UP", true);
    g.handleInput("MOVE_UP", true);
    expect((g as any).basis).toEqual([0, 1, -1, 0]);
    expect(g.transformStep(1, 0)).toEqual({ x: 0, y: -1 });

    // Undo reverts basis cleanly
    g.undo();
    expect((g as any).basis).toEqual([1, 0, 0, 1]);

    // Reach goal on Chamber 6 -> won
    (g as any).level = 6;
    (g as any).loadChamber(6);
    const goal = (g as any).getChamber().goal;
    (g as any).player = { row: goal.row, col: goal.col - 1 };
    (g as any).basis = [1, 0, 0, 1];
    g.stepInput(1, 0);
    expect(ctx.session.endSession).toHaveBeenCalledWith("won");

    // Step into pit -> lost
    g.reset(808);
    const pit = (g as any).getChamber().pits[0];
    (g as any).player = { row: pit[0], col: pit[1] - 1 };
    (g as any).basis = [1, 0, 0, 1];
    g.stepInput(1, 0);
    expect(ctx.session.endSession).toHaveBeenCalledWith("lost");
  });
});
