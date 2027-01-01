// Hungover rules engine. The whole game is a deterministic function of (seed, players, answers):
// every choice goes through g.ask(), so a saved list of answers can rebuild any game.
const WIN = 15, HAND_MAX = 10, SAUCE = 2, HANG_MAX = 8, ROUND = 3, SLEEP = 3, HERO = 3;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Game {
  // players: [{name, factions:[a,b]}]; io: {ask(p, req) -> Promise<number[]>, beat(kind, data) -> Promise}
  constructor(seed, players, io, answers = [], sets = ['core']) {
    this.sets = sets; this.nextBase = null;
    this.rand = rng(seed); this.io = io; this.answers = answers; this.cursor = 0;
    this.cards = {}; this.uid = 1; this.log = []; this.plays = []; this.turn = 0; this.cur = 0; this.over = null; this.duel = null;
    this.stats = { stunts: 0 }; this.asking = null; this.scoring = null; this.dead = false;
    this.players = players.map((p, i) => ({ i, name: p.name, factions: p.factions ? [...p.factions] : [], score: 0, hand: [], deck: [], discard: [], credits: [], stunts: 0, hang: 0 }));
    this.bases = []; this.baseDeck = []; this.baseDiscard = []; this.first = Math.floor(this.rand() * players.length);
  }
  // snake draft: once round the table, then back the other way
  async draft() {
    const n = this.players.length, order = Array.from({ length: n }, (_, k) => (this.first + k) % n);
    this.cur = this.first; await this.beat('first', { p: this.first });
    for (const p of [...order, ...[...order].reverse()]) {
      if (this.players[p].factions.length > 1) continue;
      const taken = this.players.flatMap(q => q.factions); this.cur = p;
      const [o] = await this.ask(p, { type: 'draft', title: 'Pick a faction', opts: Object.keys(FACTIONS).filter(f => !taken.includes(f) && this.sets.includes(FACTIONS[f].set || 'core')).map(id => ({ k: 'faction', id })) });
      this.players[p].factions.push(o.id); this.say(`${this.pn(p)} picks ${FACTIONS[o.id].name}.`); await this.beat('draft');
    }
  }
  async setup() {
    for (const p of this.players) {
      for (const f of p.factions) for (const [id, d] of Object.entries(CARDS)) if (d.f === f)
        for (let k = 0; k < d.n; k++) { const c = { uid: this.uid++, id, owner: p.i, ctrl: p.i }; this.reset(c); this.cards[c.uid] = c; p.deck.push(c.uid); }
      this.shuffle(p.deck); this.draw(p.i, 5);
    }
    const all = this.players.flatMap(p => p.factions);
    this.baseDeck = this.shuffle(Object.keys(BASES).filter(id => all.includes(BASES[id].f)));
    for (let i = 0; i <= this.players.length; i++) this.bases.push(this.newBase());
    this.log = []; this.cur = this.first; this.ready = true;
    const again = p => { p.deck.push(...p.hand); p.hand = []; this.shuffle(p.deck); this.draw(p.i, 5); };
    if (this.io.mulligan === false) { // a saved game from before 2027-01-01, when only a hand without crew could be swapped
      for (const p of this.players) if (!p.hand.some(u => this.def(this.cards[u]).kind === 'crew') && await this.yes(p.i, 'No crew in your opening hand. Shuffle it back and draw five new cards?')) again(p);
      return;
    }
    for (const i of [this.first, ...this.others(this.first)]) { // one free mulligan each, whatever is in the hand
      const p = this.players[i], swap = await this.choose(i, 'Keep your opening hand?', ['Keep this hand', 'Swap all five cards'], 'mulligan') === 1;
      this.say(`${p.name} ${swap ? 'swaps their opening hand' : 'keeps their opening hand'}.`); if (swap) again(p); await this.beat('draft');
    }
  }
  // ---------- helpers
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  newBase(id) { // id: a chosen base that has already scored
    if (id && this.baseDiscard.includes(id)) { this.baseDiscard.splice(this.baseDiscard.indexOf(id), 1); return { uid: 'b' + this.uid++, id, crew: [], stunts: [] }; }
    if (!this.baseDeck.length) { this.baseDeck = this.shuffle(this.baseDiscard); this.baseDiscard = []; }
    return { uid: 'b' + this.uid++, id: this.baseDeck.pop(), crew: [], stunts: [] };
  }
  reset(c) { c.tok = 0; c.temp = 0; c.mods = []; c.att = []; c.at = null; c.on = null; c.used = -1; c.steam = 0; c.ctrl = c.owner; }
  def(c) { return CARDS[c.id]; }
  bdef(b) { return BASES[b.id]; }
  nm(c) { return this.def(c).name; }
  pn(p) { return this.players[p].name; }
  base(uid) { return this.bases.find(b => b.uid === uid); }
  baseOf(c) { return this.base(c.on ? this.cards[c.on].at : c.at); }
  crewAt(b) { return b.crew.map(u => this.cards[u]); }
  crew() { return this.bases.flatMap(b => this.crewAt(b)); }
  mine(p, b) { return (b ? this.crewAt(b) : this.crew()).filter(c => c.ctrl === p); }
  others(p) { const n = this.players.length; return Array.from({ length: n - 1 }, (_, k) => (p + 1 + k) % n); }
  // everything in play that can carry a rule at base b: crew, their attached stunts, base stunts
  ents(b) { return [...this.crewAt(b).flatMap(c => [c, ...c.att.map(u => this.cards[u])]), ...b.stunts.map(u => this.cards[u])]; }
  allEnts() { return this.bases.flatMap(b => this.ents(b)); }
  myStunts(p) { return this.allEnts().filter(e => this.def(e).kind !== 'crew' && e.ctrl === p); }
  flat(c) { return this.def(c).power + c.tok + c.temp; }
  power(c) {
    let v = this.flat(c); const d = this.def(c); const b = this.base(c.at);
    if (!b) return Math.max(0, v);
    if (d.self) v += d.self(this, c, b);
    for (const e of this.ents(b)) { const a = this.def(e).aura; if (a) v += a(this, e, c, b) || 0; }
    const ba = this.bdef(b).aura; if (ba) v += ba(this, b, c) || 0;
    return Math.max(0, v);
  }
  mixed(p, b) { return new Set(this.mine(p, b).map(c => this.def(c).f)).size > 1; }
  strength(p, b) {
    let v = 0; for (const c of this.mine(p, b)) v += this.power(c);
    if (this.mixed(p, b)) v += SAUCE;
    for (const u of b.stunts) { const e = this.cards[u]; const d = this.def(e); if (e.ctrl === p && d.bonus) v += d.bonus(this, e, b); }
    return v;
  }
  total(b) { return this.players.reduce((s, p) => s + this.strength(p.i, b), 0); }
  limit(b) { return b.stunts.reduce((n, u) => n + (this.def(this.cards[u]).stretch || 0), this.bdef(b).limit); }
  pinned(c) { const b = this.base(c.at); return !!b && (!!this.bdef(b).pin || this.ents(b).some(e => this.def(e).pin && this.def(e).pin(this, e, c, b))); }
  guarded(c, kind, by, src) {
    if (by === c.ctrl || by == null) return false;
    const b = this.base(c.at); if (!b) return true;
    return this.ents(b).some(e => { const f = this.def(e).guard; return f && f(this, e, c, kind, by, src); });
  }
  canMove(c, by, src) { return (src === 'swing' || !this.pinned(c)) && !this.guarded(c, 'move', by, src); }
  played(p, c, where) { this.plays.push({ t: this.turn, p, id: c.id, where }); }
  say(text) { this.log.push({ n: this.log.length, t: this.turn, text }); }
  async beat(kind, data) { if (this.cursor >= this.answers.length) await this.io.beat(kind, data); }

  // ---------- asking players
  async ask(p, req) {
    req.min = req.min ?? 1; req.max = req.max ?? 1; req.p = p;
    req.max = Math.min(req.max, req.opts.length); req.min = Math.min(req.min, req.max);
    if (!req.opts.length) return [];
    let a;
    if (this.cursor < this.answers.length) a = this.answers[this.cursor];
    else {
      this.asking = req; a = await this.io.ask(p, req); this.asking = null;
      if (!Game.valid(req, a)) throw new Error('bad answer to ' + req.title + ': ' + JSON.stringify(a));
      this.answers.push(a);
    }
    this.cursor++;
    return a.map(i => req.opts[i]);
  }
  static valid(req, a) {
    return Array.isArray(a) && a.length >= req.min && a.length <= req.max && new Set(a).size === a.length &&
      a.every(i => Number.isInteger(i) && i >= 0 && i < req.opts.length);
  }
  // Pick crew in play. o: {kind, src, hint, opt, max, min}. Returns one crew (or null), or a list when max is given.
  async pickCrew(p, title, filter, o = {}) {
    const list = this.crew().filter(c => filter(c) && (!o.kind || (o.kind === 'move' ? this.canMove(c, p, o.src) : !this.guarded(c, o.kind, p, o.src))));
    if (!list.length) return o.max ? [] : null;
    const r = await this.ask(p, { type: 'crew', title, hint: o.hint, min: o.opt || o.max ? (o.min || 0) : 1, max: o.max || 1, opts: list.map(c => ({ k: 'crew', uid: c.uid })) });
    const out = r.map(x => this.cards[x.uid]);
    return o.max ? out : out[0] || null;
  }
  async pickBase(p, title, filter = () => true, o = {}) {
    const list = this.bases.filter(filter); if (!list.length) return null;
    const r = await this.ask(p, { type: 'base', title, hint: o.hint, min: o.opt ? 0 : 1, opts: list.map(b => ({ k: 'base', uid: b.uid })) });
    return r.length ? this.base(r[0].uid) : null;
  }
  async pickCards(p, title, uids, o = {}) {
    if (!uids.length) return [];
    const r = await this.ask(p, { type: 'card', title, hint: o.hint || 'take', min: o.min ?? 1, max: o.max ?? 1, opts: uids.map(u => ({ k: 'card', uid: u, id: this.cards[u].id, tag: o.tag && o.tag(u) })) });
    return r.map(x => x.uid);
  }
  async choose(p, title, labels, hint) {
    const r = await this.ask(p, { type: 'option', title, hint, opts: labels.map((label, i) => ({ k: 'opt', label, i })) });
    return r[0].i;
  }
  async yes(p, title) { return await this.choose(p, title, ['Yes', 'No'], 'yes') === 0; }
  async pickPlayer(p, title, filter = () => true) {
    const l = this.others(p).filter(filter); if (!l.length) return null;
    if (l.length === 1) return l[0];
    const r = await this.ask(p, { type: 'player', title, hint: 'harm', opts: l.map(i => ({ k: 'player', i, label: this.pn(i) })) });
    return r[0].i;
  }

  // ---------- effects
  points(p, n, why) { if (!n || !this.playing(p)) return; const P = this.players[p]; P.score = Math.max(0, P.score + n); this.say(`${this.pn(p)} ${n > 0 ? 'gains' : 'loses'} ${Math.abs(n)} point${Math.abs(n) === 1 ? '' : 's'}${why ? ' (' + why + ')' : ''}.`); }
  // ---------- hangover: gained by pushing, felt at the start of your next turn
  gain(p, n) { const P = this.players[p], was = P.hang; P.hang = Math.min(HANG_MAX, P.hang + n); if (P.hang > was) this.say(`${this.pn(p)} gains ${P.hang - was} hangover.`); }
  lose(p, n) { const P = this.players[p], k = Math.min(n, P.hang); P.hang -= k; if (k) this.say(`${this.pn(p)} loses ${k} hangover.`); return k; }
  async push(p, c, o) { // the optional stronger half of a card
    const d = this.def(c), u = d.push; if (!u || (u.can && !u.can(this, p, c, o))) return;
    const r = await this.ask(p, { type: 'option', title: `Push ${d.name}?`, note: u.text, card: c.id, cost: u.n, hint: 'push', opts: [{ k: 'opt', label: `Push it (+${u.n} hangover)`, i: 0 }, { k: 'opt', label: 'No, that\u2019s enough', i: 1 }] });
    if (r[0].i === 0) { this.say(`${this.pn(p)} pushes ${d.name}!`); this.gain(p, u.n); await this.beat('push', { p, n: u.n }); await u.go(this, p, c, o); }
  }
  wake(p) { // feel it, then sleep some of it off
    const P = this.players[p], h = P.hang; P.dry = h >= 2; P.woozy = h >= 4; P.floored = h >= 6;
    if (h >= 2) this.say(`${P.name} wakes up with ${h} hangover: ${h >= 6 ? 'one card fewer, a wobbly first crew and no stunt this turn' : h >= 4 ? 'one card fewer and a wobbly first crew this turn' : 'one card fewer this turn'}.`);
    P.hang = Math.max(0, h - SLEEP);
  }
  draw(p, n = 1) {
    const P = this.players[p]; let k = 0;
    for (; k < n; k++) {
      if (!P.deck.length) { if (!P.discard.length) break; P.deck = this.shuffle(P.discard); P.discard = []; }
      P.hand.push(P.deck.pop());
    }
    if (k) this.say(`${this.pn(p)} draws ${k}.`);
    return k;
  }
  peek(p, n) { const P = this.players[p]; if (P.deck.length < n && P.discard.length) { P.deck = [...this.shuffle(P.discard), ...P.deck]; P.discard = []; } return P.deck.slice(-n).reverse(); }
  pull(uid) { // take a card out of whatever pile it is in
    for (const P of this.players) for (const z of ['hand', 'deck', 'discard']) { const i = P[z].indexOf(uid); if (i >= 0) { P[z].splice(i, 1); return z; } }
  }
  to(uid, zone, bottom) { this.pull(uid); const P = this.players[this.cards[uid].owner]; bottom ? P[zone].unshift(uid) : P[zone].push(uid); }
  discard(p, uids) { for (const u of uids) { this.to(u, 'discard'); this.say(`${this.pn(p)} discards ${this.nm(this.cards[u])}.`); } }
  discardRandom(p, n = 1) { const h = this.players[p].hand; const out = []; for (; n > 0 && h.length; n--) { const u = h[Math.floor(this.rand() * h.length)]; out.push(u); this.discard(p, [u]); } return out; }
  async discardChoice(p, n, title, opt) { const u = await this.pickCards(p, title || `Discard ${n}`, [...this.players[p].hand], { min: opt ? 0 : n, max: n, hint: 'cost' }); this.discard(p, u); return u.length; }
  // remember what changed a crew's power: k is 'good' or 'turn'
  noted(c, n, k, src = this.cause) { const id = src ? src.id : null, own = !!src && src.uid === c.uid, m = c.mods.find(x => x.id === id && x.own === own && x.k === k); if (m) m.n += n; else c.mods.push({ n, id, own, k }); }
  // every reason the power differs from the printed number; the amounts add up to the difference (before the floor of 0)
  why(c) {
    const out = [], add = (n, id, own, k) => { if (!n) return; const m = out.find(x => x.id === id && x.own === own && x.k === k); if (m) m.n += n; else out.push({ n, id, own, k }); }, b = this.base(c.at), d = this.def(c); if (!b) return out;
    if (d.self) add(d.self(this, c, b), c.id, true, 'on'); for (const e of this.ents(b)) { const a = this.def(e).aura; if (a) add(a(this, e, c, b), e.id, false, 'on'); }
    const ba = this.bdef(b).aura; if (ba) add(ba(this, b, c), b.id, false, 'on'); for (const m of c.mods) add(m.n, m.id, m.own, m.k); return out;
  }
  temp(c, n) { this.noted(c, n, 'turn'); c.temp += n; this.say(`${this.nm(c)} gets ${n > 0 ? '+' : '\u2212'}${Math.abs(n)} power this turn.`); }
  token(c, n, src) { this.noted(c, n, 'good', src); c.tok += n; this.say(`${this.nm(c)} gets ${n > 0 ? '+' : '\u2212'}${Math.abs(n)} power for good.`); }
  extraCrew(p, max = 99, baseUid = null) { this.players[p].credits.push({ max, base: baseUid }); }
  extraStunt(p, n = 1) { this.players[p].stunts += n; }
  removeStunt(s) { // out of play into its owner's discard pile
    const b = this.baseOf(s);
    if (s.on) { const h = this.cards[s.on]; h.att = h.att.filter(u => u !== s.uid); }
    else if (b) b.stunts = b.stunts.filter(u => u !== s.uid);
    const d = this.def(s), host = s.on && this.cards[s.on]; this.reset(s); this.players[s.owner].discard.push(s.uid);
    if (d.removed) d.removed(this, s, host);
  }
  lift(c) { // take crew out of play without putting it anywhere
    const b = this.base(c.at); b.crew = b.crew.filter(u => u !== c.uid);
    const att = c.att; this.lifted = true;
    for (const u of att) { const s = this.cards[u]; this.reset(s); this.players[s.owner].discard.push(u); }
    this.reset(c); return b;
  }
  async destroy(c, by, src) {
    if (!c.at || this.guarded(c, 'destroy', by, src)) return false;
    const save = c.att.map(u => this.cards[u]).find(s => this.def(s).saves);
    if (save) { this.say(`${this.nm(save)} saves ${this.nm(c)}.`); this.removeStunt(save); return false; }
    const ctrl = c.ctrl, b = this.lift(c); this.players[c.owner].discard.push(c.uid);
    this.say(`${this.nm(c)} is destroyed.`); await this.beat('destroy', { uid: c.uid, base: b.uid });
    const d = this.def(c); if (d.farewell) await d.farewell(this, c, b, by, ctrl);
    const bd = this.bdef(b); if (bd.destroyed) await bd.destroyed(this, b, c, by);
    return true;
  }
  sendHome(c, by, zone, src, bottom) {
    if (!c.at || this.guarded(c, 'return', by, src)) return false;
    this.lift(c); const P = this.players[c.owner]; bottom ? P[zone].unshift(c.uid) : P[zone].push(c.uid);
    this.say(`${this.nm(c)} goes ${zone === 'hand' ? 'back to ' + this.pn(c.owner) + '\u2019s hand' : bottom ? 'under ' + this.pn(c.owner) + '\u2019s deck' : 'on top of ' + this.pn(c.owner) + '\u2019s deck'}.`);
    return true;
  }
  async move(c, b, by, src) {
    if (!c.at || !b || c.at === b.uid || !this.canMove(c, by, src)) return false;
    const from = this.base(c.at); from.crew = from.crew.filter(u => u !== c.uid); b.crew.push(c.uid); c.at = b.uid;
    this.say(`${this.nm(c)} moves to ${this.bdef(b).name}.`); await this.beat('move');
    const d = this.def(c); if (d.moved) await d.moved(this, c, b);
    const bd = this.bdef(b); if (bd.moved) await bd.moved(this, b, c);
    return true;
  }
  async moveTo(p, c, title, src) { const b = await this.pickBase(p, title || `Move ${this.nm(c)} where?`, x => x.uid !== c.at, { hint: c.ctrl === p ? 'help' : 'away' }); if (b) await this.move(c, b, p, src); return b; }

  // ---------- playing cards
  canPlay(p, id, b) {
    const d = CARDS[id], bd = this.bdef(b);
    if (d.kind === 'crew') { if (bd.noCrew && bd.noCrew(this, b, d, p)) return false; return !b.stunts.some(u => { const s = this.cards[u], f = this.def(s).noCrew; return f && f(this, s, d, p); }); }
    return true;
  }
  async playCrew(p, uid, b) {
    const c = this.cards[uid]; this.pull(uid); this.reset(c); c.ctrl = p; c.at = b.uid; b.crew.push(uid);
    const P = this.players[p]; P.crewPlayed = (P.crewPlayed || 0) + 1;
    this.played(p, c, 'at ' + this.bdef(b).name); this.say(`${this.pn(p)} plays ${this.nm(c)} at ${this.bdef(b).name}.`); await this.beat('play', { uid, id: c.id });
    if (P.woozy && p === this.cur) { P.woozy = false; this.token(c, -2, { id: 'hangover' }); }
    const d = this.def(c); if (d.arrive) await d.arrive(this, p, c, b);
    if (c.at === b.uid) await this.push(p, c, b);
    for (const e of this.ents(b)) { const f = this.def(e).crewPlayed; if (f && c.at === b.uid && (e.at || e.on)) await f(this, e, c, b, p); }
    const bd = this.bdef(b); if (bd.crewPlayed && this.base(b.uid)) await bd.crewPlayed(this, b, c, p);
  }
  // play a crew right now from a list of cards, outside the normal allowance
  async playNow(p, title, uids, bases = this.bases, opt = true) {
    const ok = uids.filter(u => bases.some(b => this.canPlay(p, this.cards[u].id, b))); if (!ok.length) return null;
    const [u] = await this.pickCards(p, title, ok, { min: opt ? 0 : 1 }); if (!u) return null;
    const bl = bases.filter(b => this.canPlay(p, this.cards[u].id, b));
    const b = bl.length === 1 ? bl[0] : await this.pickBase(p, `Play ${this.nm(this.cards[u])} where?`, x => bl.includes(x), { hint: 'help' });
    await this.playCrew(p, u, b); return this.cards[u];
  }
  async playStunt(p, uid, o) {
    const s = this.cards[uid], d = this.def(s); this.pull(uid); this.reset(s); s.ctrl = p; this.stats.stunts++;
    const where = o.base ? ' at ' + this.bdef(this.base(o.base)).name : o.crew ? ' on ' + this.nm(this.cards[o.crew]) : '';
    this.played(p, s, where.trim()); this.say(`${this.pn(p)} plays ${this.nm(s)}${where}.`);
    if (d.kind === 'base') { s.at = o.base; this.base(o.base).stunts.push(uid); }
    else if (d.kind === 'oncrew') { s.on = o.crew; this.cards[o.crew].att.push(uid); }
    await this.beat('stunt', { uid, id: s.id, p });
    if (d.play) await d.play(this, p, s, o);
    await this.push(p, s, o);
    if (d.kind === 'now') { this.pull(uid); this.players[s.owner].discard.push(uid); }
    for (const c of this.mine(p)) { const f = this.def(c).stuntPlayed; if (f) await f(this, c); }
    await this.rivals(p);
  }
  // crew that a stunt which stays on crew could go on
  hosts(p, uid) { const d = this.def(this.cards[uid]); return this.crew().filter(c => (!d.ok || d.ok(this, p, c)) && !this.guarded(c, 'affect', p, 'stunt')); }
  // play a stunt right now from a list of cards, outside the normal allowance
  async stuntNow(p, title, uids) {
    const ok = uids.filter(u => { const d = this.def(this.cards[u]); return d.kind === 'now' ? !d.can || d.can(this, p) : d.kind === 'base' || d.kind === 'oncrew' && this.hosts(p, u).length; });
    const [u] = await this.pickCards(p, title, ok, { min: 0 }); if (!u) return null; const d = this.def(this.cards[u]), o = {}, name = this.nm(this.cards[u]);
    if (d.kind === 'base') o.base = (await this.pickBase(p, `Play ${name} where?`, undefined, { hint: 'help' })).uid;
    if (d.kind === 'oncrew') { const l = this.hosts(p, u); o.crew = (await this.pickCrew(p, `Play ${name} on whom?`, c => l.includes(c), { hint: d.good ? 'help' : 'harm' })).uid; }
    await this.playStunt(p, u, o); return u;
  }
  attach(p, uid, c) { const s = this.cards[uid]; this.pull(uid); this.reset(s); s.ctrl = p; s.on = c.uid; c.att.push(uid); this.say(`${this.nm(s)} goes on ${this.nm(c)}.`); }
  // take a stunt off one crew and put it on another; whoever moves it controls it
  shift(s, c, p) {
    const d = this.def(s), old = this.cards[s.on]; old.att = old.att.filter(u => u !== s.uid); if (d.removed) d.removed(this, s, old);
    s.ctrl = p; s.on = c.uid; c.att.push(s.uid); this.say(`${this.nm(s)} moves from ${this.nm(old)} to ${this.nm(c)}.`); if (d.removed) d.play(this, p, s, { crew: c.uid });
  }
  // crew that watch for other players' stunts
  async rivals(p) { for (const e of this.allEnts()) { const f = this.def(e).rivalStunt; if (f && e.ctrl !== p) await f(this, e, p); } }
  moves(p) {
    const P = this.players[p], out = [];
    for (const u of P.hand) {
      const id = this.cards[u].id, d = CARDS[id];
      if (d.kind === 'crew') { for (const b of this.bases) if (P.credits.some(k => d.power <= k.max && (!k.base || k.base === b.uid)) && this.canPlay(p, id, b)) out.push({ k: 'play', uid: u, base: b.uid }); }
      else if (P.stunts > 0) {
        if (d.kind === 'now') { if (!d.can || d.can(this, p)) out.push({ k: 'play', uid: u, aims: d.where && this.bases.filter(b => d.where(this, p, b)).map(b => b.uid) }); }
        else if (d.kind === 'base') { for (const b of this.bases) if (this.canPlay(p, id, b)) out.push({ k: 'play', uid: u, base: b.uid }); }
        else for (const c of this.crew()) if ((!d.ok || d.ok(this, p, c)) && !this.guarded(c, 'affect', p, 'stunt')) out.push({ k: 'play', uid: u, crew: c.uid });
      }
    }
    for (const e of this.allEnts()) { const d = this.def(e); if (d.use && e.ctrl === p && e.used !== this.turn && d.canUse(this, p, e)) out.push({ k: 'use', uid: e.uid }); }
    if (!P.rounded && P.hang + ROUND <= HANG_MAX) { // one more round: buy an extra play with hangover
      const kinds = new Set(P.hand.map(u => this.def(this.cards[u]).kind === 'crew' ? 'crew' : 'stunt'));
      for (const what of kinds) out.push({ k: 'round', what });
    }
    out.push({ k: 'end' });
    // Hero Power comes after 'end' so games saved before it existed still replay the same
    if (!P.powered && P.hang + HERO <= HANG_MAX && P.deck.length + P.discard.length) { if (P.credits.length) out.push({ k: 'hero', what: 'crew' }); if (P.stunts > 0) out.push({ k: 'hero', what: 'stunt' }); }
    return out;
  }

  // ---------- turn structure
  async run() {
    await this.draft(); await this.setup(); await this.beat('deal');
    while (this.over == null && !this.dead) { this.turn++; await this.takeTurn(this.cur); await this.checkWin(); if (this.over == null) do this.cur = (this.cur + 1) % this.players.length; while (!this.playing(this.cur)); }
    this.asking = null; await this.beat('over'); return this.over;
  }
  // Level at the top on 15 or more: the tied players play on alone until one of them is ahead after a turn.
  playing(p) { return !this.duel || this.duel.includes(p); }
  async checkWin() {
    const l = this.players.filter(p => this.playing(p.i)), top = Math.max(...l.map(p => p.score)); if (!this.duel && top < WIN && this.turn < 400) return;
    const w = l.filter(p => p.score === top); if (w.length === 1 || this.turn >= 400) { this.over = w[0].i; this.say(`${w[0].name} wins the game!`); return; }
    if (this.duel && this.duel.length === w.length) return;
    this.duel = w.map(p => p.i); const names = w.map(p => p.name); this.say(`Tied on ${top}! ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} play on until one is ahead.`); await this.beat('duel', { who: this.duel });
  }
  async takeTurn(p) {
    const P = this.players[p]; this.stats = { stunts: 0 }; for (const q of this.players) { q.credits = []; q.stunts = 0; q.crewPlayed = 0; }
    this.say(`\u2014 ${P.name}\u2019s turn \u2014`); await this.beat('turn', { p });
    P.rounded = P.powered = false; this.wake(p); P.credits = [{ max: 99, base: null }]; P.stunts = P.floored ? 0 : 1; if (P.bonus) { P.bonus = false; this.extraCrew(p); this.extraStunt(p); }
    for (const e of this.allEnts()) { const f = this.def(e).start; if (f && e.ctrl === p && (e.at || e.on)) await f(this, p, e); }
    for (const b of [...this.bases]) { const f = this.bdef(b).start; if (f) await f(this, b, p); }
    const graves = P.discard.filter(u => this.def(this.cards[u]).grave);
    if (graves.length && P.hand.length) await this.def(this.cards[graves[0]]).grave(this, p, graves);
    for (;;) {
      const [m] = await this.ask(p, { type: 'main', title: 'Your turn', opts: this.moves(p) });
      if (m.k === 'end') break;
      if (m.k === 'round') { P.rounded = true; this.say(`${P.name} calls one more round!`); this.gain(p, ROUND); m.what === 'crew' ? this.extraCrew(p) : this.extraStunt(p); await this.beat('push', { p, n: ROUND }); continue; }
      if (m.k === 'hero') { // costs hangover and one play; a crew play comes off the most restricted allowance
        P.powered = true; if (m.what === 'crew') P.credits.splice(P.credits.indexOf([...P.credits].sort((a, b) => (a.max - b.max) || (a.base ? -1 : 1))[0]), 1); else P.stunts--;
        this.say(`${P.name} uses Hero Power and gives up a ${m.what}.`); this.gain(p, HERO); await this.beat('push', { p, n: HERO }); this.draw(p, 1); continue; }
      if (m.k === 'use') { const e = this.cards[m.uid]; e.used = this.turn; this.say(`${this.pn(p)} uses ${this.nm(e)}.`); await this.def(e).use(this, p, e); continue; }
      const d = this.def(this.cards[m.uid]);
      if (d.kind === 'crew') {
        // spend the most restricted allowance that fits
        const fit = P.credits.filter(k => d.power <= k.max && (!k.base || k.base === m.base)).sort((a, b) => (a.max - b.max) || (a.base ? -1 : 1))[0];
        P.credits.splice(P.credits.indexOf(fit), 1); await this.playCrew(p, m.uid, this.base(m.base));
      } else { P.stunts--; await this.playStunt(p, m.uid, m); }
    }
    P.credits = []; P.stunts = 0;
    for (let guard = 0; guard < 12; guard++) {
      const full = this.bases.filter(b => this.total(b) >= this.limit(b)); if (!full.length) break;
      const b = full.length === 1 ? full[0] : await this.pickBase(p, 'More than one base is full. Which scores first?', x => full.includes(x));
      await this.score(b, p);
    }
    for (const b of this.bases) { const f = this.bdef(b).endTurn; if (f) await f(this, b, p); }
    this.draw(p, P.dry ? 1 : 2);
    if (P.hand.length > HAND_MAX) await this.discardChoice(p, P.hand.length - HAND_MAX, `Discard down to ${HAND_MAX} cards`);
    for (const c of Object.values(this.cards)) { c.temp = 0; c.mods = c.mods.filter(m => m.k !== 'turn'); }
  }
  rank(b) {
    let l = this.players.map(P => ({ p: P.i, v: this.strength(P.i, b), h: P.hang })).filter(x => this.playing(x.p) && (x.v > 0 || this.mine(x.p, b).length));
    const dir = this.bdef(b).reverse ? -1 : 1; const ahead = (y, x) => dir * (y.v - x.v) || x.h - y.h; // ties go to the clearer head
    l.sort((a, c) => ahead(c, a));
    for (const x of l) x.place = l.filter(y => ahead(y, x) > 0).length;
    return l;
  }
  async score(b, cur) {
    const bd = this.bdef(b); this.scoring = b.uid; this.say(`${bd.name} is full!`); await this.beat('full', { base: b.uid }); if (bd.filled) await bd.filled(this, b);
    const order = [cur, ...this.others(cur)].filter(p => this.playing(p));
    for (let acted = true; acted;) { // ambush window: keep going round until everyone passes
      acted = false;
      for (const p of order) for (;;) {
        if (b.stunts.some(u => this.def(this.cards[u]).noAmbush && this.cards[u].ctrl !== p)) break;
        const l = this.players[p].hand.filter(u => { const d = this.def(this.cards[u]); return d.ambush && d.ambush(this, p, b) && this.canPlay(p, this.cards[u].id, b); });
        if (!l.length) break;
        const [u] = await this.pickCards(p, `${bd.name} is about to score. Ambush?`, l, { min: 0, hint: 'ambush' }); if (!u) break;
        acted = true; const d = this.def(this.cards[u]);
        if (d.kind === 'crew') { if (d.swap) { const t = await this.pickCrew(p, 'Who hands over to ' + d.name + '?', x => x.at === b.uid && x.ctrl === p && x.owner === p && !this.def(x).swap, { hint: 'cost' }); this.sendHome(t, p, 'hand', 'crew'); } await this.playCrew(p, u, b); } else { this.pull(u); this.played(p, this.cards[u], 'as an ambush at ' + bd.name); this.say(`${this.pn(p)} plays ${d.name}!`); await this.beat('stunt', { uid: u, id: this.cards[u].id, p }); await d.spring(this, p, b); this.players[this.cards[u].owner].discard.push(u); await this.rivals(p); }
      }
    }
    const r = this.rank(b), gains = {}; const win = r.filter(x => x.place === 0).map(x => x.p);
    for (const x of r) { const n = bd.everyone ? bd.pts[0] : bd.pts[x.place] || 0; gains[x.p] = n; this.points(x.p, n, `${['1st', '2nd', '3rd', '4th'][x.place]} at ${bd.name}`); }
    if (bd.onScore) bd.onScore(this, b, r, win);
    for (const e of this.ents(b)) { const f = this.def(e).onScore; if (f) f(this, e, b, win); }
    await this.beat('score', { base: b.uid, rank: r.map(x => ({ ...x, n: gains[x.p] })) });
    // afterwards: base rule, then encores, then everyone clears out
    let carry = null; if (bd.after) carry = await bd.after(this, b, r, win);
    for (const c of this.crewAt(b)) { const f = this.def(c).encore; if (f && c.at) await f(this, c, b, win); for (const u of [...c.att]) { const s = this.cards[u], h = this.def(s).encore; if (h && s.on === c.uid && c.at === b.uid) await h(this, s, c, b); } }
    if (carry && carry.at !== b.uid) carry = null; // it left by itself
    for (const c of this.crewAt(b)) {
      if (carry && carry.uid === c.uid) continue;
      const home = bd.home || b.stunts.some(u => { const s = this.cards[u]; return this.def(s).home && s.ctrl === c.ctrl; });
      const o = c.owner; this.lift(c); this.players[o][home ? 'hand' : 'discard'].push(c.uid);
    }
    for (const u of [...b.stunts]) this.removeStunt(this.cards[u]);
    const i = this.bases.indexOf(b), nb = this.newBase(this.nextBase); this.nextBase = null; this.baseDiscard.push(b.id); this.bases[i] = nb;
    if (carry) { carry.at = nb.uid; nb.crew.push(carry.uid); this.say(`${this.nm(carry)} stays on.`); }
    this.scoring = null; this.say(`New base: ${this.bdef(nb).name}.`); await this.beat('newbase', { base: nb.uid });
  }

  // what player p is allowed to see
  view(p) {
    const ent = c => ({ uid: c.uid, id: c.id, owner: c.owner, ctrl: c.ctrl, tok: c.tok, temp: c.temp, steam: c.steam, used: c.used === this.turn });
    return {
      me: p, sets: this.sets, first: this.first, ready: !!this.ready, turn: this.turn, cur: this.cur, over: this.over, duel: this.duel, scoring: this.scoring, log: this.log.slice(-60), plays: this.plays.slice(-80), baseDeck: this.baseDeck.length,
      credits: p == null ? [] : this.players[p].credits, stunts: p == null ? 0 : this.players[p].stunts, rounded: p != null && this.players[p].rounded, powered: p != null && !!this.players[p].powered,
      // what is left to draw, sorted by name so that the order of the deck stays secret
      pile: p == null ? [] : this.players[p].deck.map(u => this.cards[u].id).sort((a, b) => CARDS[a].name.localeCompare(CARDS[b].name, 'en') || (a < b ? -1 : 1)),
      hand: p == null ? [] : this.players[p].hand.map(u => ({ uid: u, id: this.cards[u].id })),
      players: this.players.map(P => ({ i: P.i, name: P.name, factions: P.factions, credits: P.credits, stunts: P.stunts, score: P.score, hang: P.hang, hand: P.hand.length, deck: P.deck.length, discard: P.discard.map(u => this.cards[u].id) })),
      bases: this.bases.map(b => ({ uid: b.uid, id: b.id, total: this.total(b), limit: this.limit(b), str: this.players.map(P => this.strength(P.i, b)), mixed: this.players.map(P => this.mixed(P.i, b)),
        crew: this.crewAt(b).map(c => ({ ...ent(c), pow: this.power(c), why: this.why(c), att: c.att.map(u => ent(this.cards[u])) })), stunts: b.stunts.map(u => ent(this.cards[u])) })),
      asking: this.asking ? this.asking.p : null, req: this.asking && this.asking.p === p ? this.asking : null
    };
  }
}
