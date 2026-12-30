"use strict";
/* Arena mode: 8 players share one room. The server owns the bugs, the walls and the scores,
   so everyone sees the same game. */
const { botName } = require("./names");

const SIZE = 8;                                                // players per room
const CUT = 2;                                                 // lowest scorers knocked out each round
const LOBBY_SECONDS = Number(process.env.LOBBY_SECONDS || 20); // then bots fill the room
const MIN_ROUND = Number(process.env.ARENA_MIN || 120);        // a round lasts at least 2 minutes
const MAX_ROUND = Number(process.env.ARENA_MAX || 300);        // and at most 5
const BUGS_PER_PLAYER = Number(process.env.ARENA_QUOTA || 60); // round ends early (after MIN) when these are caught
const PAUSE_MS = Number(process.env.ARENA_PAUSE || 6000);      // break between rounds
const HUNTERS = ["spider", "scorpion", "assassin", "dragonfly", "ant"];
const EMOJIS = ["😂", "😤", "👍", "😎", "🔥"];
const SPECIAL = { spider: ["web", 6], assassin: ["web", 6], scorpion: ["sting", 3], dragonfly: ["lure", 7], ant: ["lure", 7] };
const BUGS = { fly: 120, moth: 105, mosquito: 130, cricket: 115, roach: 125, caterpillar: 70, ant: 100 };
const START = { w: 1500, h: 950 }, LIMIT = { w: 4200, h: 2800 }, GROW = 260;
const SPEED = 290;                                             // bot and bug speed limit
const TRAIL = 30;                                              // remember 1.5 seconds of each bug's path
const TICK = 1 / 20;

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const validHunter = (id) => HUNTERS.includes(id) ? id : HUNTERS[0];
const send = (p, data) => { if (p.ws && p.ws.readyState === 1) p.ws.send(JSON.stringify(data)); };

let lobby = null;

function createRoom() {
  const room = { players: [], started: false, live: false, round: 0, wait: LOBBY_SECONDS, env: 1 + Math.floor(Math.random() * 30),
    bugs: [], webs: [], nextId: 1, ticks: 0 };
  room.clock = setInterval(() => (room.started ? step(room) : waiting(room)), TICK * 1000);
  return room;
}

function newPlayer(ws, name, hunter, bot) {
  return { ws, name, hunter, bot, id: 0, score: 0, total: 0, alive: true, x: 0, y: 0, a: -1.57, moveAt: 0, budget: 0,
    emoji: "", emojiUntil: 0, emojiAt: 0, specialAt: 0, lured: 0, skill: rand(0.45, 0.68) };
}

function join(ws, message, name) {
  const room = lobby || (lobby = createRoom());
  const player = newPlayer(ws, name, validHunter(message.hunter), false);
  player.id = room.nextId++;
  room.players.push(player);
  send(player, { type: "lobby", players: room.players.length, size: SIZE, wait: Math.ceil(room.wait) });
  if (room.players.length >= SIZE) lobby = null;
  return { room, player };
}

function waiting(room) {
  if (!room.players.length) return close(room);
  const before = Math.ceil(room.wait);
  room.wait -= TICK;
  if (room.players.length < SIZE && room.wait > 0) {
    if (Math.ceil(room.wait) !== before) room.players.forEach((p) => send(p, { type: "lobby", players: room.players.length, size: SIZE, wait: Math.ceil(room.wait) }));
    return;
  }
  const taken = new Set(room.players.map((p) => p.name));
  while (room.players.length < SIZE) {
    const p = newPlayer(null, botName(taken), pick(HUNTERS), true);
    p.id = room.nextId++;
    taken.add(p.name);
    room.players.push(p);
  }
  room.started = true;
  if (lobby === room) lobby = null;
  startRound(room);
}

const inRound = (room) => room.players.filter((p) => p.alive);
const roster = (room) => inRound(room).map((p) => ({ id: p.id, name: p.name, hunter: p.hunter, bot: p.bot, x: p.x, y: p.y }));

