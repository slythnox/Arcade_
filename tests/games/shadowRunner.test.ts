import { describe, it, expect } from "vitest";
import { ShadowRunnerGame } from "@/games/shadowRunner/ShadowRunnerGame";
import { createMockContext, createMockRenderer } from "../helpers/mockContext";

describe("Shadow Runner — Stealth Bounds, Listener Hygiene & Anti-Farm", () => {
  it("attaches zero raw window listeners across init -> update -> destroy", () => {
    const added: string[] = [];
    const origWin = (globalThis as any).window;
    (globalThis as any).window = {
      addEventListener: (t: string) => added.push(t),
      removeEventListener: () => {},
    };
    try {
      const ctx = createMockContext(101);
      const game = new ShadowRunnerGame();
      game.init(ctx);
      for (let i = 0; i < 20; i++) game.update(1 / 60);
      game.render(createMockRenderer());
      game.destroy();
      expect(added).toEqual([]);
    } finally {
      (globalThis as any).window = origWin;
    }
  });

  it("prevents backtracking below compound bounds and up/down score farming", () => {
    const game = new ShadowRunnerGame();
    game.init(createMockContext(202));

    // Advance northward first
    game.handleInput("MOVE_UP", true);
    for (let i = 0; i < 40; i++) game.update(1 / 60);
    game.handleInput("MOVE_UP", false);
    const highScore = game.getScore();
    expect(highScore).toBeGreaterThan(0);

    // Backtrack southward repeatedly — score must not inflate & camera stays bounded
    game.handleInput("MOVE_DOWN", true);
    for (let i = 0; i < 80; i++) game.update(1 / 60);
    game.handleInput("MOVE_DOWN", false);
    expect(game.getScore()).toBe(highScore);
    expect((game as any).cameraY + (game as any).playerY).toBeLessThanOrEqual(660);

    // Walk back up within already-explored territory — must not double-count until new ground
    game.handleInput("MOVE_UP", true);
    for (let i = 0; i < 30; i++) game.update(1 / 60);
    expect(game.getScore()).toBe(highScore);
    game.destroy();
  });

  it("executes deterministic takedowns and reports telemetry", () => {
    const game = new ShadowRunnerGame();
    const ctx = createMockContext(303);
    game.init(ctx);
    const guard = (game as any).guards[0];
    // Move player near guard world pos
    (game as any).playerX = guard.pos.x;
    (game as any).cameraY = guard.pos.y - (game as any).playerY;
    game.performCQC();
    expect(guard.state).toBe("stunned");
    expect(game.getScore()).toBe(500);
    expect(game.getTelemetry().some((m) => m.label === "CQC" && m.value === 1)).toBe(true);
    game.destroy();
  });
});
