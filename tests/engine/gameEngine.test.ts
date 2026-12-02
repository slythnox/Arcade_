import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { GameEngine } from "@/engine/GameEngine";
import { ParticleSystem, globalParticles } from "@/engine/particles/ParticleSystem";
import { RandomSource } from "@/core/math/random";
import { createMockRenderer } from "../helpers/mockContext";
import type { GameInstance } from "@/games/types";
import type { GameContext } from "@/engine/GameContext";

function createMockCanvas() {
  const ctx2d = new Proxy(
    {
      imageSmoothingEnabled: true,
    } as Record<string, any>,
    {
      get(target, prop: string) {
        if (prop in target) return target[prop];
        target[prop] = vi.fn(() => target);
        return target[prop];
      },
      set(target, prop: string, val: any) {
        target[prop] = val;
        return true;
      },
    }
  );

  return {
    width: 600,
    height: 700,
    getContext: vi.fn(() => ctx2d),
  } as unknown as HTMLCanvasElement;
}

function createStubGame(): GameInstance & { contexts: GameContext[] } {
  const contexts: GameContext[] = [];
  let score = 0;
  return {
    contexts,
    init: vi.fn((ctx: GameContext) => {
      contexts.push(ctx);
    }),
    update: vi.fn(() => {
      score += 1;
    }),
    render: vi.fn(),
    handleInput: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    reset: vi.fn(() => {
      score = 0;
    }),
    destroy: vi.fn(),
    getScore: () => score,
    getLevel: () => 1,
  };
}

