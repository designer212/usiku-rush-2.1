"use strict";
/* Talks to server.js. If your server lives at a different address from the game,
   put it here, for example "wss://my-usiku-server.onrender.com". */
const SERVER_URL = "";

const Online = {
  ws: null, timer: null,

  address() {
    if (SERVER_URL) return SERVER_URL;
    if (!location.protocol.startsWith("http")) return "ws://localhost:3000";
    return (location.protocol === "https:" ? "wss://" : "ws://") + location.host;
  },

  message(text) { const el = $("netmsg"); if (el) el.textContent = text; },

  join(attempt = 1) {
    this.leave();
    if (!navigator.onLine) return this.message("You are offline. Online games need internet.");
    this.message(attempt === 1 ? "Connecting…" : "Waking the game server, this can take about a minute…");
    let ws, answered = false;
    try { ws = this.ws = new WebSocket(this.address()); } catch (e) { return this.message("Could not reach the game server."); }
    ws.onopen = () => ws.send(JSON.stringify({ type: "join", mode: save.onlineMode, name: save.name, hunter: save.onlineHunter }));
    ws.onmessage = (e) => { if (this.ws === ws) { answered = true; this.receive(JSON.parse(e.data)); } };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (!answered && attempt < 12) {
        this.message("Waking the game server, this can take about a minute…");
        this.timer = setTimeout(() => this.join(attempt + 1), 6000);
        return;
      }
      if (isOnline() && state !== "menu") { UI.home(); UI.online(); }
      this.message("Connection to the game server was lost, or it is not running.");
    };
  },

  leave() {
    clearTimeout(this.timer);
    const ws = this.ws;
    this.ws = null;
    if (ws) ws.close();
    $("board").innerHTML = "";
  },

  send(data) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(data)); },
  sendCatch() { this.send({ type: "catch" }); },
  sendStarved() { this.send({ type: "starved" }); },

  receive(m) {
    if (["arenaRound", "snap", "ate", "fx", "arenaResult"].includes(m.type)) return Arena.receive(m);
    if (m.type === "lobby") {
      this.message(`Waiting for players: ${m.players}/${m.size}. Starting in ${m.wait}s (empty places are filled by bots).`);
    } else if (m.type === "round") {
      startLevel(m.round, "online");
      level.goal = m.goal;
      popup(W / 2, H * 0.4, `${m.alive} players · last ${m.cut} are knocked out`, 3);
    } else if (m.type === "board") {
      this.board(m);
    } else if (m.type === "qualified") {
      this.waiting("You qualified!", `Position ${m.place}. Waiting for the round to finish.`);
    } else if (m.type === "eliminated") {
      this.eliminated(m);
    } else if (m.type === "champion") {
      state = "over"; sound.win(); this.leave();
      UI.show(`<section class="card center"><h2>Champion!</h2><p class="help">You are one of the last ${m.count} standing.</p>
        <button class="primary" data-act="again">Play again</button><button data-act="home">Main menu</button></section>`,
        { again: () => { UI.online(); this.join(); }, home: () => UI.home() });
    }
  },

  waiting(title, text) {
    state = "over"; releaseInput(); sound.win();
    UI.show(`<section class="card center"><h2>${title}</h2><p class="help">${esc(text)}</p><button data-act="home">Leave game</button></section>`,
      { home: () => UI.home() });
  },

  eliminated(m) {
    state = "over"; releaseInput(); sound.lose(); this.leave();
    let seconds = 6;
    UI.show(`<section class="card center"><h2>Knocked out</h2><p class="help">You finished ${m.place} of ${m.of} in round ${m.round}.</p>
      <p class="help" id="count"></p><button class="primary" data-act="again">New game now</button><button data-act="home">Main menu</button></section>`, {
      again: () => { clearTimeout(this.timer); UI.online(); this.join(); },
      home: () => UI.home()
    });
    const tick = () => { // knocked-out players go straight into another game
      if ($("count")) $("count").textContent = `Joining a new game in ${seconds}…`;
      if (seconds-- <= 0) { UI.online(); this.join(); } else this.timer = setTimeout(tick, 1000);
    };
    tick();
  },

  board(m) {
    const rows = m.list.map((p, i) => ({ ...p, place: i + 1 }));
    const me = rows.find((p) => p.me);
    const top = rows.slice(0, device() === "phone" ? 3 : 6);
    if (me && !top.includes(me)) top.push(me);
    $("board").innerHTML = `<b>${m.qualified}/${m.needed} qualified · ${m.time}s</b>` + top.map((p) =>
      `<div class="${p.me ? "me" : ""}"><span>${p.place}. ${esc(p.name)}${p.bot ? " (bot)" : ""} <i>${HUNTER[p.hunter] ? HUNTER[p.hunter].name : ""}</i></span><span>${p.done ? "✔" : p.caught}</span></div>`).join("");
  }
};