function startRound(room) {
  room.round++;
  room.time = 0;
  room.caught = 0;
  room.webs = [];
  room.bounds = { x0: 0, y0: 0, x1: START.w, y1: START.h };
  const players = inRound(room);
  room.quota = players.length * BUGS_PER_PLAYER;
  players.forEach((p, i) => {
    const angle = (i / players.length) * Math.PI * 2;
    Object.assign(p, { score: 0, x: START.w / 2 + Math.cos(angle) * 420, y: START.h / 2 + Math.sin(angle) * 300,
      a: angle + Math.PI, budget: 100, moveAt: Date.now(), lured: 0 });
  });
  room.bugs = [];
  for (let i = 0; i < bugTarget(room); i++) spawn(room);
  room.live = true;
  for (const p of players) send(p, { type: "arenaRound", round: room.round, env: room.env, you: p.id, players: roster(room), bounds: room.bounds, final: players.length <= CUT });
}

// Fewer players means fewer bugs; later rounds are tighter still
const bugTarget = (room) => Math.max(8, inRound(room).length * 3 + 4 - room.round);

function spawn(room) {
  const b = room.bounds;
  let x, y, tries = 0;
  do { x = rand(b.x0 + 60, b.x1 - 60); y = rand(b.y0 + 60, b.y1 - 60); }
  while (++tries < 15 && inRound(room).some((p) => Math.hypot(p.x - x, p.y - y) < 220));
  room.bugs.push({ id: room.nextId++, kind: pick(Object.keys(BUGS)), gold: Math.random() < 0.08, x, y, h: rand(0, 6.28), phase: rand(0, 6), stamina: 2, tired: 0, trail: [[x, y]] });
}

function eat(room, player, bug) {
  if (bug.gone) return;
  bug.gone = true;
  const points = bug.gold ? 3 : 1;
  player.score += points;
  player.total += points;
  room.caught++;
  const event = { type: "ate", by: player.id, x: Math.round(bug.x), y: Math.round(bug.y), points, gold: bug.gold };
  inRound(room).forEach((p) => send(p, event));
}

function special(room, player) {
  if (!room.live || !player.alive) return;
  const [kind, cool] = SPECIAL[player.hunter];
  const now = Date.now();
  if (now - player.specialAt < cool * 1000 - 200) return;
  player.specialAt = now;
  let x = player.x, y = player.y;
  if (kind === "web") room.webs.push({ x, y, r: 90, life: 7 });
  if (kind === "lure") player.lured = 2;
  if (kind === "sting") {
    x += Math.cos(player.a) * 90; y += Math.sin(player.a) * 90;
    for (const bug of room.bugs) if (Math.hypot(bug.x - x, bug.y - y) < 85) eat(room, player, bug);
  }
  inRound(room).forEach((p) => send(p, { type: "fx", kind, by: player.id, x: Math.round(x), y: Math.round(y) }));
}

function emote(player, index) {
  const now = Date.now();
  if (!EMOJIS[index] || now - player.emojiAt < 1000) return;
  player.emojiAt = now;
  player.emoji = EMOJIS[index];
  player.emojiUntil = now + 2500;
}

// Push against a wall and the room grows that way
function growWalls(room, p) {
  const b = room.bounds, edge = 70;
  if (b.x1 - b.x0 < LIMIT.w) {
    if (p.x < b.x0 + edge) b.x0 -= GROW; else if (p.x > b.x1 - edge) b.x1 += GROW;
  }
  if (b.y1 - b.y0 < LIMIT.h) {
    if (p.y < b.y0 + edge) b.y0 -= GROW; else if (p.y > b.y1 - edge) b.y1 += GROW;
  }
}

