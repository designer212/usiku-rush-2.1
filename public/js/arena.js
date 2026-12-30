"use strict";
/* Arena mode on the player's side: draws the shared room and sends the player's moves. */
const ARENA_EMOJIS = ["😂", "😤", "👍", "😎", "🔥"];
/* Extra colours for players who picked the same insect (the first one keeps the natural colour) */
const SHADES = ["", "60,140,255", "70,230,110", "220,80,255", "255,210,40", "255,60,90", "30,230,230", "255,255,255"];

const Arena = {
  me: 0, players: new Map(), bugs: new Map(), webs: [], bounds: { x0: 0, y0: 0, x1: 1500, y1: 950 },
  tile: null, pattern: null, sendTimer: 0, status: { time: 0, min: 120, max: 300, left: 0 }, lastEmote: 0, shown: null,

  startRound(m) {
    mode = "arena";
    this.me = m.you;
    this.bounds = { ...m.bounds };
    this.shown = { ...m.bounds };
    this.players.clear(); this.bugs.clear(); this.webs = [];
    this.trail = []; this.claimed = new Map();
    level = levelInfo(m.env);
    level.n = m.env;
    this.round = m.round;
    sound.habitat = level.habitat.sound;
    this.makeTile();

    const seen = {};
    for (const p of m.players) {
      const shade = seen[p.hunter] || 0;
      seen[p.hunter] = shade + 1;
      const h = makeHero(p.hunter, p.x, p.y);
      const layer = document.createElement("canvas");
      layer.width = layer.height = 280;
      this.players.set(p.id, { ...p, h, layer, shade: SHADES[shade], tx: p.x, ty: p.y, ta: h.angle, score: 0, emoji: "" });
    }
    hero = this.players.get(this.me).h;
    dashTime = dashCool = specialCool = shake = 0;
    particles = []; popups = []; rings = []; food = []; webs = []; tongue = null;
    this.status = { time: 0, min: 120, max: 300, left: 0 };
    releaseInput();
    state = "play";
    sound.start(); sound.apply();
    UI.showGame();
    this.follow(1);
    popup(hero.x, hero.y - 110, m.final ? "FINAL ROUND!" : `Round ${m.round}: catch the most bugs!`, 3);
    checkRotate();
  },

  /* One painted square, mirrored so that it repeats forever without seams */
  makeTile() {
    const base = document.createElement("canvas");
    base.width = base.height = 700;
    paintHabitat(base.getContext("2d"), 700, 700, level, false);
    const tile = document.createElement("canvas");
    tile.width = tile.height = 1400;
    const g = tile.getContext("2d");
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      g.save(); g.translate(700, 700); g.scale(sx, sy); g.drawImage(base, -700, -700); g.restore();
    }
    this.pattern = ctx.createPattern(tile, "repeat");
  },

  receive(m) {
    if (m.type === "arenaRound") return this.startRound(m);
    if (mode !== "arena") return;
    if (m.type === "snap") this.snapshot(m);
    if (m.type === "ate") this.ate(m);
    if (m.type === "fx") this.effect(m);
    if (m.type === "arenaResult") this.result(m);
  },

  snapshot(m) {
    this.status = m;
    const mineB = this.bounds, theirs = m.bounds; // rooms only ever grow during a round
    this.bounds = { x0: Math.min(mineB.x0, theirs.x0), y0: Math.min(mineB.y0, theirs.y0), x1: Math.max(mineB.x1, theirs.x1), y1: Math.max(mineB.y1, theirs.y1) };
    const here = new Set();
    for (const [id, x, y, a, score, emoji] of m.players) {
      const p = this.players.get(id);
      if (!p) continue;
      here.add(id);
      Object.assign(p, { score, emoji, tx: x, ty: y, ta: a });
      // Only pull yourself back if you and the server disagree badly (bad connection)
      if (id === this.me && this.trail.length && this.trail.every(([tx, ty]) => Math.hypot(x - tx, y - ty) > 200)) { hero.x = x; hero.y = y; this.trail = []; }
    }
    for (const id of this.players.keys()) if (!here.has(id)) this.players.delete(id); // someone left
    const bugs = new Set();
    for (const [id, kind, x, y, heading, gold] of m.bugs) {
      bugs.add(id);
      if (this.claimed.get(id) > performance.now()) continue; // already caught on this screen
      let b = this.bugs.get(id);
      if (!b) this.bugs.set(id, b = { kind, x, y, phase: rand(0, 6), hop: 0 });
      Object.assign(b, { tx: x, ty: y, heading, golden: !!gold });
    }
    for (const id of this.bugs.keys()) if (!bugs.has(id)) this.bugs.delete(id);
  },

  ate(m) {
    for (let i = 0; i < 14; i++) {
      const a = rand(0, TAU), v = rand(50, 190), life = rand(0.3, 0.7);
      particles.push({ x: m.x, y: m.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, r: rand(1.2, 3), color: m.gold ? "255,215,90" : "200,255,140" });
    }
    const p = this.players.get(m.by);
    if (p) p.h.chewTime = 0.35;
    if (m.by !== this.me) return;
    popup(m.x, m.y, "+" + m.points);
    shake = m.gold ? 7 : 3;
    sound.eat(hero.def.pitch);
  },

  effect(m) {
    const p = this.players.get(m.by);
    if (m.kind === "web") this.webs.push({ x: m.x, y: m.y, r: 90, life: 7 });
    if (m.kind === "sting") { rings.push({ x: m.x, y: m.y, r: 20, max: 80, color: "190,255,130" }); if (p) p.h.strike = 0.25; }
    if (m.kind === "lure") rings.push({ x: m.x, y: m.y, r: 20, max: 300, color: "170,220,255" });
  },

  /* Same rule as the server, applied at once so a slow connection never stops you at a wall */
  growWalls() {
    const b = this.bounds, edge = 70, step = 260;
    if (b.x1 - b.x0 < 4200) { if (hero.x < b.x0 + edge) b.x0 -= step; else if (hero.x > b.x1 - edge) b.x1 += step; }
    if (b.y1 - b.y0 < 2800) { if (hero.y < b.y0 + edge) b.y0 -= step; else if (hero.y > b.y1 - edge) b.y1 += step; }
  },

  /* Catch what you see: tell the server as soon as your insect touches a bug */
  touch() {
    for (const [id, b] of this.bugs) {
      if (Math.hypot(b.x - hero.x, b.y - hero.y) > hero.def.bite + 8) continue;
      const x = Math.round(hero.x), y = Math.round(hero.y);
      Online.send({ type: "move", x, y, a: +hero.angle.toFixed(2) });
      Online.send({ type: "catch", id, x, y });
      this.claimed.set(id, performance.now() + 1500); // it comes back if the server says no
      this.bugs.delete(id);
    }
  },

  emote(index) {
    if (state !== "play" || performance.now() - this.lastEmote < 1000) return;
    this.lastEmote = performance.now();
    sound.click();
    Online.send({ type: "emote", index });
  },

  update(elapsed) {
    const dt = Math.min(elapsed, 0.25);
    clock += dt;
    updateEffects(dt);
    if (state !== "play") return;
    dashCool -= dt; specialCool -= dt;
    shake *= Math.pow(0.002, dt);
    hero.clock = clock;
    // Your own hunter moves instantly. A slow phone takes several small steps per picture,
    // so it covers the same distance as a fast one.
    for (let left = dt; left > 0.001; left -= 1 / 60) {
      moveHero(Math.min(left, 1 / 60));
      this.touch();
      this.growWalls();
    }
    const smooth = Math.min(1, 12 * dt);
    for (const [id, p] of this.players) {
      const h = p.h;
      h.clock = clock; h.strike -= dt; h.chewTime = (h.chewTime || 0) - dt;
      h.chew = h.chewTime > 0 ? Math.sin(clock * 45) * 2 : Math.sin(clock * 4) * 0.6;
      if (id === this.me) continue;
      const dx = (p.tx - h.x) * smooth, dy = (p.ty - h.y) * smooth;
      h.x += dx; h.y += dy; h.vx = dx / (dt || 1); h.vy = dy / (dt || 1);
      h.angle += Math.atan2(Math.sin(p.ta - h.angle), Math.cos(p.ta - h.angle)) * smooth;
      if (this.visible(h.x, h.y)) updateLegs(h, dt, Math.hypot(h.vx, h.vy), 0);
    }
    for (const b of this.bugs.values()) { b.phase += dt; b.hop = (b.phase * 1.7) % 1; b.x += (b.tx - b.x) * smooth; b.y += (b.ty - b.y) * smooth; }
    for (const w of this.webs) w.life -= dt;
    this.webs = this.webs.filter((w) => w.life > 0);
    this.sendTimer -= dt;
    if (this.sendTimer <= 0) {
      this.sendTimer = 0.07;
      this.trail.push([hero.x, hero.y]);
      if (this.trail.length > 45) this.trail.shift(); // about the last 3 seconds
      Online.send({ type: "move", x: Math.round(hero.x), y: Math.round(hero.y), a: +hero.angle.toFixed(2) });
    }
  },

  visible(x, y) { return x > cam.x - 140 && x < cam.x + W + 140 && y > cam.y - 140 && y < cam.y + H + 140; },

  follow(amount) {
    const viewW = W, viewH = H;
    const tx = hero.x - viewW / 2, ty = hero.y - viewH / 2;
    cam.x += (tx - cam.x) * amount;
    cam.y += (ty - cam.y) * amount;
  },

  drawPlayer(p, id) {
    if (!p.shade) return drawHunter(ctx, p.h);
    // Draw on a spare canvas, then wash the colour over only the insect's own pixels
    const g = p.layer.getContext("2d"), h = p.h, ox = h.x - 140, oy = h.y - 140;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, 280, 280);
    g.translate(-ox, -oy);
    drawHunter(g, h);
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = `rgba(${p.shade},0.38)`;
    g.fillRect(ox, oy, 280, 280);
    g.globalCompositeOperation = "source-over";
    ctx.drawImage(p.layer, ox, oy);
  },

  draw() {
    this.follow(0.15);
    const k = dpr * zoom;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = "#07090f";
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    if (shake > 0.3) ctx.translate(rand(-shake, shake), rand(-shake, shake));
    ctx.translate(-cam.x, -cam.y);
    // Walls glide outwards when the room grows
    const s = this.shown, b = this.bounds;
    for (const key in s) s[key] += (b[key] - s[key]) * 0.12;
    ctx.fillStyle = this.pattern;
    ctx.fillRect(s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0);
    ctx.strokeStyle = "rgba(255,201,77,0.85)"; ctx.lineWidth = 8;
    ctx.strokeRect(s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0);
    ctx.strokeStyle = "rgba(255,201,77,0.25)"; ctx.lineWidth = 22;
    ctx.strokeRect(s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0);

    for (const w of this.webs) drawWeb(w);
    ctx.globalCompositeOperation = "lighter";
    glow(ctx, hero.x, hero.y, 190, "150,170,210", 0.14);
    ctx.globalCompositeOperation = "source-over";
    for (const p of particles) oval(ctx, p.x, p.y, p.r, p.r, `rgba(${p.color},${p.life / p.max})`);
    for (const bug of this.bugs.values()) if (this.visible(bug.x, bug.y)) drawFood(ctx, bug, clock);
    for (const [id, p] of this.players) if (id !== this.me && this.visible(p.h.x, p.h.y)) this.drawPlayer(p, id);
    const mine = this.players.get(this.me);
    if (mine) this.drawPlayer(mine, this.me);
    for (const r of rings) { ctx.strokeStyle = `rgba(${r.color},${1 - r.r / r.max})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, TAU); ctx.stroke(); }

    // Name above each player, swapped for an emoji for a moment
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (const [id, p] of this.players) {
      const y = p.h.y - 68;
      if (p.emoji) {
        oval(ctx, p.h.x, y - 4, 23, 23, "rgba(255,255,255,0.92)");
        ctx.font = "28px system-ui, sans-serif"; ctx.fillStyle = "#000";
        ctx.fillText(p.emoji, p.h.x, y - 3);
        continue;
      }
      const label = p.name + (p.bot ? " 🤖" : "");
      ctx.font = "700 14px system-ui, sans-serif";
      const width = ctx.measureText(label).width + 14;
      ctx.fillStyle = id === this.me ? "rgba(255,201,77,0.95)" : "rgba(0,0,0,0.65)";
      ctx.fillRect(p.h.x - width / 2, y - 10, width, 20);
      ctx.fillStyle = id === this.me ? "#1a1304" : "#fff";
      ctx.fillText(label, p.h.x, y + 1);
    }
    ctx.font = "800 19px system-ui, sans-serif";
    for (const p of popups) { ctx.fillStyle = `rgba(255,226,140,${Math.min(1, p.life * 2)})`; ctx.fillText(p.text, p.x, p.y); }
    ctx.restore();
    ctx.textBaseline = "alphabetic";

    if (stick) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      oval(ctx, stick.x, stick.y, 55, 55, "rgba(255,255,255,0.13)");
      oval(ctx, stick.x + stick.dx, stick.y + stick.dy, 24, 24, "rgba(255,255,255,0.5)");
    }
  },

  hud() {
    const st = this.status, mine = this.players.get(this.me);
    const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
    $("lvl").textContent = `Arena round ${this.round}`;
    $("habitat").textContent = level.habitat.name;
    $("goal").textContent = mine ? mine.score : 0;
    $("score").textContent = st.time < st.min ? `${mmss(st.min - st.time)}+` : mmss(st.max - st.time);
    $("power").textContent = "";
    $("hudGoal").textContent = "Caught";
    $("hudScore").textContent = st.left ? `${st.left} bugs to go · Time` : "Time";
    const list = [...this.players.entries()].sort((a, b) => b[1].score - a[1].score);
    const html = list.map(([id, p], i) => `<div class="${id === this.me ? "me" : ""}"><span>${i + 1}. ${esc(p.name)}${p.bot ? " 🤖" : ""}</span><span>${p.score}</span></div>`);
    const short = device() === "phone" ? html.slice(0, 3).concat(list.findIndex(([id]) => id === this.me) > 2 ? html[list.findIndex(([id]) => id === this.me)] : []) : html;
    if (this.boardHtml !== short.join("")) $("board").innerHTML = this.boardHtml = short.join("");
  },

  result(m) {
    const me = m.table.find((r) => r.id === m.you);
    const won = m.winner && me.through;
    const out = !me.through;
    state = "over"; releaseInput();
    won || me.through ? sound.win() : sound.lose();
    const rows = m.table.map((r) => `<div class="row ${r.id === m.you ? "me" : ""}"><span>${r.place}. ${esc(r.name)}${r.bot ? " 🤖" : ""}</span><span>${r.score} ${r.through ? "✔" : "✘"}</span></div>`).join("");
    const title = won ? "You win!" : out ? "Knocked out" : "You qualified!";
    const text = m.winner ? `${esc(m.winner)} wins the match.` : out ? "Better luck next match." : `Next round starts in ${m.next} seconds. The bugs get faster.`;
    if (m.winner || out) Online.leave();
    UI.show(`<section class="card center"><h2>${title}</h2><p class="help">${text}</p><div class="table">${rows}</div>
      ${m.winner || out ? '<button class="primary" data-act="again">Play again</button>' : ""}<button data-act="home">${m.winner || out ? "Main menu" : "Leave match"}</button></section>`, {
      again: () => { this.stop(); UI.online(); Online.join(); },
      home: () => UI.home()
    });
  },

  stop() {
    if (mode !== "arena") return;
    mode = "solo"; state = "menu";
    cam.x = cam.y = 0;
    this.players.clear(); this.bugs.clear(); this.boardHtml = "";
    particles = []; popups = []; rings = [];
    hero = makeHero(save.hunter, W / 2, H / 2);
    $("hudGoal").textContent = "Catch"; $("hudScore").textContent = "Score";
    $("board").innerHTML = "";
    setLevel(save.level);
  }
};
