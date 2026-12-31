# Hungover
A 2-4 player online card game in one page. `node build.js` joins `src/` into `dist/index.html`; open that file or host it anywhere. The build also copies the page to `index.html` in the main folder, which GitHub Pages serves.

- Card sets: `SETS` in `src/cards.js`; a faction with `set: 'late'` belongs to the first expansion. The host switches sets on and off before the game. `node test/expansion.js` checks them.
- `src/engine.js` rules, `src/cards.js` cards, bases and factions, `src/art.js` every picture, `src/net.js` online play, `src/ui.js` + `src/style.css` the screens
- `node test/balance.js 120000 all` (or `core`) measures every faction's win rate; `node test/sim.js 900` checks the rules in simulated games; `node test/online.js 4` plays a full online game in separate browsers
- The host's browser runs the game. PeerJS (MIT) introduces the players by table code, then they talk directly.
