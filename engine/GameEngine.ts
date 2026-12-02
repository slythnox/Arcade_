/** ARCADE_ v1.2.2 */
import { GameSession, type SessionReplay } from "./GameSession";
import { GameLoop } from "./GameLoop";
import { InputManager } from "./input/InputManager";
import { PixelRenderer } from "./rendering/PixelRenderer";
import { Camera2D } from "./rendering/Camera2D";
import type { AudioManager} from "./audio/AudioManager";
import { getAudioManager } from "./audio/AudioManager";
import { RandomSource } from "../core/math/random";
import { ParticleSystem, globalParticles } from "./particles/ParticleSystem";
import { TimerManager } from "./time/TimerManager";
import { TweenManager } from "./time/TweenManager";
import { profiler } from "./debug/profiler";
import { MemoryOverlay } from "./debug/MemoryOverlay";
import type { GameInstance } from "../games/types";
import type { GameAction, SessionOutcome } from "../core/types/game";
import type { GameContext } from "./GameContext";

export interface GameEngineOptions {
  canvas: HTMLCanvasElement;
  gameId: string;
  seed?: number;
  pixelSize?: number;
  dpr?: number;
  logicalWidth?: number;
  logicalHeight?: number;
  debug?: boolean;
  onFPS?: (fps: number) => void;
}

function getSafeDevicePixelRatio(): number {
  if (typeof window === "undefined") return 1;
  const raw = (window as { devicePixelRatio?: number }).devicePixelRatio;
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 1) return 1;
  return Math.min(raw, 2);
}

/**
 * Master Game Engine.
 * Hosts the canvas, initializes input/render/audio/PRNG, runs the deterministic loop,
 * and orchestrates the loaded GameInstance.
 */
