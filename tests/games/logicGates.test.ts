import { describe, it, expect, beforeEach } from "vitest";
import { LogicGatesGame } from "@/games/logicGates/LogicGatesGame";
import { createMockContext } from "../helpers/mockContext";

describe("Logic Gates — Level 8 Majority Voter, Level 10 MUX & Input Handling", () => {
  let game: LogicGatesGame;
  let ctx: ReturnType<typeof createMockContext>;

  beforeEach(() => {
    ctx = createMockContext(77);
    game = new LogicGatesGame();
    game.init(ctx);
  });

  it("evaluates Level 8 Majority Voter HIGH for any 2-of-3 true inputs including (A & C)", () => {
    (game as any).loadLevel(8);
    expect((game as any).levelCleared).toBe(false);

    // Toggle IN A (index 0) and IN C (index 2) without IN B -> must satisfy A & C majority!
    const inputs = (game as any).inputNodes;
    (game as any).toggleInput(inputs[0]);
    expect((game as any).levelCleared).toBe(false);
    (game as any).toggleInput(inputs[2]);
    expect((game as any).levelCleared).toBe(true);
  });

  it("does NOT auto-solve Level 10 on load and solves when SELECT routes DATA 1", () => {
    (game as any).loadLevel(10);
    expect((game as any).levelCleared).toBe(false);

    // Toggle SELECT (index 1) from false -> true to route DATA 1 (true) to OUT
    const inputs = (game as any).inputNodes;
    (game as any).toggleInput(inputs[1]);
    expect((game as any).levelCleared).toBe(true);
  });

  it("routes Level 10 campaign completion to endSession('won')", () => {
    (game as any).currentLevel = 10;
    (game as any).loadLevel(10);
    const inputs = (game as any).inputNodes;
    (game as any).toggleInput(inputs[1]);
    game.update(1.5);
    expect(ctx.session.endSession).toHaveBeenCalledWith("won");
  });
});
