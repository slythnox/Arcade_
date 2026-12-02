import { describe, it, expect } from "vitest";
import { MarbleRushGame } from "@/games/marbleRush/MarbleRushGame";
import { createMockContext } from "../helpers/mockContext";

describe("Marble Rush — Pointer Aim, Cascade Timer & Session End", () => {
  it("runs deterministically, shoots marbles, and handles endSession('lost')", () => {
    const g1 = new MarbleRushGame();
    const g2 = new MarbleRushGame();
    const ctx1 = createMockContext(77);
    const ctx2 = createMockContext(77);
    g1.init(ctx1);
    g2.init(ctx2);

    expect((g1 as any).marbles.length).toBe((g2 as any).marbles.length);
    expect(g1.getTelemetry().length).toBeGreaterThan(0);

    (ctx1.input.getPointer as any).mockReturnValueOnce({
      x: 420, y: 200, isDown: true, justPressed: true, justReleased: false, button: 0, isInside: true,
    });
    g1.update(1 / 60);
    expect((g1 as any).projectiles.length).toBe(1);

    // Force marble past end of track with 1 life remaining -> lost
    (g1 as any).lives = 1;
    (g1 as any).marbles = [{ id: 99, color: "#FF007F", dist: (g1 as any).totalPathLength + 5 }];
    g1.update(1 / 60);
    expect(ctx1.session.endSession).toHaveBeenCalledWith("lost");
  });
});
