"use strict";
/* The engine: state, input, rules and the main loop. */
const $ = (id) => document.getElementById(id);
const canvas = $("canvas"), ctx = canvas.getContext("2d");

/* ---------- saved progress ---------- */
const save = { unlocked: 1, level: 1, best: 0, hunter: "spider", onlineHunter: "spider", onlineMode: "knockout", difficulty: "normal", device: "auto", sfx: true, music: true, mouseSteer: true, name: "" };
try { Object.assign(save, JSON.parse(localStorage.getItem("usikuRush") || "{}")); } catch (e) {}
function persist() { try { localStorage.setItem("usikuRush", JSON.stringify(save)); } catch (e) {} }
if (!HUNTER[save.hunter]) save.hunter = "spider";
if (!ONLINE_HUNTERS.includes(save.onlineHunter)) save.onlineHunter = "spider";

function detectDevice() {
  const mobile = /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent);
  const ipad = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  const touchOnly = matchMedia("(pointer: coarse)").matches && !matchMedia("(hover: hover)").matches;
  return mobile || ipad || touchOnly ? "phone" : "pc";
}
const device = () => save.device === "auto" ? detectDevice() : save.device;

/* ---------- state ---------- */
let W = 0, H = 0, zoom = 1, dpr = 1, screenW = 0, screenH = 0;
let state = "menu";            // menu | play | pause | over
let mode = "solo";             // solo | online (knockout) | arena
const cam = { x: 0, y: 0 };    // only the arena scrolls
const isOnline = () => mode !== "solo";
let level = levelInfo(save.level), hero = makeHero(save.hunter, 0, 0);
let score = 0, caught = 0, health = 100, maxHealth = 100, strength = 0;
let combo = 0, comboTimer = 0, shake = 0, clock = 0, spawnTimer = 0, respawnGrace = 0;
let food = [], particles = [], popups = [], webs = [], rings = [], tongue = null;
let dashTime = 0, dashCool = 0, specialCool = 0;
const keys = { up: false, down: false, left: false, right: false };
let stick = null, mouse = null;
const background = document.createElement("canvas");

function paintBackground() {
  background.width = canvas.width; background.height = canvas.height;
  const g = background.getContext("2d");
  g.setTransform(dpr * zoom, 0, 0, dpr * zoom, 0, 0);
  paintHabitat(g, W, H, level);
}

function resize() {
  screenW = window.innerWidth; screenH = window.innerHeight;
  dpr = Math.min(window.devicePixelRatio || 1, device() === "phone" ? 1.5 : 2);
  zoom = clamp(Math.min(screenW, screenH) / 640, 0.55, 1);
  W = screenW / zoom; H = screenH / zoom;
  canvas.width = screenW * dpr; canvas.height = screenH * dpr;
  if (mode !== "arena") hero.x = clamp(hero.x, 30, W - 30);
  if (mode !== "arena") hero.y = clamp(hero.y, 30, H - 30);
  paintBackground();
  checkRotate();
}

function setLevel(n) {
  level = levelInfo(n);
  sound.habitat = level.habitat.sound;
  sound.apply();
  paintBackground();
}

function startLevel(n, newMode = "solo") {
  mode = newMode;
  setLevel(n);
  cam.x = cam.y = 0;
  hero = makeHero(mode === "online" ? save.onlineHunter : save.hunter, W / 2, H / 2);
  dashTime = dashCool = specialCool = respawnGrace = 0;
  score = caught = combo = comboTimer = shake = strength = 0;
  maxHealth = health = 100; spawnTimer = 0.1;
  food = []; particles = []; popups = []; webs = []; rings = []; tongue = null;
  releaseInput();
  state = "play";
  sound.start(); sound.apply();
  UI.showGame();
  popup(W / 2, H * 0.3, `Level ${n}: ${level.habitat.name}${level.boss ? " (BOSS)" : ""}`, 2.4);
  checkRotate();
}

