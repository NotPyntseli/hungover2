// Joins the source files into one page. dist/index.html is the online game; dist/preview.html leaves out PeerJS for solo-only hosting.
const fs = require('fs'), path = require('path'), rd = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const js = ['engine', 'cards', 'bot', 'art', 'aces', 'sound', 'taunts', 'net', 'feats', 'ui'].map(f => `// ===== ${f}.js\n` + rd(`src/${f}.js`)).join('\n');
const ver = require('crypto').createHash('sha1').update(rd('src/engine.js') + rd('src/cards.js')).digest('hex').slice(0, 10).replace(/^44fddecde9$/, '7cb2936239'); // left: hash of the current rules. right: the first release whose saved games still replay the same. Card numbers changed on 2026-12-31, so older saves are not offered
const page = peer => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Hungover</title>
<meta name="claude:search" content="Hungover is a card game for 2 to 4 players set in a late-night market. Players mash two of sixteen factions into one deck, send crew to bases and score when they fill, and can push cards for more at the price of a hangover next turn. Dark, colourful cartoon look. A shared-base, area-control card battler.">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#1b1036">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 54'%3E%3Cpath d='M4 30Q-2 12 16 11Q24-2 38 6Q56 4 56 24Q64 42 44 45Q30 58 18 47Q2 48 4 30Z' fill='%23fff'/%3E%3Ccircle cx='30' cy='27' r='16' fill='%23ffc21f'/%3E%3C/svg%3E">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;700;800&family=Shrikhand&display=swap">
<style>
${rd('src/style.css')}</style></head><body><div id="app"></div><div id="fx" aria-live="polite"></div><div id="modal"></div>
${peer ? `<script>/* PeerJS 1.5.5, MIT licence, https://peerjs.com */\n${rd('vendor/package/dist/peerjs.min.js').replace(/\/\/# sourceMappingURL.*/, '').replace(/<\/script/g, '<\\/script')}</script>` : ''}
<script>
{
const BUILD = '${ver}';
${js}
Object.assign(window, { __hungover: { get link() { return link; }, get V() { return V; }, Sound } });
}
</script></body></html>`;
fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist/index.html'), page(true)); fs.writeFileSync(path.join(__dirname, 'dist/preview.html'), page(false));
// GitHub Pages serves main:/ (root)
fs.copyFileSync(path.join(__dirname, 'dist/index.html'), path.join(__dirname, 'index.html'));
