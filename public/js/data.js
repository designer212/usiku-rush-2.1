"use strict";
/* All the numbers and lists that shape the game. Change things here. */
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);

/* ---------- Food. move: fly | hop | scurry | crawl | still ---------- */
const FOODS = {
  fly:         { name: "Flies",        move: "fly",    speed: 120, color: "#2d3136" },
  moth:        { name: "Moths",        move: "fly",    speed: 105, color: "#b59a78" },
  mosquito:    { name: "Mosquitoes",   move: "fly",    speed: 130, color: "#554a44" },
  cricket:     { name: "Crickets",     move: "hop",    speed: 115, color: "#6b7a2a" },
  roach:       { name: "Cockroaches",  move: "scurry", speed: 125, color: "#7a3b1c" },
  beetle:      { name: "Beetles",      move: "scurry", speed: 90,  color: "#24506b" },
  ant:         { name: "Ants",         move: "scurry", speed: 100, color: "#2b1a12" },
  caterpillar: { name: "Caterpillars", move: "crawl",  speed: 60,  color: "#74b53a" },
  worm:        { name: "Worms",        move: "crawl",  speed: 55,  color: "#d0807c" },
  aphid:       { name: "Aphids",       move: "crawl",  speed: 48,  color: "#b6e35a" },
  seed:        { name: "Seeds",        move: "still",  speed: 0,   color: "#d8b25a" },
  fruit:       { name: "Ripe fruit",   move: "still",  speed: 0,   color: "#c8453b" },
  sap:         { name: "Tree sap",     move: "still",  speed: 0,   color: "#e09a22" }
};

/* ---------- Hunters ----------
   body: which drawing to use · legs: [mountX, mountY, footX, footY, upper, lower] (right side only, mirrored)
   dash = Space / left click · special = E / right click */
const HEX = [[8, 6, 24, 30, 17, 21], [0, 7, 0, 34, 17, 21], [-8, 6, -26, 30, 19, 23]];
const QUAD = [[11, 8, 20, 20, 10, 12], [-12, 9, -12, 23, 12, 14]];
const h = (id, name, unlock, group, eats, o) => Object.assign({
  id, name, unlock, group, eats, size: 1.25, speed: 270, bite: 34, toughness: 1, stride: 28, pitch: 2000,
  legs: HEX, body: id, dash: "Dash", special: "screech", color: "#6b3b20", leg: "#3a2618"
}, o);