function finish(won) {
  state = "over";
  releaseInput();
  save.best = Math.max(save.best, score);
  if (won) { save.unlocked = Math.max(save.unlocked, level.n + 1); save.level = level.n + 1; }
  persist();
  won ? sound.win() : sound.lose();
  UI.showResult(won, score, level.n);
}

/* ---------- full screen, landscape ---------- */
async function goFullscreen() {
  if (device() !== "phone") return;
  try {
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) await el.requestFullscreen({ navigationUI: "hide" });
    if (screen.orientation && screen.orientation.lock) await screen.orientation.lock("landscape");
  } catch (e) { /* iPhones do not allow this: the "rotate your phone" screen covers it */ }
}
function needsRotate() { return device() === "phone" && window.innerHeight > window.innerWidth; }
function checkRotate() {
  const block = needsRotate() && (state === "play" || state === "pause");
  $("rotate").classList.toggle("hidden", !block);
}

/* ---------- input ---------- */
const keyMap = { arrowup: "up", w: "up", arrowdown: "down", s: "down", arrowleft: "left", a: "left", arrowright: "right", d: "right" };
function releaseInput() { for (const k in keys) keys[k] = false; stick = mouse = null; }

window.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT") return;
  const k = e.key.toLowerCase();
  if ((k === "p" || k === "escape") && !e.repeat && !isOnline()) UI.togglePause(); // no pausing online
  if (state !== "play") return;
  if (keyMap[k] || k === " ") e.preventDefault();
  sound.start();
  if (keyMap[k]) { keys[keyMap[k]] = true; mouse = null; } // keyboard takes over steering
  if (k === " " && !e.repeat) useDash();
  if (k === "e" && !e.repeat) useSpecial();
  if (mode === "arena" && k >= "1" && k <= "5" && !e.repeat) Arena.emote(Number(k) - 1);
});
window.addEventListener("keyup", (e) => { const k = keyMap[e.key.toLowerCase()]; if (k) keys[k] = false; });
window.addEventListener("blur", releaseInput);
document.addEventListener("visibilitychange", () => { if (document.hidden && state === "play" && mode === "solo") UI.togglePause(); });
window.addEventListener("resize", resize);

// PC mouse: move to steer, left click = Space, right click = E
window.addEventListener("contextmenu", (e) => { if (state === "play") e.preventDefault(); });
canvas.addEventListener("mousedown", (e) => {
  if (state !== "play" || device() !== "pc") return;
  e.preventDefault(); sound.start();
  if (e.button === 0) useDash();
  if (e.button === 2) useSpecial();
});
canvas.addEventListener("mousemove", (e) => { if (state === "play" && device() === "pc" && save.mouseSteer) mouse = { x: e.clientX, y: e.clientY }; });

// Phone: floating joystick wherever the thumb lands
canvas.addEventListener("pointerdown", (e) => {
  if (state !== "play" || device() !== "phone" || stick) return;
  sound.start();
  try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
});
canvas.addEventListener("pointermove", (e) => {
  if (!stick || stick.id !== e.pointerId) return;
  const dx = e.clientX - stick.x, dy = e.clientY - stick.y, d = Math.hypot(dx, dy), k = d > 55 ? 55 / d : 1;
  stick.dx = dx * k; stick.dy = dy * k;
});
for (const type of ["pointerup", "pointercancel"]) canvas.addEventListener(type, (e) => { if (stick && stick.id === e.pointerId) stick = null; });
for (const [id, action] of [["dash", useDash], ["special", useSpecial]]) {
  $(id).addEventListener("pointerdown", (e) => { e.preventDefault(); sound.start(); action(); });
}

/* ---------- abilities ---------- */
function useDash() {
  if (state !== "play" || dashCool > 0) return;
  const long = hero.def.id === "rat" || hero.def.id === "hedgehog";
  dashTime = long ? 1 : 0.16;
  dashCool = long ? 4 : 1;
  sound.dash();
  for (let i = 0; i < 14; i++) dust(hero.x, hero.y, 90);
}

