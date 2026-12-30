"use strict";
/* Hunter skeletons, leg movement and all creature drawing.
   A "hero" is any object made by makeHero(); the menu uses the same code for previews. */

function makeHero(id, x, y) {
  const hero = { def: HUNTER[id], x, y, vx: 0, vy: 0, angle: -Math.PI / 2, strike: 0, chew: 0, clock: 0, legs: [] };
  const s = hero.def.size;
  hero.def.legs.forEach(([mx, my, rx, ry, l1, l2], i) => {
    for (const side of [-1, 1]) {
      const [fx, fy] = toWorld(hero, rx, ry * side);
      const rear = hero.def.legs === QUAD || ["rat", "frog", "gecko", "hedgehog"].includes(id) ? i === 1 : false;
      hero.legs.push({
        mx, my: my * side, rx, ry: ry * side, len1: l1 * s, len2: l2 * s, side, bend: rear ? -side : side,
        group: (i + (side === 1 ? 1 : 0)) % 2, footX: fx, footY: fy, startX: fx, startY: fy, stepping: false, progress: 0, lift: 0
      });
    }
  });
  hero.chain = Array.from({ length: 18 }, (_, i) => ({ x, y: y + i * 6 }));
  updateChain(hero);
  return hero;
}

function toWorld(hero, x, y) {
  const s = hero.def.size, c = Math.cos(hero.angle), n = Math.sin(hero.angle);
  return [hero.x + (x * c - y * n) * s, hero.y + (x * n + y * c) * s];
}

function updateLegs(hero, dt, speed, turnRate, onStep) {
  const stride = hero.def.stride * hero.def.size;
  const busy = [false, false];
  for (const leg of hero.legs) if (leg.stepping) busy[leg.group] = true;
  const duration = clamp(0.12 - Math.max(0, speed - 250) * 0.0002 - turnRate * 0.008, 0.045, 0.12);
  const cos = Math.cos(hero.angle), sin = Math.sin(hero.angle);
  for (const leg of hero.legs) {
    let [ix, iy] = toWorld(hero, leg.rx, leg.ry);
    ix += hero.vx * 0.07; iy += hero.vy * 0.07;
    if (!leg.stepping) {
      const error = Math.hypot(leg.footX - ix, leg.footY - iy);
      const sideways = (-(leg.footX - hero.x) * sin + (leg.footY - hero.y) * cos) * leg.side;
      if (error > stride * 1.7 || sideways < 7 || (error > stride && !busy[1 - leg.group])) {
        leg.stepping = true; leg.progress = 0; leg.startX = leg.footX; leg.startY = leg.footY; busy[leg.group] = true;
      }
    }
    if (leg.stepping) {
      leg.progress = Math.min(1, leg.progress + dt / duration);
      const t = leg.progress, e = t * t * (3 - 2 * t);
      leg.footX = leg.startX + (ix - leg.startX) * e;
      leg.footY = leg.startY + (iy - leg.startY) * e;
      leg.lift = Math.sin(t * Math.PI) * 9;
      if (t === 1) { leg.stepping = false; leg.lift = 0; if (onStep) onStep(leg); }
    }
    const [mx, my] = toWorld(hero, leg.mx, leg.my);
    const d = Math.hypot(leg.footX - mx, leg.footY - my), reach = (leg.len1 + leg.len2) * 0.97;
    if (d > reach) { leg.footX = mx + (leg.footX - mx) * reach / d; leg.footY = my + (leg.footY - my) * reach / d; }
  }
}

/* Tails and long bodies trail behind like a rope */
function updateChain(hero) {
  const start = { centipede: 0, rat: -25, gecko: -22 }[hero.def.id];
  if (start === undefined) return;
  let [px, py] = toWorld(hero, start, 0);
  const gap = (hero.def.id === "centipede" ? 4.6 : 4.4) * hero.def.size;
  hero.chain.forEach((n, i) => {
    if (i) {
      const d = Math.hypot(n.x - px, n.y - py) || 1;
      n.x = px + (n.x - px) / d * gap; n.y = py + (n.y - py) / d * gap;
    } else { n.x = px; n.y = py; }
    px = n.x; py = n.y;
  });
}