export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx2D: CanvasRenderingContext2D;
  private renderer: PixelRenderer;
  private input: InputManager;
  private audio: AudioManager;
  private random: RandomSource;
  private particles: ParticleSystem;
  private camera: Camera2D;
  private timers: TimerManager;
  private tweens: TweenManager;
  private memoryOverlay: MemoryOverlay;
  private debugEnabled: boolean;
  private session: GameSession;
  private loop: GameLoop;
  private logicalWidth: number;
  private logicalHeight: number;
  private dpr: number;
  private game: GameInstance | null = null;
  private unsubscribeInput: (() => void) | null = null;
  private playback: {
    replay: SessionReplay;
    nextIndex: number;
    onComplete?: () => void;
  } | null = null;

  constructor(options: GameEngineOptions) {
    this.canvas = options.canvas;
    const ctx = this.canvas.getContext("2d", { alpha: false });
    if (!ctx) {
      throw new Error("GameEngine: Failed to get 2D canvas context");
    }
    this.ctx2D = ctx;

    this.logicalWidth = options.logicalWidth ?? (this.canvas.width || 600);
    this.logicalHeight = options.logicalHeight ?? (this.canvas.height || 700);
    this.dpr = Math.max(1, Math.min(options.dpr ?? getSafeDevicePixelRatio(), 2));

    this.canvas.width = Math.round(this.logicalWidth * this.dpr);
    this.canvas.height = Math.round(this.logicalHeight * this.dpr);

    this.renderer = new PixelRenderer(
      this.ctx2D,
      this.logicalWidth,
      this.logicalHeight,
      options.pixelSize || 2,
      this.dpr
    );

    this.input = new InputManager();
    this.audio = getAudioManager();
    this.random = new RandomSource(options.seed || 1337);
    this.particles = new ParticleSystem(this.random);
    this.camera = new Camera2D(this.logicalWidth, this.logicalHeight, this.random);
    this.timers = new TimerManager();
    this.tweens = new TweenManager();
    this.memoryOverlay = new MemoryOverlay(Boolean(options.debug));
    this.debugEnabled = this.memoryOverlay.isVisible;
    if (this.debugEnabled) {
      profiler.enable();
    }
    this.session = new GameSession(options.gameId, options.seed || 1337);

    this.loop = new GameLoop(
      (dt) => this.update(dt),
      () => this.render(),
      options.onFPS
    );
  }

  public getSession(): GameSession {
    return this.session;
  }

  public getInput(): InputManager {
    return this.input;
  }

  public getAudio(): AudioManager {
    return this.audio;
  }

  public getRenderer(): PixelRenderer {
    return this.renderer;
  }

  public getParticles(): ParticleSystem {
    return this.particles;
  }

  public getCamera(): Camera2D {
    return this.camera;
  }

  public getTimers(): TimerManager {
    return this.timers;
  }

  public getTweens(): TweenManager {
    return this.tweens;
  }

  public step(ticks: number = 1, renderAfter: boolean = false): void {
    this.loop.stepTicks(ticks, renderAfter);
  }

  public resize(width: number, height: number, dpr?: number): void {
    this.logicalWidth = Math.max(1, width);
    this.logicalHeight = Math.max(1, height);
    this.dpr = Math.max(1, Math.min(dpr ?? getSafeDevicePixelRatio(), 2));

    this.canvas.width = Math.round(this.logicalWidth * this.dpr);
    this.canvas.height = Math.round(this.logicalHeight * this.dpr);
    this.renderer.setDimensions(this.logicalWidth, this.logicalHeight, this.dpr);
    this.input.setLogicalDimensions(this.logicalWidth, this.logicalHeight);
    this.camera.setViewportSize(this.logicalWidth, this.logicalHeight);
  }

  public loadGame(game: GameInstance): void {
    this.stopPlayback(false);
    if (this.game) {
      this.game.destroy();
    }

    // Isolate subsystem state between cartridge transitions
    this.audio.stopAllVoices();
    this.input.releaseActiveActions();
    this.particles.clear();
    this.particles.setRandom(this.random);
    globalParticles.clear();
    globalParticles.setRandom(this.random);
    this.timers.clear();
    this.tweens.clear();
    this.camera.resetState();
    this.camera.setRandom(this.random);
    this.session.reset(this.session.seed);

    this.game = game;
    this.input.setHardwareInputEnabled(true);
    this.input.attach();
    this.input.attachCanvas(this.canvas, this.logicalWidth, this.logicalHeight);

    const context: GameContext = {
      session: this.session,
      input: this.input,
      renderer: this.renderer,
      audio: this.audio,
      random: this.random,
      particles: this.particles,
      camera: this.camera,
      timers: this.timers,
      tweens: this.tweens,
    };

    this.game.init(context);
    this.session.setCapabilities({
      hasLines: typeof this.game.getLines === "function",
      hasLives: typeof this.game.getLives === "function",
    });
    this.session.syncMetrics({
      score: this.game.getScore(),
      level: this.game.getLevel(),
      lines: this.game.getLines ? this.game.getLines() : undefined,
      lives: this.game.getLives ? this.game.getLives() : undefined,
      customMetrics: this.game.getTelemetry ? this.game.getTelemetry() : undefined,
    });
    this.session.setStatus("running");

    // Listen to inputs
    if (this.unsubscribeInput) {
      this.unsubscribeInput();
    }

    this.unsubscribeInput = this.input.addListener((action: GameAction, isPressed: boolean) => {
      if (this.game) {
        if (action === "PAUSE" && isPressed) {
          this.togglePause();
        } else if (action === "RESTART" && isPressed) {
          this.restart();
        } else if (this.session.status === "running" || !isPressed) {
          this.session.recordInput(action, isPressed);
          this.game.handleInput(action, isPressed);
        }
      }
    });
  }

  public start(): void {
    if (this.game) {
      this.session.setStatus("running");
    } else {
      this.session.setStatus("ready");
    }
    this.loop.start();
  }

  public pause(): void {
    if (this.session.status === "running") {
      this.session.setStatus("paused");
      this.loop.pause();
      this.audio.stopAllVoices();
      this.input.releaseActiveActions();
      if (this.game) {
        this.game.pause();
      }
    }
  }

  public resume(): void {
    if (this.session.status === "paused") {
      this.session.setStatus("running");
      this.loop.resume();
      if (this.game) {
        this.game.resume();
      }
    }
  }

  public togglePause(): void {
    if (this.session.status === "running") {
      this.pause();
    } else if (this.session.status === "paused") {
      this.resume();
    }
  }

  public restart(newSeed?: number): void {
    this.stopPlayback(false);
    const seed = newSeed !== undefined ? newSeed : this.session.seed;
    this.random.reset(seed);
    this.particles.clear();
    this.particles.setRandom(this.random);
    globalParticles.clear();
    globalParticles.setRandom(this.random);
    this.timers.clear();
    this.tweens.clear();
    this.camera.resetState();
    this.camera.setRandom(this.random);
    this.session.reset(seed);
    if (this.game) {
      this.game.reset(seed);
    }
    this.session.setStatus("running");
    this.loop.resume();
  }

  public isPlayingReplay(): boolean {
    return this.playback !== null;
  }

  /**
   * Starts real-time 60Hz visual replay playback of a recorded SessionReplay.
   * Hardware keyboard/pointer/gamepad input is disabled until playback finishes or stops.
   */
  public startPlayback(replay: SessionReplay, onComplete?: () => void): void {
    if (!this.game) {
      throw new Error("GameEngine.startPlayback: No game loaded");
    }

    const clonedReplay: SessionReplay = {
      ...replay,
      inputs: replay.inputs.map((f) => ({ ...f })),
    };

    this.restart(clonedReplay.seed);
    this.input.setHardwareInputEnabled(false);
    this.session.setReplaying(true);
    this.playback = {
      replay: clonedReplay,
      nextIndex: 0,
      onComplete,
    };

    if (clonedReplay.finalTick === 0) {
      this.stopPlayback(true);
    }
  }

  public stopPlayback(invokeCallback: boolean = false): void {
    const active = this.playback;
    this.playback = null;
    this.input.setHardwareInputEnabled(true);
    this.session.setReplaying(false);
    if (invokeCallback && active?.onComplete) {
      active.onComplete();
    }
  }

  /**
   * Replays a recorded SessionReplay deterministically against the loaded cartridge.
   */
  public runReplay(replay: SessionReplay): {
    score: number;
    level: number;
    tickCount: number;
    outcome: SessionOutcome;
  } {
    if (!this.game) {
      throw new Error("GameEngine.runReplay: No game loaded");
    }

    const wasPaused = this.loop.getIsPaused();
    const wasRunning = this.loop.getIsRunning();
    this.loop.pause();
    this.restart(replay.seed);

    let frameIdx = 0;
    const inputs = replay.inputs;

    for (let tick = 0; tick < replay.finalTick; tick++) {
      while (frameIdx < inputs.length && inputs[frameIdx].tick <= tick) {
        const frame = inputs[frameIdx];
        this.input.triggerAction(frame.action as GameAction, frame.isPressed);
        frameIdx++;
      }
      this.step(1, false);
    }

    while (frameIdx < inputs.length && inputs[frameIdx].tick <= replay.finalTick) {
      const frame = inputs[frameIdx];
      this.input.triggerAction(frame.action as GameAction, frame.isPressed);
      frameIdx++;
    }

    if (wasRunning && !wasPaused) {
      this.loop.resume();
    }

    return {
      score: this.session.score,
      level: this.session.level,
      tickCount: this.session.tickCount,
      outcome: this.session.outcome,
    };
  }

  private update(dt: number): void {
    if (this.session.status !== "running" || !this.game) return;

    if (this.debugEnabled) profiler.beginUpdate();

    if (this.playback) {
      const { replay } = this.playback;
      while (
        this.playback.nextIndex < replay.inputs.length &&
        replay.inputs[this.playback.nextIndex].tick <= this.session.tickCount
      ) {
        const frame = replay.inputs[this.playback.nextIndex];
        this.input.triggerAction(frame.action as GameAction, frame.isPressed);
        this.playback.nextIndex++;
      }
    } else {
      this.input.pollGamepad();
    }
    this.input.advanceHoldTimers(dt);

    this.session.tickCount++;
    this.session.elapsedTime += dt;

    this.timers.update(dt);
    this.tweens.update(dt);
    this.camera.update(dt);
    this.game.update(dt);
    this.input.endFrame();

    // Batched session metric sync
    this.session.syncMetrics({
      score: this.game.getScore(),
      level: this.game.getLevel(),
      lines: this.game.getLines ? this.game.getLines() : undefined,
      lives: this.game.getLives ? this.game.getLives() : undefined,
      customMetrics: this.game.getTelemetry ? this.game.getTelemetry() : undefined,
    });

    if (this.playback && this.session.tickCount >= this.playback.replay.finalTick) {
      this.stopPlayback(true);
    }

    if (this.debugEnabled) profiler.endUpdate();
  }

  private render(): void {
    if (this.debugEnabled) profiler.beginRender();
    this.session.frameCount++;
    this.renderer.resetTransform();
    if (this.game) {
      this.game.render(this.renderer);
    } else {
      this.renderer.clear("#050705");
      this.renderer.drawText("NO CARTRIDGE LOADED", this.renderer.getWidth() / 2, this.renderer.getHeight() / 2, {
        align: "center",
        color: "#4ADE80",
      });
    }
    if (this.debugEnabled) {
      profiler.endRender();
      const last = profiler.getLastFrame();
      this.memoryOverlay.update({
        fps: last?.fps ?? this.loop.getFPS(),
        updateMs: last?.updateMs ?? 0,
        renderMs: last?.renderMs ?? 0,
        score: this.session.score,
        level: this.session.level,
        gameName: this.session.gameId,
      });
      this.memoryOverlay.render(this.ctx2D, this.logicalWidth);
    }
  }

  public destroy(): void {
    this.stopPlayback(false);
    this.loop.stop();
    this.audio.stopAllVoices();
    if (this.unsubscribeInput) {
      this.unsubscribeInput();
      this.unsubscribeInput = null;
    }
    this.input.detach();
    if (this.game) {
      this.game.destroy();
      this.game = null;
    }
    this.timers.clear();
    this.tweens.clear();
    this.camera.resetState();
    this.particles.clear();
    globalParticles.clear();
    globalParticles.setRandom(null);
    this.session.setStatus("destroyed");
    this.session.clearListeners();
    if (this.debugEnabled) {
      profiler.reset();
    }
  }
}