function useSpecial() {
  if (state !== "play" || specialCool > 0) return;
  const kind = hero.def.special;
  specialCool = SPECIALS[kind][1];
  sound.special(kind);
  if (mode === "arena") return Online.send({ type: "special" }); // the server decides what it hits
  const cos = Math.cos(hero.angle), sin = Math.sin(hero.angle);
  if (kind === "web") webs.push({ x: hero.x, y: hero.y, r: 90, life: 7 });
  if (kind === "sting") {
    hero.strike = 0.25;
    const x = hero.x + cos * 90, y = hero.y + sin * 90;
    rings.push({ x, y, r: 20, max: 80, color: "190,255,130" });
    for (const p of food) if (Math.hypot(p.x - x, p.y - y) < 85) eat(p);
  }
  if (kind === "tongue") {
    let target = null, best = 260;
    for (const p of food) {
      const dx = p.x - hero.x, dy = p.y - hero.y, d = Math.hypot(dx, dy);
      if (d < best && (dx * cos + dy * sin) / (d || 1) > 0.6) { best = d; target = p; }
    }
    tongue = { x: target ? target.x : hero.x + cos * 220, y: target ? target.y : hero.y + sin * 220, t: 0.22 };
    if (target) eat(target);
  }
  if (kind === "screech") {
    rings.push({ x: hero.x, y: hero.y, r: 20, max: 240, color: "255,230,170" });
    for (const p of food) if (Math.hypot(p.x - hero.x, p.y - hero.y) < 240) p.stun = 2.4;
  }
  if (kind === "lure") {
    rings.push({ x: hero.x, y: hero.y, r: 20, max: 300, color: "170,220,255" });
    for (const p of food) if (Math.hypot(p.x - hero.x, p.y - hero.y) < 300) p.lured = 2;
  }
}

/* ---------- food and effects ---------- */
function popup(x, y, text, life = 1) { popups.push({ x, y, text, life }); }
function dust(x, y, speed) {
  if (particles.length > 220) return;
  const a = rand(0, TAU), v = rand(0.3, 1) * speed, life = rand(0.25, 0.55);
  particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, r: rand(1, 2.6), color: "200,180,145" });
}

function spawnFood() {
  const diet = hero.def.eats;
  const golden = Math.random() < (level.boss ? 0.25 : 0.11);
  let x, y, tries = 0;
  do { x = rand(50, W - 50); y = rand(110, H - 60); } while (Math.hypot(x - hero.x, y - hero.y) < 180 && ++tries < 20);
  const kind = diet[Math.floor(Math.random() * diet.length)];
  const still = FOODS[kind].move === "still";
  const life = still ? rand(5.5, 8) / Math.min(1.4, level.power) + 1 : golden ? rand(6, 8) : rand(9, 13);
  food.push({ x, y, kind, heading: rand(0, TAU), golden, life, max: life, phase: rand(0, TAU), stamina: golden ? 3 : 2, tired: 0, stun: 0, lured: 0, hop: 0 });
}

function eat(p) {
  if (p.dead || state !== "play") return;
  p.dead = true;
  const diff = mode === "online" ? DIFFICULTY.normal : DIFFICULTY[save.difficulty];
  combo = comboTimer > 0 ? Math.min(3, combo + 1) : 1;
  comboTimer = 3.5;
  const points = (p.golden ? 5 : 1) * combo * level.bonus;
  score += points; caught++;
  health = Math.min(maxHealth, health + (p.golden ? 32 : 15) * diff.heal);
  popup(p.x, p.y, `+${points}` + (combo > 1 ? `  combo x${combo}` : ""));
  shake = p.golden ? 8 : 4;
  hero.chewTime = 0.35;
  sound.eat(hero.def.pitch);
  if (combo === 3) {
    combo = 0; comboTimer = 0;
    if (strength < 5) { strength++; maxHealth += 15; }
    health = Math.min(maxHealth, health + 25);
    popup(hero.x, hero.y - 60, strength < 5 ? "STRONGER!" : "FULL POWER!", 1.6);
    rings.push({ x: hero.x, y: hero.y, r: 20, max: 130, color: "255,214,107" });
    sound.upgrade();
  }
  for (let i = 0; i < 20; i++) {
    const a = rand(0, TAU), v = rand(50, 200), life = rand(0.35, 0.8);
    particles.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, r: rand(1.2, 3), color: p.golden ? "255,215,90" : "200,255,140" });
  }
  if (mode === "online") Online.sendCatch();
}