// A player reports where they are; the server limits how far they can have gone
function move(room, player, m) {
  if (!room.live || !player.alive || ![m.x, m.y, m.a].every(Number.isFinite)) return;
  const now = Date.now();
  player.budget = Math.min(300, player.budget + (now - player.moveAt) / 1000 * 460);
  player.moveAt = now;
  const d = Math.hypot(m.x - player.x, m.y - player.y);
  const k = d > player.budget ? player.budget / d : 1;
  player.budget -= d * k;
  const b = room.bounds;
  player.x = clamp(player.x + (m.x - player.x) * k, b.x0 + 30, b.x1 - 30);
  player.y = clamp(player.y + (m.y - player.y) * k, b.y0 + 30, b.y1 - 30);
  player.a = m.a;
  growWalls(room, player);
}

function moveBot(room, p) {
  let best = null, bestD = Infinity;
  for (const bug of room.bugs) {
    const d = Math.hypot(bug.x - p.x, bug.y - p.y) + (bug.id % SIZE === p.id % SIZE ? 0 : 160); // bots spread out
    if (d < bestD) { best = bug; bestD = d; }
  }
  if (!best) return;
  const want = Math.atan2(best.y - p.y, best.x - p.x);
  p.a += Math.atan2(Math.sin(want - p.a), Math.cos(want - p.a)) * 0.2;
  const v = SPEED * p.skill * (1 + Math.sin(room.time * 1.3 + p.id) * 0.2);
  p.x = clamp(p.x + Math.cos(p.a) * v * TICK, room.bounds.x0 + 30, room.bounds.x1 - 30);
  p.y = clamp(p.y + Math.sin(p.a) * v * TICK, room.bounds.y0 + 30, room.bounds.y1 - 30);
  growWalls(room, p);
  if (Math.random() < 0.002) emote(p, Math.floor(Math.random() * EMOJIS.length));
}

/* A player saw their insect touch a bug. Their screen runs a little behind the server,
   so check against where the bug has been recently, not only where it is now. */
function claim(room, player, m) {
  if (!room.live || !player.alive || ![m.x, m.y].every(Number.isFinite)) return;
  const bug = room.bugs.find((b) => b.id === m.id);
  if (!bug || bug.gone) return;
  if (Math.hypot(m.x - player.x, m.y - player.y) > 150) return; // must agree with where they have been moving
  if (bug.trail.some(([x, y]) => Math.hypot(x - m.x, y - m.y) < 90)) eat(room, player, bug);
}

function moveBug(room, bug, players) {
  const b = room.bounds;
  const level = 0.8 + room.round * 0.17;                  // harder every round
  const fleeAt = 110 + room.round * 20;
  let near = null, nearD = Infinity;
  for (const p of players) {
    const d = Math.hypot(bug.x - p.x, bug.y - p.y);
    if (d < nearD) { near = p; nearD = d; }
  }
  bug.phase += TICK;
  bug.tired -= TICK;
  let v = BUGS[bug.kind] * 0.3 * level;
  bug.h += rand(-7, 7) * TICK;
  if (near && nearD < fleeAt && bug.tired <= 0) {
    bug.h = Math.atan2(bug.y - near.y, bug.x - near.x) + Math.sin(bug.phase * 7) * 0.4 * room.round;
    v = BUGS[bug.kind] * level * (bug.gold ? 1.3 : 1);
    bug.stamina -= TICK;
    if (bug.stamina <= 0) { bug.tired = 1.4; bug.stamina = 2; }
  } else if (bug.tired > 0) v = 30;
  v = Math.min(v, SPEED * 0.9);                           // always catchable
  if (room.webs.some((w) => Math.hypot(bug.x - w.x, bug.y - w.y) < w.r)) v *= 0.12;
  bug.x += Math.cos(bug.h) * v * TICK;
  bug.y += Math.sin(bug.h) * v * TICK;
  for (const p of players) {
    if (p.lured <= 0) continue;
    const d = Math.hypot(p.x - bug.x, p.y - bug.y);
    if (d < 300 && d > 1) { bug.x += (p.x - bug.x) / d * 170 * TICK; bug.y += (p.y - bug.y) / d * 170 * TICK; }
  }
  if (bug.x < b.x0 + 25 || bug.x > b.x1 - 25) bug.h = Math.PI - bug.h;
  if (bug.y < b.y0 + 25 || bug.y > b.y1 - 25) bug.h = -bug.h;
  bug.x = clamp(bug.x, b.x0 + 25, b.x1 - 25);
  bug.y = clamp(bug.y, b.y0 + 25, b.y1 - 25);
}

