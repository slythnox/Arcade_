import type { GameDefinition } from "../types";
export const caveEscapeDefinition: GameDefinition = {
  id: "cave-escape",
  slug: "cave-escape",
  name: "Sonar Echo",
  platform: "arcade",
  genre: "action",
  era: "1990s",
  year: 1998,
  tags: ["Stealth", "Echolocation", "Submersible", "Acoustic"],
  tagline: "Navigate pitch-black abyssal trenches using active sonar pings while evading sound-tracking stalkers.",
  description:
    "Navigate pitch-black abyssal trenches using active acoustic pings to reveal maze walls and beacons while evading sound-tracking stalkers.",
  difficulty: "hard",
  players: "single",
  category: "arcade",
  subcategory: "puzzle",
  supportsDailySeed: true,
  estimatedPlayTime: "4-8 min",
  thumbnail: {
    src: "/assets/thumbnails/cave-escape.png",
    alt: "Sonar Echo Arcade",
    width: 600,
    height: 700,
  },
  controls: {
    keyboard: [
      { key: "WASD / Arrows", description: "Steer Submersible Through Trench" },
      { key: "SPACE", description: "Emit Sonar Ping (Reveals Walls + Alerts)" },
      { key: "X / Q", description: "Toss Acoustic Decoy Buoy" },
      { key: "R", description: "Restart Dive" },
    ],
    touch: "Tap to ping sonar, D-pad to navigate black-box trenches.",
  },
  seo: {
    title: "Sonar Echo — Acoustic Stealth Maze",
    description: "Echolocation stealth game where sight comes at the cost of alerting blind deep-sea predators.",
    keywords: ["sonar echo", "echolocation stealth", "acoustic maze", "submarine game"],
  },
  math: {
    title: "Radial Echo Attenuation & Acoustic Decoy Luring",
    summary: "I(r) = I_0 \\cdot \\max\\left(0, 1 - \\frac{r}{R_{\\text{ping}}}\\right).",
    concepts: [
      { name: "Information-Cost Tradeoff", description: "Every sonar pulse reveals terrain geometry while broadcasting coordinates to stalkers." },
    ],
  },
  createGame: async () => {
    const { CaveEscapeGame } = await import("../caveEscape/CaveEscapeGame");
    return new CaveEscapeGame();
  },
};
