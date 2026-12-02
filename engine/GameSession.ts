import type { GameStatus, HudMetric, SessionOutcome } from "../core/types/game";

export interface ReplayFrame {
  tick: number;
  action: string;
  isPressed: boolean;
}

export interface SessionReplay {
  gameId: string;
  seed: number;
  finalScore: number;
  finalLevel: number;
  finalTick: number;
  outcome: SessionOutcome;
  inputs: ReplayFrame[];
}

export type SessionStateListener = (session: GameSession) => void;

/**
 * Manages the lifecycle state, seed, scoring, outcome, and playback recording for a single game session.
 */
export class GameSession {
  public readonly gameId: string;
  public seed: number;
  public status: GameStatus = "idle";
  public outcome: SessionOutcome = "none";
  public isReplaying: boolean = false;
  public score: number = 0;
  public level: number = 1;
  public lines: number = 0;
  public lives: number = 3;
  public hasLinesMetric: boolean = false;
  public hasLivesMetric: boolean = false;
  public customMetrics: HudMetric[] = [];
  public elapsedTime: number = 0; // in seconds
  public tickCount: number = 0;
  public frameCount: number = 0;
  public replayInputs: ReplayFrame[] = [];

  private listeners: Set<SessionStateListener> = new Set();

  constructor(gameId: string, seed: number = 1337) {
    this.gameId = gameId;
    this.seed = seed;
  }

  public subscribe(listener: SessionStateListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public clearListeners(): void {
    this.listeners.clear();
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener(this);
    }
  }

  public setStatus(newStatus: GameStatus): void {
    if (this.status === newStatus) return;
    this.status = newStatus;
    if (newStatus === "game-over" && this.outcome === "none") {
      this.outcome = "lost";
    }
    this.notify();
  }

  public endSession(outcome: Exclude<SessionOutcome, "none"> = "ended"): void {
    const changed = this.outcome !== outcome || this.status !== "game-over";
    this.outcome = outcome;
    this.status = "game-over";
    if (changed) {
      this.notify();
    }
  }

  public setScore(score: number): void {
    if (this.score !== score) {
      this.score = score;
      this.notify();
    }
  }

  public addScore(delta: number): void {
    this.setScore(this.score + delta);
  }

  public setLevel(level: number): void {
    if (this.level !== level) {
      this.level = level;
      this.notify();
    }
  }

  public setLines(lines: number): void {
    if (this.lines !== lines) {
      this.lines = lines;
      this.notify();
    }
  }

  public setLives(lives: number): void {
    if (this.lives !== lives) {
      this.lives = lives;
      this.notify();
    }
  }

  public setCapabilities(capabilities: { hasLines: boolean; hasLives: boolean }): void {
    const changed =
      this.hasLinesMetric !== capabilities.hasLines ||
      this.hasLivesMetric !== capabilities.hasLives;
    this.hasLinesMetric = capabilities.hasLines;
    this.hasLivesMetric = capabilities.hasLives;
    if (changed) {
      this.notify();
    }
  }

  public setReplaying(replaying: boolean): void {
    if (this.isReplaying !== replaying) {
      this.isReplaying = replaying;
      this.notify();
    }
  }

  /**
   * Updates core HUD metrics in a single batched subscriber notification per simulation tick.
   */
  public syncMetrics(metrics: {
    score?: number;
    level?: number;
    lines?: number;
    lives?: number;
    customMetrics?: HudMetric[];
  }): void {
    let changed = false;
    if (metrics.score !== undefined && this.score !== metrics.score) {
      this.score = metrics.score;
      changed = true;
    }
    if (metrics.level !== undefined && this.level !== metrics.level) {
      this.level = metrics.level;
      changed = true;
    }
    if (metrics.lines !== undefined && this.lines !== metrics.lines) {
      this.lines = metrics.lines;
      changed = true;
    }
    if (metrics.lives !== undefined && this.lives !== metrics.lives) {
      this.lives = metrics.lives;
      changed = true;
    }
    if (metrics.customMetrics !== undefined) {
      const next = metrics.customMetrics;
      const customChanged =
        next.length !== this.customMetrics.length ||
        next.some(
          (m, idx) =>
            m.label !== this.customMetrics[idx]?.label ||
            m.value !== this.customMetrics[idx]?.value ||
            m.accent !== this.customMetrics[idx]?.accent
        );
      if (customChanged) {
        this.customMetrics = next.map((m) => ({ ...m }));
        changed = true;
      }
    }
    if (changed) {
      this.notify();
    }
  }

  public recordInput(action: string, isPressed: boolean): void {
    this.replayInputs.push({
      tick: this.tickCount,
      action,
      isPressed,
    });
  }

  public exportReplay(): SessionReplay {
    return {
      gameId: this.gameId,
      seed: this.seed,
      finalScore: this.score,
      finalLevel: this.level,
      finalTick: this.tickCount,
      outcome: this.outcome,
      inputs: this.replayInputs.map((f) => ({ ...f })),
    };
  }

  public reset(newSeed?: number): void {
    this.seed = newSeed !== undefined ? newSeed : this.seed;
    this.status = "ready";
    this.outcome = "none";
    this.score = 0;
    this.level = 1;
    this.lines = 0;
    this.lives = 3;
    this.customMetrics = [];
    this.elapsedTime = 0;
    this.tickCount = 0;
    this.frameCount = 0;
    this.replayInputs = [];
    this.notify();
  }
}
