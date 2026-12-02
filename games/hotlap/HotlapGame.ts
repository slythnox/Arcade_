/** ARCADE_ v1.2.2 */
import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { GameAction, HudMetric } from "../../core/types/game";
import { Vector2 } from "../../core/math/vector";
import type {
  CarPhysicsState,
  CircuitDefinition,
  SkidMark,
  SmokeParticle,
  CrashDebrisParticle,
  SectorSplit,
} from "./types";
import { HOTLAP_CIRCUITS } from "./tracks";
import { TrackSpline } from "./spline";
import { HotlapPhysics, DEFAULT_PHYSICS_PARAMS } from "./physics";
import { GhostManager } from "./ghost";
import { HotlapRenderer } from "./renderer";

export class HotlapGame implements GameInstance {
  private ctx!: GameContext;
  private circuitIdx: number = 0;
  private circuit!: CircuitDefinition;
  private spline!: TrackSpline;
  private ghostManager!: GhostManager;
  private lastProj!: ReturnType<TrackSpline["project"]>;

  // Car Physics State
  private car!: CarPhysicsState;
  private skidBuffer: SkidMark[] = [];
  private smokeBuffer: SmokeParticle[] = [];
  private debrisBuffer: CrashDebrisParticle[] = [];

  // Keyboard & Pointer Input State
  private leftPressed: boolean = false;
  private rightPressed: boolean = false;
  private upPressed: boolean = false;
  private downPressed: boolean = false;
  private handbrakePressed: boolean = false;

  // Timing & Lap State
  private lapTime: number = 0;
  private currentLap: number = 1;
  private isLapValid: boolean = true;
  private sectors: SectorSplit = { s1Time: null, s2Time: null, s3Time: null, lapTime: null };
  private passedS1: boolean = false;
  private passedS2: boolean = false;
  private prevProgress: number = 0;
  private score: number = 0;
  private isPaused: boolean = false;

  // Camera & Audio
  private cameraPos: Vector2 = new Vector2(0, 0);
  private cameraZoom: number = 0.85;
  private audioTimer: number = 0;

  public init(ctx: GameContext): void {
    this.ctx = ctx;
    this.score = 0;
    this.loadCircuit(0);
  }

  public loadCircuit(idx: number): void {
    this.circuitIdx = Math.max(0, Math.min(HOTLAP_CIRCUITS.length - 1, idx));
    this.circuit = HOTLAP_CIRCUITS[this.circuitIdx];
    this.spline = new TrackSpline(this.circuit.points, this.circuit.width);
    this.ghostManager = new GhostManager(this.circuit.id);

    this.resetCar();
    this.lastProj = this.spline.project(this.car.pos.x, this.car.pos.y);
    this.skidBuffer = [];
    this.smokeBuffer = [];
    this.debrisBuffer = [];
    this.lapTime = 0;
    this.currentLap = 1;
    this.isLapValid = true;
    this.sectors = { s1Time: null, s2Time: null, s3Time: null, lapTime: null };
    this.passedS1 = false;
    this.passedS2 = false;
    this.prevProgress = 0;
    this.ghostManager.startNewLap();
  }

  private resetCar(): void {
    const start = this.circuit.startPos;
    this.car = {
      pos: new Vector2(start.x, start.y),
      vel: Vector2.zero(),
      angle: start.angle,
      angularVel: 0,
      speed: 0,
      steerAngle: 0,
      throttle: 0,
      brake: 0,
      handbrake: false,
      driftSlip: 0,
      isOnGrass: false,
      isOnKerb: false,
      exhaustFlame: 0,
      isCrashed: false,
      crashTimer: 0,
    };
    this.leftPressed = false;
    this.rightPressed = false;
    this.upPressed = false;
    this.downPressed = false;
    this.handbrakePressed = false;
    this.cameraPos = new Vector2(start.x, start.y);
  }

