import { describe, it, expect } from "vitest";
import { gameRegistry } from "@/games/registry";
import { createMockContext, createMockRenderer } from "../helpers/mockContext";

// Test registered heavy / complex cartridges (including replacement for stale removed slugs)
const AUDIT_GAMES = [
  "maze-chaser",
  "pixel-quest",
  "bullet-garden",
  "pixel-brawl",
  "ray-sector",
  "pixel-circuit",
  "fire-spread",
  "bomb-grid",
  "star-formation",
  "shadow-runner",
  "time-loop",
];

describe("Destroy Cleanup Audit", () => {
  for (const slug of AUDIT_GAMES) {
    const def = gameRegistry.find(g => g.slug === slug);

    it(`${slug} — exists in registry and destroy() allows clean re-initialization`, async () => {
      expect(def, `Registered cartridge missing for slug: ${slug}`).toBeDefined();
      const renderer = createMockRenderer();

      // First lifecycle
      const instance1 = await def!.createGame();
      instance1.init(createMockContext());
      for (let i = 0; i < 30; i++) instance1.update(1 / 60);
      instance1.render(renderer);
      expect(() => instance1.destroy()).not.toThrow();

      // Second lifecycle — re-init after destroy must work cleanly
      const instance2 = await def!.createGame();
      expect(() => instance2.init(createMockContext())).not.toThrow();
      for (let i = 0; i < 10; i++) {
        expect(() => instance2.update(1 / 60)).not.toThrow();
      }
      expect(Number.isFinite(instance2.getScore())).toBe(true);
      expect(() => instance2.destroy()).not.toThrow();
    }, 15000);
  }
  
  it("Reset after 60 frames produces finite state", async () => {
    const def = gameRegistry.find(g => g.slug === "tetris")!;
    const instance = await def.createGame();
    instance.init(createMockContext());
    for (let i = 0; i < 60; i++) instance.update(1/60);
    const scoreBefore = instance.getScore();
    instance.reset();
    const scoreAfter = instance.getScore();
    // Score should reset to 0 or lower than before (varies by game)
    expect(Number.isFinite(scoreAfter)).toBe(true);
    expect(scoreAfter).toBeLessThanOrEqual(scoreBefore);
    instance.destroy();
  });

  it("clean reference cartridges do not leak window listeners across init() -> destroy()", async () => {
    const added: Array<{ type: string; cb: (...args: unknown[]) => void }> = [];
    const removed: Array<{ type: string; cb: (...args: unknown[]) => void }> = [];
    const origWindow = (globalThis as any).window;

    (globalThis as any).window = {
      addEventListener: (type: string, cb: (...args: unknown[]) => void) => added.push({ type, cb }),
      removeEventListener: (type: string, cb: (...args: unknown[]) => void) => removed.push({ type, cb }),
    };

    try {
      for (const slug of ["tetris", "snake", "breakout", "sokoban", "2048"]) {
        added.length = 0;
        removed.length = 0;
        const def = gameRegistry.find((g) => g.slug === slug);
        expect(def).toBeDefined();
        const instance = await def!.createGame();
        instance.init(createMockContext());
        for (let i = 0; i < 10; i++) instance.update(1 / 60);
        instance.destroy();

        const leaked = added.filter(
          (a) => !removed.some((r) => r.type === a.type && r.cb === a.cb)
        );
        expect(leaked, `${slug} leaked window event listeners after destroy()`).toEqual([]);
      }
    } finally {
      (globalThis as any).window = origWindow;
    }
  });
});
