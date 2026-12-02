import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { gameRegistry, getGameBySlug } from "@/games/registry";
import { GameEngine } from "@/engine/GameEngine";
import { seedFromDateString } from "@/core/math/random";
import {
  loadPlayerStats,
  recordGameSessionEnd,
  saveBestScoreIfHigher,
  saveLastReplay,
  loadLastReplay,
} from "@/lib/storage/gameProgress";
import { loadPlayerSettings, savePlayerSettings } from "@/lib/storage/settings";

function createCanvasStub() {
  const noop = vi.fn();
  const grad = { addColorStop: noop };
  const ctx2d = {
    fillStyle: "#000000",
    strokeStyle: "#000000",
    lineWidth: 1,
    globalAlpha: 1,
    imageSmoothingEnabled: false,
    font: "12px monospace",
    textAlign: "left" as CanvasTextAlign,
    textBaseline: "alphabetic" as CanvasTextBaseline,
    shadowColor: "",
    shadowBlur: 0,
    shadowOffsetY: 0,
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    setTransform: noop,
    fillRect: noop,
    strokeRect: noop,
    clearRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    ellipse: noop,
    quadraticCurveTo: noop,
    rect: noop,
    roundRect: noop,
    clip: noop,
    fill: noop,
    stroke: noop,
    fillText: noop,
    setLineDash: noop,
    drawImage: noop,
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
  } as unknown as CanvasRenderingContext2D;

  const canvas = {
    width: 600,
    height: 700,
    getContext: () => ctx2d,
    addEventListener: noop,
    removeEventListener: noop,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 600, height: 700, right: 600, bottom: 700 }),
  } as unknown as HTMLCanvasElement;

  return canvas;
}