/* ---------- update ---------- */
function moveHero(dt) {
  const def = hero.def;
  let ix = keys.right - keys.left, iy = keys.down - keys.up;
  if (stick && Math.hypot(stick.dx, stick.dy) > 8) { ix = stick.dx; iy = stick.dy; }
  if (!ix && !iy && mouse) {
    const dx = mouse.x / zoom + cam.x - hero.x, dy = mouse.y / zoom + cam.y - hero.y;
    if (Math.hypot(dx, dy) > 24) { ix = dx; iy = dy; }
  }
  const mag = Math.hypot(ix, iy);
  if (mag) { ix /= mag; iy /= mag; }

  const top = mode === "arena" ? 335 : def.speed * (1 + strength * 0.05);
  const dashing = dashTime > 0;
  hero.flying = dashing && def.id === "ladybird";
  hero.rolling = dashing && def.id === "hedgehog";
  if (dashing) {
    dashTime -= dt;
    const long = def.id === "rat" || def.id === "hedgehog";
    const boost = long ? 520 : 820;
    hero.vx = (long && mag ? ix : Math.cos(hero.angle)) * boost;
    hero.vy = (long && mag ? iy : Math.sin(hero.angle)) * boost;
  } else {
    const k = Math.min(1, 10 * dt);
    hero.vx += (ix * top - hero.vx) * k;
    hero.vy += (iy * top - hero.vy) * k;
  }
  const b = mode === "arena" ? Arena.bounds : { x0: 0, y0: 0, x1: W, y1: H };
  hero.x = clamp(hero.x + hero.vx * dt, b.x0 + 30, b.x1 - 30);
  hero.y = clamp(hero.y + hero.vy * dt, b.y0 + 30, b.y1 - 30);

  const speed = Math.hypot(hero.vx, hero.vy);
  let turn = 0;
  if (speed > 8) {
    const want = Math.atan2(hero.vy, hero.vx);
    const d = Math.atan2(Math.sin(want - hero.angle), Math.cos(want - hero.angle));
    const step = clamp(d * Math.min(1, 10 * dt), -11 * dt, 11 * dt);
    hero.angle += step; turn = Math.abs(step) / dt;
  }
  updateLegs(hero, dt, speed, turn, (leg) => {
    sound.step(def.pitch);
    if (speed > 120 && Math.random() < 0.3) dust(leg.footX, leg.footY, 25);
  });
  updateChain(hero);
  hero.power = strength;
}

function update(dt) {
  clock += dt; hero.clock = clock;
  const def = hero.def, diff = mode === "online" ? DIFFICULTY.normal : DIFFICULTY[save.difficulty];
  comboTimer -= dt; dashCool -= dt; specialCool -= dt; hero.strike -= dt; respawnGrace -= dt;
  hero.chewTime = (hero.chewTime || 0) - dt;
  hero.chew = hero.chewTime > 0 ? Math.sin(clock * 45) * 2 : Math.sin(clock * 4) * 0.6;
  shake *= Math.pow(0.002, dt);
  if (respawnGrace <= 0) health -= level.drain * diff.drain * def.toughness * (1 - strength * 0.05) * dt;

  moveHero(dt);
  spawnTimer -= dt;
  if (spawnTimer <= 0 && food.length < 5) { spawnFood(); spawnTimer = rand(0.5, 1.2); }
  for (const w of webs) w.life -= dt;
  webs = webs.filter((w) => w.life > 0);
  for (const p of food) updateFood(p, dt, diff);
  food = food.filter((p) => !p.dead);
  updateEffects(dt);

  if (mode === "solo") {
    if (caught >= level.goal) finish(true);
    else if (health <= 0) { health = 0; finish(false); }
  } else if (health <= 0) { // online: a penalty instead of game over
    health = maxHealth; strength = 0; maxHealth = health = 100; respawnGrace = 3;
    caught = Math.max(0, caught - 3);
    popup(hero.x, hero.y - 60, "Starved! -3 catches", 2);
    Online.sendStarved();
  }
}

