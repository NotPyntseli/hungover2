const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const PC = ['#ff7a66', '#ffd24a', '#55d6c2', '#c3a6ff'];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const CAN_ONLINE = !window.claude && typeof Peer !== 'undefined';
let link = null, lob = null, V = null, seats = [], ask = 0, sent = -1, sel = null, picked = [], notice = '', linkState = '', hidden = false, focusCard = null, lastTurn = null, drag = null, dropAim = null, tauntOpen = false, tauntAt = 0, mutes = new Set();

// ---------- cards
const KIND = { now: 'One-off stunt', base: 'Stays on a base', oncrew: 'Stays on a crew', crew: 'Crew' };
const rule = t => esc(t).replace(/^(Battlecry|Always|Once a turn|Ambush|Encore|Deathrattle and Encore:|Deathrattle|Stays on [^.]*\.)/, '<b>$1</b>').replace(/(Once a turn:|Encore:|Deathrattle:)/, '<b>$1</b>').replace(/<b><b>(.*?)<\/b><\/b>/, '<b>$1</b>');
function bigCard(id, pow) {
  const d = CARDS[id];
  if (!d) return baseCard(id);
  const f = FACTIONS[d.f];
  return `<div class="card ${d.kind === 'crew' ? 'crewcard' : 'stuntcard'}" style="--c:${f.c};--d:${f.d};--l:${f.l}"><div class="art">${artFor(id)}</div>
  <div class="name"><span>${esc(d.name)}</span></div>${d.kind === 'crew' ? eggs(pow ?? d.power, d.power) : ''}
  <div class="txt ${d.text.length + (d.push ? d.push.text.length + 12 : 0) > 135 ? 'long' : ''}"><p>${rule(d.text)}</p>${d.push ? `<p class="pushline"><i>Push ${d.push.n}</i> ${esc(d.push.text)}</p>` : ''}</div>
  <div class="foot">${iconFor(d.f)}<span>${esc(f.name)}</span><em>${KIND[d.kind]}</em></div></div>`;
}
const eggs = (n, base) => `<div class="egg ${n > base ? 'up' : n < base ? 'down' : ''}"><svg viewBox="0 0 60 54" aria-hidden="true"><path d="M4 30Q-2 12 16 11Q24-2 38 6Q56 4 56 24Q64 42 44 45Q30 58 18 47Q2 48 4 30Z" fill="#fff" stroke="#1e1524" stroke-width="2.5"/><circle cx="30" cy="27" r="16.5" fill="#ffc21f" stroke="#1e1524" stroke-width="2"/></svg><b>${n}</b></div>`;
const coins = pts => `<span class="coins">${pts.map((n, i) => `<i class="p${i}" title="${['1st', '2nd', '3rd'][i]} place">${n}</i>`).join('')}</span>`;
function baseCard(id) {
  const b = BASES[id];
  return `<div class="basecard big"><div class="art">${artFor(id)}</div><div class="bname">${esc(b.name)}</div><p>${esc(b.text)}</p><div class="bfoot"><span>Full at <b>${b.limit}</b></span>${coins(b.pts)}</div></div>`;
}
const cardDef = id => CARDS[id] || BASES[id];

const ico = d => `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const CAP = (() => { const n = 21, pt = (a, r) => `${(50 + Math.cos(a) * r).toFixed(1)} ${(50 + Math.sin(a) * r).toFixed(1)}`; let d = 'M' + pt(0, 44); for (let i = 0; i < n; i++) d += `Q${pt((i + .5) / n * 2 * Math.PI, 54)} ${pt((i + 1) / n * 2 * Math.PI, 44)}`; return `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${d}Z" fill="#ff6a4d" stroke="#1e1524" stroke-width="3"/><circle cx="50" cy="50" r="35" fill="#ffc94a" stroke="#1e1524" stroke-width="3"/><path d="M24 42A28 28 0 0 1 50 22" fill="none" stroke="#fff6e2" stroke-width="5" stroke-linecap="round"/></svg>`; })();
const NOTE = ico('<path d="M12 24V7L26 4V21"/><circle cx="8.500" cy="24" r="3.500" fill="currentColor"/><circle cx="22.500" cy="21" r="3.500" fill="currentColor"/>');
// ---------- sending and receiving
function onMsg(m) {
  if (m.t === 'lobby') { const first = !lob || lob.code !== m.code; lob = m; if (first) loadMutes(); seats = m.seats; notice = ''; linkState = ''; if (!m.playing) { V = null; } draw(); }
  else if (m.t === 'view') { const old = V; if (!old || old.g !== m.g) sent = -1; /* a new game counts its questions from the start */ V = m.v; seats = m.seats; ask = m.n; linkState = ''; if (V.req && (!old || !old.req || old.n !== m.n)) { if (sent !== m.n) { if (!V.req || V.req.type !== 'main') sel = null; picked = []; hidden = false; } } V.n = m.n; if (sel && !V.hand.some(c => c.uid === sel)) sel = null; if (m.fx) effect(m.fx); V.g = m.g; tallied(m.g); if (drag && (!myReq() || myReq().type !== 'main')) endDrag(false); draw(); if (dropAim && V.req) { const b = dropAim, i = V.req.type === 'base' ? V.req.opts.findIndex(o => o.uid === b.base) : -1; dropAim = null; if (i >= 0 && Date.now() < b.until) answer([i]); } }
  else if (m.t === 'taunt') heard(m);
  else if (m.t === 'no') { const w = m.why; quit(); notice = w; draw(); }
  else if (m.t === 'link') { linkState = 'Lost touch with the table. Reconnecting\u2026'; if (!lob) linkState = 'Looking for that table\u2026'; draw(); }
}
const answer = a => { if (!V || !V.req || sent === ask) return; sent = ask; sel = null; picked = []; link.send({ t: 'answer', n: ask, a }); V.req = null; draw(); };
const myReq = () => V && V.req && sent !== ask ? V.req : null;
function quit() { if (link) link.close(); link = lob = V = null; sel = null; sent = -1; linkState = ''; endDrag(false); dropAim = null; tauntOpen = false; mutes = new Set(); $('#says').innerHTML = ''; closeModal(); $('#fx').innerHTML = ''; try { history.replaceState(null, '', location.pathname + location.search); } catch {} }

// ---------- effects
function effect(f) {
  const s = { play: 'play', stunt: 'stunt', destroy: 'destroy', push: 'push', full: 'full', score: 'score', over: 'over', move: 'play' }[f.kind]; const fx = $('#fx');
  if (f.kind === 'play' && f.id === 'rexina') return roar();
  if (f.kind === 'turn') { if (f.p === V.me) { Sound.play('turn'); flash(`<div class="banner" style="--p:${PC[f.p]}">Your turn</div>`, 1100); } return; }
  if (s) Sound.play(s);
  if (f.kind === 'play' && ACES[f.id]) hearAce(f.id, f.uid);
  if (f.kind === 'stunt' && f.p !== V.me) flash(`<div class="played"><p class="by" style="color:${PC[f.p]}">${esc(V.players[f.p].name)} plays</p>${bigCard(f.id)}</div>`, 2800);
  if (f.kind === 'first') return drawFirst(f.p);
  if (f.kind === 'duel') { Sound.play('full'); flash(`<div class="banner gold">Tied! ${f.who.includes(V.me) ? 'Get ahead to win' : f.who.map(i => esc(V.players[i].name)).join(' v ')}</div>`, 2600); }
  if (f.kind === 'full') { const b = V.bases.find(x => x.uid === f.base); if (b) flash(`<div class="banner gold">${esc(BASES[b.id].name)} is full!</div>`, 1000); }
  if (f.kind === 'score') { const b = V.bases.find(x => x.uid === f.base); if (b) flash(`<div class="scorebox"><h2>${esc(BASES[b.id].name)}</h2>${f.rank.map(r => `<div class="srow" style="--p:${PC[r.p]}"><i>${['1st', '2nd', '3rd', '4th'][r.place]}</i><span>${esc(V.players[r.p].name)}</span><em>${r.v} power</em><b>+${r.n}</b></div>`).join('')}</div>`, 3000); }
  if (f.kind === 'push' && f.p != null) { const el = document.querySelector(`[data-player="${f.p}"] .mug`); if (el && !calm.matches) el.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-16deg) scale(1.25)' }, { transform: 'rotate(12deg) scale(1.15)' }, { transform: 'none' }], 600); }
}
// The random draw for who picks first: a light runs round the names, slows down and stops.
function drawFirst(p) {
  flash(`<div class="lots"><h2>Who picks first?</h2>${V.players.map(P => `<b style="--p:${PC[P.i]}">${esc(P.name)}</b>`).join('')}<p>&nbsp;</p></div>`, 3300);
  const box = $('#fx .lots'), l = [...box.querySelectorAll('b')], n = l.length, steps = calm.matches ? 1 : n * Math.ceil(12 / n) + 1; let i = 0;
  const go = () => { if (!box.isConnected) return; const at = (p + 1 - steps + i + n * steps) % n; l.forEach((x, k) => x.classList.toggle('lit', k === at)); i++; if (i < steps) { Sound.play('tick'); setTimeout(go, 60 + 190 * (i / steps) ** 2); } else { box.classList.add('done'); box.querySelector('p').textContent = p === V.me ? 'You pick first!' : V.players[p].name + ' picks first!'; Sound.play('turn'); } }; go();
}
let flashTimer; function flash(html, ms) { const fx = $('#fx'); clearTimeout(flashTimer); fx.innerHTML = html; flashTimer = setTimeout(() => { fx.innerHTML = ''; }, ms); }
// An ace card's own sound, on this screen only. The note on the card bounces along.
let roaring = 0;
function hearAce(id, uid) {
  if (id === 'rexina') { if (Date.now() - roaring < 1900) return; roaring = Date.now(); return roar(); }
  Sound.ace(id); if (uid && !calm.matches) requestAnimationFrame(() => { const n = document.querySelector(`.mini[data-uid="${uid}"] .note`); if (n) n.animate([0, -7, 0, -7, 0, -7, 0].map(y => ({ transform: `translateY(${y}px)` })), { duration: 1300 }); });
}
function roar() {
  Sound.play('roar'); flash(`<div class="roar" role="img" aria-label="King Char roars"><i></i><i></i><i></i><svg viewBox="-110 -120 220 200">${g(0, 0, 1.05, dino('#c9402f', '#ffd9a0', `<g class="jaw">${rex('#c9402f')}</g>`, p('M-34 -54Q-52 -84 -26 -88Q-16 -108 8 -98Q34 -106 38 -82Q58 -70 38 -54Q4 -66 -34 -54Z', '#fff') + p('M-16 30H16L20 74H-20Z', '#fff') + T(0, 56, 13, 'KING')))}</svg><b>ROOOAR!</b></div>`, 1950);
  if (!calm.matches) document.body.animate(Array.from({ length: 15 }, (_, i) => ({ transform: `translate(${(i % 2 ? 1 : -1) * (15 - i) * .55}px, ${(i % 3 - 1) * (15 - i) * .35}px)` })), { duration: 1300 });
}