const HUNTERS = [
  h("spider", "Spider", 1, "Insects & crawlers", ["fly", "moth"], { dash: "Pounce", special: "web", speed: 275, stride: 30,
    legs: [[7, 5, 36, 48, 30, 40], [3, 8, 18, 53, 28, 37], [-3, 9, -15, 52, 27, 36], [-7, 6, -45, 46, 31, 42]], color: "#33231c", leg: "#3a2a22" }),
  h("ant", "Ant", 2, "Insects & crawlers", ["seed", "aphid", "caterpillar"], { dash: "Scurry", special: "lure", speed: 290, color: "#8a2f16", leg: "#5a2212" }),
  h("ladybird", "Ladybird", 4, "Insects & crawlers", ["aphid"], { dash: "Fly", special: "screech", toughness: 0.85, color: "#d8261c", leg: "#151515" }),
  h("scorpion", "Scorpion", 6, "Insects & crawlers", ["cricket", "roach"], { dash: "Lunge", special: "sting", toughness: 0.8, bite: 42, size: 1.15,
    legs: [[8, 9, 22, 35, 20, 24], [1, 10, 6, 42, 21, 25], [-6, 10, -13, 43, 22, 26], [-13, 8, -32, 37, 23, 28]], color: "#a86a1c", leg: "#a9701f", pitch: 1300 }),
  h("mantis", "Praying mantis", 8, "Insects & crawlers", ["cricket", "fly", "moth"], { dash: "Leap", special: "sting", bite: 44,
    legs: [[2, 6, 14, 34, 22, 26], [-8, 7, -28, 33, 24, 28]], color: "#5f9e34", leg: "#4f8a2c" }),
  h("stag", "Stag beetle", 10, "Insects & crawlers", ["sap", "fruit"], { dash: "Charge", special: "screech", toughness: 0.75, speed: 260, color: "#3d1c14", leg: "#24100c", pitch: 1100 }),
  h("centipede", "Centipede", 12, "Insects & crawlers", ["worm", "roach"], { dash: "Rush", special: "screech", speed: 300, stride: 20,
    legs: [8, -2, -12, -22, -32, -42, -52, -62].map((x) => [x, 4, x - 1, 20, 10, 13]), color: "#a5461d", leg: "#d98a2b" }),
  h("wasp", "Wasp", 14, "Insects & crawlers", ["caterpillar", "fruit"], { dash: "Dive", special: "sting", speed: 310, color: "#f2b616", leg: "#1c1608" }),
  h("dragonfly", "Dragonfly", 16, "Insects & crawlers", ["mosquito", "fly"], { dash: "Zoom", special: "lure", speed: 335, color: "#1f93a8", leg: "#14333a" }),
  h("assassin", "Assassin bug", 18, "Insects & crawlers", ["caterpillar", "ant"], { dash: "Ambush", special: "web", bite: 40, color: "#8e1f1f", leg: "#241010" }),
  h("rat", "Rat", 20, "Larger animals", ["seed", "fruit", "beetle"], { dash: "Sprint", special: "screech", speed: 320, bite: 46, size: 1.4, stride: 24,
    legs: QUAD, color: "#5b4d46", leg: "#5d504a", pitch: 700 }),
  h("frog", "Frog", 23, "Larger animals", ["fly", "cricket", "worm"], { dash: "Hop", special: "tongue", bite: 44, size: 1.45, stride: 26,
    legs: [[10, 10, 22, 25, 13, 15], [-12, 11, -8, 32, 24, 24]], color: "#4c8f2f", leg: "#4c8f2f", pitch: 500 }),
  h("gecko", "Gecko", 26, "Larger animals", ["moth", "mosquito", "cricket"], { dash: "Skitter", special: "tongue", speed: 315, size: 1.45, stride: 25,
    legs: [[12, 7, 22, 26, 14, 16], [-13, 7, -22, 27, 15, 17]], color: "#c99b4a", leg: "#b98d40", pitch: 900 }),
  h("hedgehog", "Hedgehog", 30, "Larger animals", ["beetle", "caterpillar", "worm"], { dash: "Roll", special: "screech", toughness: 0.65, bite: 48, size: 1.5, stride: 22,
    legs: [[11, 10, 17, 20, 8, 9], [-11, 10, -13, 21, 8, 9]], color: "#6d5a46", leg: "#4a3a2e", pitch: 600 })
];
/* The only hunters allowed in online games (server.js has the same list) */
const ONLINE_HUNTERS = ["spider", "scorpion", "assassin", "dragonfly", "ant"];
const HUNTER = Object.fromEntries(HUNTERS.map((x) => [x.id, x]));

/* key: [label, cooldown seconds] */
const SPECIALS = {
  web: ["Web", 6], sting: ["Strike", 3], screech: ["Shock", 8], lure: ["Lure", 7], tongue: ["Tongue", 3]
};

