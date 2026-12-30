"use strict";
/* Usiku Rush server: serves the game and runs the 20-player knockout.
   Run:  npm install   then   npm start   then open http://localhost:3000  */
const http = require("http");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");
const arena = require("./arena");
const { botName } = require("./names");

const PORT = process.env.PORT || 3000;
const ROOM_SIZE = 20;                                        // players per game
const CUT = 2;                                               // knocked out each round
const LOBBY_SECONDS = Number(process.env.LOBBY_SECONDS || 20); // then bots fill the room
const ROUND_SECONDS = Number(process.env.ROUND_SECONDS || 90); // time limit per round
const PAUSE_MS = 4000;                                       // break between rounds
const HUNTERS = ["spider", "scorpion", "assassin", "dragonfly", "ant"]; // allowed online (same list as data.js)
const pickHunter = (id) => HUNTERS.includes(id) ? id : HUNTERS[0];

/* ---------- web files ---------- */
const root = path.join(__dirname, "public");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
// A fingerprint of all game files: it changes whenever you edit one
function fingerprint(dir, hash = crypto.createHash("sha1")) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) fingerprint(full, hash);
    else hash.update(entry.name).update(fs.readFileSync(full));
  }
  return hash;
}
const BUILD = fingerprint(root).digest("hex").slice(0, 10);

const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(req.url.split("?")[0]); } catch (e) { res.writeHead(400); return res.end(); }
  const file = path.join(root, pathname === "/" ? "index.html" : pathname);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end("Not found"); }
    if (file === path.join(root, "sw.js")) data = data.toString().replace("usiku-rush-v2", "usiku-rush-" + BUILD);
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" });
    res.end(data);
  });
});

/* ---------- game rooms ---------- */
let lobby = null;
const send = (player, data) => { if (player.ws && player.ws.readyState === 1) player.ws.send(JSON.stringify(data)); };
const goalFor = (round) => Math.min(20, 7 + round);

function createRoom() {
  const room = { players: [], started: false, round: 0, wait: LOBBY_SECONDS, live: false, time: 0, finished: 0 };
  room.clock = setInterval(() => tick(room), 1000);
  return room;
}

function newPlayer(ws, name, bot = false, hunter = HUNTERS[Math.floor(Math.random() * HUNTERS.length)]) {
  return { ws, name, bot, hunter, caught: 0, done: false, doneAt: 0, lastCatch: 0, skill: 0.25 + Math.random() * 0.4 };
}

function closeRoom(room) {
  clearInterval(room.clock);
  clearTimeout(room.pause);
  if (lobby === room) lobby = null;
}

function tick(room) {
  if (!room.players.some((p) => !p.bot)) return closeRoom(room);
  if (!room.started) {
    room.wait--;
    if (room.players.length < ROOM_SIZE && room.wait > 0) {
      return room.players.forEach((p) => send(p, { type: "lobby", players: room.players.length, size: ROOM_SIZE, wait: room.wait }));
    }
    const taken = new Set(room.players.map((p) => p.name));
    while (room.players.length < ROOM_SIZE) {
      const name = botName(taken);
      taken.add(name);
      room.players.push(newPlayer(null, name, true));
    }
    room.started = true;
    if (lobby === room) lobby = null;
    return startRound(room);
  }
  if (!room.live) return;
  room.time--;
  for (const p of room.players) if (p.bot && !p.done && Math.random() < p.skill) addCatch(room, p);
  if (!room.live) return;
  if (room.time <= 0) return endRound(room);
  sendBoard(room);
}

const cutFor = (room) => Math.max(0, Math.min(CUT, room.players.length - CUT));
const needed = (room) => room.players.length - cutFor(room);
const ranking = (room) => [...room.players].sort((a, b) => (b.done - a.done) || (a.doneAt - b.doneAt) || (b.caught - a.caught));

function startRound(room) {
  room.round++;
  room.time = ROUND_SECONDS;
  room.finished = 0;
  room.live = true;
  for (const p of room.players) Object.assign(p, { caught: 0, done: false, doneAt: 0 });
  for (const p of room.players) send(p, { type: "round", round: room.round, goal: goalFor(room.round), alive: room.players.length, cut: cutFor(room) });
  sendBoard(room);
}

function addCatch(room, p) {
  if (!room.live || p.done) return;
  p.caught++;
  if (p.caught < goalFor(room.round)) return;
  p.done = true;
  p.doneAt = ++room.finished;
  send(p, { type: "qualified", place: p.doneAt });
  if (room.finished >= needed(room)) endRound(room);
}

function sendBoard(room) {
  const list = ranking(room);
  for (const me of room.players) {
    if (me.bot) continue;
    send(me, { type: "board", qualified: room.finished, needed: needed(room), time: Math.max(0, room.time),
      list: list.map((p) => ({ name: p.name, hunter: p.hunter, caught: p.caught, done: p.done, bot: p.bot, me: p === me })) });
  }
}

function endRound(room) {
  room.live = false;
  const list = ranking(room);
  const survivors = list.slice(0, needed(room));
  list.slice(needed(room)).forEach((p, i) => send(p, { type: "eliminated", place: needed(room) + i + 1, of: list.length, round: room.round }));
  room.players = survivors;
  if (survivors.length <= CUT) {
    survivors.forEach((p) => send(p, { type: "champion", count: survivors.length }));
    return closeRoom(room);
  }
  room.pause = setTimeout(() => startRound(room), PAUSE_MS);
}

function leave(room, player) {
  const i = room.players.indexOf(player);
  if (i < 0) return;
  room.players.splice(i, 1);
  if (!room.players.some((p) => !p.bot)) return closeRoom(room);
  if (room.live && room.finished >= needed(room)) endRound(room);
}

const wss = new WebSocketServer({ server, maxPayload: 1024 });

// Drop phones that lost signal without saying goodbye
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
}, 20000);

wss.on("connection", (ws) => {
  ws.alive = true;
  ws.on("pong", () => { ws.alive = true; });
  let room = null, player = null, inArena = false;
  ws.on("error", () => {});
  ws.on("message", (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m) return;
    if (m.type === "join" && !player) {
      const name = String(m.name || "Hunter").replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 14) || "Hunter";
      if (m.mode === "arena") {
        ({ room, player } = arena.join(ws, m, name));
        inArena = true;
        return;
      }
      room = lobby || (lobby = createRoom());
      player = newPlayer(ws, name, false, pickHunter(m.hunter));
      room.players.push(player);
      send(player, { type: "lobby", players: room.players.length, size: ROOM_SIZE, wait: room.wait });
      if (room.players.length >= ROOM_SIZE) lobby = null;
    } else if (inArena) {
      arena.message(room, player, m);
    } else if (player && m.type === "hunter") {
      if (!room.started) player.hunter = pickHunter(m.hunter);
    } else if (player && m.type === "catch") {
      // Simple cheat guard: nobody can eat more than 5 times a second
      const now = Date.now();
      if (now - player.lastCatch < 200) return;
      player.lastCatch = now;
      if (room.players.includes(player)) addCatch(room, player);
    } else if (player && m.type === "starved") {
      if (!player.done) player.caught = Math.max(0, player.caught - 3);
    }
  });
  ws.on("close", () => { if (player) (inArena ? arena.leave : leave)(room, player); });
});

server.listen(PORT, () => console.log(`Usiku Rush is running on http://localhost:${PORT}`));