function solveIK(x, y, tx, ty, a, b, bend) {
  const dx = tx - x, dy = ty - y;
  const d = clamp(Math.hypot(dx, dy), Math.abs(a - b) + 0.001, (a + b) * 0.99);
  const base = Math.atan2(dy, dx);
  const knee = base + Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)) * bend;
  return { kx: x + Math.cos(knee) * a, ky: y + Math.sin(knee) * a, fx: x + Math.cos(base) * d, fy: y + Math.sin(base) * d };
}

/* ---------- drawing helpers (g = any canvas context) ---------- */
function oval(g, x, y, rx, ry, fill, rot = 0) { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); }
function glow(g, x, y, r, color, alpha) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, `rgba(${color},${alpha})`); grad.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = grad; g.fillRect(x - r, y - r, r * 2, r * 2);
}
function limb(g, pts, widths, color) {
  g.strokeStyle = color; g.lineCap = "round"; g.lineJoin = "round";
  for (let i = 0; i < pts.length - 1; i++) {
    g.lineWidth = widths[Math.min(i, widths.length - 1)];
    g.beginPath(); g.moveTo(pts[i][0], pts[i][1]); g.lineTo(pts[i + 1][0], pts[i + 1][1]); g.stroke();
  }
}
/* Lighten (amt > 0) or darken (amt < 0) a #rrggbb colour */
function tint(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.round(amt > 0 ? v + (255 - v) * amt : v * (1 + amt));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
/* A glossy rounded shape lit from the top left, whichever way the body turns */
function shell(g, hero, x, y, rx, ry, color, gloss = 0.25) {
  const la = -2.3 - hero.angle, lx = x + Math.cos(la) * rx * 0.45, ly = y + Math.sin(la) * ry * 0.45;
  const grad = g.createRadialGradient(lx, ly, 1, x, y, Math.max(rx, ry) * 1.15);
  grad.addColorStop(0, tint(color, 0.35)); grad.addColorStop(0.45, color); grad.addColorStop(1, tint(color, -0.7));
  oval(g, x, y, rx, ry, grad);
  oval(g, lx, ly, rx * 0.18, ry * 0.14, `rgba(255,245,230,${gloss})`);
}
const furSeed = Array.from({ length: 320 }, () => ({ a: rand(0, TAU), r: Math.sqrt(rand(0.3, 1)), j: rand(-0.3, 0.3), l: rand(3, 6) }));
function fur(g, cx, rx, ry, n, color) {
  g.strokeStyle = color; g.lineWidth = 0.7; g.beginPath();
  for (let i = 0; i < n; i++) {
    const h = furSeed[i], x = cx + Math.cos(h.a) * rx * h.r, y = Math.sin(h.a) * ry * h.r, a = Math.PI - Math.sin(h.a) * 0.9 + h.j;
    g.moveTo(x, y); g.lineTo(x + Math.cos(a) * h.l, y + Math.sin(a) * h.l);
  }
  g.stroke();
}
function eye(g, x, y, r, iris = "#d62c18") {
  oval(g, x, y, r, r, "#120403"); oval(g, x + r * 0.2, y, r * 0.6, r * 0.6, iris); oval(g, x - r * 0.3, y - r * 0.35, r * 0.3, r * 0.3, "#fff");
}
function antennae(g, hero, x, len, color) {
  for (const s of [-1, 1]) {
    g.strokeStyle = color; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, s * 3);
    g.quadraticCurveTo(x + len * 0.7, s * 6, x + len, s * (14 + Math.sin(hero.clock * 6 + s) * 3)); g.stroke();
  }
}
function wing(g, hero, x, side, length, width, spread) {
  const flap = Math.sin(hero.clock * 60) * 0.1;
  g.save(); g.translate(x, side * 4); g.rotate(side * (spread + flap));
  oval(g, 0, side * length, width, length, "rgba(215,240,255,0.42)");
  g.strokeStyle = "rgba(120,160,190,0.55)"; g.lineWidth = 0.7; g.beginPath();
  g.moveTo(0, 0); g.lineTo(0, side * length * 1.9); g.moveTo(0, side * length * 0.5); g.lineTo(-width * 0.7, side * length * 1.4); g.stroke();
  g.restore();
}

