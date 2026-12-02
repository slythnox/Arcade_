import { describe, it, expect, vi } from "vitest";
import { Camera2D } from "@/engine/rendering/Camera2D";
import { RandomSource } from "@/core/math/random";
import { createMockRenderer } from "../helpers/mockContext";

describe("Camera2D — follow, zoom, bounds, trauma shake & transforms", () => {
  it("follows targets with lerp, clamps within bounds, and transforms world/screen coordinates inversely", () => {
    const cam = new Camera2D(600, 700, new RandomSource(42));
    cam.setBounds({ minX: 0, minY: 0, maxX: 1200, maxY: 1400 });

    cam.follow(100, 100, 1); // clamped to minX + 300, minY + 350
    expect(cam.x).toBe(300);
    expect(cam.y).toBe(350);

    cam.follow(1150, 1350, 1); // clamped to maxX - 300, maxY - 350
    expect(cam.x).toBe(900);
    expect(cam.y).toBe(1050);

    cam.setBounds(null);
    cam.setPosition(400, 500);
    cam.setZoom(2);

    const screen = cam.worldToScreen(450, 520);
    expect(screen).toEqual({ x: 400, y: 390 });
    expect(cam.screenToWorld(screen.x, screen.y)).toEqual({ x: 450, y: 520 });
  });

  it("applies deterministic seeded shake decay and suppresses shake under reducedMotion", () => {
    const camA = new Camera2D(600, 700, new RandomSource(99));
    const camB = new Camera2D(600, 700, new RandomSource(99));

    camA.addShake(0.8);
    camB.addShake(0.8);
    camA.update(1 / 60);
    camB.update(1 / 60);

    expect(camA.worldToScreen(0, 0)).toEqual(camB.worldToScreen(0, 0));

    // Decays to zero cleanly
    for (let i = 0; i < 60; i++) camA.update(1 / 60);
    expect(camA.getTrauma()).toBe(0);

    camA.setReducedMotion(true);
    camA.addShake(1.0);
    expect(camA.getTrauma()).toBe(0);
  });

  it("applies and resets camera transforms on a Renderer", () => {
    const cam = new Camera2D(600, 700);
    cam.setPosition(350, 400);
    cam.setZoom(1.5);
    const renderer = createMockRenderer();

    cam.apply(renderer);
    expect(vi.mocked(renderer.save)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(renderer.translate)).toHaveBeenNthCalledWith(1, 300, 350);
    expect(vi.mocked(renderer.scale)).toHaveBeenCalledWith(1.5, 1.5);
    expect(vi.mocked(renderer.translate)).toHaveBeenNthCalledWith(2, -350, -400);

    cam.reset(renderer);
    expect(vi.mocked(renderer.restore)).toHaveBeenCalledTimes(1);
  });
});