describe("GameEngine — orchestration, restart & destruction cleanup", () => {
  const windowListeners: Record<string, Set<(...args: unknown[]) => void>> = {};

  beforeEach(() => {
    for (const k of Object.keys(windowListeners)) delete windowListeners[k];
    vi.stubGlobal("window", {
      addEventListener: vi.fn((type: string, cb: (...args: unknown[]) => void) => {
        if (!windowListeners[type]) windowListeners[type] = new Set();
        windowListeners[type].add(cb);
      }),
      removeEventListener: vi.fn((type: string, cb: (...args: unknown[]) => void) => {
        windowListeners[type]?.delete(cb);
      }),
    });
    vi.stubGlobal("document", { body: {} });
    vi.stubGlobal("requestAnimationFrame", vi.fn(() => 42));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    vi.stubGlobal("performance", { now: () => 0 });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("initializes a cartridge, destroys previous cartridge on reload, and cleans up on destroy()", () => {
    const canvas = createMockCanvas();
    const engine = new GameEngine({ canvas, gameId: "stub", seed: 2026 });

    const game1 = createStubGame();
    const game2 = createStubGame();

    engine.loadGame(game1);
    expect(game1.init).toHaveBeenCalledTimes(1);
    expect(engine.getSession().status).toBe("running");

    engine.start();
    engine.pause();
    expect(engine.getSession().status).toBe("paused");
    expect(game1.pause).toHaveBeenCalledTimes(1);

    engine.resume();
    expect(engine.getSession().status).toBe("running");
    expect(game1.resume).toHaveBeenCalledTimes(1);

    // Replacing loaded cartridge must destroy the prior instance cleanly
    engine.loadGame(game2);
    expect(game1.destroy).toHaveBeenCalledTimes(1);
    expect(game2.init).toHaveBeenCalledTimes(1);

    engine.restart(9999);
    expect(game2.reset).toHaveBeenCalledWith(9999);
    expect(engine.getSession().seed).toBe(9999);

    engine.destroy();
    expect(game2.destroy).toHaveBeenCalledTimes(1);
    expect(engine.getSession().status).toBe("destroyed");
    expect(windowListeners["keydown"]?.size ?? 0).toBe(0);
    expect(windowListeners["keyup"]?.size ?? 0).toBe(0);
  });

  it("clears globalParticles singleton state on destroy() so particles do not leak between games", () => {
    const canvas = createMockCanvas();
    const engine = new GameEngine({ canvas, gameId: "stub", seed: 1337 });
    const game = createStubGame();
    engine.loadGame(game);

    globalParticles.clear();
    globalParticles.emitBurst(100, 100, 8);

    engine.destroy();

    const probeRenderer = createMockRenderer();
    globalParticles.render(probeRenderer);
    expect(probeRenderer.drawCircle).not.toHaveBeenCalled();
  });

  it("owns per-engine particles cleared on loadGame replacement & restart, and generates bursts deterministically when seeded", () => {
    const canvas = createMockCanvas();
    const engine = new GameEngine({ canvas, gameId: "stub", seed: 555 });
    const game1 = createStubGame();
    const game2 = createStubGame();

    engine.loadGame(game1);
    const ctx1 = game1.contexts[0];
    expect(ctx1.particles).toBe(engine.getParticles());

    ctx1.particles.emitBurst(50, 60, 6);
    globalParticles.emitBurst(10, 20, 4);

    // Replacing the cartridge must clear both engine-owned and legacy globalParticles
    engine.loadGame(game2);
    const rReplace = createMockRenderer();
    engine.getParticles().render(rReplace);
    globalParticles.render(rReplace);
    expect(rReplace.drawCircle).not.toHaveBeenCalled();

    // Seeded ParticleSystem instances produce identical burst positions/sizes/colors
    const psA = new ParticleSystem(new RandomSource(888));
    const psB = new ParticleSystem(new RandomSource(888));
    psA.emitBurst(200, 200, 8);
    psB.emitBurst(200, 200, 8);
    psA.update(1 / 60);
    psB.update(1 / 60);

    const rA = createMockRenderer();
    const rB = createMockRenderer();
    psA.render(rA);
    psB.render(rB);
    expect(vi.mocked(rA.drawCircle).mock.calls).toEqual(vi.mocked(rB.drawCircle).mock.calls);

    engine.destroy();
  });

  it("scales canvas backing store by DPR while preserving logical renderer dimensions across resize and re-init", () => {
    const canvas = createMockCanvas();
    const engine = new GameEngine({
      canvas,
      gameId: "stub",
      seed: 1337,
      dpr: 2,
      logicalWidth: 600,
      logicalHeight: 700,
    });

    expect(canvas.width).toBe(1200);
    expect(canvas.height).toBe(1400);
    expect(engine.getRenderer().getWidth()).toBe(600);
    expect(engine.getRenderer().getHeight()).toBe(700);
    expect(engine.getRenderer().getDpr()).toBe(2);

    // Re-initializing a second engine on the same canvas DOM node must not compound DPR
    engine.destroy();
    const engine2 = new GameEngine({
      canvas,
      gameId: "stub",
      seed: 1337,
      dpr: 2,
      logicalWidth: 600,
      logicalHeight: 700,
    });
    expect(canvas.width).toBe(1200);
    expect(canvas.height).toBe(1400);
    expect(engine2.getRenderer().getWidth()).toBe(600);

    engine2.resize(480, 640, 1.5);
    expect(canvas.width).toBe(720);
    expect(canvas.height).toBe(960);
    expect(engine2.getRenderer().getWidth()).toBe(480);
    expect(engine2.getRenderer().getHeight()).toBe(640);

    engine2.destroy();
  });

  it("supports deterministic headless stepping, Engine 2.0 timers/tweens, debug profiler, and exact replay verification", () => {
    const canvas = createMockCanvas();
    const engine = new GameEngine({
      canvas,
      gameId: "replay-test",
      seed: 4242,
      debug: true,
      logicalWidth: 600,
      logicalHeight: 700,
    });

    let x = 0;
    let score = 0;
    const game: GameInstance = {
      init: (ctx) => {
        ctx.timers.after(0.5, () => {
          score += 100;
        });
        ctx.tweens.to({ v: 0 }, { v: 10 }, 1.0);
      },
      update: (dt) => {
        score += 1;
        void dt;
      },
      render: () => {},
      handleInput: (action, isPressed) => {
        if (isPressed && action === "MOVE_RIGHT") {
          x += 5;
          score += 10;
        }
      },
      pause: () => {},
      resume: () => {},
      reset: () => {
        x = 0;
        score = 0;
        engine.getTimers().after(0.5, () => {
          score += 100;
        });
      },
      destroy: () => {},
      getScore: () => score,
      getLevel: () => 1 + Math.floor(x / 10),
    };

    engine.loadGame(game);
    engine.step(10, false);
    engine.getInput().triggerAction("MOVE_RIGHT", true);
    engine.step(20, true);
    engine.getInput().triggerAction("MOVE_RIGHT", false);
    engine.step(30, false);

    const replay = engine.getSession().exportReplay();
    expect(replay.finalTick).toBe(60);
    expect(replay.finalScore).toBe(170);

    // Execute replay independently and verify identical outcome
    const result = engine.runReplay(replay);
    expect(result.tickCount).toBe(replay.finalTick);
    expect(result.score).toBe(replay.finalScore);
    expect(result.level).toBe(replay.finalLevel);

    // Execute real-time tick-by-tick visual playback via startPlayback()
    const onComplete = vi.fn();
    engine.startPlayback(replay, onComplete);
    expect(engine.isPlayingReplay()).toBe(true);
    expect(engine.getSession().isReplaying).toBe(true);
    expect(engine.getInput().isHardwareInputEnabled()).toBe(false);

    engine.step(replay.finalTick, false);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(engine.isPlayingReplay()).toBe(false);
    expect(engine.getInput().isHardwareInputEnabled()).toBe(true);
    expect(engine.getSession().score).toBe(replay.finalScore);

    engine.destroy();
  });

  it("populates generic capabilities and custom getTelemetry() metrics dynamically without hardcoded game IDs", () => {
    const canvas = createMockCanvas();
    const engine = new GameEngine({
      canvas,
      gameId: "custom-telemetry-game",
      seed: 101,
      logicalWidth: 600,
      logicalHeight: 700,
    });

    const game: GameInstance = {
      init: () => {},
      update: () => {},
      render: () => {},
      handleInput: () => {},
      pause: () => {},
      resume: () => {},
      reset: () => {},
      destroy: () => {},
      getScore: () => 42,
      getLevel: () => 2,
      getLives: () => 5,
      getTelemetry: () => [{ label: "Heat", value: "78%", accent: "pink" }],
    };

    engine.loadGame(game);
    const session = engine.getSession();
    expect(session.hasLinesMetric).toBe(false);
    expect(session.hasLivesMetric).toBe(true);
    expect(session.lives).toBe(5);
    expect(session.customMetrics).toEqual([{ label: "Heat", value: "78%", accent: "pink" }]);

    engine.destroy();
  });
});
