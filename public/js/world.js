"use strict";
/* Paints a habitat once per level. The same level number always gives the same picture. */
function seeded(seed) {
  return () => {
    let t = (seed = (seed + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function paintHabitat(g, W, H, level, lit = true) {
  const { ground, hue, sat, light, decor } = level.habitat;
  const R = seeded(level.n * 7919);
  const r = (a, b) => a + R() * (b - a);
  const hsl = (dh, s, l, a = 1) => `hsla(${hue + dh},${s}%,${clamp(l, 0, 100)}%,${a})`;
  const area = W * H;
  const each = (density, fn) => { for (let i = 0; i < Math.ceil(area / density); i++) fn(r(0, W), r(0, H)); };
  const oval = (x, y, rx, ry, color, a = 0) => { g.fillStyle = color; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, TAU); g.fill(); };
  const line = (pts, color, w) => {
    g.strokeStyle = color; g.lineWidth = w; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath();
    pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
  };
  const walk = (x, y, n, len, turn) => {
    let a = r(0, TAU);
    return [[x, y], ...Array.from({ length: n }, () => { a += r(-turn, turn); x += Math.cos(a) * len; y += Math.sin(a) * len; return [x, y]; })];
  };
  const shadow = (x, y, rx, ry) => oval(x + 5, y + 7, rx, ry, "rgba(0,0,0,0.32)");

  g.fillStyle = hsl(0, sat, light); g.fillRect(0, 0, W, H);
  each(11000, (x, y) => {
    const rad = r(40, 130), dh = r(-18, 18), l = light + r(-9, 11);
    const grad = g.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, hsl(dh, sat, l, 0.55)); grad.addColorStop(1, hsl(dh, sat, l, 0));
    g.fillStyle = grad; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  });
  each(60, (x, y) => { g.fillStyle = R() < 0.5 ? "rgba(0,0,0,0.2)" : hsl(10, sat, light + 30, 0.25); g.fillRect(x, y, r(1, 2.5), r(1, 2.5)); });

  // Ground texture
  if (ground === "sand") each(8000, (x, y) => {
    const len = r(30, 90);
    for (const [dy, color] of [[0, hsl(0, sat, light - 14, 0.35)], [3, hsl(5, sat, light + 18, 0.35)]]) {
      g.strokeStyle = color; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, y + dy);
      g.quadraticCurveTo(x + len / 2, y - 9 + dy, x + len, y + dy); g.stroke();
    }
  });
  if (ground === "brick" || ground === "tile" || ground === "plank") {
    const [bw, bh] = ground === "brick" ? [96, 46] : ground === "tile" ? [90, 90] : [220, 40];
    for (let y = 0, row = 0; y < H; y += bh, row++) {
      for (let x = -(ground === "tile" ? 0 : (row % 3) * bw / 3); x < W; x += bw) {
        g.fillStyle = hsl(r(-8, 8), sat, light + r(-6, 8), 0.55); g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
        line([[x + 2, y + bh - 2], [x + 2, y + 2], [x + bw - 2, y + 2]], hsl(0, sat, light + 16, 0.35), 1.5);
        line([[x, y + bh], [x + bw, y + bh], [x + bw, y]], "rgba(0,0,0,0.45)", 3);
        if (ground === "plank") for (let i = 0; i < 3; i++) line([[x + r(8, 60), y + r(8, 32)], [x + r(80, 205), y + r(8, 32)]], "rgba(0,0,0,0.22)", 1);
      }
    }
  }
  if (ground === "rock") each(16000, (x, y) => { line(walk(x, y, 5, r(10, 22), 0.8), "rgba(0,0,0,0.4)", 2); });
  if (ground === "grass") each(350, (x, y) => line([[x, y], [x + r(-5, 5), y - r(5, 13)]], hsl(r(-20, 20), sat + 8, light + r(-6, 20), 0.75), 1.5));
  if (ground === "water") each(9000, (x, y) => {
    const rad = r(12, 40);
    g.strokeStyle = hsl(10, sat, light + 30, 0.18); g.lineWidth = 1.5; g.beginPath(); g.ellipse(x, y, rad, rad * 0.4, 0, 0.3, 2.8); g.stroke();
  });
  if (ground === "snow") each(900, (x, y) => oval(x, y, r(1, 3), r(1, 3), "rgba(255,255,255,0.55)"));

  // Decorations
  const draw = {
    leaf(x, y) {
      const len = r(14, 34), a = r(0, TAU), dh = r(-25, 40);
      g.save(); g.translate(x, y); g.rotate(a);
      for (const [o, color] of [[5, "rgba(0,0,0,0.3)"], [0, hsl(dh, 45, r(20, 36))]]) {
        g.fillStyle = color; g.beginPath(); g.moveTo(o - len, o);
        g.quadraticCurveTo(o, o - len * 0.75, o + len, o); g.quadraticCurveTo(o, o + len * 0.75, o - len, o); g.fill();
      }
      line([[-len * 1.2, 0], [len * 0.8, 0]], hsl(dh, 40, 55, 0.5), 1);
      g.restore();
    },
    twig(x, y) { const p = walk(x, y, 3, 17, 0.5); line(p.map(([a, b]) => [a + 3, b + 5]), "rgba(0,0,0,0.3)", 4); line(p, "#5b452e", 3.5); },
    stone(x, y) {
      const s = r(3, 12), a = r(0, TAU); shadow(x, y, s, s * 0.75);
      oval(x, y, s, s * 0.75, hsl(10, 12, clamp(light + r(8, 22), 20, 70)), a);
      oval(x - s * 0.25, y - s * 0.25, s * 0.45, s * 0.3, "rgba(255,255,255,0.18)", a);
    },
    flower(x, y) {
      const s = r(5, 10), dh = r(0, 360); shadow(x, y, s, s);
      for (let i = 0; i < 6; i++) oval(x + Math.cos(i * TAU / 6) * s * 0.7, y + Math.sin(i * TAU / 6) * s * 0.7, s * 0.65, s * 0.38, `hsl(${dh},65%,62%)`, i * TAU / 6);
      oval(x, y, s * 0.4, s * 0.4, "#f5cf3e");
    },
    petal(x, y) { oval(x, y, r(4, 8), r(2, 4), `hsla(${r(330, 355)},75%,${r(68, 82)}%,0.85)`, r(0, TAU)); },
    grass(x, y) { for (let i = -4; i <= 4; i++) line([[x, y], [x + i * 4, y - r(12, 28)]], hsl(70 - hue + r(-10, 30), 40, r(22, 42)), 2); },
    fern(x, y) {
      for (let k = 0; k < 5; k++) {
        const a = k * TAU / 5 + r(-0.3, 0.3), len = r(26, 46);
        line([[x, y], [x + Math.cos(a) * len, y + Math.sin(a) * len]], "#3f7a34", 2);
        for (let t = 0.2; t < 1; t += 0.14) for (const s of [-1, 1])
          oval(x + Math.cos(a) * len * t - Math.sin(a) * s * 5, y + Math.sin(a) * len * t + Math.cos(a) * s * 5, 6 * (1.1 - t), 2.2, "#4e9340", a + s * 0.9);
      }
    },
    cactus(x, y) {
      const s = r(13, 25); shadow(x + 7, y + 9, s, s);
      for (let k = 0; k < 10; k++) oval(x + Math.cos(k * TAU / 10) * s * 0.45, y + Math.sin(k * TAU / 10) * s * 0.45, s * 0.62, s * 0.24, k % 2 ? "#4f7a3a" : "#426a32", k * TAU / 10);
      oval(x, y, 4, 4, "#e8607a");
    },
    bone(x, y) {
      const a = r(0, TAU), l = r(12, 24), e = [[x - Math.cos(a) * l, y - Math.sin(a) * l], [x + Math.cos(a) * l, y + Math.sin(a) * l]];
      line(e.map(([p, q]) => [p + 3, q + 5]), "rgba(0,0,0,0.3)", 5); line(e, "#d9cfae", 5);
      for (const [p, q] of e) { oval(p - Math.sin(a) * 3, q + Math.cos(a) * 3, 3.5, 3.5, "#d9cfae"); oval(p + Math.sin(a) * 3, q - Math.cos(a) * 3, 3.5, 3.5, "#d9cfae"); }
    },
    puddle(x, y) {
      const rx = r(25, 70); oval(x, y, rx, rx * 0.45, hsl(20, 45, light + 12, 0.45));
      oval(x - rx * 0.25, y - rx * 0.12, rx * 0.4, rx * 0.06, "rgba(230,255,250,0.25)");
    },
    pipe(x, y) { const p = walk(x, y, 1, r(30, 70), 0); line(p.map(([a, b]) => [a + 4, b + 7]), "rgba(0,0,0,0.35)", 12); line(p, "#56666b", 11); line(p.map(([a, b]) => [a - 2, b - 3]), "rgba(255,255,255,0.25)", 2); },
    crack(x, y) { const p = walk(x, y, 7, r(10, 24), 0.9); line(p, "rgba(255,80,0,0.16)", 12); line(p, hue > 100 ? "#5fd0ff" : "#c23a0a", 3); line(p, hue > 100 ? "#dff6ff" : "#ffb13d", 1); },
    lily(x, y) {
      const s = r(14, 34), a = r(0, TAU); shadow(x, y, s, s);
      g.fillStyle = `hsl(${r(95, 135)},45%,30%)`; g.beginPath(); g.moveTo(x, y); g.arc(x, y, s, a + 0.35, a + TAU - 0.1); g.fill();
      for (let i = 1; i < 6; i++) line([[x, y], [x + Math.cos(a + i) * s * 0.85, y + Math.sin(a + i) * s * 0.85]], "rgba(190,240,160,0.25)", 1);
      if (R() < 0.3) draw.flower(x, y);
    },
    pine(x, y) {
      const s = r(16, 30); shadow(x + 8, y + 10, s, s);
      for (let k = 0; k < 3; k++) { g.fillStyle = `hsl(150,35%,${18 + k * 9}%)`; g.beginPath();
        for (let i = 0; i <= 16; i++) { const a = i * TAU / 16, q = s * (1 - k * 0.25) * (i % 2 ? 0.6 : 1); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); }
      oval(x, y, s * 0.18, s * 0.18, "#eef6ff");
    },
    crumb(x, y) { for (let i = 0; i < 5; i++) oval(x + r(-14, 14), y + r(-14, 14), r(1.5, 4), r(1.5, 3), "#c79a54", r(0, TAU)); },
    shell(x, y) {
      const s = r(7, 14); shadow(x, y, s, s * 0.8);
      g.fillStyle = `hsl(${r(10, 45)},55%,76%)`; g.beginPath(); g.moveTo(x, y + s * 0.6); g.arc(x, y, s, Math.PI, TAU); g.fill();
      for (let i = 1; i < 6; i++) line([[x, y + s * 0.6], [x + Math.cos(Math.PI + i * Math.PI / 6) * s, y + Math.sin(Math.PI + i * Math.PI / 6) * s]], "rgba(120,70,50,0.4)", 1);
    },
    starfish(x, y) {
      if (R() > 0.4) return;
      const s = r(9, 17), a0 = r(0, TAU); shadow(x, y, s * 0.7, s * 0.7);
      for (let i = 0; i < 5; i++) line([[x, y], [x + Math.cos(a0 + i * TAU / 5) * s, y + Math.sin(a0 + i * TAU / 5) * s]], "#e0713c", 5);
    },
    coral(x, y) { for (let i = 0; i < 6; i++) line(walk(x, y, 3, 9, 0.6), `hsl(${r(340, 380)},70%,58%)`, 4); },
    mushroom(x, y) {
      const s = r(8, 22), dh = R() < 0.5 ? 0 : 265; shadow(x + 4, y + 6, s, s);
      oval(x, y, s, s, `hsl(${dh},62%,42%)`); oval(x - s * 0.2, y - s * 0.25, s * 0.6, s * 0.45, `hsl(${dh},70%,55%)`);
      for (let i = 0; i < 5; i++) oval(x + r(-s, s) * 0.6, y + r(-s, s) * 0.6, s * 0.13, s * 0.13, "#f5ecd8");
    },
    crystal(x, y) {
      for (let i = 0; i < 4; i++) {
        const a = r(0, TAU), l = r(10, 30), dh = r(-60, 60);
        g.fillStyle = hsl(dh, 75, 62, 0.85); g.beginPath(); g.moveTo(x, y);
        g.lineTo(x + Math.cos(a - 0.25) * l * 0.6, y + Math.sin(a - 0.25) * l * 0.6); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        g.lineTo(x + Math.cos(a + 0.25) * l * 0.6, y + Math.sin(a + 0.25) * l * 0.6); g.fill();
        line([[x, y], [x + Math.cos(a) * l, y + Math.sin(a) * l]], "rgba(255,255,255,0.45)", 1);
      }
    },
    crater(x, y) {
      const s = r(12, 46); oval(x, y, s, s * 0.8, "rgba(0,0,0,0.32)");
      g.strokeStyle = "rgba(255,255,255,0.22)"; g.lineWidth = 3; g.beginPath(); g.ellipse(x, y, s, s * 0.8, 0, 0.2, 2.6); g.stroke();
    },
    bamboo(x, y) {
      const s = r(8, 14); shadow(x + 10, y + 14, s, s);
      oval(x, y, s, s, "#7d9b3f"); oval(x, y, s * 0.65, s * 0.65, "#c9b877"); oval(x, y, s * 0.35, s * 0.35, "#5b4d28");
    },
    lantern(x, y) {
      if (R() > 0.35) return;
      const grad = g.createRadialGradient(x, y, 0, x, y, 70);
      grad.addColorStop(0, "rgba(255,190,80,0.55)"); grad.addColorStop(1, "rgba(255,190,80,0)");
      g.fillStyle = grad; g.fillRect(x - 70, y - 70, 140, 140); oval(x, y, 9, 9, "#e04a2a"); oval(x, y, 4, 4, "#ffd36a");
    },
    mound(x, y) {
      if (R() > 0.4) return;
      const s = r(18, 38); shadow(x + 6, y + 9, s, s);
      for (let k = 0; k < 4; k++) oval(x - k * 2, y - k * 3, s * (1 - k * 0.22), s * (1 - k * 0.22), hsl(0, sat, light + k * 7));
      oval(x - 6, y - 9, 3, 3, "#1a0d05");
    }
  };
  for (const name of decor) each(name === "crater" || name === "pine" ? 60000 : 34000 / (name === "petal" ? 4 : 1), draw[name]);

  if (!lit) return; // the arena tiles this picture, so it has no lighting of its own
  const lamp = g.createRadialGradient(W * 0.25, H * 0.15, 0, W * 0.5, H * 0.5, Math.hypot(W, H) * 0.65);
  lamp.addColorStop(0, hsl(180, 60, 75, 0.14));
  lamp.addColorStop(0.5, "rgba(8,12,30,0.16)");
  lamp.addColorStop(1, "rgba(0,0,10,0.66)");
  g.fillStyle = lamp; g.fillRect(0, 0, W, H);
}
