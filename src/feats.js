// Achievements. The first half watches the rules engine and keeps a tally for each player; it only counts, so it can't change a game,
// and a replayed (saved) game gives the same tally again. The second half adds the tallies up in the player's own browser.
const FEAT_GOALS = { fast: 6, runaway: 8, comeback: 6, shutout: 2 };
const tallyOf = (g, p) => (g.tally ||= g.players.map(() => ({ c: {}, m: {}, cards: {}, bases: {} })))[p];
(() => {
  const E = Game.prototype, old = {}; for (const k of ['played', 'pull', 'playCrew', 'playStunt', 'gain', 'push', 'destroy', 'move', 'draw', 'discard', 'sendHome', 'points', 'wake', 'beat', 'ask', 'view']) old[k] = E[k];
  const add = (g, p, k, n = 1) => { const c = tallyOf(g, p).c; c[k] = (c[k] || 0) + n; };
  const top = (g, p, k, n) => { const m = tallyOf(g, p).m; if (n > (m[k] || 0)) m[k] = n; };
  const has = (g, p, f) => g.players[p].factions.includes(f);
  const mem = (g, p) => (g.featMem ||= g.players.map(() => ({ turns: 0, behind: 0, crew: 0, stunts: 0, pts: 0, won: 0, uids: new Set(), hero: -1 })))[p];
  const actor = g => { const c = g.cause && g.cause.uid && g.cards[g.cause.uid]; return c ? c.ctrl : g.acting ? g.acting[g.acting.length - 1] : undefined; }; // whose card is doing this
  const trick = (g, by, n) => { if (g.cause && CARDS[g.cause.id] && CARDS[g.cause.id].f === 'shoppers') add(g, by, 'f_shoppers', n); };
  const acting = k => async function (p, ...a) { (this.acting ||= []).push(p); try { return await old[k].call(this, p, ...a); } finally { this.acting.pop(); } };
  E.playCrew = acting('playCrew'); E.playStunt = acting('playStunt');
  E.pull = function (uid) { return this.pulled = old.pull.call(this, uid); };
  E.played = function (p, c, where) {
    const d = this.def(c), t = tallyOf(this, p), m = mem(this, p), crew = d.kind === 'crew'; t.cards[c.id] = (t.cards[c.id] || 0) + 1; add(this, p, crew ? 'crew' : 'stunts');
    if (this.scoring) { add(this, p, 'ambush'); (this.ambushers ||= new Set()).add(p); }
    if (p === this.cur) { crew ? top(this, p, 'crewTurn', ++m.crew) : top(this, p, 'stuntTurn', ++m.stunts); if (!crew && has(this, p, 'adjuncts')) top(this, p, 'f_adjuncts', m.stunts); }
    if (crew && this.pulled === 'discard') { add(this, p, 'undead'); if (has(this, p, 'brunch')) add(this, p, 'f_brunch'); }
    if (m.uids.has(c.uid) && has(this, p, 'specials')) add(this, p, 'f_specials'); m.uids.add(c.uid);
    return old.played.call(this, p, c, where);
  };
  E.gain = function (p, n) {
    const was = this.players[p].hang, by = actor(this); old.gain.call(this, p, n); const k = this.players[p].hang - was; if (k <= 0) return; add(this, p, 'hang', k); top(this, p, 'peak', this.players[p].hang);
    if (by !== undefined && by !== p) { add(this, by, 'spite', k); if (has(this, by, 'loophole')) add(this, by, 'f_loophole', k); trick(this, by, 1); }
  };
  E.push = async function (...a) { this.pushing = (this.pushing || 0) + 1; try { return await old.push.apply(this, a); } finally { this.pushing--; } };
  E.destroy = async function (c, by, src) { const who = c.ctrl, r = await old.destroy.call(this, c, by, src); if (r && by != null) add(this, by, by === who ? 'ownKill' : 'kill'); return r; };
  E.move = async function (c, b, by, src) { const r = await old.move.call(this, c, b, by, src); if (r && by != null) { add(this, by, 'move'); if (has(this, by, 'tourists')) add(this, by, 'f_tourists'); } return r; };
  E.draw = function (p, n) { const k = old.draw.call(this, p, n); if (k && this.ready) add(this, p, 'draw', k); return k; };
  E.discard = function (p, uids) { const by = actor(this); old.discard.call(this, p, uids); if (uids.length && by !== undefined && by !== p) { add(this, by, 'raid', uids.length); if (has(this, by, 'bargain')) add(this, by, 'f_bargain', uids.length); trick(this, by, uids.length); } };
  E.sendHome = function (c, by, ...a) { const own = c.owner, r = old.sendHome.call(this, c, by, ...a); if (r && by != null && by !== own) add(this, by, 'evict'); return r; };
  E.points = function (p, n, why) { const was = this.players[p].score; old.points.call(this, p, n, why); const k = this.players[p].score - was, m = mem(this, p); if (k > 0) { add(this, p, 'pts', k); m.pts += k; top(this, p, 'turnPts', m.pts); } };
  E.wake = function (p) { if (this.players[p].hang >= 6) add(this, p, 'morning'); if (!this.players[p].hand.length) add(this, p, 'empty'); return old.wake.call(this, p); };
  function look(g) { // things that are true of the table at this moment
    for (const b of g.bases) {
      const n = {}, same = {}, st = {};
      for (const c of g.crewAt(b)) {
        const d = g.def(c), v = g.power(c), p = c.ctrl; n[p] = (n[p] || 0) + 1; top(g, p, 'power', v); if (d.f === 'gym') top(g, p, 'f_gym', v); if (d.f === 'houseplants') top(g, p, 'f_houseplants', v - d.power);
        const mine = c.att.filter(u => g.cards[u].ctrl === p).length; top(g, p, 'gear', mine); if (d.f === 'kongs') top(g, p, 'f_kongs', mine);
        if (d.f === 'knockoffs') { const k = p + c.id; same[k] = (same[k] || 0) + 1; top(g, p, 'f_knockoffs', same[k]); }
      }
      for (const p in n) { top(g, +p, 'gang', n[p]); if (has(g, p, 'appliances')) top(g, +p, 'f_appliances', n[p]); top(g, +p, 'strength', g.strength(+p, b)); }
    }
    for (const P of g.players) { top(g, P.i, 'hand', P.hand.length); if (has(g, P.i, 'teatime')) top(g, P.i, 'f_teatime', g.bases.reduce((s, b) => s + b.stunts.filter(u => g.cards[u].ctrl === P.i).length, 0)); }
  }
  const happened = {
    turn(g, d) { g.players.forEach(P => Object.assign(mem(g, P.i), { crew: 0, stunts: 0, pts: 0, won: 0, uids: new Set() })); mem(g, d.p).turns++; },
    push(g, d) { const m = mem(g, d.p); if (g.pushing) return add(g, d.p, 'push'); if (g.players[d.p].powered && m.hero !== g.turn) { m.hero = g.turn; add(g, d.p, 'hero'); } else add(g, d.p, 'round'); },
    full(g) { g.ambushers = new Set(); },
    score(g, d) {
      const b = g.base(d.base), l = d.rank, first = l.filter(x => x.place === 0);
      for (const x of l) if (x.place === 1) add(g, x.p, 'second');
      for (const { p, v, h } of first) {
        const t = tallyOf(g, p), m = mem(g, p), mine = g.mine(p, b), rest = l.filter(x => x.p !== p), next = Math.max(0, ...rest.map(x => x.v)); add(g, p, 'base'); t.bases[b.id] = (t.bases[b.id] || 0) + 1; top(g, p, 'twoWins', ++m.won);
        if (g.mixed(p, b)) add(g, p, 'mix'); if (g.cur !== p) add(g, p, 'away'); if (g.ambushers && g.ambushers.has(p)) { add(g, p, 'ambushWin'); if (has(g, p, 'janitors')) add(g, p, 'f_janitors'); }
        if (mine.some(c => c.owner !== p)) { add(g, p, 'borrowed'); if (has(g, p, 'haunts')) add(g, p, 'f_haunts'); }
        if (first.length > 1 || !rest.length) continue; // the rest needs a beaten rival
        if (v - next === 1) add(g, p, 'whisker'); if (rest.some(x => x.v === v && x.h > h)) add(g, p, 'clear'); if (mine.length === 1) add(g, p, 'solo'); top(g, p, 'clobber', v - next); if (mine.some(c => g.def(c).f === 'hussars')) top(g, p, 'f_hussars', v - next);
      }
      const best = Math.max(...g.players.map(P => P.score)); for (const P of g.players) { const m = mem(g, P.i); m.behind = Math.max(m.behind, best - P.score); }
    },
    over(g) {
      const w = g.over, n = g.players.length; if (w == null) return;
      for (const P of g.players) { add(g, P.i, 'game'); for (const f of P.factions) add(g, P.i, 'play_' + f); if (P.i !== w) { add(g, P.i, 'loss'); if (P.score >= WIN - 1) add(g, P.i, 'soClose'); } }
      const P = g.players[w], m = mem(g, w), c = tallyOf(g, w).c, gap = P.score - Math.max(...g.players.filter(q => q !== P).map(q => q.score)); add(g, w, 'win'); add(g, w, 'win' + n); for (const f of P.factions) add(g, w, 'win_' + f);
      if (!c.push && !c.hero && !c.round) add(g, w, 'clean'); if (P.hang >= 6) add(g, w, 'drunk'); if (g.duel) add(g, w, 'duel'); if (gap === 1) add(g, w, 'photo'); if (gap >= FEAT_GOALS.runaway) add(g, w, 'runaway'); if (m.behind >= FEAT_GOALS.comeback) add(g, w, 'comeback');
      if (m.turns <= FEAT_GOALS.fast) add(g, w, 'fast'); if (g.players.some(q => q.score <= FEAT_GOALS.shutout)) add(g, w, 'shutout'); if (P.score >= 20) add(g, w, 'twenty');
    },
  };
  E.beat = function (kind, d) { if (this.ready && kind !== 'deal') look(this); if (happened[kind]) happened[kind](this, d || {}); return old.beat.call(this, kind, d); };
  E.ask = function (p, r) { if (r.type === 'main') look(this); return old.ask.call(this, p, r); };
  E.view = function (p) { return { ...old.view.call(this, p), tally: p == null ? null : tallyOf(this, p) }; }; // each player gets only their own
})();

