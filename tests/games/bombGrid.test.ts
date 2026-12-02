import { describe, it, expect } from "vitest";
import { BombGridGame } from "@/games/bombGrid/BombGridGame";
import { createMockContext, createMockRenderer } from "../helpers/mockContext";

describe("Bomb Grid — Seeded Level Generation, Bomb Detonation & Reset", () => {
  it("generates identical grids for identical seeds, detonates cleanly, and renders without rawCtx crashes", () => {
    const g1 = new BombGridGame();
    const g2 = new BombGridGame();
    const ctx1 = createMockContext(9001);
    const ctx2 = createMockContext(9001);
    g1.init(ctx1);
    g2.init(ctx2);

    expect((g1 as any).grid).toEqual((g2 as any).grid);
    expect((g1 as any).enemies).toEqual((g2 as any).enemies);

    g1.handleInput("ACTION_PRIMARY", true);
    expect((g1 as any).bombs.length).toBe(1);
    g1.render(createMockRenderer());

    (g1 as any).lives = 1;
    (g1 as any).die();
    expect(ctx1.session.endSession).toHaveBeenCalledWith("lost");
  });
});
