import type { GameSession } from "./GameSession";
import type { InputManager } from "./input/InputManager";
import type { Renderer } from "./rendering/Renderer";
import type { AudioManager } from "./audio/AudioManager";
import type { RandomSource } from "../core/math/random";
import type { ParticleSystem } from "./particles/ParticleSystem";
import type { Camera2D } from "./rendering/Camera2D";
import type { TimerManager } from "./time/TimerManager";
import type { TweenManager } from "./time/TweenManager";

/**
 * Execution context passed to every GameInstance.
 * Provides access to input, renderer, camera, audio synth, particles, deterministic PRNG, timers, tweens, and session lifecycle.
 */
export interface GameContext {
  session: GameSession;
  input: InputManager;
  renderer: Renderer;
  audio: AudioManager;
  random: RandomSource;
  particles: ParticleSystem;
  camera: Camera2D;
  timers: TimerManager;
  tweens: TweenManager;
}