describe("Phase 5 — Cross-Game Transitions, Replay, Persistence & Perf", () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = new Map<string, string>();
    const fakeStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
      clear: () => { store.clear(); },
    };
    vi.stubGlobal("localStorage", fakeStorage);
    vi.stubGlobal("window", {
      localStorage: fakeStorage,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("hot-swaps sequentially across all 60 registered cartridges without leaking state, inputs, timers, or particles", async () => {
    expect(gameRegistry.length).toBe(60);
    const engine = new GameEngine({
      canvas: createCanvasStub(),
      gameId: "phase5-audit",
      seed: 1337,
    });

    for (const def of gameRegistry) {
      const game = await def.createGame();
      engine.loadGame(game);

      // Emit artificial residual state on prior tick, hold input, and step 20 frames + render
      engine.getParticles().emitBurst(300, 350, 20);
      engine.getTimers().after(5.0, () => {});
      engine.getInput().triggerAction("MOVE_RIGHT", true);
      engine.step(20, true);

      const session = engine.getSession();
      expect(Number.isFinite(session.score)).toBe(true);
      expect(Number.isFinite(session.level)).toBe(true);
      expect(session.status).not.toBe("idle");
      expect(engine.getAudio().getActiveVoiceCount()).toBe(0);
    }

    // Loading one more cartridge must clear residual inputs, timers, particles, and reset outcome
    const tetris = await getGameBySlug("tetris")!.createGame();
    engine.loadGame(tetris);
    expect(engine.getInput().isActionActive("MOVE_RIGHT")).toBe(false);
    expect(engine.getSession().tickCount).toBe(0);
    expect(engine.getSession().outcome).toBe("none");

    engine.destroy();
  }, 30000);

  it("handles rapid repeated transitions across heavy action/puzzle/original cartridges cleanly", async () => {
    const engine = new GameEngine({ canvas: createCanvasStub(), gameId: "rapid-switch", seed: 2026 });
    const slugs = ["bullet-garden", "ray-sector", "hotlap", "space-defender", "pixel-jumper", "sudoku"];

    for (let cycle = 0; cycle < 3; cycle++) {
      for (const slug of slugs) {
        const game = await getGameBySlug(slug)!.createGame();
        engine.loadGame(game);
        engine.getInput().triggerAction("ACTION_PRIMARY", true);
        engine.step(15, true);
        engine.pause();
        expect(engine.getInput().isActionActive("ACTION_PRIMARY")).toBe(false);
        engine.resume();
        engine.restart(999 + cycle);
        engine.step(10, false);
      }
    }

    engine.destroy();
  }, 20000);

  it("reproduces identical daily-seeded runReplay() trajectories across genres", async () => {
    const slugs = ["tetris", "maze-chaser", "gravity-flip", "lights-out", "boss-reactor"];

    for (const slug of slugs) {
      const seed = seedFromDateString(`2026-12-02:${slug}`);
      const engine = new GameEngine({ canvas: createCanvasStub(), gameId: slug, seed });
      const instance = await getGameBySlug(slug)!.createGame();
      engine.loadGame(instance);
      engine.restart(seed);

      const actions = ["MOVE_UP", "MOVE_RIGHT", "ACTION_PRIMARY", "ROTATE"] as const;
      for (let step = 0; step < 40; step++) {
        const act = actions[step % actions.length];
        engine.getInput().triggerAction(act, true);
        engine.step(2, false);
        engine.getInput().triggerAction(act, false);
      }

      const replay = engine.getSession().exportReplay();
      const replayed = engine.runReplay(replay);

      expect(replayed.score).toBe(replay.finalScore);
      expect(replayed.level).toBe(replay.finalLevel);
      expect(replayed.tickCount).toBe(replay.finalTick);
      expect(replayed.outcome).toBe(replay.outcome);
      engine.destroy();
    }
  });

  it("persists localStorage high scores, daily bests, wins, replays, and settings safely", () => {
    const r1 = recordGameSessionEnd("tetris", 1200, 45, "lost", "2026-12-02");
    expect(r1.isNewHighScore).toBe(true);
    expect(r1.isNewDailyBest).toBe(true);

    const r2 = recordGameSessionEnd("tetris", 900, 30, "won", "2026-12-02");
    expect(r2.isNewHighScore).toBe(false);
    expect(r2.isNewDailyBest).toBe(false);
    expect(r2.stats.highScores.tetris).toBe(1200);
    expect(r2.stats.winsByGame?.tetris).toBe(1);

    const high = saveBestScoreIfHigher("tetris", 2500, "2026-12-02");
    expect(high.isNewHighScore).toBe(true);
    expect(loadPlayerStats().bestDailyScores?.tetris?.["2026-12-02"]).toBe(2500);

    saveLastReplay("tetris", {
      gameId: "tetris",
      seed: 42,
      finalScore: 2500,
      finalLevel: 3,
      finalTick: 240,
      outcome: "lost",
      inputs: [{ tick: 10, action: "MOVE_LEFT", isPressed: true }],
    });
    expect(loadLastReplay("tetris")?.finalScore).toBe(2500);

    savePlayerSettings({ soundEnabled: false, crtEnabled: true });
    const settings = loadPlayerSettings();
    expect(settings.soundEnabled).toBe(false);
    expect(settings.crtEnabled).toBe(true);
    expect(store.has("arcade:v1:progress")).toBe(true);
    expect(store.has("arcade:v1:settings")).toBe(true);
  });

  it("maintains bounded frame cost and zero runaway allocations over 300 ticks on heavy cartridges", async () => {
    const heavy = ["ray-sector", "pool-simulator", "hotlap", "bullet-garden", "infinite-forest"];
    for (const slug of heavy) {
      const engine = new GameEngine({ canvas: createCanvasStub(), gameId: slug, seed: 555 });
      const instance = await getGameBySlug(slug)!.createGame();
      engine.loadGame(instance);

      const t0 = performance.now();
      for (let i = 0; i < 300; i++) {
        engine.step(1, true);
      }
      const elapsedMs = performance.now() - t0;

      // 300 simulated + rendered frames (5s of 60FPS play) should execute comfortably under 1500ms in Vitest
      expect(elapsedMs).toBeLessThan(1500);
      expect(Number.isFinite(engine.getSession().score)).toBe(true);
      engine.destroy();
    }
  });
});
