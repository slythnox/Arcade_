import type { GameDefinition } from "../types";
export const asteroidFieldDefinition: GameDefinition = {
  id: "asteroid-field",
  slug: "asteroid-field",
  name: "Tidal Shear",
  platform: "arcade",
  genre: "physics",
  era: "1980s",
  year: 1983,
  tags: ["Roche Limit", "Orbital", "Gravity", "Physics"],
  tagline: "Lure pursuing asteroids inside binary star Roche limits to shred them with tidal gravity—zero weapons required.",
  description:
    "Pilot a thruster probe with zero guns—lure pursuing asteroid boulders inside binary star Roche limits to shred them into core shards.",
  difficulty: "hard",
  players: "single",
  category: "arcade",
  subcategory: "physics",
  supportsDailySeed: true,
  estimatedPlayTime: "5-10 min",
  thumbnail: {
    src: "/assets/thumbnails/asteroid-field.png",
    alt: "Tidal Shear Arcade",
    width: 600,
    height: 700,
  },
  controls: {
    keyboard: [
      { key: "WASD / Arrows", description: "Micro-Thruster Flight" },
      { key: "SPACE", description: "Tangential Orbital Kick" },
      { key: "X / Q", description: "Engage Gravity Damper Shield" },
      { key: "R", description: "Restart" },
    ],
    touch: "Touch and hold to thrust toward pointer; tap A/B for Orbital Kick or Damper.",
  },
  seo: {
    title: "Tidal Shear — Orbital Roche-Limit Physics",
    description: "Gravity-well orbital arcade game where planetary Roche limits shred asteroids into harvestable shards.",
    keywords: ["tidal shear", "roche limit", "orbital mechanics", "gravity arcade"],
  },
  math: {
    title: "Inverse-Square Gravity & Differential Tidal Shear",
    summary: "\\vec{F}_g = -\\frac{GM}{r^2}\\hat{r}, \\quad \\sigma_{\\text{tidal}} \\propto \\frac{R_{\\text{body}}}{r^3}.",
    concepts: [
      { name: "Roche Limit Shredding", description: "Inside r < R_{\\text{roche}}, differential gravity fractures boulders without projectiles." },
      { name: "Gravity Damper", description: "Attenuates stellar attraction by 75% for clean slingshot escapes." },
    ],
  },
  createGame: async () => {
    const { AsteroidFieldGame } = await import("../asteroidField/AsteroidFieldGame");
    return new AsteroidFieldGame();
  },
};
