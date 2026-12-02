import { describe, it, expect } from "vitest";
import { AlienSwarmGame } from "@/games/alienSwarm/AlienSwarmGame";
import { createMockContext } from "../helpers/mockContext";

describe("Alien Swarm — Deterministic Wave Simulation & Input Pause Hygiene", () => {
  it("produces identical seeded starfield/swarm and clears movement on pause", () => {
    const g1 = new AlienSwarmGame();
    const g2 = new AlienSwarmGame();
    g1.init(createMockContext(6464));
    g2.init(createMockContext(6464));

    expect((g1 as any).stars).toEqual((g2 as any).stars);
    g1.handleInput("MOVE_LEFT", true);
    g1.pause();
    expect((g1 as any).movingLeft).toBe(false);
    expect(g1.getTelemetry().length).toBe(2);
  });
});
