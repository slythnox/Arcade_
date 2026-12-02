import type { GameAction } from "../../core/types/game";

export type InputActionListener = (action: GameAction, isPressed: boolean) => void;

export interface PointerState {
  x: number;
  y: number;
  isDown: boolean;
  justPressed: boolean;
  justReleased: boolean;
  button: number;
  isInside: boolean;
}

const SCROLL_PREVENT_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Space",
]);

/**
 * Universal Input Manager mapping Keyboard, Touch D-pad/Action buttons, Pointer, and Gamepad.
 */
export class InputManager {
  private keyBindings: Map<string, GameAction> = new Map();
  private activeActions: Set<GameAction> = new Set();
  private justPressedActions: Set<GameAction> = new Set();
  private justReleasedActions: Set<GameAction> = new Set();
  private holdTimers: Map<GameAction, { elapsed: number; shouldRepeat: boolean }> = new Map();
  private activeCodes: Set<string> = new Set();
  private gamepadActions: Set<GameAction> = new Set();
  private listeners: Set<InputActionListener> = new Set();
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundWindowBlur: () => void;
  private boundVisibilityChange: () => void;
  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundPointerUp: (e: PointerEvent) => void;
  private boundPointerCancel: (e: PointerEvent) => void;
  private boundPointerLeave: () => void;
  private canvas: HTMLCanvasElement | null = null;
  private logicalWidth: number = 600;
  private logicalHeight: number = 700;
  private pointer: PointerState = {
    x: 0,
    y: 0,
    isDown: false,
    justPressed: false,
    justReleased: false,
    button: 0,
    isInside: false,
  };
  private isEnabled: boolean = true;
  private isHardwareEnabled: boolean = true;
  private isAttached: boolean = false;

  constructor() {
    this.setupDefaultBindings();

    this.boundKeyDown = (e: KeyboardEvent) => this.handleKeyDown(e);
    this.boundKeyUp = (e: KeyboardEvent) => this.handleKeyUp(e);
    this.boundWindowBlur = () => this.releaseActiveActions();
    this.boundVisibilityChange = () => {
      if (typeof document !== "undefined" && document.hidden) {
        this.releaseActiveActions();
      }
    };
    this.boundPointerDown = (e: PointerEvent) => this.handlePointerDown(e);
    this.boundPointerMove = (e: PointerEvent) => this.handlePointerMove(e);
    this.boundPointerUp = (e: PointerEvent) => this.handlePointerUp(e);
    this.boundPointerCancel = () => this.resetPointerPressState();
    this.boundPointerLeave = () => {
      this.pointer.isInside = false;
    };
  }

  private setupDefaultBindings(): void {
    // Arrow keys
    this.keyBindings.set("ArrowLeft", "MOVE_LEFT");
    this.keyBindings.set("ArrowRight", "MOVE_RIGHT");
    this.keyBindings.set("ArrowUp", "MOVE_UP");
    this.keyBindings.set("ArrowDown", "MOVE_DOWN");

    // WASD
    this.keyBindings.set("KeyA", "MOVE_LEFT");
    this.keyBindings.set("KeyD", "MOVE_RIGHT");
    this.keyBindings.set("KeyW", "MOVE_UP");
    this.keyBindings.set("KeyS", "MOVE_DOWN");

    // Actions: Standard 3-Button Arcade Layout (Z/X/C, J/K/L, Space/Shift)
    this.keyBindings.set("Space", "ACTION_PRIMARY");
    this.keyBindings.set("KeyZ", "ACTION_PRIMARY");
    this.keyBindings.set("KeyJ", "ACTION_PRIMARY");

    this.keyBindings.set("KeyX", "ACTION_SECONDARY");
    this.keyBindings.set("KeyK", "ACTION_SECONDARY");
    this.keyBindings.set("ShiftLeft", "ACTION_SECONDARY");
    this.keyBindings.set("ShiftRight", "ACTION_SECONDARY");

    this.keyBindings.set("KeyC", "ROTATE");
    this.keyBindings.set("KeyL", "ROTATE");

    // System keys
    this.keyBindings.set("KeyP", "PAUSE");
    this.keyBindings.set("KeyR", "RESTART");
    this.keyBindings.set("Escape", "BACK");
    this.keyBindings.set("Enter", "CONFIRM");
  }