/* ---------- Habitats: one per level. [name, ground, hue, sat, light, decorations, sound] ---------- */
const HABITATS = [
  ["Forest floor", "soil", 35, 26, 14, ["leaf", "twig", "stone"], "crickets"],
  ["Garden bed", "soil", 22, 38, 17, ["flower", "grass", "stone"], "birds"],
  ["Desert dunes", "sand", 32, 45, 38, ["cactus", "bone", "stone"], "desert"],
  ["City sewer", "brick", 185, 10, 17, ["puddle", "pipe", "stone"], "drips"],
  ["Lava cave", "rock", 10, 20, 9, ["crack", "stone", "stone"], "lava"],
  ["Swamp", "water", 110, 30, 14, ["lily", "grass", "twig"], "frogs"],
  ["Snowfield", "snow", 210, 25, 62, ["pine", "stone", "twig"], "wind"],
  ["Kitchen floor", "tile", 40, 18, 40, ["crumb", "puddle"], "house"],
  ["Sandy beach", "sand", 42, 52, 52, ["shell", "starfish", "stone"], "waves"],
  ["Mushroom grove", "soil", 280, 22, 13, ["mushroom", "mushroom", "leaf"], "magic"],
  ["Wooden deck", "plank", 27, 40, 22, ["leaf", "crumb"], "crickets"],
  ["Crystal cave", "rock", 250, 25, 13, ["crystal", "stone"], "drips"],
  ["Jungle", "grass", 125, 45, 14, ["fern", "flower", "leaf"], "birds"],
  ["Riverbed", "water", 200, 35, 22, ["stone", "stone", "lily"], "waves"],
  ["Savanna", "sand", 46, 45, 30, ["grass", "bone", "twig"], "desert"],
  ["Autumn park", "grass", 55, 30, 18, ["leaf", "leaf", "twig"], "birds"],
  ["Old graveyard", "soil", 230, 8, 14, ["bone", "grass", "stone"], "wind"],
  ["Rooftop", "tile", 220, 8, 22, ["pipe", "puddle", "stone"], "house"],
  ["Coral shore", "sand", 350, 40, 38, ["coral", "shell", "starfish"], "waves"],
  ["Moon surface", "rock", 220, 6, 30, ["crater", "stone", "crystal"], "space"],
  ["Bamboo forest", "grass", 90, 35, 18, ["bamboo", "leaf"], "birds"],
  ["Ruined temple", "brick", 45, 18, 23, ["fern", "stone", "crack"], "magic"],
  ["Cherry orchard", "grass", 100, 30, 22, ["petal", "flower", "twig"], "birds"],
  ["Ice cavern", "snow", 195, 45, 34, ["crystal", "crack"], "drips"],
  ["Junkyard", "plank", 20, 15, 16, ["pipe", "crumb", "bone"], "house"],
  ["Volcano rim", "rock", 0, 35, 12, ["crack", "crack", "bone"], "lava"],
  ["Night market", "brick", 320, 25, 17, ["lantern", "crumb", "puddle"], "magic"],
  ["Lotus pond", "water", 170, 45, 17, ["lily", "petal"], "frogs"],
  ["Termite plains", "sand", 14, 55, 27, ["mound", "twig", "grass"], "crickets"],
  ["Starlight meadow", "grass", 235, 35, 16, ["flower", "crystal", "grass"], "space"]
];

/* Levels are generated by formula, so they never run out. Every 5th is a boss level. */
function levelInfo(n) {
  const boss = n % 5 === 0;
  const early = [0.75, 0.82, 0.89, 0.96, 1.1, 1.14, 1.2, 1.26, 1.32, 1.6];
  const power = n <= 10 ? early[n - 1] : 1.34 + 0.56 * (1 - Math.exp(-(n - 10) / 25)) + (boss ? 0.14 : 0);
  const base = HABITATS[(n - 1) % HABITATS.length];
  const cycle = Math.floor((n - 1) / HABITATS.length);
  return {
    n, boss, power,
    goal: Math.min(30, 5 + n + (boss ? 3 : 0)),
    flee: 80 + power * 70,
    drain: clamp(2 + (power - 0.75) * 3.6, 2, 5.6),
    bonus: (1 + Math.floor(n / 5)) * (boss ? 2 : 1),
    habitat: {
      name: base[0] + (cycle ? " " + (cycle + 1) : ""), ground: base[1],
      hue: (base[2] + cycle * 47) % 360, sat: base[3], light: base[4], decor: base[5], sound: base[6]
    }
  };
}

const DIFFICULTY = {
  easy:   { label: "Easy",   speed: 0.85, drain: 0.65, heal: 1.2 },
  normal: { label: "Normal", speed: 1,    drain: 1,    heal: 1 },
  hard:   { label: "Hard",   speed: 1.15, drain: 1.3,  heal: 0.85 }
};
