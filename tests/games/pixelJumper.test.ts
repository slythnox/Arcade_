import { describe, it, expect } from "vitest";
import { PixelJumperGame } from "@/games/pixelJumper/PixelJumperGame";
import { createMockContext } from "../helpers/mockContext";

describe("Shadow Puppeteer (Slot: pixel-jumper) — Raycast Shadow Terrain", () => {
  it("projects cast shadow polygons behind pillars and supports walking & outcomes", () => {
    const g = new PixelJumperGame();
    const ctx = createMockContext(303);
    g.init(ctx);
    expect(g.getTelemetry().length).toBeGreaterThan(0);
    expect((g as any).shadowPolys.length).toBeGreaterThan(0);

    // Reaching exit on Room 6 calls endSession("won")
    (g as any).level = 6;
    (g as any).playerX = (g as any).exitX;
    (g as any).playerY = (g as any).exitY;
    g.update(1 / 60);
    expect(ctx.session.endSession).toHaveBeenCalledWith("won");

    // Draining umbra light protection calls endSession("lost")
    g.reset(303);
    (g as any).umbraHp = 0.01;
    (g as any).lanternX = (g as any).playerX;
    (g as any).lanternY = (g as any).playerY - 10;
    (g as any).recomputeShadows();
    g.update(0.2);
    expect(ctx.session.endSession).toHaveBeenCalledWith("lost");
  });
});
