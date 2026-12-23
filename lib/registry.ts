/**
 * The roster. Single source of truth for every aesthetic in the site.
 *
 * `order` in this array IS the dial order — left/right cycling walks this list and
 * wraps at both ends. The order deliberately alternates loud/quiet and never places
 * two dark, two bright, two "tech UI" or two collage-heavy pages next to each other,
 * so every transition lands as a shock.
 *
 * Adding an aesthetic = one entry here + one folder in /aesthetics.
 */

export type CanvasMode =
  /** Fit both axes, letterbox the remainder. The default — one screen, no scroll. */
  | "fit"
  /** Fit width, scroll vertically. Only for pages whose concept IS the scroll. */
  | "width";

export type AestheticStatus = "live" | "planned";

export interface Aesthetic {
  slug: string;
  /** Channel number shown on the dial. Derived from array position, 1-indexed. */
  channel: number;
  name: string;
  /** Shown under the name on the dial readout and the world map. */
  tagline: string;
  /** Drives the dial glow and the map pin. The ONE piece of per-page colour the chrome uses. */
  accent: string;
  status: AestheticStatus;
  canvas: { width: number; height: number; mode: CanvasMode };
  /**
   * Painted around the canvas when the viewport aspect doesn't match. Treat it as
   * part of the composition — a CRT bezel, the desk the scrapbook sits on, mall
   * carpet, sand — not as dead space. Defaults to black.
   */
  letterbox?: string;
  /** Position on the world map, as percentages of the map's own coordinate space. */
  map: { x: number; y: number };
  tags: string[];
}

const FIT = { width: 1600, height: 900, mode: "fit" as const };

