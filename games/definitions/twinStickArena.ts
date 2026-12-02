import type { GameDefinition } from "../types";
export const twinStickArenaDefinition: GameDefinition = {
  id: "twin-stick-arena",
  slug: "twin-stick-arena",
  name: "Symbiosis",
  platform: "arcade",
  genre: "simulation",
  era: "1990s",
  year: 1994,
  tags: ["Ecology", "Trophic", "Hijack", "Simulation"],
  tagline: "Neural-hijack living flora grazers and apex predators across petri biomes to balance ecosystems.",
  description:
    "Neural-hijack living flora-grazers and apex predators across evolving petri biomes to balance trophic populations and prevent extinction.",
  difficulty: "hard",
  players: "single",
  category: "arcade",
  subcategory: "strategy",
  supportsDailySeed: true,
  estimatedPlayTime: "5-10 min",
  thumbnail: {
    src: "/assets/thumbnails/twin-stick-arena.png",
    alt: "Symbiosis Arcade",
    width: 600,
    height: 700,
  },
  controls: {
    keyboard: [
      { key: "WASD / Arrows", description: "Pilot Hijacked Organism / Symbiote" },
      { key: "SPACE", description: "Latch / Eject Nearest Host" },
      { key: "X / Q", description: "Trigger Host Trait (Bloom / Pulse)" },
      { key: "R", description: "Restart" },
    ],
    touch: "Tap any creature to neural-hijack it; use D-pad to steer trophic feeding.",
  },
  seo: {
    title: "Symbiosis — Ecological Host-Hijacking Arcade",
    description: "Control a neural symbiote piloting living flora grazers and predators to preserve fragile petri ecosystems.",
    keywords: ["symbiosis", "ecosystem game", "trophic balance", "creature hijack"],
  },
  math: {
    title: "Lotka-Volterra Trophic Population Dynamics",
    summary: "\\frac{dG}{dt} = \\alpha F G - \\beta G P, \\quad \\frac{dP}{dt} = \\delta G P - \\gamma P.",
    concepts: [
      { name: "Three-Tier Stewardship", description: "Every biome requires active player stewardship to prevent boom-and-bust extinction." },
    ],
  },
  createGame: async () => {
    const { TwinStickArenaGame } = await import("../twinStickArena/TwinStickArenaGame");
    return new TwinStickArenaGame();
  },
};
