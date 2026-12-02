import { describe, it, expect } from "vitest";
import { RopeSwingGame } from "@/games/ropeSwing/RopeSwingGame";
import { createMockContext } from "../helpers/mockContext";

describe("Rope Swing — Deterministic Anchors, Pointer Grapple & Abyss Loss", () => {
  it("spawns deterministic anchors, attaches/releases via pointer, and ends lost on fall", () => {
    const ctx1 = createMockContext(99);
    const ctx2 = createMockContext(99);
    const g1 = new RopeSwingGame();
    const g2 = new RopeSwingGame();
    g1.init(ctx1);
    g2.init(ctx2);

    expect((g1 as any).anchors).toEqual((g2 as any).anchors);

    (ctx1.input.getPointer as any).mockReturnValueOnce({
      x: 200,
      y: 200,
      isDown: true,
      justPressed: true,
      justReleased: false,
      button: 0,
      isInside: true,
    });
    g1.update(1 / 60);
    expect((g1 as any).attachedAnchor).not.toBeNull();

    (ctx1.input.getPointer as any).mockReturnValueOnce({
      x: 200,
      y: 200,
      isDown: false,
      justPressed: false,
      justReleased: true,
      button: 0,
      isInside: true,
    });
    g1.update(1 / 60);
    expect((g1 as any).attachedAnchor).toBeNull();

    (g1 as any).playerPos.y = 720;
    g1.update(1 / 60);
    expect(ctx1.session.endSession).toHaveBeenCalledWith("lost");
  });
});