  public update(dt: number): void {
    if (this.isPaused) return;

    const pointer = this.ctx.input.getPointer();
    const w = this.ctx.renderer?.getWidth?.() || 600;
    const h = this.ctx.renderer?.getHeight?.() || 700;

    let touchLeft = false;
    let touchRight = false;
    let touchUp = false;
    let touchDown = false;
    if (pointer.isDown && pointer.isInside) {
      const nx = pointer.x / w;
      const ny = pointer.y / h;
      if (nx < 0.5) {
        if (nx < 0.25) touchLeft = true;
        else touchRight = true;
      } else {
        if (ny < 0.55) touchUp = true;
        else touchDown = true;
      }
    }

    const effLeft = this.leftPressed || touchLeft;
    const effRight = this.rightPressed || touchRight;
    const effUp = this.upPressed || touchUp;
    const effDown = this.downPressed || touchDown;

    // 1. Steering & Pedals
    if (!this.car.isCrashed) {
      let targetSteer = 0;
      if (effLeft && !effRight) targetSteer = -1;
      else if (effRight && !effLeft) targetSteer = 1;

      const steerRampRate = targetSteer !== 0 ? 14.0 : 18.0;
      this.car.steerAngle += (targetSteer - this.car.steerAngle) * Math.min(1.0, dt * steerRampRate);
      if (Math.abs(this.car.steerAngle) < 0.01 && targetSteer === 0) {
        this.car.steerAngle = 0;
      }

      this.car.throttle = effUp ? 1 : 0;
      this.car.brake = effDown ? 1 : 0;
      this.car.handbrake = this.handbrakePressed;
    }

    // 2. Single Surface Query via Spline Centerline Projection
    const proj = this.spline.project(this.car.pos.x, this.car.pos.y);
    this.lastProj = proj;
    this.car.isOnGrass = !proj.isOnTrack && !proj.isOnKerb;
    this.car.isOnKerb = proj.isOnKerb;

    // 3. Boundary Collision -> Crash
    const barrierLimit = this.circuit.width / 2 + 20;
    if (Math.abs(proj.lateralOffset) > barrierLimit && !this.car.isCrashed) {
      this.triggerCrash(proj.nearestSample);
    }

    // 4. Crash State or Physics Simulation
    if (this.car.isCrashed) {
      this.car.crashTimer -= dt;
      this.car.angle += dt * 5;
      this.car.vel = this.car.vel.scale(Math.pow(0.85, dt * 60));
      this.car.speed = this.car.vel.magnitude();
      this.car.pos = this.car.pos.add(this.car.vel.scale(dt));

      if (this.ctx.random.next() < 0.5 && this.smokeBuffer.length < 120) {
        this.smokeBuffer.push({
          x: this.car.pos.x + (this.ctx.random.next() - 0.5) * 12,
          y: this.car.pos.y + (this.ctx.random.next() - 0.5) * 12,
          vx: (this.ctx.random.next() - 0.5) * 40,
          vy: (this.ctx.random.next() - 0.5) * 40 - 20,
          size: 4 + this.ctx.random.next() * 8,
          alpha: 0.8,
          color: "#ff3d5a",
        });
      }

      if (this.car.crashTimer <= 0) {
        this.repositionToTrack(proj.nearestSample);
      }
    } else {
      const physicsParams = {
        ...DEFAULT_PHYSICS_PARAMS,
        gravityFactor: this.circuit.gravityFactor,
        tireGripAsphalt: this.circuit.baseGrip,
      };
      HotlapPhysics.updateCar(
        this.car,
        physicsParams,
        dt,
        this.skidBuffer,
        this.smokeBuffer,
        () => this.ctx.random.next()
      );
    }

    if (this.skidBuffer.length > 260) {
      this.skidBuffer.splice(0, this.skidBuffer.length - 260);
    }
    if (this.smokeBuffer.length > 120) {
      this.smokeBuffer.splice(0, this.smokeBuffer.length - 120);
    }
    if (this.debrisBuffer.length > 120) {
      this.debrisBuffer.splice(0, this.debrisBuffer.length - 120);
    }

    // 6. Smooth dt-Invariant Camera Follow
    const targetCamX = this.car.pos.x + Math.cos(this.car.angle) * (this.car.speed * 0.25);
    const targetCamY = this.car.pos.y + Math.sin(this.car.angle) * (this.car.speed * 0.25);
    const camFollow = 1 - Math.exp(-7.6 * dt);
    this.cameraPos.x += (targetCamX - this.cameraPos.x) * camFollow;
    this.cameraPos.y += (targetCamY - this.cameraPos.y) * camFollow;

    const targetZoom = 0.9 - Math.min(0.2, (this.car.speed / 680) * 0.2);
    this.cameraZoom += (targetZoom - this.cameraZoom) * (1 - Math.exp(-3.1 * dt));

    // 7. Update Smoke & Crash Debris Particles
    for (let i = this.smokeBuffer.length - 1; i >= 0; i--) {
      const p = this.smokeBuffer[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.alpha -= dt * 1.2;
      p.size += dt * 3;
      if (p.alpha <= 0) this.smokeBuffer.splice(i, 1);
    }

    const debrisDrag = Math.pow(0.95, dt * 60);
    for (let i = this.debrisBuffer.length - 1; i >= 0; i--) {
      const d = this.debrisBuffer[i];
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.rotation += d.rotSpeed * dt;
      d.vx *= debrisDrag;
      d.vy *= debrisDrag;
      d.alpha -= dt * 0.8;
      if (d.alpha <= 0) this.debrisBuffer.splice(i, 1);
    }

    // 8. Lap & Sector Tracking
    if (!this.car.isCrashed) {
      this.lapTime += dt;
      const currProgress = proj.progress;

      if (!this.passedS1 && this.prevProgress < 0.33 && currProgress >= 0.33) {
        this.passedS1 = true;
        this.sectors.s1Time = this.lapTime;
        this.score += 150;
        this.ctx.audio?.playCoin();
      }

      if (!this.passedS2 && this.prevProgress < 0.66 && currProgress >= 0.66) {
        this.passedS2 = true;
        this.sectors.s2Time = this.lapTime;
        this.score += 150;
        this.ctx.audio?.playCoin();
      }

      if (this.prevProgress > 0.85 && currProgress < 0.15) {
        this.completeLap();
      }
      this.prevProgress = currProgress;

      if (this.isLapValid) {
        this.ghostManager.recordTick(
          dt,
          currProgress,
          this.lapTime,
          this.car.pos.x,
          this.car.pos.y,
          this.car.angle,
          this.car.speed
        );
      }
    }

    // 9. Engine Sound Synthesis
    this.audioTimer += dt;
    if (this.audioTimer > 0.08 && this.car.speed > 5 && !this.car.isCrashed) {
      this.audioTimer = 0;
      const rpmFreq = 80 + (this.car.speed / 680) * 340;
      if (this.car.driftSlip > 50) {
        this.ctx.audio?.playTone(600 + this.ctx.random.next() * 300, "sawtooth", 50, 0.08);
      } else {
        this.ctx.audio?.playTone(rpmFreq, "square", 60, 0.06);
      }
    }
  }

  private triggerCrash(_nearestSample: { pos: { x: number; y: number } }): void {
    this.car.isCrashed = true;
    this.car.crashTimer = 1.2;
    this.isLapValid = false;
    this.ctx.audio?.playExplosion();

    const colors = ["#ff3d5a", "#ffd84d", "#ffffff", "#1a2233", "#4de8e8"];
    for (let i = 0; i < 25; i++) {
      const angle = this.ctx.random.next() * Math.PI * 2;
      const speed = 60 + this.ctx.random.next() * 220;
      this.debrisBuffer.push({
        x: this.car.pos.x,
        y: this.car.pos.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 3 + this.ctx.random.next() * 5,
        rotation: this.ctx.random.next() * Math.PI * 2,
        rotSpeed: (this.ctx.random.next() - 0.5) * 15,
        alpha: 1.0,
        color: colors[Math.floor(this.ctx.random.next() * colors.length)],
      });
    }
  }

  private repositionToTrack(nearestSample: { pos: Vector2; tangent: Vector2 }): void {
    this.car.isCrashed = false;
    this.car.crashTimer = 0;
    this.car.pos = new Vector2(nearestSample.pos.x, nearestSample.pos.y);
    this.car.angle = Math.atan2(nearestSample.tangent.y, nearestSample.tangent.x);
    this.car.vel = Vector2.zero();
    this.car.speed = 0;
    this.car.throttle = 0;
    this.car.brake = 0;
    this.car.steerAngle = 0;
    this.leftPressed = false;
    this.rightPressed = false;
    this.upPressed = false;
    this.downPressed = false;
    this.handbrakePressed = false;
  }

  private completeLap(): void {
    if (!this.isLapValid) {
      this.isLapValid = true;
      this.currentLap++;
      this.lapTime = 0;
      this.passedS1 = false;
      this.passedS2 = false;
      this.ghostManager.startNewLap();
      return;
    }

    const finalLapTime = this.lapTime;
    this.sectors.s3Time = finalLapTime;
    this.sectors.lapTime = finalLapTime;

    const isNewBest = this.ghostManager.saveCompletedLapIfBest(this.circuit.id, finalLapTime, this.sectors);
    if (isNewBest) {
      this.ctx.audio?.playVictory();
      this.score += 5000;
    } else {
      this.ctx.audio?.playLineClear();
      this.score += 1000;
    }

    this.currentLap++;
    this.lapTime = 0;
    this.passedS1 = false;
    this.passedS2 = false;
    this.ghostManager.startNewLap();
  }

  public render(renderer: Renderer): void {
    HotlapRenderer.renderTrack(
      renderer,
      this.spline,
      this.circuit,
      this.cameraPos.x,
      this.cameraPos.y,
      this.cameraZoom
    );

    HotlapRenderer.renderSkidsAndSmoke(
      renderer,
      this.skidBuffer,
      this.smokeBuffer,
      this.debrisBuffer,
      this.cameraPos.x,
      this.cameraPos.y,
      this.cameraZoom
    );

    if (!this.car.isCrashed) {
      const ghost = this.ghostManager.getGhostAtTime(this.lapTime);
      if (ghost) {
        HotlapRenderer.renderCar(
          renderer,
          {
            pos: new Vector2(ghost.x, ghost.y),
            vel: Vector2.zero(),
            angle: ghost.angle,
            angularVel: 0,
            speed: ghost.speed,
            steerAngle: 0,
            throttle: 0,
            brake: 0,
            handbrake: false,
            driftSlip: 0,
            isOnGrass: false,
            isOnKerb: false,
            exhaustFlame: 0,
            isCrashed: false,
            crashTimer: 0,
          },
          true,
          this.cameraPos.x,
          this.cameraPos.y,
          this.cameraZoom
        );
      }
    }

    HotlapRenderer.renderCar(
      renderer,
      this.car,
      false,
      this.cameraPos.x,
      this.cameraPos.y,
      this.cameraZoom
    );

    const proj = this.lastProj ?? this.spline.project(this.car.pos.x, this.car.pos.y);
    const liveDelta = this.ghostManager.getLiveDelta(proj.progress, this.lapTime);

    HotlapRenderer.renderHUD(
      renderer,
      this.currentLap,
      this.lapTime,
      this.ghostManager.bestLapTime,
      liveDelta,
      this.sectors,
      this.car.speed,
      this.circuit,
      this.spline,
      proj.progress,
      this.car.isCrashed
    );
  }

  public handleInput(action: GameAction, isPressed: boolean): void {
    if (this.car.isCrashed) {
      if (action === "RESTART" && isPressed) this.reset();
      return;
    }

    switch (action) {
      case "MOVE_LEFT":
        this.leftPressed = isPressed;
        break;
      case "MOVE_RIGHT":
        this.rightPressed = isPressed;
        break;
      case "MOVE_UP":
      case "ACTION_PRIMARY":
        this.upPressed = isPressed;
        break;
      case "MOVE_DOWN":
      case "BACK":
        this.downPressed = isPressed;
        break;
      case "ROTATE":
      case "ACTION_SECONDARY":
        this.handbrakePressed = isPressed;
        break;
      case "CONFIRM":
        if (isPressed) {
          this.loadCircuit((this.circuitIdx + 1) % HOTLAP_CIRCUITS.length);
        }
        break;
      case "RESTART":
        if (isPressed) this.reset();
        break;
    }
  }

  public pause(): void {
    this.isPaused = true;
  }

  public resume(): void {
    this.isPaused = false;
  }

  public reset(seed?: number): void {
    if (seed !== undefined) this.ctx.random.reset(seed);
    this.score = 0;
    this.loadCircuit(this.circuitIdx);
  }

  public destroy(): void {
    this.skidBuffer = [];
    this.smokeBuffer = [];
    this.debrisBuffer = [];
  }

  public getScore(): number {
    return this.score;
  }

  public getLevel(): number {
    return this.circuitIdx + 1;
  }

  public getTelemetry(): HudMetric[] {
    return [
      { label: "LAP", value: this.currentLap, accent: "cyan" },
      { label: "TIME", value: `${this.lapTime.toFixed(1)}s`, accent: "yellow" },
      { label: "BEST", value: this.ghostManager?.bestLapTime ? `${this.ghostManager.bestLapTime.toFixed(2)}s` : "--", accent: "green" },
    ];
  }
}
