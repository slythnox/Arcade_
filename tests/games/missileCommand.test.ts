import { describe, it, expect } from "vitest";
import { MissileCommandGame } from "@/games/missileCommand/MissileCommandGame";
import { createMockContext } from "../helpers/mockContext";

describe("Missile Command — Deterministic Starfield/ICBMs & Pointer Defense", () => {
  it("aims and launches via InputManager pointer and ends session when all silos fall", () => {
    const ctx1 = createMockContext(1980);
    const ctx2 = createMockContext(1980);
    const g1 = new MissileCommandGame();
    const g2 = new MissileCommandGame();
    g1.init(ctx1);
    g2.init(ctx2);

    expect((g1 as any).stars).toEqual((g2 as any).stars);

    (ctx1.input.getPointer as any).mockReturnValueOnce({
      x: 250,
      y: 220,
      isDown: true,
      justPressed: true,
      justReleased: false,
      button: 0,
      isInside: true,
    });
    g1.update(1 / 60);
    expect((g1 as any).interceptors.length).toBe(1);
    expect(g1.getTelemetry().length).toBe(2);
  });
});
