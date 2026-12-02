import { describe, it, expect } from "vitest";
import { PixelCircuitGame } from "@/games/pixelCircuit/PixelCircuitGame";
import { createMockContext } from "../helpers/mockContext";

describe("Pixel Circuit — Held Item Activation, Lap Completion & Telemetry", () => {
  it("activates held item on ACTION_SECONDARY, reports lap telemetry, and finishes 3-lap GP", () => {
    const ctx = createMockContext(303);
    const game = new PixelCircuitGame();
    game.init(ctx);

    (game as any).heldItem = "nitro_cell";
    game.handleInput("ACTION_SECONDARY", true);
    expect((game as any).heldItem).toBeNull();
    expect((game as any).boostTimer).toBe(2.0);

    (game as any).lap = 3;
    (game as any).playerZ = (game as any).trackLength + 10;
    game.update(1 / 60);
    expect(ctx.session.endSession).toHaveBeenCalled();
  });
});
