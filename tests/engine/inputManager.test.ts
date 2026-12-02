import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { InputManager } from "@/engine/input/InputManager";

type ListenerMap = Record<string, Set<(e: any) => void>>;

function createWindowStub() {
  const listeners: ListenerMap = {};
  return {
    listeners,
    addEventListener: vi.fn((type: string, cb: (e: any) => void) => {
      if (!listeners[type]) listeners[type] = new Set();
      listeners[type].add(cb);
    }),
    removeEventListener: vi.fn((type: string, cb: (e: any) => void) => {
      listeners[type]?.delete(cb);
    }),
    dispatch(type: string, event: any) {
      for (const cb of listeners[type] ?? []) {
        cb(event);
      }
    },
  };
}

describe("InputManager — key state transitions & cleanup", () => {
  let winStub: ReturnType<typeof createWindowStub>;
  let docStub: ReturnType<typeof createWindowStub> & { body: Record<string, unknown>; hidden: boolean };

  beforeEach(() => {
    winStub = createWindowStub();
    docStub = Object.assign(createWindowStub(), { body: {}, hidden: false });
    vi.stubGlobal("window", winStub);
    vi.stubGlobal("document", docStub);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("tracks press/release transitions and notifies listeners", () => {
    const input = new InputManager();
    const events: Array<[string, boolean]> = [];
    const unsubscribe = input.addListener((action, isPressed) => {
      events.push([action, isPressed]);
    });

    input.attach();
    winStub.dispatch("keydown", { code: "ArrowLeft", target: null, preventDefault: vi.fn() });
    expect(input.isActionActive("MOVE_LEFT")).toBe(true);

    winStub.dispatch("keyup", { code: "ArrowLeft" });
    expect(input.isActionActive("MOVE_LEFT")).toBe(false);

    expect(events).toEqual([
      ["MOVE_LEFT", true],
      ["MOVE_LEFT", false],
    ]);

    unsubscribe();
    input.detach();
  });

  it("clears active actions on setEnabled(false) and detach(), and supports key rebinding", () => {
    const input = new InputManager();
    input.rebindKey("KeyQ", "ACTION_SECONDARY");
    input.attach();

    winStub.dispatch("keydown", { code: "KeyQ", target: null, preventDefault: vi.fn() });
    expect(input.isActionActive("ACTION_SECONDARY")).toBe(true);

    input.setEnabled(false);
    expect(input.isActionActive("ACTION_SECONDARY")).toBe(false);

    input.setEnabled(true);
    winStub.dispatch("keydown", { code: "Space", target: (globalThis as any).document.body, preventDefault: vi.fn() });
    expect(input.isActionActive("ACTION_PRIMARY")).toBe(true);

    input.detach();
    expect(input.isActionActive("ACTION_PRIMARY")).toBe(false);
    expect(winStub.listeners["keydown"]?.size ?? 0).toBe(0);
    expect(winStub.listeners["keyup"]?.size ?? 0).toBe(0);
  });

  it("ignores OS auto-repeat keydown events so action edges fire once per press", () => {
    const input = new InputManager();
    const listener = vi.fn();
    input.addListener(listener);
    input.attach();

    winStub.dispatch("keydown", { code: "Space", repeat: false, target: null, preventDefault: vi.fn() });
    winStub.dispatch("keydown", { code: "Space", repeat: true, target: null, preventDefault: vi.fn() });
    winStub.dispatch("keydown", { code: "Space", repeat: true, target: null, preventDefault: vi.fn() });

    expect(listener).toHaveBeenCalledTimes(1);
    input.detach();
  });

  it("clears held actions and notifies release listeners on blur and visibilitychange", () => {
    const input = new InputManager();
    const events: Array<[string, boolean]> = [];
    input.addListener((action, isPressed) => events.push([action, isPressed]));
    input.attach();

    winStub.dispatch("keydown", { code: "ArrowRight", repeat: false, target: null, preventDefault: vi.fn() });
    expect(input.isActionActive("MOVE_RIGHT")).toBe(true);

    winStub.dispatch("blur", {});
    expect(input.isActionActive("MOVE_RIGHT")).toBe(false);
    expect(events).toEqual([
      ["MOVE_RIGHT", true],
      ["MOVE_RIGHT", false],
    ]);

    winStub.dispatch("keydown", { code: "KeyW", repeat: false, target: null, preventDefault: vi.fn() });
    expect(input.isActionActive("MOVE_UP")).toBe(true);
    docStub.hidden = true;
    docStub.dispatch("visibilitychange", {});
    expect(input.isActionActive("MOVE_UP")).toBe(false);

    input.detach();
    expect(winStub.listeners["blur"]?.size ?? 0).toBe(0);
    expect(docStub.listeners["visibilitychange"]?.size ?? 0).toBe(0);
  });

  it("prevents scroll and Space re-activation when a HUD button has focus, while ignoring editable inputs", () => {
    const input = new InputManager();
    input.attach();

    const buttonTarget = { tagName: "BUTTON" };
    const spacePrevent = vi.fn();
    winStub.dispatch("keydown", {
      code: "Space",
      repeat: false,
      target: buttonTarget,
      preventDefault: spacePrevent,
    });
    expect(spacePrevent).toHaveBeenCalledTimes(1);
    expect(input.isActionActive("ACTION_PRIMARY")).toBe(true);

    const spaceUpPrevent = vi.fn();
    winStub.dispatch("keyup", { code: "Space", target: buttonTarget, preventDefault: spaceUpPrevent });
    expect(spaceUpPrevent).toHaveBeenCalledTimes(1);

    const inputTarget = { tagName: "INPUT" };
    const inputPrevent = vi.fn();
    winStub.dispatch("keydown", {
      code: "Space",
      repeat: false,
      target: inputTarget,
      preventDefault: inputPrevent,
    });
    expect(inputPrevent).not.toHaveBeenCalled();
    expect(input.isActionActive("ACTION_PRIMARY")).toBe(false);

    input.detach();
  });

  it("keeps shared action active until all bound keys for that action are released", () => {
    const input = new InputManager();
    input.attach();

    winStub.dispatch("keydown", { code: "ArrowLeft", repeat: false, target: null, preventDefault: vi.fn() });
    winStub.dispatch("keydown", { code: "KeyA", repeat: false, target: null, preventDefault: vi.fn() });
    expect(input.isActionActive("MOVE_LEFT")).toBe(true);

    winStub.dispatch("keyup", { code: "ArrowLeft", target: null });
    expect(input.isActionActive("MOVE_LEFT")).toBe(true);

    winStub.dispatch("keyup", { code: "KeyA", target: null });
    expect(input.isActionActive("MOVE_LEFT")).toBe(false);

    input.detach();
  });

  it("maps scaled/letterboxed canvas pointer coordinates into logical coordinates and cleans up on detachCanvas", () => {
    const input = new InputManager();
    const canvasStub = Object.assign(createWindowStub(), {
      getBoundingClientRect: () => ({ left: 100, top: 50, width: 300, height: 350, right: 400, bottom: 400 }),
    });

    input.attach();
    input.attachCanvas(canvasStub as unknown as HTMLCanvasElement, 600, 700);

    canvasStub.dispatch("pointerdown", { clientX: 250, clientY: 225, button: 0 });
    expect(input.getPointer()).toEqual({
      x: 300,
      y: 350,
      isDown: true,
      justPressed: true,
      justReleased: false,
      button: 0,
      isInside: true,
    });

    input.endFrame();
    expect(input.getPointer().justPressed).toBe(false);
    expect(input.getPointer().isDown).toBe(true);

    canvasStub.dispatch("pointerup", { clientX: 400, clientY: 400, button: 0 });
    expect(input.getPointer().isDown).toBe(false);
    expect(input.getPointer().justReleased).toBe(true);
    expect(input.getPointer().x).toBe(600);
    expect(input.getPointer().y).toBe(700);

    input.detach();
    expect(canvasStub.listeners["pointerdown"]?.size ?? 0).toBe(0);
    expect(canvasStub.listeners["pointermove"]?.size ?? 0).toBe(0);
    expect(canvasStub.listeners["pointerup"]?.size ?? 0).toBe(0);
  });

  it("tracks per-tick wasJustPressed/wasJustReleased, deterministic hold repeat, and gamepad polling", () => {
    const input = new InputManager();
    input.attach();

    input.triggerAction("ACTION_PRIMARY", true);
    expect(input.wasJustPressed("ACTION_PRIMARY")).toBe(true);
    expect(input.wasJustReleased("ACTION_PRIMARY")).toBe(false);
    expect(input.isActionHeldWithRepeat("ACTION_PRIMARY")).toBe(true);

    input.endFrame();
    expect(input.wasJustPressed("ACTION_PRIMARY")).toBe(false);
    expect(input.isActionHeldWithRepeat("ACTION_PRIMARY")).toBe(false);

    // Advance past 0.17s initial DAS delay -> triggers hold repeat once
    input.advanceHoldTimers(0.18);
    expect(input.isActionHeldWithRepeat("ACTION_PRIMARY")).toBe(true);
    input.endFrame();
    expect(input.isActionHeldWithRepeat("ACTION_PRIMARY")).toBe(false);

    input.triggerAction("ACTION_PRIMARY", false);
    expect(input.wasJustReleased("ACTION_PRIMARY")).toBe(true);

    // Gamepad polling
    vi.stubGlobal("navigator", {
      getGamepads: () => [
        {
          connected: true,
          axes: [-0.8, 0],
          buttons: Array.from({ length: 16 }, () => ({ pressed: false })),
        },
      ],
    });
    input.pollGamepad();
    expect(input.isActionActive("MOVE_LEFT")).toBe(true);

    vi.stubGlobal("navigator", {
      getGamepads: () => [
        {
          connected: true,
          axes: [0, 0],
          buttons: Array.from({ length: 16 }, () => ({ pressed: false })),
        },
      ],
    });
    input.pollGamepad();
    expect(input.isActionActive("MOVE_LEFT")).toBe(false);

    input.detach();
  });
});
