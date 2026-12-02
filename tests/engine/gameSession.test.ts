import { describe, it, expect, vi } from "vitest";
import { GameSession } from "@/engine/GameSession";

describe("GameSession — lifecycle & state transitions", () => {
  it("initializes with expected defaults", () => {
    const session = new GameSession("tetris", 2025);
    expect(session.gameId).toBe("tetris");
    expect(session.seed).toBe(2025);
    expect(session.status).toBe("idle");
    expect(session.score).toBe(0);
    expect(session.level).toBe(1);
    expect(session.lines).toBe(0);
    expect(session.lives).toBe(3);
    expect(session.tickCount).toBe(0);
    expect(session.replayInputs).toEqual([]);
  });

  it("notifies subscribers on state mutations and skips duplicate unchanged values", () => {
    const session = new GameSession("snake");
    const listener = vi.fn();
    const unsubscribe = session.subscribe(listener);

    session.setStatus("running");
    session.setStatus("running"); // duplicate no-op
    expect(listener).toHaveBeenCalledTimes(1);

    session.setScore(100);
    session.setScore(100); // duplicate no-op
    session.addScore(50);
    expect(session.score).toBe(150);
    expect(listener).toHaveBeenCalledTimes(3);

    session.setLevel(2);
    session.setLines(4);
    session.setLives(2);
    expect(listener).toHaveBeenCalledTimes(6);

    unsubscribe();
    session.setScore(999);
    expect(listener).toHaveBeenCalledTimes(6);
  });

  it("records inputs tagged with exact tickCount and resets cleanly", () => {
    const session = new GameSession("pong", 100);
    session.tickCount = 42;
    session.recordInput("MOVE_UP", true);
    session.tickCount = 45;
    session.recordInput("MOVE_UP", false);

    expect(session.replayInputs).toEqual([
      { tick: 42, action: "MOVE_UP", isPressed: true },
      { tick: 45, action: "MOVE_UP", isPressed: false },
    ]);

    session.setScore(500);
    session.setLevel(4);
    session.setLives(1);
    session.elapsedTime = 12.5;
    session.frameCount = 750;
    session.setStatus("game-over");

    session.reset(999);
    expect(session.seed).toBe(999);
    expect(session.status).toBe("ready");
    expect(session.score).toBe(0);
    expect(session.level).toBe(1);
    expect(session.lines).toBe(0);
    expect(session.lives).toBe(3);
    expect(session.tickCount).toBe(0);
    expect(session.elapsedTime).toBe(0);
    expect(session.frameCount).toBe(0);
    expect(session.replayInputs).toEqual([]);
    expect(session.outcome).toBe("none");
  });

  it("batches syncMetrics notifications, tracks outcome via endSession(), and exports defensive SessionReplay", () => {
    const session = new GameSession("bullet-garden", 777);
    const listener = vi.fn();
    session.subscribe(listener);

    session.syncMetrics({ score: 250, level: 3, lines: 5, lives: 2 });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(session.score).toBe(250);
    expect(session.level).toBe(3);

    session.tickCount = 120;
    session.recordInput("ACTION_PRIMARY", true);
    session.endSession("won");

    expect(session.outcome).toBe("won");
    expect(session.status).toBe("game-over");
    expect(listener).toHaveBeenCalledTimes(2);

    const replay = session.exportReplay();
    expect(replay).toEqual({
      gameId: "bullet-garden",
      seed: 777,
      finalScore: 250,
      finalLevel: 3,
      finalTick: 120,
      outcome: "won",
      inputs: [{ tick: 120, action: "ACTION_PRIMARY", isPressed: true }],
    });

    // Ensure exported replay is defensively copied
    replay.inputs[0].action = "MUTATED";
    expect(session.replayInputs[0].action).toBe("ACTION_PRIMARY");

    session.setCapabilities({ hasLines: true, hasLives: false });
    session.syncMetrics({
      customMetrics: [{ label: "Combo", value: "x4", accent: "cyan" }],
    });
    expect(session.hasLinesMetric).toBe(true);
    expect(session.hasLivesMetric).toBe(false);
    expect(session.customMetrics).toEqual([{ label: "Combo", value: "x4", accent: "cyan" }]);
  });
});