/* ---------- bodies (drawn facing right, centred on 0,0) ---------- */
const BODIES = {
  spider(g, h) {
    shell(g, h, -17, 0, 17, 13.5, "#33231c");
    for (let i = 0; i < 4; i++) {
      const x = -10 - i * 5.5, w = 4.6 - i * 0.6;
      g.fillStyle = "rgba(214,106,42,0.9)"; g.beginPath(); g.moveTo(x + 2.5, 0); g.lineTo(x - 2, -w); g.lineTo(x - 0.5, 0); g.lineTo(x - 2, w); g.fill();
    }
    fur(g, -17, 17, 13, 160, "rgba(185,150,120,0.4)");
    shell(g, h, 6, 0, 11.5, 9.5, "#3b2a20"); fur(g, 6, 11, 9, 60, "rgba(185,150,120,0.45)");
    for (const s of [-1, 1]) { limb(g, [[13, s * 6], [21, s * (10 + h.chew)], [27, s * (6 + h.chew)]], [3.6, 2.4], "#2e2019"); oval(g, 17, s * 3, 4, 2.7, "#160e0b"); eye(g, 14.5, s * 2.2, 2.2); eye(g, 13.5, s * 5.4, 1.3); }
  },
  ant(g, h) {
    shell(g, h, -20, 0, 14, 10, "#7a2410", 0.4); shell(g, h, -5, 0, 4, 3.5, "#5a1a0c");
    shell(g, h, 3, 0, 10, 5.5, "#8a2f16"); shell(g, h, 17, 0, 9.5, 9, "#9a361a", 0.35);
    antennae(g, h, 22, 17, "#3a1208");
    for (const s of [-1, 1]) { limb(g, [[24, s * 4], [31, s * (5 + h.chew)], [32, s * (1 + h.chew)]], [2.6, 1.6], "#2a0c05"); eye(g, 20, s * 6, 2, "#3a1208"); }
  },
  ladybird(g, h) {
    shell(g, h, 14, 0, 8, 10, "#161616"); antennae(g, h, 19, 10, "#111");
    for (const s of [-1, 1]) oval(g, 14, s * 6, 3, 2.6, "#f2f2f2");
    if (h.flying) for (const s of [-1, 1]) wing(g, h, -4, s, 19, 8, 0.5);
    shell(g, h, -5, 0, 20, 18, "#d8261c", 0.55);
    g.strokeStyle = "#1a0503"; g.lineWidth = 1.4; g.beginPath(); g.moveTo(14, 0); g.lineTo(-25, 0); g.stroke();
    for (const [x, y, r] of [[2, 9, 4], [-10, 11, 4.5], [-17, 4, 3], [8, 3, 2.5]]) for (const s of [-1, 1]) oval(g, x, y * s, r, r * 0.9, "#140808");
  },
  scorpion(g, h) {
    const snap = Math.max(0, Math.sin(h.clock * 3)) * 2.5;
    for (const s of [-1, 1]) {
      const arm = [[9, s * 7], [21, s * 22], [36, s * 17]];
      limb(g, arm, [8, 7], "#2a1604"); limb(g, arm, [5.5, 5], "#b5781f"); shell(g, h, 42, s * 16, 11, 7, "#a86a1c");
      limb(g, [[49, s * (19 + snap * 0.3)], [59, s * (17 + snap)], [63, s * 13]], [4.5, 2.5], "#6b3b0c");
      limb(g, [[49, s * 13], [59, s * (11 - snap * 0.6)], [63, s * 12]], [3.5, 2], "#6b3b0c");
    }
    for (let i = 5; i >= 0; i--) shell(g, h, -i * 5.2, 0, 7, 13 - i * 0.9, "#a86a1c");
    shell(g, h, 9, 0, 10, 10, "#b0721f"); eye(g, 11, 2, 1.6); eye(g, 11, -2, 1.6);
    const strike = h.strike > 0 ? Math.sin((1 - h.strike / 0.25) * Math.PI) : 0;
    const tail = Array.from({ length: 7 }, (_, i) => {
      const t = i / 6;
      return [-30 - Math.sin(t * Math.PI * 0.72) * 34 + 95 * t * t * strike, Math.sin(t * 2) * (9 + Math.sin(h.clock * 2.5) * 3) * (1 - strike)];
    });
    limb(g, tail.map(([x, y]) => [x + 6, y + 10]), [9, 8, 7, 6, 5, 4], "rgba(0,0,0,0.25)");
    tail.slice(1).forEach(([x, y], i) => shell(g, h, x, y, 7.5 - i * 0.5, 6.5 - i * 0.5, i % 2 ? "#c4852a" : "#a86a1c"));
    const [tx, ty] = tail[6];
    limb(g, [[tx + 3, ty], [tx + 11, ty - 3], [tx + 15, ty + 2]], [3, 1.4], "#1a0a02");
  },
  mantis(g, h) {
    for (const s of [-1, 1]) wing(g, h, -10, s, 9, 6, 1.35);
    shell(g, h, -23, 0, 22, 8, "#5f9e34"); shell(g, h, 6, 0, 16, 4.5, "#6fae3c");
    const reach = h.strike > 0 ? 18 : 0;
    for (const s of [-1, 1]) {
      const arm = [[14, s * 4], [22, s * 17], [38 + reach, s * 11], [33 + reach, s * 4]];
      limb(g, arm, [7, 5.5, 3], "#35651f"); limb(g, arm, [4.5, 3.5, 1.8], "#86c24a");
    }
    g.fillStyle = "#79b642"; g.beginPath(); g.moveTo(20, 0); g.lineTo(26, -10); g.lineTo(34, 0); g.lineTo(26, 10); g.fill();
    antennae(g, h, 27, 20, "#35651f");
    for (const s of [-1, 1]) eye(g, 25, s * 8.5, 3.6, "#9a8a20");
  },
  stag(g, h) {
    const open = 2 + Math.max(0, Math.sin(h.clock * 3)) * 3 + (h.strike > 0 ? -4 : 0);
    for (const s of [-1, 1]) {
      const jaw = [[19, s * 5], [32, s * (13 + open)], [43, s * (10 + open)], [48, s * (3 + open)]];
      limb(g, jaw, [7, 5, 3], "#2a0f0a"); limb(g, jaw, [3, 2, 1.2], "#7a3a26"); limb(g, [[34, s * (13 + open)], [36, s * 6]], [3], "#2a0f0a");
    }
    shell(g, h, -13, 0, 22, 15, "#4a2116", 0.45); g.strokeStyle = "#160705"; g.lineWidth = 1.3; g.beginPath(); g.moveTo(5, 0); g.lineTo(-34, 0); g.stroke();
    shell(g, h, 9, 0, 9, 12.5, "#2e130d", 0.4); shell(g, h, 19, 0, 6.5, 9, "#35170f");
    for (const s of [-1, 1]) eye(g, 20, s * 7.5, 2.2, "#3a2010");
  },
  centipede(g, h) {
    const s = h.def.size;
    shell(g, h, 10, 0, 9, 9.5, "#b8521f");
    antennae(g, h, 16, 24, "#d98a2b");
    for (const side of [-1, 1]) { limb(g, [[13, side * 7], [22, side * (9 + h.chew)], [25, side * 2]], [3.5, 2], "#3a1205"); eye(g, 14, side * 5, 1.8); }
    h.segmentScale = s;
  },
  wasp(g, h) {
    for (const s of [-1, 1]) wing(g, h, 4, s, 22, 6.5, 0.75);
    shell(g, h, -23, 0, 17, 11, "#f2b616", 0.4);
    for (const [x, w] of [[-16, 10.4], [-25, 10.8], [-33, 7]]) limb(g, [[x, -w + 1], [x - 1.5, 0], [x, w - 1]], [3.6], "#191307");
    limb(g, [[-40, 0], [-48 - (h.strike > 0 ? 8 : 0), 0]], [1.8], "#191307");
    shell(g, h, 0, 0, 10, 8, "#2a2109"); shell(g, h, 14, 0, 8, 9.5, "#e8ab12"); antennae(g, h, 19, 14, "#191307");
    for (const s of [-1, 1]) eye(g, 15, s * 6.5, 3.4, "#33250a");
  },
  dragonfly(g, h) {
    for (const s of [-1, 1]) { wing(g, h, 6, s, 29, 5.5, 0.12); wing(g, h, -7, s, 27, 6.5, -0.3); }
    for (let i = 9; i >= 0; i--) shell(g, h, -10 - i * 5.6, 0, 4.2, 4.8 - i * 0.22, i % 2 ? "#1f93a8" : "#14606e", 0.35);
    shell(g, h, 1, 0, 12, 7.5, "#23a5b8", 0.4); shell(g, h, 15, 0, 6, 7, "#1f7a58");
    for (const s of [-1, 1]) { shell(g, h, 16, s * 6, 6, 6, "#6b3fa0", 0.55); }
  },
  assassin(g, h) {
    shell(g, h, -15, 0, 17, 12, "#8e1f1f");
    g.fillStyle = "#1b0c0c"; g.beginPath(); g.moveTo(-2, 0); g.lineTo(-18, -8); g.lineTo(-31, 0); g.lineTo(-18, 8); g.fill();
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) oval(g, -7 - i * 6, s * (11 - Math.abs(i - 1.3)), 2.2, 1.6, "#f0a32a");
    shell(g, h, 4, 0, 8, 9, "#2a1010"); shell(g, h, 17, 0, 9, 4.5, "#3a1414"); antennae(g, h, 24, 18, "#1b0c0c");
    limb(g, [[25, 0], [31, 3 + h.chew], [28, 5]], [2.2, 1.6], "#e06a2a"); for (const s of [-1, 1]) eye(g, 18, s * 4.5, 2.4);
  },
  rat(g, h) {
    shell(g, h, -7, 0, 25, 15.5, "#6b5b52", 0.12); fur(g, -7, 25, 15, 320, "rgba(205,188,175,0.45)");
    shell(g, h, 17, 0, 12, 10.5, "#6f5f56", 0.12);
    g.fillStyle = "#63544c"; g.beginPath(); g.moveTo(22, -8); g.quadraticCurveTo(34, -4, 37, 0); g.quadraticCurveTo(34, 4, 22, 8); g.fill();
    for (const s of [-1, 1]) {
      oval(g, 16, s * 10.5, 6.5, 6.5, "#4a3d38"); oval(g, 16.5, s * 10.5, 4.3, 4.3, "#d99a93");
      g.strokeStyle = "rgba(245,240,230,0.75)"; g.lineWidth = 0.6; g.beginPath();
      for (let i = 0; i < 4; i++) { g.moveTo(32, s * 2.5); g.quadraticCurveTo(36, s * (9 + i * 3), 29 + i * 3, s * (17 + i * 2 + Math.sin(h.clock * 9 + i) * 1.5)); }
      g.stroke(); eye(g, 25, s * 4.6, 2, "#2a0a08");
    }
    oval(g, 36.5, 0, 2.6, 2.6, "#e08a86");
  },
  frog(g, h) {
    const puff = 1 + Math.max(0, Math.sin(h.clock * 2.2)) * 0.05;
    shell(g, h, -5, 0, 24, 18 * puff, "#4c8f2f", 0.45);
    for (const [x, y, r] of [[-12, 7, 4], [-3, -9, 3.2], [-19, -4, 3], [2, 8, 2.4]]) oval(g, x, y, r, r * 0.75, "rgba(25,60,12,0.65)");
    shell(g, h, 14, 0, 14, 15, "#5aa036", 0.35);
    g.strokeStyle = "#1f4410"; g.lineWidth = 1.4; g.beginPath(); g.moveTo(21, -12); g.quadraticCurveTo(31, 0, 21, 12); g.stroke();
    for (const s of [-1, 1]) { shell(g, h, 16, s * 11, 6.5, 6.5, "#8fc94a"); oval(g, 17.5, s * 11.5, 3.8, 3.2, "#e8b52a"); oval(g, 18.3, s * 11.5, 1.2, 2.8, "#0b0b05"); oval(g, 15.5, s * 10, 1.1, 1.1, "#fff"); }
  },
  gecko(g, h) {
    shell(g, h, -5, 0, 24, 10, "#c99b4a");
    for (let i = 0; i < 16; i++) oval(g, -22 + i * 2.6, Math.sin(i * 2.4) * 6, 2.2, 1.8, "rgba(70,40,12,0.6)");
    shell(g, h, 23, 0, 12, 9.5, "#d2a754");
    for (const s of [-1, 1]) { shell(g, h, 24, s * 8, 4.6, 4.6, "#e8d27a"); oval(g, 25, s * 8.4, 1, 3.4, "#120d04"); oval(g, 23, s * 6.8, 1, 1, "#fff"); }
  },
  hedgehog(g, h) {
    shell(g, h, 20, 0, 12, 9, "#b89c7c", 0.1);
    for (const s of [-1, 1]) { oval(g, 18, s * 9, 4, 4, "#8a6c54"); eye(g, 26, s * 4.2, 1.9, "#1a0c06"); }
    oval(g, 33, 0, 3.4, 3.2, "#1c1210");
    shell(g, h, -6, 0, 24, 19, "#4f4035", 0.08);
    for (let i = 0; i < 260; i++) {
      const f = furSeed[i], x = -6 + Math.cos(f.a) * 24 * f.r, y = Math.sin(f.a) * 19 * f.r;
      g.strokeStyle = i % 3 ? "#8d7760" : "#e2d3bb"; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - 7 - f.l * 0.5 + Math.cos(f.a) * 3, y + Math.sin(f.a) * 5); g.stroke();
    }
  }
};

