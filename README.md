# Usiku Rush

## Play on your computer
    npm install
    npm start
Open http://localhost:3000

Single player also works by double-clicking public/index.html (without offline install).

## Put it online (needed for multiplayer and for installing on phones)
1. Make a free GitHub account and a new repository. Upload everything in this folder
   (package.json, server.js, arena.js, names.js and the public folder) to the top of the repository. Do not upload node_modules.
2. Sign in to https://render.com with GitHub. Choose New > Web Service and pick the repository.
3. Language: Node. Build command: npm install. Start command: npm start. Instance type: Free.
4. Deploy. You get an address like https://usiku-rush.onrender.com. Share it: everyone who opens it can play together.

Free Render services sleep after 15 minutes with no traffic and take about a minute to wake.
Run one instance only, because game rooms live in the server's memory.

## Install as an app
- Android / PC (Chrome or Edge): open your https address and tap "Install app" in the menu.
- iPhone / iPad: open it in Safari, then Share > Add to Home Screen.
After the first visit, single player works with no internet.

A static host (GitHub Pages, Netlify) can serve the public folder for single player only. For online play there,
run server.js elsewhere and set SERVER_URL in public/js/online.js.

## Where to change things
| What | File |
|---|---|
| Levels, hunters, food, habitats | public/js/data.js |
| Developer links (Philimon's Facebook) | top of public/js/ui.js |
| Players per game, knockouts, round time | top of server.js |
| Offline file list (add new files here) | public/sw.js |
| Arena rules (players, round time, bugs) | top of arena.js |
| Bot names | names.js |
| Online hunters | ONLINE_HUNTERS in data.js and HUNTERS in server.js and arena.js |
