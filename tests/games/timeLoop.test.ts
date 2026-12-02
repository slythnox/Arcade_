import { describe, it, expect, beforeEach } from "vitest";
import { TimeLoopGame } from "@/games/timeLoop/TimeLoopGame";
import { createMockContext } from "../helpers/mockContext";

describe("Circuit Lab (timeLoop) — Resistor Conductivity & Short-Circuit Detection", () => {
  let game: TimeLoopGame;
  let ctx: ReturnType<typeof createMockContext>;

  beforeEach(() => {
    ctx = createMockContext(101);
    game = new TimeLoopGame();
    game.init(ctx);
  });

  it("completes Lesson 1 without false short-circuit when wired through resistor", () => {
    (game as any).wires = [
      { fromPin: "bat_pos", toPin: "res_a", color: "#EF4444" },
      { fromPin: "res_b", toPin: "led_anode", color: "#22C55E" },
      { fromPin: "led_cathode", toPin: "bat_neg", color: "#38BDF8" },
    ];
    game.handleInput("ACTION_PRIMARY", true);

    expect((game as any).isBlownUp).toBe(false);
    expect((game as any).isLevelComplete).toBe(true);
    expect(game.getScore()).toBeGreaterThan(0);
  });

  it("catches direct zero-ohm short-circuit bypassing resistor on Lesson 1", () => {
    (game as any).wires = [
      { fromPin: "bat_pos", toPin: "led_anode", color: "#EF4444" },
      { fromPin: "led_cathode", toPin: "bat_neg", color: "#38BDF8" },
    ];
    game.handleInput("ACTION_PRIMARY", true);

    expect((game as any).isBlownUp).toBe(true);
    expect((game as any).isLevelComplete).toBe(false);
  });

  it("wires Lesson 4 voltage divider cleanly without triggering bat_pos->bat_neg false short", () => {
    (game as any).startLevel(3);
    (game as any).wires = [
      { fromPin: "bat_pos", toPin: "r1_in", color: "#EF4444" },
      { fromPin: "r1_out", toPin: "r2_in", color: "#38BDF8" },
      { fromPin: "r2_out", toPin: "bat_neg", color: "#22C55E" },
      { fromPin: "r1_out", toPin: "buz_pos", color: "#FBBF24" },
      { fromPin: "buz_neg", toPin: "bat_neg", color: "#A855F7" },
    ];
    game.handleInput("ACTION_PRIMARY", true);

    expect((game as any).isBlownUp).toBe(false);
    expect((game as any).isLevelComplete).toBe(true);
  });

  it("completes session when finishing final lesson (Lesson 10)", () => {
    (game as any).startLevel(9);
    (game as any).wires = [
      { fromPin: "bat_pos", toPin: "sw_in", color: "#EF4444" },
      { fromPin: "sw_out", toPin: "res_in", color: "#38BDF8" },
      { fromPin: "res_out", toPin: "led_a", color: "#22C55E" },
      { fromPin: "led_k", toPin: "bat_neg", color: "#FBBF24" },
      { fromPin: "sw_out", toPin: "mot_pos", color: "#A855F7" },
      { fromPin: "mot_neg", toPin: "bat_neg", color: "#F8FAFC" },
    ];
    game.handleInput("ACTION_PRIMARY", true);

    expect((game as any).isLevelComplete).toBe(true);
    expect(ctx.session.endSession).toHaveBeenCalledWith("won");
  });
});