function step(room) {
  if (!room.live) return;
  room.time += TICK;
  const players = inRound(room);
  for (const p of players) { p.lured -= TICK; if (p.bot) moveBot(room, p); }
  room.webs.forEach((w) => (w.life -= TICK));
  room.webs = room.webs.filter((w) => w.life > 0);
  for (const bug of room.bugs) {
    if (bug.gone) continue;
    moveBug(room, bug, players);
    bug.trail.push([bug.x, bug.y]);
    if (bug.trail.length > TRAIL) bug.trail.shift();
    for (const p of players) if (Math.hypot(p.x - bug.x, p.y - bug.y) < 46) { eat(room, p, bug); break; }
  }
  room.bugs = room.bugs.filter((bug) => !bug.gone);
  if (room.bugs.length < bugTarget(room) && Math.random() < 0.12) spawn(room);
  if (++room.ticks % 2 === 0) snapshot(room, players); // 10 updates a second
  if (room.time >= MAX_ROUND || (room.time >= MIN_ROUND && room.caught >= room.quota)) endRound(room);
}

function snapshot(room, players) {
  const now = Date.now(), r = Math.round;
  const data = {
    type: "snap", time: r(room.time), min: MIN_ROUND, max: MAX_ROUND, left: Math.max(0, room.quota - room.caught), bounds: room.bounds,
    players: players.map((p) => [p.id, r(p.x), r(p.y), +p.a.toFixed(2), p.score, p.emojiUntil > now ? p.emoji : ""]),
    bugs: room.bugs.map((b) => [b.id, b.kind, r(b.x), r(b.y), +b.h.toFixed(2), b.gold ? 1 : 0])
  };
  players.forEach((p) => send(p, data));
}

/* Most bugs first. Ties go to whoever has the most across all rounds. */
const ranking = (players) => [...players].sort((a, b) => b.score - a.score || b.total - a.total);

function endRound(room) {
  room.live = false;
  const list = ranking(inRound(room));
  const final = list.length <= CUT;
  // The bottom two go out, and so does anyone who caught nothing. The leader always stays.
  const keep = final ? 1 : Math.max(2, list.length - CUT);
  const through = list.filter((p, i) => i === 0 || (i < keep && p.score > 0));
  const winner = through.length === 1 ? through[0] : null;
  const table = list.map((p, i) => ({ id: p.id, name: p.name, bot: p.bot, score: p.score, place: i + 1, through: through.includes(p) }));
  for (const p of list) {
    p.alive = through.includes(p);
    send(p, { type: "arenaResult", round: room.round, table, you: p.id, winner: winner && winner.name, next: Math.round(PAUSE_MS / 1000) });
  }
  if (winner || !through.some((p) => !p.bot)) return close(room);
  room.pause = setTimeout(() => startRound(room), PAUSE_MS);
}

function close(room) {
  clearInterval(room.clock);
  clearTimeout(room.pause);
  room.live = false;
  if (lobby === room) lobby = null;
}

function leave(room, player) {
  const i = room.players.indexOf(player);
  if (i < 0) return;
  room.players.splice(i, 1);
  if (!room.players.some((p) => !p.bot && p.alive)) close(room);
}

function message(room, player, m) {
  if (m.type === "move") move(room, player, m);
  else if (m.type === "catch") claim(room, player, m);
  else if (m.type === "special") special(room, player);
  else if (m.type === "emote") emote(player, m.index);
  else if (m.type === "hunter" && !room.started) player.hunter = validHunter(m.hunter);
}

module.exports = { join, message, leave };