  public attach(): void {
    if (typeof window === "undefined" || this.isAttached) return;
    this.isAttached = true;
    window.addEventListener("keydown", this.boundKeyDown);
    window.addEventListener("keyup", this.boundKeyUp);
    window.addEventListener("blur", this.boundWindowBlur);
    if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
      document.addEventListener("visibilitychange", this.boundVisibilityChange);
    }
  }

  public detach(): void {
    this.detachCanvas();
    if (typeof window === "undefined") return;
    this.isAttached = false;
    window.removeEventListener("keydown", this.boundKeyDown);
    window.removeEventListener("keyup", this.boundKeyUp);
    window.removeEventListener("blur", this.boundWindowBlur);
    if (typeof document !== "undefined" && typeof document.removeEventListener === "function") {
      document.removeEventListener("visibilitychange", this.boundVisibilityChange);
    }
    this.activeCodes.clear();
    this.activeActions.clear();
    this.resetPointerPressState();
  }

  public attachCanvas(canvas: HTMLCanvasElement, logicalWidth: number, logicalHeight: number): void {
    this.detachCanvas();
    this.canvas = canvas;
    this.setLogicalDimensions(logicalWidth, logicalHeight);

    if (typeof canvas.addEventListener === "function") {
      canvas.addEventListener("pointerdown", this.boundPointerDown);
      canvas.addEventListener("pointermove", this.boundPointerMove);
      canvas.addEventListener("pointerup", this.boundPointerUp);
      canvas.addEventListener("pointercancel", this.boundPointerCancel);
      canvas.addEventListener("pointerleave", this.boundPointerLeave);
    }
  }

  public setLogicalDimensions(logicalWidth: number, logicalHeight: number): void {
    this.logicalWidth = Math.max(1, logicalWidth);
    this.logicalHeight = Math.max(1, logicalHeight);
  }

  public detachCanvas(): void {
    if (this.canvas && typeof this.canvas.removeEventListener === "function") {
      this.canvas.removeEventListener("pointerdown", this.boundPointerDown);
      this.canvas.removeEventListener("pointermove", this.boundPointerMove);
      this.canvas.removeEventListener("pointerup", this.boundPointerUp);
      this.canvas.removeEventListener("pointercancel", this.boundPointerCancel);
      this.canvas.removeEventListener("pointerleave", this.boundPointerLeave);
    }
    this.canvas = null;
    this.pointer.isInside = false;
    this.resetPointerPressState();
  }

  public getPointer(): Readonly<PointerState> {
    return this.pointer;
  }

  public endFrame(): void {
    this.justPressedActions.clear();
    this.justReleasedActions.clear();
    for (const timer of this.holdTimers.values()) {
      timer.shouldRepeat = false;
    }
    this.pointer.justPressed = false;
    this.pointer.justReleased = false;
  }

  public setEnabled(enabled: boolean): void {
    this.isEnabled = enabled;
    if (!enabled) {
      this.activeCodes.clear();
      this.activeActions.clear();
      this.justPressedActions.clear();
      this.justReleasedActions.clear();
      this.holdTimers.clear();
      this.gamepadActions.clear();
      this.resetPointerPressState();
    }
  }

  /**
   * Enables/disables physical keyboard, pointer, and gamepad input capture without
   * blocking programmatic replay injection via triggerAction().
   */
  public setHardwareInputEnabled(enabled: boolean): void {
    this.isHardwareEnabled = enabled;
    if (!enabled) {
      this.releaseActiveActions();
    }
  }

  public isHardwareInputEnabled(): boolean {
    return this.isHardwareEnabled;
  }

  private resetPointerPressState(): void {
    this.pointer.isDown = false;
    this.pointer.justPressed = false;
    this.pointer.justReleased = false;
  }

  public releaseActiveActions(): void {
    this.activeCodes.clear();
    this.gamepadActions.clear();
    this.holdTimers.clear();
    this.resetPointerPressState();
    if (this.activeActions.size === 0) return;

    const held = Array.from(this.activeActions);
    this.activeActions.clear();
    for (const action of held) {
      this.justReleasedActions.add(action);
      for (const listener of this.listeners) {
        listener(action, false);
      }
    }
  }

  private isEditableTarget(target: EventTarget | null): boolean {
    if (!target || typeof target !== "object") return false;
    const el = target as { tagName?: unknown; isContentEditable?: unknown };
    if (el.isContentEditable === true) return true;
    if (typeof el.tagName !== "string") return false;
    const tag = el.tagName.toUpperCase();
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  }

  private isAnotherCodeActiveForAction(action: GameAction): boolean {
    for (const code of this.activeCodes) {
      if (this.keyBindings.get(code) === action) {
        return true;
      }
    }
    return false;
  }

  public addListener(listener: InputActionListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public isActionActive(action: GameAction): boolean {
    return this.activeActions.has(action);
  }

  public wasJustPressed(action: GameAction): boolean {
    return this.justPressedActions.has(action);
  }

  public wasJustReleased(action: GameAction): boolean {
    return this.justReleasedActions.has(action);
  }

  public advanceHoldTimers(dt: number, initialDelaySec: number = 0.17, repeatIntervalSec: number = 0.05): void {
    for (const action of this.activeActions) {
      let timer = this.holdTimers.get(action);
      if (!timer) {
        timer = { elapsed: 0, shouldRepeat: false };
        this.holdTimers.set(action, timer);
        continue;
      }
      const prev = timer.elapsed;
      timer.elapsed += dt;
      if (timer.elapsed >= initialDelaySec && prev < initialDelaySec) {
        timer.shouldRepeat = true;
      } else if (timer.elapsed >= initialDelaySec && repeatIntervalSec > 0) {
        const prevStep = Math.floor((prev - initialDelaySec) / repeatIntervalSec);
        const curStep = Math.floor((timer.elapsed - initialDelaySec) / repeatIntervalSec);
        if (curStep > prevStep) {
          timer.shouldRepeat = true;
        }
      }
    }
  }

  public isActionHeldWithRepeat(action: GameAction): boolean {
    if (this.justPressedActions.has(action)) return true;
    return this.holdTimers.get(action)?.shouldRepeat === true;
  }

  public pollGamepad(): void {
    if (
      !this.isEnabled ||
      !this.isHardwareEnabled ||
      typeof navigator === "undefined" ||
      typeof navigator.getGamepads !== "function"
    ) {
      return;
    }

    const pads = navigator.getGamepads();
    const desired = new Set<GameAction>();
    const deadzone = 0.35;

    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      const axX = pad.axes[0] ?? 0;
      const axY = pad.axes[1] ?? 0;

      if (axX < -deadzone || pad.buttons[14]?.pressed) desired.add("MOVE_LEFT");
      if (axX > deadzone || pad.buttons[15]?.pressed) desired.add("MOVE_RIGHT");
      if (axY < -deadzone || pad.buttons[12]?.pressed) desired.add("MOVE_UP");
      if (axY > deadzone || pad.buttons[13]?.pressed) desired.add("MOVE_DOWN");

      if (pad.buttons[0]?.pressed) desired.add("ACTION_PRIMARY");
      if (pad.buttons[1]?.pressed) desired.add("ACTION_SECONDARY");
      if (pad.buttons[2]?.pressed || pad.buttons[3]?.pressed) desired.add("ROTATE");
      if (pad.buttons[9]?.pressed) desired.add("PAUSE");
      break; // Primary active controller
    }

    for (const action of desired) {
      if (!this.gamepadActions.has(action)) {
        this.gamepadActions.add(action);
        if (!this.activeActions.has(action)) {
          this.triggerAction(action, true);
        }
      }
    }

    for (const prev of Array.from(this.gamepadActions)) {
      if (!desired.has(prev)) {
        this.gamepadActions.delete(prev);
        if (!this.isAnotherCodeActiveForAction(prev)) {
          this.triggerAction(prev, false);
        }
      }
    }
  }

  public triggerAction(action: GameAction, isPressed: boolean): void {
    if (!this.isEnabled) return;

    if (isPressed) {
      if (!this.activeActions.has(action)) {
        this.justPressedActions.add(action);
        this.holdTimers.set(action, { elapsed: 0, shouldRepeat: false });
      }
      this.activeActions.add(action);
    } else {
      if (this.activeActions.has(action)) {
        this.justReleasedActions.add(action);
      }
      this.activeActions.delete(action);
      this.holdTimers.delete(action);
    }

    for (const listener of this.listeners) {
      listener(action, isPressed);
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (!this.isEnabled || !this.isHardwareEnabled) return;
    if (this.isEditableTarget(e.target)) return;

    const action = this.keyBindings.get(e.code);
    if (!action) return;

    // Prevent page scrolling and focused HUD button activation on bound gameplay keys
    if (SCROLL_PREVENT_KEYS.has(e.code)) {
      e.preventDefault?.();
    }

    if (e.repeat) return;

    const wasCodeActive = this.activeCodes.has(e.code);
    this.activeCodes.add(e.code);
    if (wasCodeActive || this.activeActions.has(action)) {
      return;
    }

    this.triggerAction(action, true);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    if (!this.isEnabled || !this.isHardwareEnabled) return;
    const action = this.keyBindings.get(e.code);
    if (!action) return;

    const hadCode = this.activeCodes.delete(e.code);
    if (this.isEditableTarget(e.target) && !hadCode) return;

    if (e.code === "Space" && !this.isEditableTarget(e.target)) {
      e.preventDefault?.();
    }

    if (!this.isAnotherCodeActiveForAction(action)) {
      this.triggerAction(action, false);
    }
  }

  private updatePointerCoords(clientX: number, clientY: number): void {
    if (!this.canvas || typeof this.canvas.getBoundingClientRect !== "function") return;
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const nx = ((clientX - rect.left) / rect.width) * this.logicalWidth;
    const ny = ((clientY - rect.top) / rect.height) * this.logicalHeight;
    this.pointer.x = Math.max(0, Math.min(this.logicalWidth, nx));
    this.pointer.y = Math.max(0, Math.min(this.logicalHeight, ny));
    this.pointer.isInside =
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom;
  }

  private handlePointerDown(e: PointerEvent): void {
    if (!this.isEnabled || !this.isHardwareEnabled) return;
    this.updatePointerCoords(e.clientX, e.clientY);
    this.pointer.isDown = true;
    this.pointer.justPressed = true;
    this.pointer.button = e.button ?? 0;
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.isEnabled || !this.isHardwareEnabled) return;
    this.updatePointerCoords(e.clientX, e.clientY);
  }

  private handlePointerUp(e: PointerEvent): void {
    if (!this.isEnabled || !this.isHardwareEnabled) return;
    this.updatePointerCoords(e.clientX, e.clientY);
    if (this.pointer.isDown) {
      this.pointer.justReleased = true;
    }
    this.pointer.isDown = false;
  }

  public rebindKey(code: string, action: GameAction): void {
    this.keyBindings.set(code, action);
  }
}