function updateFood(p, dt, diff) {
  if (p.dead) return;
  const info = FOODS[p.kind];
  p.life -= dt; p.phase += dt; p.stun -= dt; p.tired -= dt; p.lured -= dt;
  const dx = p.x - hero.x, dy = p.y - hero.y, dist = Math.hypot(dx, dy);
  if (info.move !== "still") {
    let v = info.speed * 0.35 * level.power;
    p.heading += rand(-7, 7) * dt;
    if (dist < level.flee && p.tired <= 0) {
      p.heading = Math.atan2(dy, dx) + Math.sin(p.phase * 7) * (level.n >= 5 ? 1 : 0.5);
      v = info.speed * level.power * (p.golden ? 1.35 : 1);
      p.stamina -= dt;
      if (p.stamina <= 0) { p.tired = 1.3; p.stamina = p.golden ? 3 : 2; }
    }
    if (p.tired > 0) v = 30;
    if (info.move === "hop") { p.hop = (p.phase * 1.7) % 1; v *= p.hop < 0.45 ? 1.8 : 0.25; }
    if (info.move === "scurry") v *= Math.sin(p.phase * 5) > -0.4 ? 1.2 : 0.2;
    if (info.move === "fly") p.heading += Math.sin(p.phase * 11) * 4 * dt;
    v = Math.min(v * diff.speed, hero.def.speed * 0.92);
    if (webs.some((w) => Math.hypot(p.x - w.x, p.y - w.y) < w.r)) v *= 0.12;
    if (p.stun > 0) v = 0;
    p.x += Math.cos(p.heading) * v * dt;
    p.y += Math.sin(p.heading) * v * dt;
    if (p.x < 25 || p.x > W - 25) p.heading = Math.PI - p.heading;
    if (p.y < 25 || p.y > H - 25) p.heading = -p.heading;
  }
  if (p.lured > 0) { p.x -= dx / (dist || 1) * 170 * dt; p.y -= dy / (dist || 1) * 170 * dt; }
  p.x = clamp(p.x, 25, W - 25); p.y = clamp(p.y, 25, H - 25);
  if (Math.hypot(p.x - hero.x, p.y - hero.y) < hero.def.bite + strength * 3) eat(p);
  else if (p.life <= 0) p.dead = true;
}

function updateEffects(dt) {
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; const d = Math.pow(0.03, dt); p.vx *= d; p.vy *= d; }
  particles = particles.filter((p) => p.life > 0);
  for (const p of popups) { p.y -= 28 * dt; p.life -= dt; }
  popups = popups.filter((p) => p.life > 0);
  for (const r of rings) r.r += r.max * 2.5 * dt;
  rings = rings.filter((r) => r.r < r.max);
  if (tongue && (tongue.t -= dt) <= 0) tongue = null;
}

