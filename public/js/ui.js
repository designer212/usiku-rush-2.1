"use strict";
/* Menus, hunter gallery, settings, credits, HUD and pop-up cards. */

/* ================================================================
   DEVELOPERS: paste each Facebook profile link between the quotes.
   ================================================================ */
const DEVELOPERS = [
  { name: "James Daudi", facebook: "https://www.facebook.com/nyasatech1" },
  { name: "Philimon Isaac", facebook: "" } // <-- paste Philimon's link here
];

const ICONS = {
  back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', play: '<path d="M7 5l12 7-12 7z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  bug: '<ellipse cx="12" cy="14" rx="5" ry="7"/><circle cx="12" cy="5" r="2.5"/><path d="M7 11L3 8M7 14H2M7 17l-4 3M17 11l4-3M17 14h5M17 17l4 3"/>',
  gear: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 5a3.5 3.5 0 010 6.5M17.5 14c2.5.6 4 2.6 4 6"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  pause: '<path d="M8 5v14M16 5v14"/>'
};
const icon = (name) => `<svg class="ic" viewBox="0 0 24 24">${ICONS[name]}</svg>`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const UI = {
  screen: "home",

  /* Puts HTML in the menu layer and wires up every data-act button */
  show(html, actions = {}, wide = false) {
    $("panel").innerHTML = html;
    $("panel").classList.toggle("wide", wide);
    $("menu").classList.remove("hidden");
    $("menu").scrollTop = 0;
    $("panel").querySelectorAll("[data-act]").forEach((el) => {
      el.onclick = () => { sound.start(); sound.click(); actions[el.dataset.act](el.dataset.arg); };
    });
  },

  header(title, back = "home") {
    return `<div class="top"><button class="round" data-act="${back}" aria-label="Back">${icon("back")}</button><h2>${title}</h2><span></span></div>`;
  },

  home() {
    this.screen = "home";
    if (state !== "menu") Online.leave();
    Arena.stop();
    state = "menu"; mode = "solo"; releaseInput(); checkRotate();
    if (HUNTER[save.hunter].unlock > save.unlocked) save.hunter = "spider";
    save.level = clamp(save.level, 1, save.unlocked);
    if (level.n !== save.level) setLevel(save.level);
    const info = levelInfo(save.level), hunter = HUNTER[save.hunter];
    this.show(`
      <header class="brand"><img src="icons/icon.svg" alt=""><div><h1>USIKU RUSH</h1><p>Hunt the night</p></div></header>
      <div class="columns">
        <section class="card levelcard">
          <div class="label">${info.boss ? "Boss level" : "Level"}</div>
          <div class="levelnum">${info.n}</div>
          <div class="sub">${info.habitat.name} · catch ${info.goal}</div>
          <button class="primary" data-act="play">${icon("play")} Play</button>
          <div class="levelnav">
            <button data-act="prev" ${save.level <= 1 ? "disabled" : ""}>${icon("back")} Previous level</button>
            ${save.level < save.unlocked ? `<button data-act="forward">Next beaten level ${icon("next")}</button>` : ""}
          </div>
        </section>
        <section class="tiles">
          <button class="tile online" data-act="online">${icon("globe")}<b>Online</b><small>Knockout or Arena</small></button>
          <button class="tile" data-act="hunters">${icon("bug")}<b>Hunters</b><small>${hunter.name}</small></button>
          <button class="tile" data-act="settings">${icon("gear")}<b>Settings</b><small>${DIFFICULTY[save.difficulty].label}</small></button>
          <button class="tile" data-act="credits">${icon("users")}<b>Credits</b><small>The developers</small></button>
        </section>
      </div>
      ${installed() ? "" : `<button class="install" data-act="install">${icon("download")} Install app</button>`}
      <p class="foot">Best score ${save.best}</p>`, {
      play: () => { goFullscreen(); startLevel(save.level); },
      prev: () => { save.level--; persist(); this.home(); },
      forward: () => { save.level++; persist(); this.home(); },
      install: () => this.install(), online: () => this.online(), hunters: () => this.hunters(), settings: () => this.settings(), credits: () => this.credits()
    }, true);
  },

  async install() {
    if (installPrompt) { // Chrome, Edge, Samsung Internet: opens the real install dialog
      const prompt = installPrompt;
      installPrompt = null;
      prompt.prompt();
      await prompt.userChoice;
      return this.home();
    }
    this.screen = "install";
    const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const steps = !window.isSecureContext || !location.protocol.startsWith("http")
      ? "Installing only works from a secure web address (https). Open the game from your hosted link."
      : ios ? "In Safari, tap the Share button, choose <b>Add to Home Screen</b>, then tap <b>Add</b>."
      : "Open the browser menu and choose <b>Install app</b>. If it is not there, wait a few seconds and reload. It may also be installed already.";
    this.show(`${this.header("Install Usiku Rush")}<section class="card center"><p class="help">${steps}</p></section>`, { home: () => this.home() });
  },

  hunters() {
    this.screen = "hunters";
    const card = (h) => {
      const locked = h.unlock > save.unlocked;
      return `<button class="hunter ${h.id === save.hunter ? "on" : ""}" data-act="pick" data-arg="${h.id}" ${locked ? "disabled" : ""}>
        <canvas width="240" height="180" data-preview="${h.id}"></canvas><b>${h.name}</b>
        <small>Eats: ${h.eats.map((f) => FOODS[f].name.toLowerCase()).join(", ")}</small>
        <small>${locked ? `Unlocks at level ${h.unlock}` : `${h.dash} · ${SPECIALS[h.special][0]}`}</small></button>`;
    };
    const groups = [...new Set(HUNTERS.map((h) => h.group))];
    this.show(this.header("Choose your hunter") + groups.map((g) => `<h3>${g}</h3><div class="grid">${HUNTERS.filter((h) => h.group === g).map(card).join("")}</div>`).join(""),
      { home: () => this.home(), pick: (id) => { save.hunter = id; persist(); this.home(); } }, true);
    this.previews();
  },

  previews() {
    $("panel").querySelectorAll("[data-preview]").forEach((c) => {
      const g = c.getContext("2d"), h = makeHero(c.dataset.preview, 130, 90);
      h.angle = -0.35; h.legs = makeHeroAt(h); updateChainStraight(h);
      g.scale(0.9, 0.9); g.translate(8, 8); drawHunter(g, h);
    });
  },

  settings() {
    this.screen = "settings";
    const row = (title, key, options) => `<div class="setting"><span>${title}</span><div class="seg">${options.map(([v, l]) =>
      `<button data-act="set" data-arg="${key}:${v}" class="${String(save[key]) === String(v) ? "on" : ""}">${l}</button>`).join("")}</div></div>`;
    const onOff = [[true, "On"], [false, "Off"]];
    this.show(`${this.header("Settings")}<section class="card">
      ${row("Difficulty", "difficulty", Object.entries(DIFFICULTY).map(([k, d]) => [k, d.label]))}
      ${row("Sound effects", "sfx", onOff)}${row("Music", "music", onOff)}
      ${row("Device", "device", [["auto", "Auto"], ["phone", "Phone"], ["pc", "PC"]])}
      ${row("Mouse steering", "mouseSteer", onOff)}
      <p class="help">Detected: ${detectDevice() === "phone" ? "phone" : "PC"}.
      PC: WASD or arrows (or move the mouse) to walk. Space or left click to dash. E or right click for the special. P pauses.
      Phone: drag to walk, tap the round buttons.</p></section>`, {
      home: () => this.home(),
      set: (arg) => {
        const [key, v] = arg.split(":");
        save[key] = v === "true" ? true : v === "false" ? false : v;
        persist(); sound.apply(); this.settings();
      }
    });
  },

  credits() {
    this.screen = "credits";
    this.show(`${this.header("Credits")}<p class="help">Usiku Rush was developed by</p>${DEVELOPERS.map((d) => `
      <section class="card dev"><div class="avatar">${d.name.split(" ").map((w) => w[0]).join("")}</div>
        <div><b>${esc(d.name)}</b><small>Developer</small></div>
        ${d.facebook
          ? `<a class="social" href="${esc(d.facebook)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(d.name)} on Facebook">${FACEBOOK_ICON}</a>`
          : `<span class="social off" title="Link coming soon">${FACEBOOK_ICON}</span>`}
      </section>`).join("")}`, { home: () => this.home() });
  },

  online() {
    this.screen = "online";
    const arena = save.onlineMode === "arena";
    this.show(`${this.header("Play online")}<section class="card">
      <div class="seg modes"><button data-act="mode" data-arg="knockout" class="${arena ? "" : "on"}">Knockout · 20</button>
        <button data-act="mode" data-arg="arena" class="${arena ? "on" : ""}">Arena · 8</button></div>
      <p class="help">${arena
        ? "8 players share one room. Catch the most bugs: the lowest 2 are knocked out each round, until one winner is left. Push a wall to make the room bigger."
        : "20 players race through the same level. When 18 reach the goal, the last 2 are knocked out and sent to a new game. The rest go on until 2 champions remain."}</p>
      <h3>Pick your hunter</h3>
      <div class="picks">${ONLINE_HUNTERS.map((id) => `<button class="hunter ${id === save.onlineHunter ? "on" : ""}" data-act="pick" data-arg="${id}">
        <canvas width="240" height="180" data-preview="${id}"></canvas><b>${HUNTER[id].name}</b></button>`).join("")}</div>
      <input id="nick" maxlength="14" placeholder="Your nickname" value="${esc(save.name)}">
      <button class="primary" data-act="join">${icon("globe")} Find a game</button>
      <p class="help" id="netmsg">${navigator.onLine ? "" : "You are offline. Single player still works."}</p></section>`, {
      home: () => { Online.leave(); this.home(); },
      pick: (id) => {
        save.onlineHunter = id; persist();
        $("panel").querySelectorAll('[data-act="pick"]').forEach((b) => b.classList.toggle("on", b.dataset.arg === id));
        if (Online.ws) Online.send({ type: "hunter", hunter: id });
      },
      mode: (m) => { Online.leave(); save.onlineMode = m; persist(); this.online(); },
      join: () => {
        save.name = $("nick").value.trim().slice(0, 14) || "Hunter" + Math.floor(rand(100, 999));
        persist(); goFullscreen(); Online.join();
      }
    });
    this.previews();
  },

  showGame() {
    this.screen = "game";
    $("menu").classList.add("hidden");
    $("dash").innerHTML = `${hero.def.dash}<small>Space · L-click</small>`;
    $("special").innerHTML = `${SPECIALS[hero.def.special][0]}<small>E · R-click</small>`;
    document.body.classList.toggle("phone", device() === "phone");
  },

  togglePause() { // single player only: online matches cannot be paused
    if (isOnline()) return;
    if (state === "play") {
      state = "pause"; releaseInput();
      this.show(`<section class="card center"><h2>Paused</h2>
        <button class="primary" data-act="resume">${icon("play")} Resume</button>
        <button data-act="home">Main menu</button></section>`, {
        resume: () => { goFullscreen(); this.togglePause(); },
        home: () => this.home()
      });
    } else if (state === "pause") { state = "play"; this.showGame(); }
  },

  /* Tap twice to quit an online match; the game never stops while you decide */
  leaveButton() {
    const button = $("leave");
    if (button.classList.contains("sure")) { button.classList.remove("sure"); return this.home(); }
    button.classList.add("sure");
    setTimeout(() => button.classList.remove("sure"), 2500);
  },

  showResult(won, points, n) {
    const found = won ? HUNTERS.find((h) => h.unlock === n + 1) : null;
    this.show(`<section class="card center">
      <h2>${won ? "Level complete!" : "You starved"}</h2>
      <p class="help">Level ${n} · Score ${points} · Best ${save.best}</p>
      ${found ? `<p class="unlock">${found.name} unlocked!</p>` : ""}
      <button class="primary" data-act="go">${icon("play")} ${won ? "Next level" : "Try again"}</button>
      <button data-act="home">Main menu</button></section>`, {
      go: () => startLevel(won ? n + 1 : n),
      home: () => this.home()
    });
  },

  hud() {
    const playing = state === "play" || state === "pause";
    for (const id of ["hud", "abilities"]) $(id).classList.toggle("hidden", !playing);
    $("pause").classList.toggle("hidden", !playing || isOnline());
    $("leave").classList.toggle("hidden", !playing || !isOnline());
    $("emotes").classList.toggle("hidden", !playing || mode !== "arena");
    document.body.classList.toggle("arena", mode === "arena");
    $("board").classList.toggle("hidden", !(playing && isOnline()));
    if (!playing) return;
    $("dash").classList.toggle("cool", dashCool > 0);
    $("special").classList.toggle("cool", specialCool > 0);
    if (mode === "arena") return Arena.hud();
    $("lvl").textContent = mode === "online" ? `Round ${level.n}` : `Level ${level.n}`;
    $("habitat").textContent = level.habitat.name;
    $("goal").textContent = `${caught}/${level.goal}`;
    $("score").textContent = score;
    $("power").textContent = "★".repeat(strength) + "☆".repeat(5 - strength);
    $("food").textContent = hero.def.eats.map((f) => FOODS[f].name).join(", ");
    $("fill").style.width = `${Math.max(0, health) / maxHealth * 100}%`;
    $("bar").style.width = `min(${2.2 * maxHealth}px, ${0.4 * maxHealth}vw)`;
    $("fill").style.background = health > 50 ? "linear-gradient(#9be36a,#4fa82e)" : health > 25 ? "linear-gradient(#ffd45e,#e09a18)" : "linear-gradient(#ff7a62,#c92a16)";
    $("dash").classList.toggle("cool", dashCool > 0);
    $("special").classList.toggle("cool", specialCool > 0);
  }
};

