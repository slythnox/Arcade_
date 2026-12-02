import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  loadPlayerStats,
  recordGameSessionEnd,
  saveBestScoreIfHigher,
  saveLastReplay,
  loadLastReplay,
  getTodayDateKey,
} from "@/lib/storage/gameProgress";

function createLocalStorageStub() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
  };
}

describe("gameProgress — win/loss/daily persistence & local replays", () => {
  let ls: ReturnType<typeof createLocalStorageStub>;

  beforeEach(() => {
    ls = createLocalStorageStub();
    vi.stubGlobal("window", { localStorage: ls });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("persists high scores for both won and lost outcomes and counts wins only for 'won'", () => {
    const loss = recordGameSessionEnd("minesweeper", 420, 35, "lost");
    expect(loss.isNewHighScore).toBe(true);
    expect(loss.stats.highScores.minesweeper).toBe(420);
    expect(loss.stats.winsByGame?.minesweeper ?? 0).toBe(0);
    expect(loss.stats.gamesPlayed).toBe(1);

    const win = recordGameSessionEnd("minesweeper", 950, 42, "won", "2026-12-02");
    expect(win.isNewHighScore).toBe(true);
    expect(win.isNewDailyBest).toBe(true);
    expect(win.stats.highScores.minesweeper).toBe(950);
    expect(win.stats.winsByGame?.minesweeper).toBe(1);
    expect(win.stats.bestDailyScores?.minesweeper?.["2026-12-02"]).toBe(950);
    expect(win.stats.gamesPlayed).toBe(2);

    // Lower daily score should not overwrite higher daily best
    const lowerDaily = recordGameSessionEnd("minesweeper", 300, 15, "won", "2026-12-02");
    expect(lowerDaily.isNewHighScore).toBe(false);
    expect(lowerDaily.isNewDailyBest).toBe(false);
    expect(lowerDaily.stats.bestDailyScores?.minesweeper?.["2026-12-02"]).toBe(950);
    expect(lowerDaily.stats.winsByGame?.minesweeper).toBe(2);
  });

  it("flushes premature higher scores cleanly via saveBestScoreIfHigher without incrementing gamesPlayed", () => {
    recordGameSessionEnd("hotlap", 500, 20, "lost");
    const ignored = saveBestScoreIfHigher("hotlap", 0);
    expect(ignored.isNewHighScore).toBe(false);

    const saved = saveBestScoreIfHigher("hotlap", 1200, "2026-12-02");
    expect(saved.isNewHighScore).toBe(true);
    expect(saved.highScore).toBe(1200);

    const stats = loadPlayerStats();
    expect(stats.gamesPlayed).toBe(1);
    expect(stats.bestDailyScores?.hotlap?.["2026-12-02"]).toBe(1200);
  });

  it("persists and loads client-side SessionReplay payloads and hydrates legacy progress cleanly", () => {
    // Legacy v1 progress payload without winsByGame or bestDailyScores
    ls.setItem(
      "arcade:v1:progress",
      JSON.stringify({
        gamesPlayed: 5,
        totalPlayTimeSeconds: 90,
        highScores: { tetris: 2000 },
        cartridgesUnlocked: ["tetris"],
        favorites: [],
      })
    );
    const hydrated = loadPlayerStats();
    expect(hydrated.highScores.tetris).toBe(2000);
    expect(hydrated.winsByGame).toEqual({});
    expect(hydrated.bestDailyScores).toEqual({});

    saveLastReplay("tetris", {
      gameId: "tetris",
      seed: 1337,
      finalScore: 2000,
      finalLevel: 3,
      finalTick: 180,
      outcome: "lost",
      inputs: [{ tick: 10, action: "ROTATE", isPressed: true }],
    });

    const loaded = loadLastReplay("tetris");
    expect(loaded?.finalScore).toBe(2000);
    expect(loaded?.inputs).toHaveLength(1);
    expect(getTodayDateKey(new Date("2026-12-02T10:00:00Z"))).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