function drawChain(g, hero) {
  const id = hero.def.id, s = hero.def.size;
  if (id !== "rat" && id !== "gecko" && id !== "centipede") return;
  const pts = hero.chain.map((n) => [n.x, n.y]);
  if (id === "centipede") {
    for (let i = pts.length - 1; i >= 0; i -= 1) {
      const [x, y] = pts[i], next = pts[i - 1] || [hero.x, hero.y], a = Math.atan2(next[1] - y, next[0] - x);
      g.save(); g.translate(x, y); g.rotate(a);
      shell(g, { angle: a }, 0, 0, 5.5 * s, (8.5 - i * 0.2) * s, i % 2 ? "#a5461d" : "#8c3a16", 0.3);
      g.restore();
    }
    const [x, y] = pts[pts.length - 1];
    for (const side of [-1, 1]) limb(g, [[x, y], [x - Math.cos(hero.angle + side * 0.5) * 20, y - Math.sin(hero.angle + side * 0.5) * 20]], [2], "#d98a2b");
    return;
  }
  const widths = pts.map((_, i) => (id === "rat" ? 9 - i * 0.44 : 14 - i * 0.72) * s * 0.8);
  limb(g, pts.map(([x, y]) => [x + 4, y + 7]), widths, "rgba(0,0,0,0.3)");
  limb(g, pts, widths, id === "rat" ? "#9c6660" : "#8f6a2c");
  limb(g, pts, widths.map((w) => w * 0.6), id === "rat" ? "#d3968c" : "#c99b4a");
}

