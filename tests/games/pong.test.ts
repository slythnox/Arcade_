import { describe, it, expect } from "vitest";
import { PongGame } from "@/games/pong/PongGame";
import { createMockContext, createMockRenderer } from "../helpers/mockContext";

describe("Pong — Outcome Reporting & Reset State", () => {
  it("reports won outcome on victory and resets paddle positions", () => {
    const ctx = createMockContext(222);
    const game = new PongGame();
    game.init(ctx);

    game.handleInput("MOVE_UP", true);
    (game as any).serveTimer = 0;
    const beforeY = (game as any).playerPaddle.y;
    game.update(0.1);
    expect((game as any).playerPaddle.y).toBeLessThan(beforeY);

    (game as any).playerScore = 6;
    (game as any).ballPos.x = 600;
    game.update(1 / 60);
    expect(ctx.session.outcome).toBe("won");

    game.reset(222);
    expect(game.getScore()).toBe(0);
    expect((game as any).playerMoveDir).toBe(0);
    game.render(createMockRenderer());
    game.destroy();
  });
});