/** Ordered by dial adjacency, not by theme. See the note above before reordering. */
const ROSTER: Omit<Aesthetic, "channel">[] = [
  {
    slug: "frutiger-aero",
    name: "Frutiger Aero",
    tagline: "Water, glass, grass and a city made of sky",
    accent: "#3fb9f0",
    status: "live",
    canvas: FIT,
    letterbox: "#02243f",
    map: { x: 18, y: 30 },
    tags: ["clean", "glossy", "bright", "physics"],
  },
  {
    slug: "early-internet",
    name: "Early Internet",
    tagline: "Zack's UFO & Paranormal Homepage",
    accent: "#ff00ff",
    status: "live",
    canvas: FIT,
    letterbox: "#000018",
    map: { x: 74, y: 12 },
    tags: ["messy", "loud", "anti-design", "collage"],
  },
  {
    slug: "cottagecore",
    name: "Cottagecore",
    tagline: "A cottage, and the afternoon to wander it",
    accent: "#c98f5e",
    status: "live",
    canvas: FIT,
    letterbox: "#d8cbb0",
    map: { x: 30, y: 74 },
    tags: ["warm", "quiet", "painted", "slow"],
  },
  {
    slug: "silicon-dreams",
    name: "Silicon Dreams",
    tagline: "HYPERSPHERE 3D Chat — connected at 28,800 bps",
    accent: "#6f63e6",
    status: "live",
    canvas: FIT,
    letterbox: "#121516",
    map: { x: 41, y: 64 },
    tags: ["3d", "chat", "worlds", "1996"],
  },
  {
    slug: "xbox-360",
    name: "Xbox 360",
    tagline: "xX_no_scope_420_Xx's console, late 2011",
    accent: "#8fd400",
    status: "live",
    canvas: FIT,
    letterbox: "#0b1408",
    map: { x: 62, y: 44 },
    tags: ["loud", "gaming", "ui", "2010"],
  },
  {
    slug: "liminal",
    name: "Liminal",
    tagline: "You are not supposed to be in here",
    accent: "#d9c98a",
    status: "live",
    /*
     * `fit`, not `width` — the corridor is genuinely infinite in BOTH directions and
     * a scrollbar can't express that. Walking is driven by the wheel instead, so
     * travel can go negative (which is where the exit is). See the page README.
     */
    canvas: FIT,
    letterbox: "#0b0a06",
    map: { x: 50, y: 88 },
    tags: ["dark", "quiet", "unsettling", "scroll"],
  },
  {
    slug: "neon",
    name: "Neon",
    tagline: "The battlestation, 2 a.m., lights off",
    accent: "#ff2fd0",
    status: "live",
    canvas: FIT,
    letterbox: "#0a0210",
    map: { x: 86, y: 62 },
    tags: ["dark", "saturated", "clean", "light"],
  },
  {
    slug: "bbs",
    name: "BBS",
    tagline: "THE ATTIC BBS — 1 node, 300 baud",
    accent: "#00c8c8",
    status: "live",
    canvas: FIT,
    letterbox: "#000000",
    map: { x: 12, y: 58 },
    tags: ["text", "keyboard", "retro", "1987"],
  },
  {
    slug: "blockbuster",
    name: "Video Store",
    tagline: "Friday night, 7:42 PM — be kind, rewind",
    accent: "#ffcc00",
    status: "live",
    canvas: FIT,
    letterbox: "#0a1a4a",
    map: { x: 30, y: 60 },
    tags: ["retail", "vhs", "friday", "1996"],
  },
  {
    slug: "glow-stars",
    name: "Glow-Star Bedroom",
    tagline: "Past your bedtime, 1998",
    accent: "#7dff9a",
    status: "live",
    canvas: FIT,
    letterbox: "#05060f",
    map: { x: 56, y: 64 },
    tags: ["bedroom", "blacklight", "night", "1998"],
  },
  {
    slug: "game-beach",
    name: "Game Beach",
    tagline: "Greetings from the Game Beach, 1996–2008",
    accent: "#25c4d8",
    status: "live",
    canvas: FIT,
    letterbox: "#0e8fa8",
    map: { x: 40, y: 20 },
    tags: ["bright", "3d", "gaming", "2002"],
  },
  {
    slug: "deep-sea",
    name: "Deep Sea",
    tagline: "DSV-4 — one seat, one lamp, nine kilometres down",
    accent: "#1de5c2",
    status: "live",
    canvas: FIT,
    letterbox: "#01070a",
    map: { x: 68, y: 92 },
    tags: ["dark", "quiet", "submersible", "explore"],
  },
  {
    slug: "space",
    name: "Deep Space",
    tagline: "Thirteen billion years of light, drifting",
    accent: "#9db4ff",
    status: "live",
    canvas: FIT,
    letterbox: "#000004",
    map: { x: 60, y: 10 },
    tags: ["dark", "quiet", "galaxies", "space"],
  },
  {
    slug: "vaporwave",
    name: "Vaporwave",
    tagline: "PLAZA 95 — a sunset synth studio",
    accent: "#ff6ad5",
    status: "live",
    canvas: FIT,
    letterbox: "#17032e",
    map: { x: 90, y: 30 },
    tags: ["saturated", "ui", "collage", "2012"],
  },
  {
    slug: "aztec",
    name: "Aztec / Izalith",
    tagline: "Expedition log — day 47",
    accent: "#e0912f",
    status: "live",
    canvas: FIT,
    letterbox: "#0a0705",
    map: { x: 24, y: 46 },
    tags: ["dark", "stone", "fire", "dread"],
  },
  {
    slug: "nintendo-3ds",
    name: "Japanese 3DS",
    tagline: "A borrowed 3DS, and a roll of night photos",
    accent: "#e64c8c",
    status: "live",
    canvas: FIT,
    letterbox: "#06070c",
    map: { x: 56, y: 66 },
    tags: ["kawaii", "hardware", "ui", "night"],
  },
  {
    slug: "dead-mall",
    name: "Dead Mall",
    tagline: "Randall Park, 1976–2009 — the directory is still lit",
    accent: "#39b8a4",
    status: "live",
    canvas: FIT,
    letterbox: "#0d1616",
    map: { x: 78, y: 76 },
    tags: ["empty", "teal", "melancholy", "explore"],
  },
  {
    slug: "island-resort",
    name: "Island Resort",
    tagline: "One small island, one small plane",
    accent: "#35b6e8",
    status: "live",
    canvas: FIT,
    letterbox: "#1c6fae",
    map: { x: 62, y: 78 },
    tags: ["island", "flight", "3d", "sunny"],
  },
  {
    slug: "wii",
    name: "Wii Menu",
    tagline: "The Channel Menu",
    accent: "#3aa3d9",
    status: "live",
    canvas: FIT,
    letterbox: "#c3d2da",
    map: { x: 46, y: 36 },
    tags: ["bright", "white", "ui", "friendly"],
  },
  {
    slug: "matrix",
    name: "Matrix",
    tagline: "Unauthorised session",
    accent: "#00ff41",
    status: "live",
    canvas: FIT,
    letterbox: "#020604",
    map: { x: 8, y: 80 },
    tags: ["dark", "green", "terminal", "cinematic"],
  },
  {
    slug: "dream-sky",
    name: "Dream Sky",
    tagline: "Above the weather, with the moon up",
    accent: "#d8a6f0",
    status: "live",
    canvas: FIT,
    letterbox: "#2a2160",
    map: { x: 28, y: 64 },
    tags: ["clouds", "moon", "crystal", "quiet"],
  },
  {
    slug: "tiki",
    name: "Tropical Night",
    tagline: "Two palms, three torches, one drink",
    accent: "#ff7a3d",
    status: "live",
    canvas: FIT,
    letterbox: "#06080f",
    map: { x: 34, y: 8 },
    tags: ["warm", "vintage", "resort", "night"],
  },
  {
    slug: "ps1",
    name: "PS1 Low-Poly",
    tagline: "A small town in fog, 320×240",
    accent: "#9aa4c8",
    status: "live",
    canvas: FIT,
    letterbox: "#0b1120",
    map: { x: 66, y: 24 },
    tags: ["3d", "dither", "grey", "1997"],
  },
  {
    slug: "skate-zine",
    name: "City Escape",
    tagline: "CITY ESCAPE '01 — two minutes, one street, one line",
    accent: "#e8e2d0",
    status: "live",
    canvas: FIT,
    letterbox: "#141210",
    map: { x: 20, y: 16 },
    tags: ["skate", "vhs", "loud", "2001"],
  },
  {
    slug: "academia",
    name: "Dark Academia",
    tagline: "The library, after hours — a fire, a window, rain",
    accent: "#c9a030",
    status: "live",
    canvas: FIT,
    letterbox: "#0c0806",
    map: { x: 16, y: 40 },
    tags: ["library", "candle", "rain", "quiet"],
  },
  {
    slug: "vista",
    name: "Windows",
    tagline: "The glass desktop, 2007",
    accent: "#3fb9f0",
    status: "live",
    canvas: FIT,
    letterbox: "#02243f",
    map: { x: 88, y: 46 },
    tags: ["ui", "glass", "desktop", "windows"],
  },
  {
    slug: "jdm",
    name: "JDM",
    tagline: "歌舞伎町 — roll call on the purple streets, 01:14",
    accent: "#a855f7",
    status: "live",
    canvas: FIT,
    letterbox: "#140a24",
    map: { x: 52, y: 52 },
    tags: ["collage", "purple", "night", "photo"],
  },
  {
    slug: "arcade",
    name: "Arcade",
    tagline: "TILT! — the row from the door, one machine switched on",
    accent: "#ffd400",
    status: "live",
    canvas: FIT,
    letterbox: "#0a0806",
    map: { x: 14, y: 68 },
    tags: ["crt", "cabinet", "loud", "gaming"],
  },
  {
    slug: "last-day",
    name: "Last Day of School",
    tagline: "Nearly half past three, and then the walk home",
    accent: "#ff9e6b",
    status: "live",
    canvas: FIT,
    letterbox: "#2a1712",
    map: { x: 78, y: 14 },
    tags: ["classroom", "golden hour", "suburb", "nostalgia"],
  },
  {
    slug: "news",
    name: "Channel 7 News",
    tagline: "Action News at 6 — with your weather",
    accent: "#d92b2b",
    status: "live",
    canvas: FIT,
    letterbox: "#0c0d10",
    map: { x: 72, y: 58 },
    tags: ["broadcast", "4:3", "graphics", "1998"],
  },
  {
    slug: "cyber-sigilism",
    name: "Y2K",
    tagline: "✦ white, silver and see-through blue ✦",
    accent: "#b8c0cc",
    status: "live",
    canvas: FIT,
    letterbox: "#262b33",
    map: { x: 42, y: 90 },
    tags: ["silver", "chrome", "flat-lay", "y2k"],
  },
];

export const AESTHETICS: Aesthetic[] = ROSTER.map((a, i) => ({
  ...a,
  channel: i + 1,
}));

const BY_SLUG = new Map(AESTHETICS.map((a) => [a.slug, a]));

export function getAesthetic(slug: string): Aesthetic | undefined {
  return BY_SLUG.get(slug);
}

export function getIndex(slug: string): number {
  return AESTHETICS.findIndex((a) => a.slug === slug);
}

/** Walks the dial. `step` of -1/+1 for prev/next; wraps at both ends. */
export function neighbour(slug: string, step: number): Aesthetic {
  const i = getIndex(slug);
  const from = i === -1 ? 0 : i;
  const next = (from + step + AESTHETICS.length) % AESTHETICS.length;
  return AESTHETICS[next];
}

export const DEFAULT_SLUG = AESTHETICS[0].slug;
export const ALL_SLUGS = AESTHETICS.map((a) => a.slug);
