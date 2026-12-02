import type { GameDefinition } from "../types";
export const ballDropDefinition: GameDefinition = {
  id: "ball-drop",
  slug: "ball-drop",
  name: "Gearwright",
  platform: "arcade",
  genre: "puzzle",
  era: "1990s",
  year: 1999,
  tags: ["Clockwork", "Gears", "Torque", "Engineering"],
  tagline: "Route clockwork torque from a fixed drive motor to output dials using 8T, 16T, and 24T spur gears.",
  description:
    "Route clockwork torque from a fixed drive motor to target output dials using interlocking 8T, 16T, and 24T spur gears without jamming.",
  difficulty: "medium",
  players: "single",
  category: "arcade",
  subcategory: "puzzle",
  supportsDailySeed: true,
  estimatedPlayTime: "4-8 min",
  thumbnail: {
    src: "/assets/thumbnails/ball-drop.png",
    alt: "Gearwright Arcade",
    width: 600,
    height: 700,
  },
  controls: {
    keyboard: [
      { key: "WASD / Arrows", description: "Move Chassis Cursor" },
      { key: "SPACE / Q", description: "Cycle Spur Gear (16T / 8T / 24T / Empty)" },
      { key: "R", description: "Reset Blueprint" },
    ],
    touch: "Tap pegboard slots directly to cycle and mesh clockwork spur gears.",
  },
  seo: {
    title: "Gearwright — Clockwork Gear Ratio Puzzle",
    description: "Mechanical engineering puzzle featuring interlocking spur-gear RPM ratios, spin parity, and jam detection.",
    keywords: ["gearwright", "gear ratio puzzle", "clockwork mechanics", "engineering game"],
  },
  math: {
    title: "Spur-Gear Ratios & Bipartite Spin Parity",
    summary: "\\omega_2 = -\\omega_1 \\frac{T_1}{T_2}.",
    concepts: [
      { name: "Odd-Cycle Torque Jamming", description: "Meshing an odd cycle of gears creates opposing angular constraints and stalls the train." },
    ],
  },
  createGame: async () => {
    const { BallDropGame } = await import("../ballDrop/BallDropGame");
    return new BallDropGame();
  },
};