// ---------- the list
// src: 't.key' lifetime total, 'b.key' best in one game, 'n.cards' and so on: how many different ones. at: the goal of each star.
const FEAT_CATS = { nights: 'Nights out', table: 'Working the market', bases: 'Winning bases', hang: 'Hangover', wins: 'Winning in style', gangs: 'Factions', tricks: 'Faction tricks', odd: 'Odds and ends' };
const FEATS = [
  ['games', 'nights', 'stool', 'Regular', 'Finish {n}', 't.game', [1, 10, 50], 'game'], ['wins', 'nights', 'crown', 'Market Boss', 'Win {n}', 't.win', [1, 10, 50], 'game'], ['loss', 'nights', 'moon', 'There\u2019s Always Tomorrow', 'Lose a game', 't.loss', [1]],
  ['friend', 'nights', 'people', 'Bring a Friend', 'Finish {n} with at least one other real person', 't.friend', [1, 10, 30], 'online game'], ['beat', 'nights', 'horn', 'Bragging Rights', 'Win {n} against at least one real person', 't.beat', [1, 5, 20], 'online game'], ['full', 'nights', 'table', 'No Empty Stools', 'Finish an online game with four real people', 't.full', [1]],
  ['win2', 'nights', 'cards', 'Just the Two of Us', 'Win {n} with two players', 't.win2', [1, 5, 20], 'game'], ['win3', 'nights', 'three', 'Three\u2019s a Crowd', 'Win {n} with three players', 't.win3', [1, 5, 20], 'game'], ['win4', 'nights', 'lamp', 'Last One Standing', 'Win {n} with four players', 't.win4', [1, 5, 20], 'game'],
  ['crew', 'table', 'person', 'Now Hiring', 'Play {n} crew', 't.crew', [25, 150, 500]], ['stunts', 'table', 'bolt', 'Party Tricks', 'Play {n} stunts', 't.stunts', [25, 150, 500]], ['draw', 'table', 'cards', 'Deep Pockets', 'Draw {n} cards', 't.draw', [100, 500, 2000]], ['kill', 'table', 'skull', 'Bouncer', 'Destroy {n} rival crew', 't.kill', [5, 30, 100]],
  ['move', 'table', 'arrow', 'Move Along, Please', 'Move {n} crew between bases', 't.move', [10, 50, 200]], ['ambush', 'table', 'clock', 'Surprise!', 'Play {n} cards just before a base scores', 't.ambush', [3, 15, 60]], ['raid', 'table', 'hand', 'Sticky Fingers', 'Make rivals discard {n} cards', 't.raid', [5, 30, 100]], ['undead', 'table', 'skull', 'Not Dead Yet', 'Play {n} crew straight from a discard pile', 't.undead', [1, 10, 40]],
  ['crewturn', 'table', 'three', 'Group Booking', 'Play {n} crew in one turn', 'b.crewTurn', [2, 3, 4]], ['stuntturn', 'table', 'bolt', 'Showing Off', 'Play {n} stunts in one turn', 'b.stuntTurn', [2, 3, 5]], ['power', 'table', 'weight', 'Heavyweight', 'Have a crew with {n} power', 'b.power', [8, 11, 15]], ['gear', 'table', 'gear', 'Accessorised', 'Have two of your stunts on one of your crew', 'b.gear', [2]], ['hand', 'table', 'cards', 'Hands Full', 'Hold {n} cards', 'b.hand', [8, 10]],
  ['cards', 'table', 'book', 'Tried the Whole Menu', 'Play {n} different cards', 'n.cards', [25, 75, 'cards']],
  ['base', 'bases', 'flag', 'This Is My Spot', 'Come first at {n}', 't.base', [1, 25, 100], 'base'], ['points', 'bases', 'coin', 'Taking the Till', 'Gain {n} points', 't.pts', [25, 200, 750]], ['places', 'bases', 'map', 'Night Tour', 'Come first at {n} different bases', 'n.bases', [5, 16, 'bases']], ['mix', 'bases', 'mix', 'Good Mixer', 'Come first at {n} with crew from two factions', 't.mix', [1, 10, 50], 'base'],
  ['away', 'bases', 'moon', 'Paid While Sleeping', 'Come first at {n} on another player\u2019s turn', 't.away', [1, 10, 40], 'base'], ['whisker', 'bases', 'ruler', 'By a Whisker', 'Beat a rival at a base by exactly 1 power', 't.whisker', [1]], ['clear', 'bases', 'water', 'Clear Head', 'Win a tie at a base because you had less hangover', 't.clear', [1]], ['clobber', 'bases', 'weight', 'Landslide', 'Beat everyone at a base by {n} power', 'b.clobber', [8, 12, 18]],
  ['solo', 'bases', 'person', 'Table for One', 'Beat a rival at a base with only one crew there', 't.solo', [1]], ['double', 'bases', 'flag', 'Double Shift', 'Come first at two bases in one turn', 'b.twoWins', [2]], ['tip', 'bases', 'coin', 'Big Tipper', 'Gain {n} points in one turn', 'b.turnPts', [5, 7, 10]], ['strength', 'bases', 'three', 'Standing Room Only', 'Have {n} power at one base', 'b.strength', [15, 20, 28]], ['ambushwin', 'bases', 'clock', 'Just in Time', 'Come first at {n} where you played an Ambush card', 't.ambushWin', [1, 5, 20], 'base'], ['second', 'bases', 'coin', 'Second Is Fine', 'Come second at {n}', 't.second', [5, 25, 80], 'base'],
  ['push', 'hang', 'mug', 'One Too Many', 'Push {n}', 't.push', [5, 50, 200], 'card'], ['round', 'hang', 'mug', 'One More Round', 'Call one more round {n} times', 't.round', [3, 25, 100]], ['hero', 'hang', 'cap', 'Hero of the Night', 'Use Hero Power {n} times', 't.hero', [3, 25, 100]], ['eight', 'hang', 'mug', 'Filled to the Brim', 'Reach 8 hangover', 'b.peak', [8]], ['morning', 'hang', 'sun', 'The Morning After', 'Start {n} with 6 or more hangover', 't.morning', [1, 5, 25], 'turn'], ['spite', 'hang', 'bottle', 'This Round\u2019s on You', 'Give rivals {n} hangover', 't.spite', [5, 40, 150]],
  ['clean', 'hang', 'water', 'Just Water, Thanks', 'Win without pushing, Hero Power or one more round', 't.clean', [1]], ['drunk', 'hang', 'bottle', 'Still Standing', 'Win with 6 or more hangover', 't.drunk', [1]],
  ['comeback', 'wins', 'arrow', 'Second Wind', 'Win after being ' + FEAT_GOALS.comeback + ' or more points behind', 't.comeback', [1]], ['runaway', 'wins', 'crown', 'Closing Early', 'Win by ' + FEAT_GOALS.runaway + ' or more points', 't.runaway', [1]], ['photo', 'wins', 'ruler', 'Photo Finish', 'Win by exactly 1 point', 't.photo', [1]], ['duel', 'wins', 'clock', 'Extra Time', 'Win after being tied at the end', 't.duel', [1]],
  ['fast', 'wins', 'bolt', 'Quick Bite', 'Win in ' + FEAT_GOALS.fast + ' of your own turns or fewer', 't.fast', [1]], ['shutout', 'wins', 'lamp', 'Lights Out for Them', 'Win while a rival has ' + FEAT_GOALS.shutout + ' points or fewer', 't.shutout', [1]], ['twenty', 'wins', 'coin', 'Keep the Change', 'Win with 20 or more points', 't.twenty', [1]], ['soclose', 'wins', 'moon', 'So Close', 'Lose with 14 points or more', 't.soClose', [1]],
  ['tried', 'gangs', 'people', 'Friends Everywhere', 'Finish a game with {n} different factions', 'n.play', [4, 8, 'factions']], ['champion', 'gangs', 'crown', 'Everybody\u2019s Boss', 'Win with {n} different factions', 'n.win', [4, 8, 'factions']],
  ...Object.keys(FACTIONS).map(f => ['w_' + f, 'gangs', f, FACTIONS[f].name, 'Win {n} with ' + FACTIONS[f].name, 't.win_' + f, [1, 3, 10], 'game']),
  ...[['tourists', 'Moving Violation', 'move 10 crew in one game', 10], ['gym', 'Well Done, Not Rare', 'have a Grillosaur with 12 power', 12], ['janitors', 'Clean Getaway', 'play an Ambush card and come first at that base', 1], ['bargain', 'Everything Must Go', 'make rivals discard 4 cards in one game', 4], ['appliances', 'Fully Stocked', 'have 5 crew at one base', 5], ['loophole', 'Read the Small Print', 'give rivals 10 hangover in one game', 10], ['adjuncts', 'Sugar High', 'play 4 stunts in one turn', 4], ['brunch', 'Breakfast Is Served', 'play 3 crew from a discard pile in one game', 3],
    ['houseplants', 'Somebody Watered It', 'grow one of their crew 5 above its printed power', 5], ['haunts', 'Not My Body', 'come first at a base with a borrowed crew there', 1], ['teatime', 'Full Steam', 'have 3 of your stunts on bases at once', 3], ['hussars', 'Cavalry Charge', 'beat everyone by 10 power at a base with a Honey Hussar', 10], ['kongs', 'Extra Everything', 'have 3 of your stunts on one Smoothie Kong', 3], ['knockoffs', 'Spot the Difference', 'have two of the same Knock-Off at one base', 2], ['shoppers', 'Case Closed', 'hit rivals\u2019 cards or hangover 7 times in one game', 7], ['specials', 'Same Again, Please', 'play the same card twice in one turn', 1]]
    .map(([f, name, text, n]) => ['x_' + f, 'tricks', f, name, `With ${FACTIONS[f].name}: ${text}`, 'b.f_' + f, [n]]),
  ['taunt', 'odd', 'horn', 'Big Mouth', 'Taunt the table {n} times', 't.taunt', [1, 25, 100]], ['read', 'odd', 'book', 'Read the Menu', 'Look through the card gallery', 't.gallery', [1]],
  ['roar', 'odd', 'gym', 'Long Live the King', 'Make King Char roar during a game by clicking him', 't.roar', [1], '', 1], ['late', 'odd', 'moon', 'The Real 3 A.M. Crowd', 'Finish a game between midnight and four in the morning', 't.late', [1], '', 1], ['oops', 'odd', 'skull', 'Friendly Fire', 'Destroy your own crew', 't.ownKill', [1], '', 1], ['empty', 'odd', 'hand', 'Empty Pockets', 'Start a turn with no cards in hand', 't.empty', [1], '', 1],
].map(([id, cat, icon, name, text, src, at, unit, secret]) => ({ id, cat, icon, name, text, src, unit, secret: !!secret, at: at.map(n => ({ cards: Object.keys(CARDS).length, bases: Object.keys(BASES).length, factions: Object.keys(FACTIONS).length })[n] || n) }));
const FEAT_STARS = FEATS.reduce((s, f) => s + f.at.length, 0);
const RANKS = [[0, 'Passer-by'], [5, 'Window Shopper'], [15, 'Bar Regular'], [35, 'Stallholder'], [60, 'Night Manager'], [90, 'Market Boss'], [120, 'Owner of the Night'], [FEAT_STARS, 'Legend of the Market']];