/* ---------- draw ---------- */
function drawWeb(w) {
  ctx.strokeStyle = `rgba(235,240,255,${0.5 * Math.min(1, w.life)})`; ctx.lineWidth = 1; ctx.beginPath();
  const pt = (i, r) => [w.x + Math.cos(i * TAU / 10) * r, w.y + Math.sin(i * TAU / 10) * r];
  for (let i = 0; i < 10; i++) { ctx.moveTo(w.x, w.y); ctx.lineTo(...pt(i, w.r)); }
  for (let r = 18; r <= w.r; r += 16) { ctx.moveTo(...pt(0, r)); for (let i = 1; i <= 10; i++) ctx.quadraticCurveTo(...pt(i - 0.5, r * 0.86), ...pt(i, r)); }
  ctx.stroke();
}

function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(background, 0, 0);
  ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, 0, 0);
  ctx.textAlign = "center";
  const inGame = state !== "menu";
  ctx.save();
  if (shake > 0.3) ctx.translate(rand(-shake, shake), rand(-shake, shake));
  for (const w of webs) drawWeb(w);
  if (inGame) {
    ctx.globalCompositeOperation = "lighter";
    glow(ctx, hero.x, hero.y, 200, "150,160,190", 0.1);
    if (strength) glow(ctx, hero.x, hero.y, 55 + strength * 9, "255,200,80", 0.07 + strength * 0.03);
    ctx.globalCompositeOperation = "source-over";
  }
  for (const p of particles) oval(ctx, p.x, p.y, p.r, p.r, `rgba(${p.color},${p.life / p.max})`);
  if (inGame) {
    drawHunter(ctx, hero);
    if (tongue) { const x = hero.x + Math.cos(hero.angle) * 40, y = hero.y + Math.sin(hero.angle) * 40; limb(ctx, [[x, y], [tongue.x, tongue.y]], [6], "#d6566a"); oval(ctx, tongue.x, tongue.y, 7, 7, "#e57585"); }
    for (const p of food) {
      drawFood(ctx, p, clock);
      if (p.stun > 0) { ctx.fillStyle = "#fff3a0"; ctx.font = "15px sans-serif"; ctx.fillText("✶", p.x + Math.cos(p.phase * 8) * 9, p.y - 16); }
    }
  }
  for (const r of rings) { ctx.strokeStyle = `rgba(${r.color},${1 - r.r / r.max})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, TAU); ctx.stroke(); }
  for (let i = 0; i < 24; i++) { // drifting motes
    const x = (i * 137 + clock * 9) % W, y = (((i * 89 - clock * 6) % H) + H) % H;
    oval(ctx, x, y + Math.sin(clock + i) * 12, 1.6, 1.6, "rgba(220,240,200,0.32)");
  }
  ctx.font = "800 19px system-ui, sans-serif";
  for (const p of popups) {
    ctx.fillStyle = `rgba(0,0,0,${Math.min(0.7, p.life)})`; ctx.fillText(p.text, p.x + 1, p.y + 2);
    ctx.fillStyle = `rgba(255,226,140,${Math.min(1, p.life * 2)})`; ctx.fillText(p.text, p.x, p.y);
  }
  ctx.restore();
  if (state === "play" && health < 25) { ctx.fillStyle = `rgba(200,20,10,${0.07 + Math.abs(Math.sin(clock * 5)) * 0.1})`; ctx.fillRect(0, 0, W, H); }
  if (stick) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    oval(ctx, stick.x, stick.y, 55, 55, "rgba(255,255,255,0.13)");
    oval(ctx, stick.x + stick.dx, stick.y + stick.dy, 24, 24, "rgba(255,255,255,0.5)");
  }
}

let last = performance.now();
function loop(now) {
  const elapsed = Math.max(0, (now - last) / 1000), dt = Math.min(elapsed, 0.05);
  last = now;
  // Solo pauses when a phone is held upright; an online race keeps going
  if (mode === "arena" && state !== "menu") Arena.update(elapsed);
  else if (state === "play" && !(mode === "solo" && needsRotate())) update(dt);
  else if (state !== "pause") { clock += dt; updateEffects(dt); }
  sound.update(dt, state === "play");
  if (mode === "arena" && state !== "menu") Arena.draw();
  else draw();
  UI.hud();
  requestAnimationFrame(loop);
}