// ---------- dialogs
function modal(html, cls = '') { closeModal(); const m = $('#modal'); m.className = 'open ' + cls; m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><button class="x" data-do="close" aria-label="Close">\u00d7</button>${html}</div>`; const b = m.querySelector('button'); if (b) b.focus({ preventScroll: true }); }
const closeModal = () => { const m = $('#modal'); m.className = ''; m.innerHTML = ''; };
const RULES = `<h2>How to play Hungover</h2>
<p>You run two gangs at a late-night market. Send your crew to the bases, fill them up and take the points. <b>First to ${WIN} points wins.</b></p>
<div class="rules"><section><h3>Setting up</h3><p>The host picks which card sets are in the game: the core game, the expansion, or both. The core game is always in when there would be too few factions for everyone. A random draw decides who goes first. Everyone picks a faction in turn, then picks a second one in reverse order. Your two sets of 20 cards become one deck. You start with five cards. Before the first turn you get one free mulligan: you may shuffle all five back and draw five new ones. You have to keep the second hand. There is always one more base on the table than there are players.</p></section>
<section><h3>Your turn</h3><p>Play up to <b>one crew</b> and <b>one stunt</b>, in either order. Drag a card to where it should go, or click the card and then the place. Then end your turn: full bases score, and you draw two cards. You can hold ten. The buttons beside your hand show your discard pile and which cards are left in your draw pile.</p></section>
<section><h3>Crew and stunts</h3><p>Crew sit at a base and add the power in their fried egg. The number is green when it is above the printed power and red when it is below, and the crew lists what changed it. Stunts are one-off tricks, or stay on a base or a crew until something removes them.</p></section>
<section><h3>Filling a base</h3><p>When everyone\u2019s power at a base adds up to its \u201cFull at\u201d number, it scores when that turn ends. Most power takes the biggest coin, then second, then third. Everyone there is cleared out and a new base opens.</p></section>
<section class="hot"><h3>Hangover</h3><p>Some cards say <i class="pushword">Push</i>. Pushing gives you the extra effect now and adds that much hangover. Once a turn you can also call <b>one more round</b>: an extra crew or stunt for ${ROUND} hangover.</p><p><b>Hero Power:</b> once on each of your turns, whatever your factions, press the round <b>${HERO}</b> button to draw 1 card. It costs ${HERO} hangover and one play: you choose to give up a crew or a stunt you could still have played this turn. You can\u2019t use it with no plays left, or if it would take you past ${HANG_MAX} hangover.</p><p>At the start of your next turn you feel it:</p><ul><li><b>2 or more:</b> draw one card fewer this turn</li><li><b>4 or more:</b> your first crew this turn also gets \u22122 power for good</li><li><b>6 or more:</b> you also start with no stunt</li></ul><p>Then you sleep off ${SLEEP}. If players tie at a base, the clearer head ranks higher.</p></section>
<section><h3>Tied at the end</h3><p>If players are level at the top with ${WIN} points or more, the game goes on. The first of them to be ahead after a turn wins. With three or four players, only the tied ones play on. The others stop taking turns and score nothing more. Their crew stay on the table and still help fill a base, but take no places.</p></section>
<section><h3>Mixing pays</h3><p>With crew from two factions at the same base, you get <b>+${SAUCE} power</b> there.</p></section>
<section><h3>Taunts</h3><p>Press <b>Taunt</b> by your name to say something to the table. Your factions each add a line of their own. The loudspeaker by another player\u2019s name mutes their taunts, for you only.</p></section>
<section><h3>Ace cards</h3><p>Every faction has an ace card, or a pair of them, marked with a music note. Everyone hears its sound when it is played. Click it on the table to hear it again, just for you.</p></section>
<section><h3>Achievements</h3><p>You collect stars for what you do in your games. See them all from the start screen.</p></section>
<section><h3>Words on cards</h3><p><b>Battlecry</b> happens when the crew is played. <b>Always</b> counts while it is in play. <b>Once a turn</b> is a button on the card. <b>Ambush</b> cards can be played just before a base scores. <b>Encore</b> happens after its base scores. <b>Deathrattle</b> happens when it is destroyed. Power \u201cfor good\u201d lasts until the crew leaves play.</p></section></div>`;
function gallery(f = 'tourists') {
  const tabs = Object.keys(SETS).map(s => `<h3>${esc(SETS[s].name)}<small>${SETS[s].note}</small></h3>` + Object.entries(FACTIONS).filter(x => setOf(x[1]) === s).map(([k, x]) => `<button data-do="gal" data-f="${k}" class="${k === f ? 'on' : ''}" style="--c:${x.c}">${iconFor(k)}<span>${esc(x.name)}</span></button>`).join('')).join('') + `<h3></h3><button data-do="gal" data-f="bases" class="${f === 'bases' ? 'on' : ''}" style="--c:#c9862a"><span>Bases</span></button>`;
  const body = f === 'bases' ? Object.keys(SETS).map(s => `<h3 class="setname">${esc(SETS[s].name)}</h3>` + Object.keys(BASES).filter(b => setOf(FACTIONS[BASES[b].f]) === s).map(baseCard).join('')).join('') : Object.keys(CARDS).filter(c => CARDS[c].f === f).map(c => `<div class="copies" >${bigCard(c)}<small>${CARDS[c].n === 1 ? '1 copy' : CARDS[c].n + ' copies'}</small>${ACES[c] ? `<button class="ghost hear" data-do="hear" data-id="${c}">${NOTE}Hear it</button>` : ''}</div>`).join('');
  modal(`<h2>${f === 'bases' ? `All ${Object.keys(BASES).length} bases` : esc(FACTIONS[f].name)}</h2>${f === 'bases' ? '' : `<p>${esc(FACTIONS[f].blurb)}</p>`}<nav class="tabs">${tabs}</nav><div class="gal ${f === 'bases' ? 'gb' : ''}">${body}</div>`, 'wide');
}

// ---------- achievements
const GLYPH = (() => { const m = {
  stool: '<path d="M8 9H24M10 9L7 27M22 9L25 27M9 19H23"/>', crown: '<path d="M5 24V9L11 15L16 7L21 15L27 9V24Z"/>', moon: '<path d="M20 5A12 12 0 1 0 27 20A10 10 0 0 1 20 5Z"/>', people: '<circle cx="11" cy="11" r="4"/><circle cx="22" cy="12" r="3.500"/><path d="M4 26Q4 18 11 18T18 26M21 19Q28 19 28 26"/>',
  horn: '<path d="M5 13H10L20 7V25L10 19H5ZM10 19V26M25 12Q27 16 25 20"/>', table: '<path d="M4 12H28M8 12V26M24 12V26M11 7H15M18 7H22"/>', cards: '<rect x="6" y="9" width="12" height="17" rx="2"/><path d="M13 6L24 5Q26 5 26 7L27 21"/>', three: '<circle cx="16" cy="9" r="4"/><circle cx="8" cy="20" r="4"/><circle cx="24" cy="20" r="4"/>', lamp: '<path d="M16 4V9M7 20Q7 9 16 9T25 20ZM13 24Q16 27 19 24"/>',
  person: '<circle cx="16" cy="10" r="5"/><path d="M6 27Q6 18 16 18T26 27"/>', bolt: '<path d="M18 4L8 18H15L13 28L24 13H17Z"/>', skull: '<path d="M7 15Q7 5 16 5T25 15Q25 19 21 21V26H11V21Q7 19 7 15Z"/><path d="M12.500 14V15M19.500 14V15M16 23V26"/>', arrow: '<path d="M5 16H26M18 8L26 16L18 24"/>', clock: '<circle cx="16" cy="16" r="11"/><path d="M16 9V16L21 19"/>',
  hand: '<path d="M9 17V9M13 15V6M17 15V6M21 16V9M9 15Q9 27 16 27T24 18L26 14"/>', weight: '<path d="M10 16H22M7 9V23M4 12V20M25 9V23M28 12V20"/>', gear: '<circle cx="16" cy="16" r="5"/><path d="M16 4V8M16 24V28M4 16H8M24 16H28M7.500 7.500L10.500 10.500M21.500 21.500L24.500 24.500M24.500 7.500L21.500 10.500M10.500 21.500L7.500 24.500"/>', book: '<path d="M16 8Q10 5 4 7V25Q10 23 16 26Q22 23 28 25V7Q22 5 16 8ZM16 8V26"/>',
  flag: '<path d="M8 28V5M8 6H25L20 12L25 18H8"/>', coin: '<circle cx="16" cy="16" r="11"/><path d="M13 12L17 9V23M13 23H21"/>', map: '<path d="M4 8L12 5L20 8L28 5V24L20 27L12 24L4 27ZM12 5V24M20 8V27"/>', mix: '<circle cx="12" cy="16" r="8"/><circle cx="20" cy="16" r="8"/>', ruler: '<path d="M3 11H29V21H3ZM9 11V15M15 11V17M21 11V15"/>', water: '<path d="M16 4Q25 15 25 20A9 9 0 0 1 7 20Q7 15 16 4Z"/>',
  mug: '<path d="M7 9H21V27H7ZM21 13H27V22H21M11 14V22M17 14V22"/>', cap: '<circle cx="16" cy="16" r="11" stroke-dasharray="3 2.700"/><path d="M12 11H19L15 15Q20 15 20 18.500T12 20"/>', sun: '<path d="M5 23H27M9 23A7 7 0 0 1 23 23M16 6V11M6 12L9 15M26 12L23 15"/>', bottle: '<path d="M13 4H19V11Q23 13 23 18V28H9V18Q9 13 13 11ZM9 19H23"/>', lock: '<path d="M7 15H25V27H7ZM11 15V11A5 5 0 0 1 21 11V15"/>' };
  return k => m[k] ? ico(m[k]) : iconFor(k); })();
const TIER = l => l.at.length === 1 ? ['gold'] : ['bronze', 'silver', 'gold'];
// A bottle cap with the picture on it: grey until the first star, then bronze, silver and gold.
const badge = (f, level) => `<span class="fcap ${level ? TIER(f)[level - 1] : 'none'}">${CAP}<i>${GLYPH(f.secret && !level ? 'lock' : f.icon)}</i></span>`;
const pips = (f, level) => `<span class="pips" role="img" aria-label="${level} of ${f.at.length} stars">${f.at.map((_, i) => `<svg viewBox="0 0 24 24" class="${i < level ? 'on' : ''}"><path d="M12 2L15 9L22 9.500L16.500 14L18.500 21.500L12 17.500L5.500 21.500L7.500 14L2 9.500L9 9Z"/></svg>`).join('')}</span>`;
const rankOf = n => [...RANKS].reverse().find(r => n >= r[0]), nextRank = n => RANKS.find(r => n < r[0]);
function featRow({ f, n, level, when }) {
  const hide = f.secret && !level, goal = f.at[Math.min(level, f.at.length - 1)], full = level >= f.at.length;
  return `<li class="feat ${level ? 'got' : ''} ${full ? 'full' : ''}" data-feat="${f.id}">${badge(f, level)}<div><h4>${esc(hide ? 'Secret' : f.name)}</h4><p>${esc(hide ? 'You will know it when it happens.' : featText(f, goal))}</p>${hide ? '' : full ? `<small>Done${when ? ' ' + new Date(when).toLocaleDateString() : ''}</small>` : goal > 1 ? `<div class="fbar"><i style="width:${Math.min(100, n / goal * 100)}%"></i><b>${Math.min(n, goal)} / ${goal}</b></div>` : ''}</div>${pips(f, level)}</li>`;
}
function featPage(cat = 'nights') {
  const l = Feats.all(), n = Feats.stars(), r = rankOf(n), nx = nextRank(n), of = c => l.filter(x => x.f.cat === c), sum = x => x.reduce((s, y) => s + y.level, 0), max = x => x.reduce((s, y) => s + y.f.at.length, 0);
  modal(`<h2>Achievements</h2><div class="frank"><div><b>${esc(r[1])}</b><span>${n} of ${FEAT_STARS} stars${nx ? `. ${nx[0] - n} more to become ${esc(nx[1])}` : ''}</span></div><div class="fbar"><i style="width:${n / FEAT_STARS * 100}%"></i></div></div>
  <nav class="tabs ftabs">${Object.entries(FEAT_CATS).map(([k, t]) => `<button data-do="feats" data-k="${k}" class="${k === cat ? 'on' : ''}" ${k === cat ? 'aria-current="true"' : ''} style="--c:#c9862a"><span>${t}<small>${sum(of(k))} / ${max(of(k))}</small></span></button>`).join('')}</nav><ul class="feats">${of(cat).map(featRow).join('')}</ul><p class="hint">Online games and games against the computer both count. Your progress is kept in this browser.</p>`, 'wide');
}
// New stars slide in at the top, one after another. They never cover the hand or stop a click.
const toasts = document.createElement('div'); toasts.id = 'toasts'; toasts.setAttribute('role', 'status'); document.body.append(toasts);
let toastQ = [], toasting = false, earned = { g: null, l: [] };
function won(list, g) { if (!list.length) return; if (g) { if (earned.g !== g) earned = { g, l: [] }; for (const x of list) { earned.l = earned.l.filter(y => y.f !== x.f); earned.l.push(x); } } toastQ.push(...list); if (!toasting) nextToast(); }
function nextToast() {
  const x = toastQ.shift(); toasting = !!x; if (!x) { toasts.innerHTML = ''; return; } const { f, level } = x;
  toasts.innerHTML = `<div class="toast">${badge(f, level)}<div><small>Achievement${toastQ.length ? `, ${toastQ.length} more` : ''}</small><b>${esc(f.name)}</b><p>${esc(featText(f, f.at[level - 1]))}</p></div>${pips(f, level)}</div>`; Sound.play('feat'); setTimeout(nextToast, toastQ.length > 3 ? 1700 : 3200);
}
function tallied(g) { // count what the host says I have done in this game
  if (!V || !V.tally) return; const pals = lob && lob.online ? seats.filter(s => !s.robot).length : 1, x = {}, h = new Date().getHours();
  if (pals > 1) { x.friend = 1; if (V.over === V.me) x.beat = 1; } if (pals > 3) x.full = 1; if (h < 4) x.late = 1; won(Feats.take(g && g + ':' + V.me, V.tally, x), g);
}

// ---------- screens
const topBtns = () => `<button class="ghost" data-do="rules">Rules</button><button class="ghost" data-do="cards">Cards</button><button class="ghost" data-do="mute" aria-pressed="${Sound.muted}">${Sound.muted ? 'Sound off' : 'Sound on'}</button>`;
const heroCast = () => ['rexina', 'zib', 'quiet', 'draughty', 'maitre', 'marshal'].map(k => k);
function hero() {
  const cast = [[96, 168, .84, bear('#9a5a34', hat(0, -44, 1.15, '#2a4f9a') + star(-30, 50, 9, '#ffcf3f'), { coat: '#c22f45' })], [212, 176, .8, ghost('#efe6ff', p('M-60 -44Q-40 -92 0 -90Q40 -92 60 -44Q0 -64 -60 -44Z', '#6b3a8f'))], [330, 160, .96, dino('#c9402f', '#ffd9a0', rex('#c9402f'), p('M-34 -54Q-52 -84 -26 -88Q-16 -108 8 -98Q34 -106 38 -82Q58 -70 38 -54Q4 -66 -34 -54Z', '#fff') + p('M-16 30H16L20 74H-20Z', '#fff'))], [456, 176, .8, zombie('#a7c97a', '#e98ab0', g(-58, 6, 1, p('M-15 -40H15L9 18H-9Z', '#ffb02e') + r(-3, 18, 6, 28, 0, '#d8f6ff') + e(0, 48, 16, 4, '#d8f6ff') + e(14, -40, 10, 10, '#ff8a1f')))], [566, 170, .84, alien('#8fe07a', '#ff6f91')], [672, 178, .78, hood('#3f8f8a', '#ffd9b0', mop(62, 14, 14))]];
  return `<svg class="hero" viewBox="0 0 760 250" preserveAspectRatio="xMidYMax slice" role="img" aria-label="Six market regulars behind a snack counter">${sky('#1a0f3f', '#7a2f6a', 760, 250)}${dots(50, '#fff', 760, 110, 1.2)}${rep(16, i => r(i * 50 - 10, 92 + (i * 37 % 50), 44, 160, 0, i % 2 ? '#24164d' : '#2e1b5c', 1) + rep(4, j => (i * 3 + j) % 3 ? '' : r(i * 50 + (j % 2) * 16, 104 + (i * 37 % 50) + (j >> 1) * 18, 8, 9, 0, '#ffd76b', 1)))}${cast.map(c => g(...c)).join('')}${r(-10, 218, 780, 60, 0, '#c22f45')}${rep(20, i => p(`M${i * 40 - 10} 214h40v16q-20 16 -40 0Z`, i % 2 ? '#fff' : '#ffb02e'))}${bulbs(760, 20, 19)}</svg>`;
}
function home() {
  const sv = store.get('save'), last = store.get('last'), nm = store.get('name') || '', code = (location.hash.slice(1).toUpperCase().match(/^[A-Z]{5}$/) || [''])[0];
  const okSave = sv && sv.v === BUILD && (CAN_ONLINE || !sv.online), okLast = CAN_ONLINE && last && Date.now() - last.at < 6 * 36e5;
  return `<main class="home">${hero()}<div class="hcol"><h1>Hungover</h1><p class="lead">Mash two gangs into one deck, take over the night market, and pay for it in the morning. For 2 to 4 players.</p>
  ${notice ? `<p class="warn" role="alert">${esc(notice)}</p>` : ''}
  <label for="name">Your name</label><input id="name" maxlength="16" autocomplete="off" value="${esc(nm)}" placeholder="Night owl">
  ${okSave ? `<button class="main" data-do="resume">Carry on with your saved game</button>` : ''}
  ${CAN_ONLINE ? `<div class="two"><div><button class="main" data-do="host">Open a table</button><small>You get a code to send to friends.</small></div><form id="joinf"><div class="joinrow"><input id="code" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Table code" placeholder="CODE" value="${code}"><button class="main alt">Join</button></div><small>Type the code your friend sent.</small></form></div>${okLast && last.code !== code ? `<button class="ghost" data-do="rejoin">Rejoin table ${esc(last.code)}</button>` : ''}` : `<p class="hint">This copy is for solo games against the computer. Online tables work in the downloaded or hosted version.</p>`}
  <button class="${CAN_ONLINE ? 'ghost' : 'main'}" data-do="solo">Practise against the computer</button><button class="ghost fbtn" data-do="feats">${GLYPH('crown')}<span>Achievements<small>${esc(rankOf(Feats.stars())[1])}, ${Feats.stars()} of ${FEAT_STARS} stars</small></span></button><div class="row">${topBtns()}</div></div></main>`;
}
function lobby() {
  const me = lob.me === 0, n = lob.seats.length, url = /^https?:/.test(location.protocol) ? location.href.split('#')[0] + '#' + lob.code : '';
  const st = { opening: 'Opening your table\u2026', retry: 'The matchmaking service is not answering. Trying again\u2026', open: '', local: '' }[lob.status] || '';
  const sets = lob.sets || ['core'], fine = enough(sets, n);
  const box = `<section class="sets"><h2>Cards in this game</h2>${Object.entries(SETS).map(([k, s]) => { const on = sets.includes(k), fs = Object.entries(FACTIONS).filter(x => setOf(x[1]) === k), last = on && sets.length === 1, need = k === 'core' && on && !last && !enough(sets.filter(x => x !== 'core'), n); return `<${me ? `button data-do="set" data-k="${k}" role="switch" aria-checked="${on}" ${last || need ? 'aria-disabled="true"' : ''} ${last ? 'title="One set has to stay"' : ''}` : 'div'} class="set ${on ? 'on' : ''}"><i class="tick" aria-hidden="true"></i><span><b>${esc(s.name)}</b><small>${s.note}, ${fs.length} factions and ${Object.values(BASES).filter(b => setOf(FACTIONS[b.f]) === k).length} bases${on ? '' : '. Not in this game'}</small>${need ? `<small class="need">Always on with ${n} players: they need ${n * 2} factions, and the expansion has ${Object.values(FACTIONS).filter(f => setOf(f) !== 'core' && sets.includes(setOf(f))).length}.</small>` : ''}</span><span class="icons">${fs.map(([f, x]) => `<em style="--c:${x.c}" title="${esc(x.name)}">${iconFor(f)}</em>`).join('')}</span></${me ? 'button' : 'div'}>`; }).join('')}</section>`;
  return `<main class="lobby"><h1>${lob.online ? 'Your table' : 'Practice table'}</h1>${lob.online ? `<div class="codebox"><span>Table code</span><b>${esc(lob.code)}</b><button data-do="copy" data-text="${esc(url || lob.code)}">${url ? 'Copy invite link' : 'Copy code'}</button></div>` : ''}${st ? `<p class="hint">${st}</p>` : ''}${linkState ? `<p class="warn">${linkState}</p>` : ''}
  <ol class="seats">${[0, 1, 2, 3].map(i => { const s = lob.seats[i]; return s ? `<li style="--p:${PC[i]}"><span>${esc(s.name)}${i === lob.me ? ' (you)' : ''}</span><em>${s.robot ? 'Computer' : i === 0 ? 'Host' : 'Ready'}</em>${me && i > 0 ? `<button class="ghost" data-do="kick" data-i="${i}">Remove</button>` : ''}</li>` : `<li class="empty"><span>Empty stool</span>${me ? `<button class="ghost" data-do="bot">Add computer player</button>` : ''}</li>`; }).join('')}</ol>
  ${box}
  ${me ? `<button class="main" data-do="begin" ${n < 2 || !fine ? 'disabled' : ''}>${n < 2 ? 'Waiting for a second player' : 'Start with ' + n + ' players'}</button>` : `<p class="hint">Waiting for ${esc(lob.seats[0].name)} to start the game.</p>`}
  <div class="row"><button class="ghost" data-do="quit">Leave table</button>${topBtns()}</div>${lob.online && me ? `<p class="hint">Keep this tab open: your browser runs the table.</p>` : ''}</main>`;
}
function draft() {
  const q = myReq(), mine = q && q.type === 'draft', open = mine ? q.opts.map(o => o.id) : [];
  const owner = f => V.players.find(P => P.factions.includes(f));
  return `<main class="draft"><h1>${mine ? 'Pick a faction' : V.asking != null ? esc(V.players[V.asking].name) + ' is picking' : 'Dealing\u2026'}</h1><p class="lead">Two factions each. The first player is drawn at random. Picking goes round the table and then back again, so the last player picks twice in a row. The first to pick also takes the first turn.</p>${linkState ? `<p class="warn">${linkState}</p>` : ''}
  <div class="who">${V.players.map((_, k) => V.players[((V.first || 0) + k) % V.players.length]).map((P, k) => `<span style="--p:${PC[P.i]}">${k + 1}. ${esc(P.name)}: ${P.factions.map(f => esc(FACTIONS[f].name)).join(' + ') || '\u2026'}</span>`).join('')}</div>
  <div class="facs">${Object.entries(FACTIONS).filter(x => (V.sets || ['core']).includes(setOf(x[1]))).map(([k, f]) => { const o = owner(k), i = open.indexOf(k); return `<div class="fac ${o ? 'taken' : ''}" style="--c:${f.c};--d:${f.d};--p:${o ? PC[o.i] : 'transparent'}"><div class="fart">${artFor({ tourists: 'zib', gym: 'rexina', janitors: 'mop', bargain: 'markdown', appliances: 'toaster', loophole: 'nettle', adjuncts: 'grad', brunch: 'mimosa', houseplants: 'cactus', haunts: 'draughty', teatime: 'duchess', hussars: 'marshal', kongs: 'pulp', knockoffs: 'cashier', shoppers: 'regular', specials: 'chef' }[k])}</div><h3>${esc(f.name)}</h3><p>${esc(f.blurb)}</p><div class="row">${o ? `<b>${esc(o.name)}</b>` : i >= 0 ? `<button class="main" data-do="ans" data-a="${i}">Pick</button>` : ''}<button class="ghost" data-do="gal" data-f="${k}">See cards</button></div></div>`; }).join('')}</div><div class="row"><button class="ghost" data-do="quitask">Leave</button>${topBtns()}</div></main>`;
}
const feel = h => h >= 6 ? 'Next turn: one card fewer, a wobbly first crew, no stunt' : h >= 4 ? 'Next turn: one card fewer and a wobbly first crew' : h >= 2 ? 'Next turn: one card fewer' : h ? 'Not enough to feel' : 'Clear head';
const mug = h => `<span class="mug" title="${h} hangover. ${feel(h)}."><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M29 14h5q4 0 4 5v6q0 6-6 6h-3" fill="none" stroke="#fff6e0" stroke-width="3"/><path d="M6 8H30V36H6Z" fill="#3a2658"/><rect x="6" y="${36 - h * 3.3}" width="24" height="${h * 3.3}" fill="${h >= 6 ? '#ff5a4a' : h >= 4 ? '#ff9f3a' : '#ffc94a'}"/>${h ? `<path d="M5 ${37 - h * 3.3}q4-6 8-2t8-1 10 1v3H5Z" fill="#fff6e0"/>` : ''}<path d="M6 8H30V36H6Z" fill="none" stroke="#fff6e0" stroke-width="3" stroke-linejoin="round"/></svg><b>${h}</b></span>`;
function targets() { // what can be clicked on the table right now
  const q = myReq(), t = { crew: {}, base: {}, use: {}, hand: new Set() }; if (!q) return t;
  if (q.type === 'main') q.opts.forEach((o, i) => { if (o.k === 'use') t.use[o.uid] = i; if (o.k === 'play') { t.hand.add(o.uid); if (o.uid === sel) { if (o.base) t.base[o.base] = i; else if (o.crew) t.crew[o.crew] = i; else t.now = i; } } });
  if (q.type === 'crew') q.opts.forEach((o, i) => { t.crew[o.uid] = i; }); if (q.type === 'base') q.opts.forEach((o, i) => { t.base[o.uid] = i; });
  return t;
}
// Why a crew's power is not the printed number
const whoDid = w => w.own ? 'Own ability' : w.id === 'hangover' ? 'Hangover' : w.id && cardDef(w.id) ? cardDef(w.id).name : 'Another effect';
const signed = n => (n > 0 ? '+' : '\u2212') + Math.abs(n);
const whyBits = c => (c.why || []).filter(w => w.n && !(w.k === 'on' && !w.own && c.att.some(a => a.id === w.id))).sort((a, b) => Math.abs(b.n) - Math.abs(a.n));
function whyTags(c) {
  const l = whyBits(c), top = l.length > 3 ? l.slice(0, 2) : l; return top.map(w => `<i class="wy ${w.n > 0 ? 'up' : 'down'}"><b>${signed(w.n)}</b> ${esc(whoDid(w))}</i>`).join('') + (l.length > top.length ? `<i class="wy">and ${l.length - top.length} more</i>` : '');
}
function whyBox(c) {
  const l = c && c.why || []; if (!l.length) return ''; const pr = CARDS[c.id].power, sum = l.reduce((s, w) => s + w.n, pr);
  return `<div class="whybox"><p><b>${pr}</b><span>Printed power</span></p>${l.map(w => `<p class="${w.n > 0 ? 'up' : 'down'}"><b>${signed(w.n)}</b><span>${esc(whoDid(w))}<small>${{ good: 'for good', turn: 'this turn', on: 'for now' }[w.k]}</small></span></p>`).join('')}<p class="sum"><b>${c.pow}</b><span>Power now${sum < 0 ? '<small>never below 0</small>' : ''}</span></p></div>`;
}
function mini(c, t) {
  const d = CARDS[c.id], i = t.crew[c.uid], u = t.use[c.uid], on = i !== undefined, pk = on && myReq().type === 'crew' && picked.includes(i);
  return `<button class="mini ${on ? 'target' : ''} ${pk ? 'picked' : ''} ${u !== undefined && !sel ? 'usable' : ''}" data-uid="${c.uid}" data-id="${c.id}" data-do="crew" style="--c:${FACTIONS[d.f].c};--p:${PC[c.ctrl]}" aria-label="${esc(d.name)}, power ${c.pow}${(c.why || []).length ? ' (printed ' + d.power + ', ' + esc(c.why.map(w => signed(w.n) + ' ' + whoDid(w)).join(', ')) + ')' : ''}${on ? ', can be chosen' : ''}${u !== undefined ? ', has an ability to use' : ''}${ACES[c.id] ? ', click to hear its sound' : ''}">${artFor(c.id)}${ACES[c.id] ? `<i class="note">${NOTE}</i>` : ''}${eggs(c.pow, d.power)}<span>${esc(d.name)}</span>${whyTags(c)}${c.att.map(a => { const w = (c.why || []).find(x => x.k === 'on' && !x.own && x.id === a.id), n = w ? w.n / c.att.filter(x => x.id === a.id).length : 0; return `<i class="tag" data-id="${a.id}" style="--p:${PC[a.ctrl]}">${n ? `<b class="${n > 0 ? 'up' : 'down'}">${signed(n)}</b> ` : ''}${esc(CARDS[a.id].name)}</i>`; }).join('')}</button>`;
}
function baseCol(b, t) {
  const d = BASES[b.id], i = t.base[b.uid], pct = Math.min(100, b.total / b.limit * 100);
  const rows = V.players.map(P => ({ P, s: b.str[P.i], c: b.crew.filter(c => c.ctrl === P.i) })).filter(x => x.c.length || x.s).sort((x, y) => (y.s - x.s) || (x.P.hang - y.P.hang));
  return `<section class="base ${i !== undefined || (drag && drag.aim && drag.aim.includes(b.uid)) ? 'target' : ''} ${b.total >= b.limit ? 'full' : ''} ${V.scoring === b.uid ? 'scoring' : ''}" data-uid="${b.uid}" ${i !== undefined ? 'data-do="base"' : ''}><button class="basecard" data-id="${b.id}" data-do="${i !== undefined ? 'base' : 'look'}" data-uid="${b.uid}"><div class="art">${artFor(b.id)}</div><div class="bname">${esc(d.name)}</div><p>${esc(d.text)}</p></button>
  <div class="gauge" aria-label="${b.total} of ${b.limit} power"><i style="width:${pct}%"></i><b>${b.total} / ${b.limit}</b>${coins(d.pts)}</div>
  ${b.stunts.length ? `<div class="bst">${b.stunts.map(s => `<button class="tag ${t.use[s.uid] !== undefined ? 'usable' : ''}" data-do="crew" data-uid="${s.uid}" data-id="${s.id}" style="--p:${PC[s.ctrl]}">${esc(CARDS[s.id].name)}${s.id === 'kettle' ? ' +' + (2 + s.steam) : ''}</button>`).join('')}</div>` : ''}
  <div class="rows">${rows.map(x => `<div class="prow" style="--p:${PC[x.P.i]}"><h4><span>${esc(x.P.name)}</span>${b.mixed[x.P.i] ? `<em title="Two factions here: +${SAUCE} power">mix +${SAUCE}</em>` : ''}<b>${x.s}</b></h4><div class="crew">${x.c.map(c => mini(c, t)).join('')}</div></div>`).join('')}</div></section>`;
}
function prompt(t) {
  const q = myReq(); if (linkState) return `<p>${linkState}</p>`;
  if (V.over != null) return `<p>${esc(V.players[V.over].name)} wins!</p><button class="main" data-do="results">Results</button>`;
  if (!q) return `<p>${V.duel && !V.duel.includes(V.me) ? 'You\u2019re out of the tiebreak. ' : ''}${V.asking != null && V.asking !== V.me ? `Waiting for <b style="color:${PC[V.asking]}">${esc(V.players[V.asking].name)}</b>${V.turn ? '' : ' to keep or swap their opening hand'}${seats[V.asking] && !seats[V.asking].on ? ' (disconnected)' : ''}` : '\u2026'}</p>${lob && lob.me === 0 && V.asking != null && seats[V.asking] && !seats[V.asking].on && !seats[V.asking].bot ? `<button class="main" data-do="stand" data-i="${V.asking}">Let the computer play for them</button>` : ''}`;
  if (q.type === 'main') {
    if (sel && !drag) { const d = CARDS[V.hand.find(c => c.uid === sel).id]; return `<p>${t.now !== undefined ? `Play <b>${esc(d.name)}</b>?` : t.hand.has(sel) ? `<b>${esc(d.name)}</b>: choose ${d.kind === 'oncrew' ? 'a crew' : 'a base'}` : `<b>${esc(d.name)}</b>: ${d.ambush && d.kind === 'now' ? 'play it when a base is about to score' : 'can\u2019t be played right now'}`}</p>${t.now !== undefined ? `<button class="main" data-do="ans" data-a="${t.now}">Play it</button>` : ''}<button class="ghost" data-do="unsel">Back</button>${narrow() ? `<p class="read">${rule(d.text)}${d.push ? ` <span class="pushword">Push ${d.push.n}</span> ${esc(d.push.text)}` : ''}</p>` : ''}`; }
    const none = !V.credits.length && !V.stunts, round = q.opts.map((o, i) => [o, i]).filter(x => x[0].k === 'round'), end = q.opts.findIndex(o => o.k === 'end');
    // the buttons stay while dragging, so nothing on the table shifts
    return `<p class="tip">${drag ? `<b>${esc(CARDS[drag.id].name)}</b>: ${drag.free ? 'drop it on the table to play it' : CARDS[drag.id].kind === 'oncrew' ? 'drop it on a crew' : 'drop it on a base'}` : `<b>Your turn.</b> ${none ? 'No cards left to play.' : 'Drag a card to the table, or click it.'}`}</p>${round.map(([o, i]) => `<button class="round" data-do="ans" data-a="${i}">One more ${o.what} <small>+${ROUND} hangover</small></button>`).join('')}<button class="main" data-do="ans" data-a="${end}">End turn</button>`;
  }
  if (q.type === 'crew' || q.type === 'base') return `<p><b>${esc(q.title)}</b></p>${q.max > 1 ? `<button class="main" data-do="done" ${picked.length < q.min ? 'disabled' : ''}>${picked.length ? 'Done (' + picked.length + ')' : 'Nobody'}</button>` : q.min === 0 ? `<button class="ghost" data-do="none">Skip</button>` : ''}`;
  return `<p><b>${esc(q.title)}</b></p>${hidden ? `<button class="main" data-do="show">Choose</button>` : ''}`;
}
function chooser() {
  const q = myReq(); if (!q || hidden || !['card', 'option', 'player'].includes(q.type)) return '';
  let body;
  if (q.type === 'card') body = `<div class="pickcards">${q.opts.map((o, i) => `<button class="pick ${picked.includes(i) ? 'picked' : ''}" data-do="pick" data-a="${i}">${bigCard(o.id)}${o.tag ? `<small class="ptag">${esc(o.tag)}</small>` : ''}</button>`).join('')}</div><div class="row"><button class="main" data-do="done" ${picked.length < q.min || !picked.length ? 'disabled' : ''}>${q.max > 1 ? `Confirm ${picked.length} of ${q.max}` : 'Confirm'}</button>${q.min === 0 ? `<button class="ghost" data-do="none">No thanks</button>` : ''}<button class="ghost" data-do="hide">Look at the table</button></div>`;
  else body = `${q.hint === 'mulligan' ? `<p class="hint">You can swap once, for free. All five cards go back into your deck and you draw five new ones. You have to keep those.</p><div class="pickcards open">${V.hand.map(c => bigCard(c.id)).join('')}</div>` : ''}${q.card ? `<div class="pushbox">${bigCard(q.card)}<p>${esc(q.note)}</p><p class="hint">You have ${V.players[V.me].hang} hangover. After this: ${Math.min(8, V.players[V.me].hang + q.cost)}. ${feel(Math.min(8, V.players[V.me].hang + q.cost))}.</p></div>` : ''}<div class="opts">${q.opts.map((o, i) => `<button class="${i || q.type === 'player' ? 'ghost' : 'main'}" data-do="ans" data-a="${i}">${esc(o.label)}</button>`).join('')}<button class="ghost" data-do="hide">Look at the table</button></div>`;
  return `<div class="chooser"><div class="sheet" role="dialog" aria-label="${esc(q.title)}"><h2>${esc(q.title)}</h2>${q.max > 1 && q.type === 'card' ? `<p class="hint">Choose ${q.min === q.max ? q.max : 'up to ' + q.max}.</p>` : ''}${body}</div></div>`;
}
function table() {
  const t = targets(), me = V.players[V.me], q = myReq();
  return `<main class="table"><header class="bar"><b class="logo">Hungover</b><div class="players">${V.players.map(P => `<div class="plw"><button class="pl ${V.cur === P.i ? 'cur' : ''} ${V.duel && !V.duel.includes(P.i) ? 'out' : ''}" data-player="${P.i}" data-do="player" data-i="${P.i}" style="--p:${PC[P.i]}"><strong>${P.score}</strong><span><b>${esc(P.name)}${P.i === V.me ? ' (you)' : ''}</b><small>${V.duel && V.over == null ? (V.duel.includes(P.i) ? 'tiebreak' : 'watching') + ', ' : ''}${seats[P.i] && !seats[P.i].on ? 'disconnected' : `${P.hand} card${P.hand === 1 ? '' : 's'}`}${seats[P.i] && seats[P.i].bot && !seats[P.i].robot ? ', computer playing' : ''}</small><span class="fi">${P.factions.map(iconFor).join('')}</span></span>${mug(P.hang)}</button>${P.i === V.me ? `<button class="say ${Date.now() - tauntAt < 3100 ? 'wait' : ''}" data-do="taunts" aria-expanded="${tauntOpen}" title="Taunt the others">${BUBBLE}<span>Taunt</span></button>` : `<button class="say ${mutes.has(P.i) ? 'hush' : ''}" data-do="hush" data-i="${P.i}" aria-pressed="${mutes.has(P.i)}" aria-label="${mutes.has(P.i) ? 'Hear' : 'Mute'} ${esc(P.name)}\u2019s taunts" title="${mutes.has(P.i) ? 'Taunts muted. Click to hear them again' : 'Mute taunts from ' + esc(P.name)}">${mutes.has(P.i) ? HUSH : HORN}</button>`}</div>`).join('')}</div>${tauntOpen ? tauntMenu() : ''}<nav>${topBtns()}<button class="ghost logbtn" data-do="log">Log</button><button class="ghost" data-do="quitask">Leave</button></nav></header>
  ${playedStrip()}
  <div class="mid ${drag && drag.free ? 'dropzone' : ''}"><div class="bases" style="--n:${V.bases.length}">${V.bases.map(b => baseCol(b, t)).join('')}</div><aside><h3>What happened</h3><ol class="log">${logLines()}</ol><div id="peek">${peek()}</div></aside></div>
  <footer class="${q ? 'live' : ''}"><div class="turnrow ${sel && !drag ? 'picking' : ''}">${playsLeft(q)}${heroPower(q)}<div class="prompt" aria-live="polite">${prompt(t)}</div></div><div class="handrow"><div class="piles"><button class="ghost" data-do="mydeck" aria-label="Your draw pile, ${(V.pile || []).length} cards"><b>${(V.pile || []).length}</b>Draw pile</button><button class="ghost" data-do="mydiscard" aria-label="Your discard pile, ${me.discard.length} cards"><b>${me.discard.length}</b>Discard</button></div><div class="hand">${V.hand.map(c => `<button class="hc ${drag && drag.uid === c.uid ? 'lifted' : sel === c.uid ? 'sel' : ''} ${q && q.type === 'main' && !t.hand.has(c.uid) ? 'dim' : ''}" data-uid="${c.uid}" data-id="${c.id}" data-do="hand" aria-label="${esc(CARDS[c.id].name)}">${bigCard(c.id)}</button>`).join('') || '<p class="hint">Your hand is empty.</p>'}</div></div></footer>${chooser()}</main>`;
}
// Every card played so far, newest first, in groups of one player's turn.
function playGroups() {
  const out = []; for (const c of [...V.plays].reverse()) { const g = out[out.length - 1]; if (g && g.p === c.p && g.t === c.t) g.cards.push(c); else out.push({ p: c.p, t: c.t, cards: [c] }); } return out;
}
function playedStrip() {
  const gs = playGroups().slice(0, 12);
  return `<section class="strip" aria-label="Cards played, newest first"><button class="ghost" data-do="history">Played cards</button><div class="striprow">${gs.map(g => `<div class="pg" style="--p:${PC[g.p]}"><b>${g.p === V.me ? 'You' : esc(V.players[g.p].name)}${g.t === V.turn ? '<small>now</small>' : ''}</b>${g.cards.map(c => `<button class="pc" data-do="seen" data-id="${c.id}" style="--c:${FACTIONS[CARDS[c.id].f].c}" title="${esc(CARDS[c.id].name + ' ' + c.where)}">${artFor(c.id)}<span>${esc(CARDS[c.id].name)}</span></button>`).join('')}</div>`).join('') || '<p class="hint">Cards show up here as they are played, newest first.</p>'}</div></section>`;
}
function history_() {
  modal(`<h2>Played cards</h2><p class="hint">Newest first.</p>${playGroups().map(g => `<section class="hist" style="--p:${PC[g.p]}"><h3>${g.p === V.me ? 'You' : esc(V.players[g.p].name)}, turn ${g.t}</h3><div class="gal">${g.cards.map(c => `<div class="copies">${bigCard(c.id)}<small>${esc(c.where) || 'one-off'}</small></div>`).join('')}</div></section>`).join('') || '<p class="hint">Nothing yet.</p>'}`, 'wide');
}
// What the player whose turn it is can still do.
const EGG = '<svg viewBox="0 0 60 54" aria-hidden="true"><path d="M4 30Q-2 12 16 11Q24-2 38 6Q56 4 56 24Q64 42 44 45Q30 58 18 47Q2 48 4 30Z" fill="#fff"/><circle cx="30" cy="27" r="16" fill="#ffc21f"/></svg>', BOLT = '<svg viewBox="0 0 60 54" aria-hidden="true"><path d="M34 2L12 31H27L22 52L48 21H32Z" fill="#ffc94a"/></svg>', HANDY = '<svg viewBox="0 0 60 54" aria-hidden="true"><circle cx="30" cy="27" r="22" fill="none" stroke="#7dffb0" stroke-width="6"/><path d="M24 16L42 27L24 38Z" fill="#7dffb0"/></svg>';
function playsLeft(q) {
  if (V.over != null || V.scoring || !V.turn) return ''; const P = V.players[V.cur], cr = P.credits, tile = (icon, n, word, note, cls = '') => `<div class="left ${n ? '' : 'none'} ${cls}">${icon}<b>${n}</b><span>${word}${note ? `<small>${note}</small>` : ''}</span></div>`;
  const lim = cr.filter(k => k.max < 99 || k.base).map(k => { const b = k.base && V.bases.find(x => x.uid === k.base); return `1 only ${k.max < 99 ? 'with power ' + k.max + ' or less' : ''}${k.max < 99 && b ? ', ' : ''}${b ? 'at ' + esc(BASES[b.id].name) : ''}`; });
  const use = q && q.type === 'main' ? q.opts.filter(o => o.k === 'use').length : 0;
  return `<div class="lefts" role="group" aria-label="Still to play this turn" style="--p:${PC[P.i]}"><h3>${P.i === V.me ? 'You can still play' : esc(P.name) + ' can still play'}</h3><div>${tile(EGG, cr.length, 'crew', [...new Set(lim)].map(x => lim.length > 1 && lim.filter(y => y === x).length > 1 ? x.replace('1', lim.filter(y => y === x).length) : x).join('; '))}${tile(BOLT, P.stunts, P.stunts === 1 ? 'stunt' : 'stunts')}${use ? tile(HANDY, use, use === 1 ? 'ability' : 'abilities') : ''}</div></div>`;
}
const BUBBLE = ico('<path d="M4 6H28V22H15L8 28V22H4Z"/><path d="M10 12H22M10 16.500H18"/>'), HORN = ico('<path d="M4 12H9L17 6V26L9 20H4Z"/><path d="M22 11Q25 16 22 21M26 8Q31 16 26 24"/>'), HUSH = ico('<path d="M4 12H9L17 6V26L9 20H4Z"/><path d="M22 12L30 20M30 12L22 20"/>');
function tauntMenu() {
  const f = V.players[V.me].factions; return `<div class="taunts" role="menu" aria-label="Taunts">${[...COMMON, ...f].map(k => `<button role="menuitem" data-do="taunt" data-k="${k}">${TAUNTS[k].label ? `<b>${TAUNTS[k].label}</b>` : `<b class="fx" style="--c:${FACTIONS[k].c}">${iconFor(k)}${esc(FACTIONS[k].name)}</b>`}<span>${esc(TAUNTS[k].text)}</span></button>`).join('')}</div>`;
}
const loadMutes = () => { const m = store.get('mutes'); mutes = new Set(m && lob && m.code === lob.code ? m.list : []); };
const says = document.createElement('div'); says.id = 'says'; document.body.append(says);
function heard(m) { // someone taunts: a bubble under their name, and their voice, unless I muted them
  if (!V || !V.players[m.p] || !mayTaunt(m.k, V.players[m.p].factions) || mutes.has(m.p)) return; const at = document.querySelector(`[data-player="${m.p}"]`); if (!at) return;
  const old = says.querySelector(`[data-p="${m.p}"]`); if (old) old.remove(); const b = document.createElement('div'), r = at.getBoundingClientRect(); b.className = 'bubble'; b.dataset.p = m.p; b.style.setProperty('--p', PC[m.p]); b.setAttribute('role', 'status'); b.textContent = TAUNTS[m.k].text; says.append(b);
  const x = Math.max(8, Math.min(r.left + 14, innerWidth - b.offsetWidth - 8)); b.style.left = x + 'px'; b.style.top = r.bottom + 12 + 'px'; b.style.setProperty('--tail', Math.max(10, Math.min(b.offsetWidth - 30, r.left + 26 - x)) + 'px'); setTimeout(() => b.remove(), 4200);
  speak(m.k, V.players[m.p].factions[0]);
}
// Hero Power: a bottle cap you can pop once a turn.
const heroOpts = q => q && q.type === 'main' ? q.opts.map((o, i) => [o, i]).filter(x => x[0].k === 'hero') : [];
function heroPower(q) {
  if (V.over != null || V.scoring || !V.turn || V.cur !== V.me) return ''; const o = heroOpts(q), P = V.players[V.me];
  const why = V.powered ? 'Used this turn' : P.hang + HERO > HANG_MAX ? 'Too hungover' : q && q.type === 'main' && !P.credits.length && !P.stunts ? 'No play to give up' : `Draw 1 card, costs ${P.credits.length && P.stunts ? 'a crew or stunt' : P.credits.length ? 'your crew' : 'your stunt'}`;
  return `<div class="heropow ${o.length ? '' : 'off'}"><button class="cap" data-do="hero" ${o.length ? '' : 'disabled'} title="Hero Power: draw 1 card for ${HERO} hangover and one crew or stunt play, once a turn" aria-label="Hero Power, ${HERO} hangover. ${why}.">${CAP}<b>${HERO}</b></button><span>Hero Power<small>${why}</small></span></div>`;
}
function heroAsk() {
  const o = heroOpts(myReq()); if (o.length < 2) return o.length && answer([o[0][1]]); const h = Math.min(HANG_MAX, V.players[V.me].hang + HERO);
  modal(`<h2>Hero Power</h2><p>Draw 1 card. You go to ${h} hangover. ${feel(h)}.</p><p><b>Which play do you give up this turn?</b></p><div class="row">${o.map(([x, i]) => `<button class="main" data-do="use" data-a="${i}">${x.what === 'crew' ? 'A crew' : 'A stunt'}</button>`).join('')}<button class="ghost" data-do="close">Never mind</button></div>`);
}
// Card and base names in the log can be pointed at (or tapped) to read them.
const NAMES = new Map([...Object.entries(CARDS), ...Object.entries(BASES)].map(([id, d]) => [esc(d.name), id]));
const NAME_RE = new RegExp('(^|[^\\p{L}\\d])(' + [...NAMES.keys()].sort((a, b) => b.length - a.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?![\\p{L}\\d])', 'gu');
const linked = t => esc(t).replace(NAME_RE, (_, x, n) => `${x}<button class="cn" data-do="seen" data-id="${NAMES.get(n)}">${n}</button>`);
const logLines = () => V.log.slice(-60).reverse().map(l => `<li class="${l.text.startsWith('\u2014') ? 'turn' : ''}">${linked(l.text)}</li>`).join('');
const peek = () => { const id = focusCard && focusCard.id; return id && cardDef(id) ? bigCard(id, focusCard.pow) + whyBox(focusCard) : ''; };
function results() {
  const o = [...V.players].sort((a, b) => (b.i === V.over) - (a.i === V.over) || b.score - a.score);
  modal(`<h2>${V.over === V.me ? 'You win!' : esc(V.players[V.over].name) + ' wins!'}</h2><div class="final">${o.map(P => `<div class="srow" style="--p:${PC[P.i]}"><span>${esc(P.name)}</span><em>${P.factions.map(f => esc(FACTIONS[f].name)).join(' + ')}</em><b>${P.score}</b></div>`).join('')}</div>${earned.g && earned.g === V.g ? `<h3>Achievements from this game</h3><ul class="feats">${earned.l.map(({ f, level }) => `<li class="feat got" data-feat="${f.id}">${badge(f, level)}<div><h4>${esc(f.name)}</h4><p>${esc(featText(f, f.at[level - 1]))}</p></div>${pips(f, level)}</li>`).join('')}</ul>` : ''}<div class="row">${lob && lob.me === 0 ? `<button class="main" data-do="again">Play again</button>` : `<p class="hint">The host can start another game.</p>`}<button class="ghost" data-do="quit">Leave table</button></div>`);
}

// ---------- drawing, with cards sliding from where they were
let shownOver = false;
function draw() {
  const app = $('#app'), old = {}; const keep = document.activeElement, kid = keep && keep.id, val = kid && keep.value;
  const scroll = {}; for (const s of ['aside .log', '.striprow', '.hand', '.bases', '.pickcards', '.draft']) { const el = $(s); if (el) scroll[s] = [el.scrollLeft, el.scrollTop]; }
  const rowsTop = [...document.querySelectorAll('.base')].map(b => [b.dataset.uid, b.scrollTop]);
  app.querySelectorAll('.mini[data-uid],.hc[data-uid]').forEach(x => { old[x.dataset.uid] = x.getBoundingClientRect(); });
  document.body.dataset.at = !lob ? 'home' : !V ? 'lobby' : !V.ready ? 'draft' : 'table';
  app.innerHTML = !lob ? (link ? `<main class="lobby"><h1>Knocking\u2026</h1><p class="hint">${linkState || 'Looking for that table\u2026'}</p><button class="ghost" data-do="quit">Cancel</button></main>` : home()) : !V ? lobby() : !V.ready ? draft() : table();
  for (const s in scroll) { const el = $(s); if (el) [el.scrollLeft, el.scrollTop] = scroll[s]; }
  for (const [u, y] of rowsTop) { const el = document.querySelector(`.base[data-uid="${u}"]`); if (el) el.scrollTop = y; }
  if (kid && $('#' + kid) && val !== undefined) { $('#' + kid).value = val; $('#' + kid).focus(); }
  if (!calm.matches) app.querySelectorAll('.mini[data-uid],.hc[data-uid]').forEach(x => {
    const a = old[x.dataset.uid], b = x.getBoundingClientRect();
    if (!a) { if (Object.keys(old).length) x.animate([{ transform: 'translateY(-24px) scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'ease-out' }); return; }
    const dx = a.left - b.left, dy = a.top - b.top; if (Math.abs(dx) + Math.abs(dy) > 6) x.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.2,.8,.2,1)' });
  });
  if (!V || V.over != null) tip(null);
  if (V && V.over != null && !shownOver) { shownOver = true; setTimeout(() => V && V.over != null && results(), 900); } if (!V || V.over == null) shownOver = false;
}

// ---------- input
const saveName = () => { const n = $('#name') ? $('#name').value : store.get('name'); store.set('name', n || ''); return n; };
const go = (l) => { notice = ''; link = l; draw(); };
const DO = {
  rules: () => modal(RULES, 'wide'), cards: () => { gallery(); won(Feats.did('gallery')); }, gal: d => gallery(d.f), close: closeModal, mute: () => { Sound.toggle(); draw(); }, hear: d => hearAce(d.id),
  host: () => { const n = saveName(); link = new Host(onMsg, true); notice = ''; link.start(n); },
  solo: () => { const n = saveName(); link = new Host(onMsg, false); notice = ''; link.start(n); link.addBot(); },
  resume: () => { const s = store.get('save'); link = new Host(onMsg, s.online); notice = ''; link.resume(s); },
  rejoin: () => { const l = store.get('last'); token = l.token; try { sessionStorage.setItem('hungover-token', token); } catch {} go(new Guest(onMsg, l.code, l.name)); },
  set: d => link.pickSet(d.k), bot: () => link.addBot(), kick: d => link.kick(+d.i), begin: () => link.begin(), again: () => { closeModal(); link.again(); }, stand: d => link.standIn(+d.i),
  quit: () => { quit(); draw(); }, quitask: () => modal(`<h2>Leave the table?</h2><p>${lob.me === 0 ? 'You are the host. The game stops for everyone until you carry on from the start screen.' : 'The computer will play for you. You can rejoin from the start screen.'}</p><div class="row"><button class="main" data-do="quit">Leave</button><button class="ghost" data-do="close">Stay</button></div>`),
  copy: (d, el) => { const ok = () => { el.textContent = 'Copied'; }; try { navigator.clipboard.writeText(d.text).then(ok, () => modal(`<h2>Copy this</h2><p class="copytext">${esc(d.text)}</p>`)); } catch { modal(`<h2>Copy this</h2><p class="copytext">${esc(d.text)}</p>`); } },
  ans: d => answer([+d.a]), done: () => answer([...picked]), none: () => answer([]), hide: () => { hidden = true; draw(); }, show: () => { hidden = false; draw(); }, unsel: () => { sel = null; draw(); }, results, log: () => modal(`<h2>What happened</h2><ol class="log">${logLines()}</ol>`),
  pick: d => { const q = myReq(), i = +d.a; if (!q) return; if (q.max === 1) picked = picked[0] === i ? [] : [i]; else if (picked.includes(i)) picked = picked.filter(x => x !== i); else if (picked.length < q.max) picked.push(i); draw(); },
  hand: d => { const u = +d.uid, q = myReq(); focusCard = { id: d.id }; if (!q || q.type !== 'main') { if (narrow()) modal(bigCard(d.id), 'one'); else draw(); return; } sel = sel === u ? null : u; draw(); },
  feats: d => featPage(d.k), history: history_, seen: (d, el) => { focusCard = { id: d.id }; if (narrow()) modal(bigCard(d.id) + (el.closest('.log') ? '<div class="row"><button class="main" data-do="log">Back to the log</button></div>' : ''), 'one'); else if (el.closest('.log')) tip(el); else $('#peek').innerHTML = peek(); },
  look: d => { focusCard = { id: d.id }; if (narrow()) modal(baseCard(d.id), 'one'); else $('#peek').innerHTML = peek(); },
  base: d => { const t = targets(), i = t.base[d.uid]; if (i !== undefined) answer([i]); },
  crew: d => {
    const u = +d.uid, t = targets(), q = myReq(), i = t.crew[u];
    if (i !== undefined) { if (q.type === 'main' || q.max === 1) return answer([i]); picked = picked.includes(i) ? picked.filter(x => x !== i) : picked.length < q.max ? [...picked, i] : picked; return draw(); }
    const all = V.bases.flatMap(b => [...b.crew, ...b.stunts]), c = all.find(x => x.uid === u); if (!c) return;
    if (ACES[c.id]) { hearAce(c.id, u); if (c.id === 'rexina') won(Feats.did('roar'), V.g); }
    const use = t.use[u];
    if (use !== undefined && !sel) return modal(`${bigCard(c.id, c.pow)}${whyBox(c)}<div class="row"><button class="main" data-do="use" data-a="${use}">Use ability</button><button class="ghost" data-do="close">Not now</button></div>`, 'one');
    focusCard = c; if (narrow() && c.id !== 'rexina') modal(bigCard(c.id, c.pow) + whyBox(c) + (c.att || []).map(a => bigCard(a.id)).join(''), 'one'); else $('#peek').innerHTML = peek();
  },
  taunts: () => { tauntOpen = !tauntOpen; draw(); if (tauntOpen) { const b = $('.taunts button'); if (b) b.focus({ preventScroll: true }); } },
  taunt: d => { tauntOpen = false; draw(); if (Date.now() - tauntAt < 3100) return; tauntAt = Date.now(); link.send({ t: 'taunt', k: d.k }); won(Feats.did('taunt'), V && V.g); const b = () => $('.say[data-do=taunts]'); if (b()) b().classList.add('wait'); setTimeout(() => { if (b()) b().classList.remove('wait'); }, 3100); },
  hush: d => { const i = +d.i; if (mutes.has(i)) mutes.delete(i); else { mutes.add(i); const b = says.querySelector(`[data-p="${i}"]`); if (b) { b.remove(); try { speechSynthesis.cancel(); } catch {} } } store.set('mutes', { code: lob.code, list: [...mutes] }); draw(); },
  hero: heroAsk, use: d => { closeModal(); answer([+d.a]); },
  mydeck: () => { const l = V.pile || [], n = {}; for (const c of l) n[c] = (n[c] || 0) + 1; modal(`<h2>Your draw pile (${l.length})</h2><p class="hint">In alphabetical order, not in the order you will draw them. Only you can see this. When the pile runs out, your discard pile is shuffled into a new one.</p><div class="gal">${Object.keys(n).map(c => `<div class="copies">${bigCard(c)}<small>${n[c] === 1 ? '1 left' : n[c] + ' left'}</small></div>`).join('') || '<p class="hint">Empty.</p>'}</div>`, 'wide'); },
  mydiscard: () => { const l = V.players[V.me].discard; modal(`<h2>Your discard pile (${l.length})</h2><p class="hint">Newest first.</p><div class="gal">${[...l].reverse().map(c => bigCard(c)).join('') || '<p class="hint">Empty.</p>'}</div>`, 'wide'); },
  player: d => { const P = V.players[+d.i]; modal(`<h2>${esc(P.name)}</h2><p>${P.score} points, ${P.hand} cards in hand, ${P.deck} in deck. ${P.hang} hangover. ${feel(P.hang)}.</p><p>${P.factions.map(f => esc(FACTIONS[f].name)).join(' and ')}</p><h3>Discard pile (${P.discard.length})</h3><div class="gal">${[...P.discard].reverse().map(c => bigCard(c)).join('') || '<p class="hint">Empty.</p>'}</div>`, 'wide'); },
};
const narrow = () => matchMedia('(max-width: 1099px)').matches;
document.addEventListener('click', ev => {
  if (dragged) return; Sound.wake(); if (ev.target.id === 'modal') return closeModal();
  if (tauntOpen && !ev.target.closest('.taunts,.say')) { tauntOpen = false; draw(); return; } const el = ev.target.closest('[data-do]'); if (!el || el.disabled) return; const f = DO[el.dataset.do]; if (f) f(el.dataset, el);
});
document.addEventListener('submit', ev => { ev.preventDefault(); if (ev.target.id !== 'joinf') return; const c = $('#code').value.toUpperCase().replace(/[^A-Z]/g, ''); if (c.length !== 5) { saveName(); notice = 'A table code has five letters.'; return draw(); } const n = saveName(); go(new Guest(onMsg, c, n)); });
// Pointing at a card shows it large: over the side panel, or beside a name in the log.
const tipBox = document.createElement('div'); tipBox.id = 'tip'; document.body.append(tipBox);
function tip(el) {
  if (!el) { tipBox.innerHTML = ''; return; } tipBox.innerHTML = bigCard(el.dataset.id); const r = el.getBoundingClientRect(), a = (el.closest('.log') || el).getBoundingClientRect(), w = tipBox.offsetWidth, h = tipBox.offsetHeight;
  tipBox.style.left = Math.max(8, a.left - w - 12) + 'px'; tipBox.style.top = Math.max(8, Math.min(innerHeight - h - 8, r.top + r.height / 2 - h / 2)) + 'px';
}
function point(target) {
  if (!V || narrow() || drag) return tip(null); const el = target.closest('[data-id]'), at = el && el.closest('.log'); tip(at ? el : null);
  const ok = el && !at && el.closest('.table') && !el.closest('aside'), c = ok && V.bases.flatMap(b => b.crew).find(x => x.uid === +el.dataset.uid), held = sel && V.hand.find(x => x.uid === sel), next = ok ? c || { id: el.dataset.id } : held ? { id: held.id } : null;
  if ((focusCard && focusCard.id + (focusCard.uid || '')) === (next && next.id + (next.uid || ''))) return; focusCard = next; const pk = $('#peek'); if (pk) pk.innerHTML = peek();
}
document.addEventListener('pointerover', ev => { if (ev.pointerType === 'mouse') point(ev.target); });
document.addEventListener('focusin', ev => { if (ev.target.matches('.cn:focus-visible')) tip(ev.target); }); document.addEventListener('focusout', ev => { if (ev.target.matches('.cn')) tip(null); });
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') { if (drag) endDrag(false); else if ($('#modal').className) closeModal(); else if (tauntOpen) { tauntOpen = false; draw(); } else if (sel) { sel = null; draw(); } } });

// ---------- dragging a card from the hand. The page is redrawn while dragging, so the pointer is held by #app, which stays.
let press = null, dragged = false;
document.addEventListener('dragstart', ev => ev.preventDefault());
document.addEventListener('pointerdown', ev => {
  if (drag || !ev.isPrimary || ev.button) return; const el = ev.target.closest('.hc'), q = myReq(); press = null; if (!el || !q || q.type !== 'main') return;
  const r = el.getBoundingClientRect(); press = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, uid: +el.dataset.uid, card: el.dataset.id, touch: ev.pointerType !== 'mouse', gx: ev.clientX - r.left, gy: ev.clientY - r.top };
});
document.addEventListener('pointermove', ev => {
  if (press && ev.pointerId === press.id && !drag) { if (Math.hypot(ev.clientX - press.x, ev.clientY - press.y) > 8) { const q = press; press = null; startDrag(q, ev); } }
  if (drag && ev.pointerId === drag.pid) { ev.preventDefault(); drag.x = ev.clientX; drag.y = ev.clientY; moveDrag(); }
});
document.addEventListener('pointerup', ev => { press = null; if (drag && ev.pointerId === drag.pid) { drag.x = ev.clientX; drag.y = ev.clientY; endDrag(true); } });
document.addEventListener('pointercancel', ev => { press = null; if (drag && ev.pointerId === drag.pid) endDrag(false); });
addEventListener('blur', () => { press = null; endDrag(false); });
function startDrag(q, ev) {
  const q0 = myReq(), was = sel; if (!q0) return; sel = q.uid; const t = targets(), d = CARDS[q.card]; if (!t.hand.has(q.uid)) { if (was !== sel) draw(); dragged = true; setTimeout(() => { dragged = false; }, 400); return; }
  const aim = (q0.opts.find(o => o.uid === q.uid) || {}).aims, ghost = document.createElement('div'); ghost.className = 'dragcard'; ghost.innerHTML = bigCard(q.card); document.body.append(ghost);
  drag = { pid: q.id, uid: q.uid, id: q.card, free: t.now !== undefined && !aim, aim, touch: q.touch, gx: q.gx, gy: q.gy, x: ev.clientX, y: ev.clientY, ghost }; focusCard = { id: q.card };
  try { $('#app').setPointerCapture(q.id); } catch {} document.body.classList.add('dragging'); draw(); moveDrag();
  const bases = () => $('.bases'); drag.timer = setInterval(() => { const b = bases(); if (!b || !drag) return; const r = b.getBoundingClientRect(), m = 30; if (drag.y > r.bottom || drag.y < r.top) return; const v = drag.x < r.left + m ? -14 : drag.x > r.right - m && drag.x < r.right + m ? 14 : 0; if (!v) { drag.edge = 0; return; } drag.edge = (drag.edge || 0) + 1; if (drag.edge > 18) { b.scrollLeft += v; moveDrag(); } }, 16);
}
function dropAt() { // what the card would land on: an answer, and the thing to light up
  const el = document.elementFromPoint(drag.x, drag.y), t = targets(); if (!el || !t.hand.has(drag.uid)) return null;
  const b = el.closest('.base'), c = el.closest('.mini');
  if (drag.free) { const m = el.closest('.mid'); return m && { a: t.now, el: m }; }
  if (drag.aim) return b && drag.aim.includes(b.dataset.uid) ? { a: t.now, el: b, aim: b.dataset.uid } : null;
  if (c && t.crew[c.dataset.uid] !== undefined) return { a: t.crew[c.dataset.uid], el: c };
  return b && t.base[b.dataset.uid] !== undefined ? { a: t.base[b.dataset.uid], el: b } : null;
}
function moveDrag() {
  const g = drag.ghost, w = g.offsetWidth, h = g.offsetHeight; g.style.transform = `translate(${drag.x - (drag.touch ? w / 2 : drag.gx)}px, ${drag.y - (drag.touch ? h * .85 : drag.gy)}px) rotate(3deg)`;
  const o = dropAt(); document.querySelectorAll('.over').forEach(x => { if (!o || x !== o.el) x.classList.remove('over'); }); if (o) o.el.classList.add('over'); g.classList.toggle('ok', !!o);
}
function endDrag(drop) {
  if (!drag) return; const d = drag, o = drop ? dropAt() : null; clearInterval(d.timer); drag = null; sel = null; document.body.classList.remove('dragging'); try { $('#app').releasePointerCapture(d.pid); } catch {}
  dragged = true; setTimeout(() => { dragged = false; }, 0);
  if (o) { d.ghost.remove(); if (o.aim) dropAim = { base: o.aim, until: Date.now() + 9000 }; return answer([o.a]); }
  if (V) draw(); const home = document.querySelector(`.hc[data-uid="${d.uid}"]`); if (!home || calm.matches) return d.ghost.remove();
  const r = home.getBoundingClientRect(); home.style.opacity = 0; d.ghost.animate([{ transform: d.ghost.style.transform }, { transform: `translate(${r.left}px, ${r.top}px)` }], { duration: 200, easing: 'ease-out' }).finished.catch(() => {}).then(() => { d.ghost.remove(); home.style.opacity = ''; });
}
addEventListener('hashchange', () => { if (!link) draw(); });
addEventListener('beforeunload', ev => { if (link instanceof Host && link.online && link.game && link.game.over == null) { ev.preventDefault(); ev.returnValue = ''; } });
draw();
