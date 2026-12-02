import type { SessionOutcome } from "../../core/types/game";
import type { PlayerStats } from "../../core/types/player";
import type { SessionReplay } from "../../engine/GameSession";
import { getStorageItem, setStorageItem } from "./localStorage";

const DEFAULT_PLAYER_STATS: PlayerStats = {
  gamesPlayed: 0,
  totalPlayTimeSeconds: 0,
  highScores: {
    tetris: 0,
    snake: 0,
    breakout: 0,
    minesweeper: 0,
    pong: 0,
  },
  winsByGame: {},
  bestDailyScores: {},
  cartridgesUnlocked: ["tetris", "snake", "breakout", "minesweeper", "pong"],
  favorites: [],
};

export function loadPlayerStats(): PlayerStats {
  const raw = getStorageItem<PlayerStats>("progress", DEFAULT_PLAYER_STATS);
  return {
    ...DEFAULT_PLAYER_STATS,
    ...raw,
    highScores: { ...DEFAULT_PLAYER_STATS.highScores, ...(raw.highScores ?? {}) },
    winsByGame: { ...(raw.winsByGame ?? {}) },
    bestDailyScores: { ...(raw.bestDailyScores ?? {}) },
  };
}

export function getTodayDateKey(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function recordGameSessionEnd(
  gameId: string,
  score: number,
  durationSeconds: number,
  outcome: SessionOutcome = "lost",
  dailyDateKey?: string
): { isNewHighScore: boolean; isNewDailyBest: boolean; stats: PlayerStats } {
  const stats = loadPlayerStats();
  stats.gamesPlayed++;
  stats.totalPlayTimeSeconds += Math.max(0, Math.floor(durationSeconds));

  const prevHigh = stats.highScores[gameId] || 0;
  const isNewHighScore = score > prevHigh;

  if (isNewHighScore) {
    stats.highScores[gameId] = score;
  }

  if (outcome === "won") {
    stats.winsByGame = stats.winsByGame ?? {};
    stats.winsByGame[gameId] = (stats.winsByGame[gameId] || 0) + 1;
  }

  let isNewDailyBest = false;
  if (dailyDateKey) {
    stats.bestDailyScores = stats.bestDailyScores ?? {};
    const gameDaily = { ...(stats.bestDailyScores[gameId] ?? {}) };
    const prevDaily = gameDaily[dailyDateKey] || 0;
    if (score > prevDaily) {
      gameDaily[dailyDateKey] = score;
      isNewDailyBest = true;
    }
    stats.bestDailyScores[gameId] = gameDaily;
  }

  stats.lastPlayed = {
    gameId,
    timestamp: Date.now(),
  };

  setStorageItem("progress", stats);
  return { isNewHighScore, isNewDailyBest, stats };
}

export function saveBestScoreIfHigher(
  gameId: string,
  score: number,
  dailyDateKey?: string
): { isNewHighScore: boolean; highScore: number } {
  if (score <= 0) {
    const stats = loadPlayerStats();
    return { isNewHighScore: false, highScore: stats.highScores[gameId] || 0 };
  }

  const stats = loadPlayerStats();
  const prevHigh = stats.highScores[gameId] || 0;
  let changed = false;
  let isNewHighScore = false;

  if (score > prevHigh) {
    stats.highScores[gameId] = score;
    isNewHighScore = true;
    changed = true;
  }

  if (dailyDateKey) {
    stats.bestDailyScores = stats.bestDailyScores ?? {};
    const gameDaily = { ...(stats.bestDailyScores[gameId] ?? {}) };
    if (score > (gameDaily[dailyDateKey] || 0)) {
      gameDaily[dailyDateKey] = score;
      stats.bestDailyScores[gameId] = gameDaily;
      changed = true;
    }
  }

  if (changed) {
    setStorageItem("progress", stats);
  }

  return { isNewHighScore, highScore: stats.highScores[gameId] || 0 };
}

export function saveLastReplay(gameId: string, replay: SessionReplay): void {
  // Guard size cleanly for client localStorage (~50k frames max)
  if (replay.inputs.length > 50000) return;
  setStorageItem(`replay:${gameId}`, replay);
}

export function loadLastReplay(gameId: string): SessionReplay | null {
  return getStorageItem<SessionReplay | null>(`replay:${gameId}`, null);
}

export function toggleFavoriteGame(gameId: string): boolean {
  const stats = loadPlayerStats();
  const exists = stats.favorites.includes(gameId);
  if (exists) {
    stats.favorites = stats.favorites.filter((id) => id !== gameId);
  } else {
    stats.favorites.push(gameId);
  }
  setStorageItem("progress", stats);
  return !exists;
}