function drawLegs(g, hero) {
  const def = hero.def, id = def.id;
  const big = def.group === "Larger animals";
  const widths = big ? [10, 7, 5] : id === "spider" || id === "scorpion" ? [8, 5.5, 3.4] : [5.5, 4, 2.6];
  const all = hero.legs.map((leg) => {
    const [mx, my] = toWorld(hero, leg.mx, leg.my);
    const k = solveIK(mx, my, leg.footX, leg.footY, leg.len1, leg.len2, leg.bend);
    return { leg, pts: [[mx, my], [k.kx, k.ky], [(k.kx + k.fx * 2) / 3, (k.ky + k.fy * 2) / 3], [k.fx, k.fy]] };
  });
  for (const { leg, pts } of all) limb(g, pts.map(([x, y], i) => [x + 5 + i * 2, y + 8 + i + (i > 1 ? leg.lift : 0)]), widths, "rgba(0,0,0,0.26)");
  for (const { leg, pts } of all) {
    const p = pts.map(([x, y], i) => [x, y - (i === 3 ? leg.lift : i === 2 ? leg.lift * 0.6 : 0)]);
    limb(g, p, widths, tint(def.leg, -0.65));
    limb(g, p, widths.map((w) => w * 0.62), def.leg);
    limb(g, p.map(([x, y]) => [x - 0.8, y - 1]), widths.map((w) => w * 0.2), "rgba(255,230,200,0.4)");
    if (big) {
      const [fx, fy] = p[3], toe = id === "rat" ? "#d99a93" : id === "hedgehog" ? "#8a6c54" : tint(def.leg, 0.15);
      for (const a of [-0.7, 0, 0.7]) {
        const tx = fx + Math.cos(hero.angle + a) * 7 * def.size, ty = fy + Math.sin(hero.angle + a) * 7 * def.size;
        limb(g, [[fx, fy], [tx, ty]], [2.4], toe);
        if (id === "frog" || id === "gecko") oval(g, tx, ty, 2.6, 2.6, toe);
      }
    } else if (id === "spider" || id === "scorpion") {
      g.strokeStyle = "rgba(170,135,100,0.8)"; g.lineWidth = 0.8; g.beginPath();
      for (let j = 0; j < 3; j++) {
        const [x1, y1] = p[j], [x2, y2] = p[j + 1], len = Math.hypot(x2 - x1, y2 - y1) || 1;
        const nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
        for (let t = 0.2; t < 1; t += id === "spider" ? 0.16 : 0.4) for (const s of [-1, 1]) {
          const x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t;
          g.moveTo(x, y); g.lineTo(x + nx * s * (6 - j) + (x2 - x1) / len * 3, y + ny * s * (6 - j) + (y2 - y1) / len * 3);
        }
      }
      g.stroke();
      oval(g, p[1][0], p[1][1], 3.3, 3.3, id === "spider" ? "#a4501f" : "#d99a3a");
    } else oval(g, p[1][0], p[1][1], 2.2, 2.2, tint(def.leg, 0.25));
  }
}