// ---------- this player's progress, kept in this browser
const Feats = (() => {
  let mem = null; const obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
  // read again every time: another tab may have added to it
  const load = () => { const s = obj(store.get('feats') || mem); return { tot: obj(s.tot), best: obj(s.best), cards: obj(s.cards), bases: obj(s.bases), done: obj(s.done), games: Array.isArray(s.games) ? s.games : [] }; };
  const keep = s => { mem = s; store.set('feats', s); };
  const count = (s, f) => { const [a, k] = [f.src[0], f.src.slice(2)]; if (a === 't') return s.tot[k] || 0; if (a === 'b') return s.best[k] || 0; if (k === 'cards') return Object.keys(s.cards).filter(c => CARDS[c]).length; if (k === 'bases') return Object.keys(s.bases).filter(b => BASES[b]).length; return Object.keys(FACTIONS).filter(x => s.tot[k + '_' + x]).length; };
  const level = (s, f) => (Array.isArray(s.done[f.id]) ? s.done[f.id] : []).length;
  function check(s) { const out = []; for (const f of FEATS) { const n = count(s, f), had = level(s, f), now = f.at.filter(x => n >= x).length; if (now > had) { s.done[f.id] = [...(s.done[f.id] || []), ...Array(now - had).fill(Date.now())]; out.push({ f, level: now }); } } keep(s); return out; }
  return {
    // The host sends the whole tally of the game every time, so only what is new since the last one is added. key: this game and seat.
    take(key, t, extra = {}) {
      if (!key || !t || !t.c) return []; const s = load(), now = JSON.stringify(t); let g = s.games.find(x => x.key === key); if (g && g.raw === now) return [];
      if (!g) { g = { key, t: {} }; s.games = [...s.games.slice(-3), g]; } const was = obj(g.t), c = { ...t.c, ...(t.c.game ? extra : {}) };
      const grow = (to, from, before) => { for (const k in from) { const d = from[k] - (obj(before)[k] || 0); if (d > 0) to[k] = (to[k] || 0) + d; } };
      grow(s.tot, c, was.c); grow(s.cards, obj(t.cards), was.cards); grow(s.bases, obj(t.bases), was.bases);
      for (const o of [c, obj(t.m)]) for (const k in o) if (o[k] > (s.best[k] || 0)) s.best[k] = o[k];
      const most = (a, b) => { const o = { ...obj(a) }; for (const k in b) o[k] = Math.max(o[k] || 0, b[k]); return o; }; g.t = { c: most(was.c, c), cards: most(was.cards, obj(t.cards)), bases: most(was.bases, obj(t.bases)) }; g.raw = now; return check(s);
    },
    did(k) { const s = load(); s.tot[k] = (s.tot[k] || 0) + 1; return check(s); },
    all() { const s = load(); return FEATS.map(f => ({ f, n: count(s, f), level: level(s, f), when: (s.done[f.id] || [])[level(s, f) - 1] })); },
    stars() { const s = load(); return FEATS.reduce((n, f) => n + Math.min(f.at.length, level(s, f)), 0); },
  };
})();
const featText = (f, n) => (n === 1 ? f.text.replace('{n} times', 'once') : f.text).replace('{n}', f.unit ? (n === 1 ? (/^[aeiou]/.test(f.unit) ? 'an ' : 'a ') + f.unit : `${n} ${f.unit}s`) : n);