/* ---------- installing as an app ---------- */
let installPrompt = null;
const installed = () => matchMedia("(display-mode: standalone)").matches ||
  (matchMedia("(display-mode: fullscreen)").matches && !document.fullscreenElement) || navigator.standalone === true;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installPrompt = e; });
window.addEventListener("appinstalled", () => { installPrompt = null; if (UI.screen === "home" && state === "menu") UI.home(); });

/* Menu previews: put the feet at rest and lay tails out straight */
function makeHeroAt(h) {
  return h.legs.map((leg) => { const [x, y] = toWorld(h, leg.rx, leg.ry); return Object.assign(leg, { footX: x, footY: y }); });
}
function updateChainStraight(h) {
  h.chain.forEach((n, i) => { const [x, y] = toWorld(h, -20 - i * 5, Math.sin(i * 0.5) * 6); n.x = x; n.y = y; });
  updateChain(h);
}

/* ---------- start-up ---------- */
$("pause").onclick = (e) => { e.target.blur(); UI.togglePause(); };
$("leave").onclick = (e) => { e.target.blur(); UI.leaveButton(); };
document.querySelectorAll("[data-emote]").forEach((b) => {
  b.addEventListener("pointerdown", (e) => { e.preventDefault(); Arena.emote(Number(b.dataset.emote)); });
});
window.addEventListener("orientationchange", () => setTimeout(resize, 250));
resize();
UI.home();
requestAnimationFrame(loop);
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sw.js").catch((e) => console.warn("Offline mode unavailable:", e));
}