function drawHunter(g, hero) {
  const s = hero.def.size * (1 + (hero.power || 0) * 0.025);
  drawChain(g, hero);
  drawLegs(g, hero);
  g.save(); g.translate(hero.x + 8, hero.y + 13); g.rotate(hero.angle); oval(g, -9 * s, 0, 28 * s, 12 * s, "rgba(0,0,0,0.34)"); g.restore();
  const speed = Math.hypot(hero.vx, hero.vy);
  g.save(); g.translate(hero.x, hero.y);
  g.rotate(hero.angle + Math.sin(hero.clock * 20) * Math.min(speed / 300, 1) * 0.04);
  g.scale(s, s * (1 + Math.sin(hero.clock * 3) * 0.02));
  if (hero.rolling) g.rotate(hero.clock * 24);
  BODIES[hero.def.id](g, hero);
  g.restore();
}

/* ---------- food ---------- */
function drawFood(g, p, clock) {
  const food = FOODS[p.kind], color = p.golden ? "#ffc928" : food.color;
  const air = food.move === "hop" && p.hop < 0.45 ? Math.sin(p.hop / 0.45 * Math.PI) * 16 : food.move === "fly" ? Math.sin(p.phase * 6) * 3 + 5 : 0;
  g.save();
  g.globalAlpha = p.max ? clamp(Math.min(p.life / 1.2, (p.max - p.life) * 4), 0, 1) : 1;
  oval(g, p.x + 5, p.y + 9, 9, 4.5, "rgba(0,0,0,0.33)");
  g.globalCompositeOperation = "lighter";
  glow(g, p.x, p.y - air, p.golden ? 46 : 26, p.golden ? "255,205,80" : "215,255,170", p.golden ? 0.42 : 0.2);
  g.globalCompositeOperation = "source-over";
  g.translate(p.x, p.y - air);
  g.rotate(food.move === "still" ? 0 : p.heading);
  g.scale(1.15, 1.15);
  const wiggle = p.stun > 0 ? 0 : Math.sin(p.phase * 28);
  const legs = (len) => {
    g.strokeStyle = "#17120a"; g.lineWidth = 1.2; g.beginPath();
    for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) { g.moveTo(i * 4, 0); g.lineTo(i * 6 + wiggle * (i ? 2 : -2) * s, s * len); }
    g.stroke();
  };
  const k = p.kind;
  if (k === "fly" || k === "moth" || k === "mosquito") {
    const big = k === "moth" ? 1.6 : 1, flap = 0.5 + Math.abs(Math.sin(p.phase * 50)) * 0.6;
    if (k === "mosquito") legs(12);
    for (const s of [-1, 1]) oval(g, -1, s * 7 * flap * big, 8 * big, (k === "mosquito" ? 2.4 : 3.8) * big, k === "moth" ? "rgba(222,205,175,0.92)" : "rgba(220,240,255,0.55)", -s * flap * 0.8);
    oval(g, -4, 0, 6, k === "mosquito" ? 2.2 : 3.6, color); oval(g, 2, 0, 4.2, 3, tint(FOODS[k].color, -0.3)); oval(g, 6.5, 0, 2.8, 2.8, "#14120f");
    for (const s of [-1, 1]) oval(g, 7.5, s * 1.7, 1.3, 1.3, "#b3261a");
    if (k === "mosquito") limb(g, [[8, 0], [15, 0]], [0.9], "#14120f");
  } else if (food.move === "crawl" && k !== "aphid") {
    const n = k === "worm" ? 9 : 6;
    for (let i = n - 1; i >= 0; i--) {
      const x = 10 - i * (k === "worm" ? 3.6 : 4.6), y = Math.sin(p.phase * 9 - i * 0.8) * (k === "worm" ? 3.5 : 1.5);
      oval(g, x, y, k === "worm" ? 3.4 : 4.4, k === "worm" ? 3 : 4.4, i % 2 ? color : tint(FOODS[k].color, -0.2));
      oval(g, x - 1, y - 1.5, 1.2, 1, "rgba(255,255,255,0.4)");
    }
    if (k === "caterpillar") for (const s of [-1, 1]) { limb(g, [[11, s * 2], [16, s * 6]], [1], "#20300c"); oval(g, 12, s * 2, 1.2, 1.2, "#111"); }
  } else if (food.move === "still") {
    if (k === "seed") for (const [x, y, a] of [[-4, 2, 0.5], [4, 3, -0.7], [0, -4, 1.4]]) { oval(g, x, y, 5.5, 3.4, color, a); oval(g, x - 1, y - 1, 2, 1, "rgba(255,250,220,0.6)", a); }
    else if (k === "fruit") { oval(g, -4, 1, 8, 9, color); oval(g, 4, 1, 8, 9, color); oval(g, -5, -3, 3, 2.4, "rgba(255,255,255,0.45)"); limb(g, [[0, -6], [3, -13]], [2], "#4a3014"); oval(g, 6, -11, 5, 2.4, "#4e9340", -0.4); }
    else { const b = 1 + Math.sin(clock * 3 + p.phase) * 0.06; oval(g, 0, 1, 10 * b, 8 * b, color); oval(g, 6, 5, 5, 4, color); oval(g, -3, -2, 3.4, 2.4, "rgba(255,240,190,0.75)"); }
  } else {
    const roach = k === "roach", cricket = k === "cricket";
    if (k !== "aphid") legs(9);
    if (cricket) for (const s of [-1, 1]) limb(g, [[-3, s * 3], [2, s * 11], [-14, s * 8]], [2.6, 1.6], tint(FOODS[k].color, -0.2));
    g.strokeStyle = "#17120a"; g.lineWidth = 1; g.beginPath();
    for (const s of [-1, 1]) { g.moveTo(8, s * 2); g.quadraticCurveTo(15, s * 4, roach ? 21 : 15, s * 10); }
    g.stroke();
    if (k === "ant") { oval(g, -7, 0, 5.5, 4, color); oval(g, 0, 0, 3, 2.4, color); oval(g, 6, 0, 4, 3.6, color); }
    else if (k === "aphid") { legs(8); oval(g, -1, 0, 7.5, 6, color); oval(g, -3, -2, 3, 1.8, "rgba(255,255,255,0.5)"); for (const s of [-1, 1]) oval(g, 5, s * 2.5, 1.4, 1.4, "#2a1a08"); }
    else {
      oval(g, -2, 0, roach ? 9 : cricket ? 10 : 8.5, roach ? 5.8 : cricket ? 4.2 : 7, color);
      oval(g, -3, -2, 4.5, 1.6, "rgba(255,235,200,0.45)");
      if (k === "beetle") limb(g, [[5, 0], [-10, 0]], [0.9], "#06141c");
      oval(g, 8, 0, 3.6, 3.2, tint(FOODS[k].color, -0.45));
    }
  }
  g.restore();
}
