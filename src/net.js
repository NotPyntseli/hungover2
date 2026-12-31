// One player's browser hosts: it runs the rules and sends each player only what they may see.
const PREFIX = 'hungover-market-', LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const store = { get(k) { try { return JSON.parse(localStorage.getItem('hungover-' + k)); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem('hungover-' + k) : localStorage.setItem('hungover-' + k, JSON.stringify(v)); } catch {} } };
const rid = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => LETTERS[b % LETTERS.length]).join('');
const cleanName = s => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16) || 'Night owl';
let token = (() => { let t; try { t = sessionStorage.getItem('hungover-token') || rid(16); sessionStorage.setItem('hungover-token', t); } catch { t = rid(16); } return t; })();
const peerOptions = () => { const q = window.HUNGOVER_PEER; return q ? q : { debug: 0 }; };
const BOTS = ['Greasy Gary', 'Midnight Mabel', 'Pickle Pete', 'Neon Nora', 'Soggy Sam', 'Disco Dot'];

// two factions for every player
const setOf = d => d.set || 'core', enough = (sets, n) => Object.values(FACTIONS).filter(f => sets.includes(setOf(f))).length >= n * 2;

class Host {
  constructor(onMsg, online) { this.onMsg = onMsg; this.online = online; this.code = rid(5); this.seats = []; this.conns = new Map(); this.game = null; this.pending = null; this.status = online ? 'opening' : 'local'; this.speed = 1; const s = store.get('sets'), all = Object.keys(SETS); this.sets = this.chosen = Array.isArray(s) && s.some(x => all.includes(x)) ? all.filter(x => s.includes(x)) : all; }
  start(name) { this.seats = [{ name: cleanName(name), token, on: true }]; if (this.online) this.open(); this.lobby(); }
  open() {
    clearTimeout(this.retry); if (this.closed) return;
    const p = this.peer = new Peer(PREFIX + this.code, peerOptions());
    p.on('open', () => { this.status = 'open'; this.lobby(); });
    p.on('connection', c => { c.on('data', m => this.hear(c, m)); c.on('close', () => this.drop(c)); c.on('error', () => this.drop(c)); });
    p.on('disconnected', () => { if (!this.closed && !p.destroyed) { this.status = 'opening'; this.lobby(); setTimeout(() => { if (!p.destroyed && !this.closed) try { p.reconnect(); } catch {} }, 1500); } });
    p.on('error', err => {
      if (this.closed || err.type === 'peer-unavailable') return;
      if (err.type === 'unavailable-id' && !this.game && this.seats.length < 2) this.code = rid(5);
      if (['unavailable-id', 'network', 'server-error', 'socket-error', 'socket-closed'].includes(err.type) && this.status !== 'open') { this.status = 'retry'; this.lobby(); p.destroy(); this.retry = setTimeout(() => this.open(), 3000); }
    });
    clearInterval(this.beatTimer); this.beatTimer = setInterval(() => { const now = Date.now(); for (const [c, s] of this.conns) { if (now - s.seen > 15000) { this.drop(c); try { c.close(); } catch {} } else this.tell(c, { t: 'pong' }); } }, 4000);
  }
  tell(c, m) { try { if (c.open) c.send(JSON.stringify(m)); } catch {} }
  hear(c, raw) {
    let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return;
    const s = this.conns.get(c); if (s) s.seen = Date.now();
    if (m.t === 'hello') {
      if (typeof m.token !== 'string' || m.token.length < 8) return;
      let i = this.seats.findIndex(x => x.token === m.token);
      if (i < 0) {
        if (this.game) return this.tell(c, { t: 'no', why: 'That game has already started.' });
        if (this.seats.length >= 4) return this.tell(c, { t: 'no', why: 'That table is full.' });
        this.seats.push({ name: this.freeName(cleanName(m.name)), token: m.token, on: true }); i = this.seats.length - 1;
      }
      for (const [o, q] of [...this.conns]) if (q.token === m.token && o !== c) { this.conns.delete(o); try { o.close(); } catch {} }
      this.seats[i].on = true; this.seats[i].bot = false; this.conns.set(c, { token: m.token, seen: Date.now() }); this.lobby(); if (this.game) this.show();
      return;
    }
    if (!s) return; const seat = this.seats.findIndex(x => x.token === s.token); if (seat < 0) return;
    if (m.t === 'answer') this.answer(seat, m.n, m.a); else if (m.t === 'roar') this.roar(seat, m.uid); else if (m.t === 'taunt') this.taunt(seat, m.k); else if (m.t === 'leave') { this.drop(c, true); }
  }
  freeName(n) { let k = n, i = 2; while (this.seats.some(s => s.name === k)) k = n.slice(0, 13) + ' ' + i++; return k; }
  drop(c, left) {
    const s = this.conns.get(c); if (!s) return; this.conns.delete(c); const i = this.seats.findIndex(x => x.token === s.token); if (i < 0) return;
    if (!this.game) this.seats.splice(i, 1); else { this.seats[i].on = false; if (left) this.standIn(i); }
    this.lobby(); if (this.game) this.show();
  }
  addBot() { if (this.seats.length < 4 && !this.game) { const free = BOTS.filter(b => !this.seats.some(s => s.name === b)); this.seats.push({ name: free[Math.floor(Math.random() * free.length)], token: 'bot' + rid(10), bot: true, on: true, robot: true }); this.lobby(); } }
  kick(i) { if (i > 0 && !this.game) { const [s] = this.seats.splice(i, 1); for (const [c, q] of [...this.conns]) if (q.token === s.token) { this.tell(c, { t: 'no', why: 'The host closed your seat.' }); this.conns.delete(c); setTimeout(() => { try { c.close(); } catch {} }, 300); } this.lobby(); } }
  // `chosen` is what the host picked. The core game joins in by itself while that is too few factions for the players at the table.
  dealSets() { this.sets = enough(this.chosen, Math.max(2, this.seats.length)) ? this.chosen : Object.keys(SETS).filter(x => x === 'core' || this.chosen.includes(x)); }
  pickSet(id) { // the host chooses which card sets are on the table; at least one stays
    if (this.game || !SETS[id]) return; const on = this.sets.includes(id), next = Object.keys(SETS).filter(x => x === id ? !on : this.sets.includes(x));
    if (!next.length || (id === 'core' && on && !enough(next, this.seats.length))) return; this.chosen = next; store.set('sets', next); this.lobby();
  }
  each(f) { for (const [c, s] of this.conns) { const i = this.seats.findIndex(x => x.token === s.token); if (i >= 0) this.tell(c, f(i)); } this.onMsg(f(0)); }
  pub() { return this.seats.map(s => ({ name: s.name, on: s.on, bot: !!s.bot, robot: !!s.robot })); }
  lobby() { if (!this.game) this.dealSets(); this.each(i => ({ t: 'lobby', code: this.code, me: i, seats: this.pub(), sets: this.sets, status: this.status, online: this.online, playing: !!this.game })); }
  show(fx) { if (this.game) this.each(i => ({ t: 'view', v: this.game.view(i), seats: this.pub(), n: this.game.answers.length, fx, g: this.gid })); }
  begin(saved) {
    if (!saved && !enough(this.sets, this.seats.length)) return;
    const seed = saved ? saved.seed : crypto.getRandomValues(new Uint32Array(1))[0], answers = saved ? saved.answers : []; this.seed = seed; this.gid = saved && saved.gid || rid(8); // gid names this game for the achievements
    const io = { ask: (p, req) => new Promise(res => { this.pending = { p, req, n: this.game.answers.length, res }; this.save(); this.show(); this.nudge(); }), beat: (kind, data) => this.beat(kind, data || {}) };
    const g = this.game = new Game(seed, this.seats.map(s => ({ name: s.name })), io, answers, this.sets); this.lobby();
    g.run().then(() => { if (this.game === g) { store.set('save', null); } }, err => { console.error(err); if (this.game === g && !g.dead) { store.set('save', null); this.each(() => ({ t: 'no', why: 'The game hit a snag and had to stop. Sorry!' })); } });
  }
  save() { if (this.game && !this.game.over) store.set('save', { v: BUILD, code: this.code, seed: this.seed, gid: this.gid, answers: this.game.answers, sets: this.game.sets, online: this.online, token, seats: this.seats.map(s => ({ name: s.name, token: s.token, robot: s.robot, bot: s.robot })) }); }
  resume(s) { this.code = s.code; this.online = s.online; this.sets = this.chosen = s.sets || ['core']; this.seats = s.seats.map((x, i) => ({ ...x, on: i === 0 || !!x.robot })); this.seats[0].token = token; if (this.online) { this.status = 'opening'; this.open(); } this.begin(s); }
  async beat(kind, data) {
    const wait = { play: 420, stunt: 2300, turn: 850, full: 1100, score: 3200, newbase: 450, destroy: 380, move: 260, push: 750, duel: 2600, first: 3400, draft: 120, deal: 500, over: 0 }[kind] || 0;
    this.show({ kind, ...data });
    if (kind === 'score') { const w = data.rank.find(r => r.place === 0), s = w && this.seats[w.p]; if (s && s.robot && Math.random() < .4) setTimeout(() => { const f = this.game && this.game.players[w.p].factions; if (f) this.taunt(w.p, ['mock', 'nice', ...f, ...f][Math.floor(Math.random() * 6)]); }, 1500 * this.speed); }
    if (wait) await new Promise(r => setTimeout(r, wait * this.speed));
  }
  answer(seat, n, a) { const q = this.pending; if (!q || q.p !== seat || q.n !== n || !Game.valid(q.req, a)) return; this.pending = null; q.res(a); }
  nudge() { const q = this.pending; if (!q || !this.seats[q.p].bot) return; setTimeout(() => { if (this.pending === q && this.seats[q.p].bot) this.answer(q.p, q.n, botAnswer(this.game, q.p, q.req)); }, (q.req.type === 'main' ? 800 : 500) * this.speed); }
  standIn(i) { this.seats[i].bot = true; this.lobby(); this.show(); this.nudge(); }
  roar(seat, uid) { const g = this.game, c = g && g.cards[uid]; if (!c || c.id !== 'rexina' || c.ctrl !== seat || !c.at || Date.now() - (this.roared || 0) < 2200) return; this.roared = Date.now(); this.show({ kind: 'roar', p: seat }); }
  taunt(seat, k) { // at most one every 3 seconds a player
    const g = this.game, P = g && g.players[seat], now = Date.now(), last = (this.said ||= {}); if (!P || !g.ready || !mayTaunt(k, P.factions) || now - (last[seat] || 0) < 3000) return; last[seat] = now; this.each(() => ({ t: 'taunt', p: seat, k }));
  }
  again() { if (this.game) this.game.dead = true; this.game = null; this.pending = null; this.seats = this.seats.filter(s => s.on || s.robot); this.lobby(); }
  send(m) { if (m.t === 'answer') this.answer(0, m.n, m.a); else if (m.t === 'roar') this.roar(0, m.uid); else if (m.t === 'taunt') this.taunt(0, m.k); }
  close() { this.closed = true; if (this.game) this.game.dead = true; clearInterval(this.beatTimer); clearTimeout(this.retry); if (this.peer) this.peer.destroy(); }
}

class Guest {
  constructor(onMsg, code, name) { this.onMsg = onMsg; this.code = code; this.name = cleanName(name); this.tries = 0; this.open(); this.timer = setInterval(() => { if (this.conn && this.conn.open) { this.send({ t: 'ping' }); if (Date.now() - this.seen > 15000) this.again('lost'); } }, 4000); }
  open() {
    clearTimeout(this.wait); if (this.closed) return; const p = this.peer = new Peer(peerOptions());
    this.wait = setTimeout(() => this.again('slow'), 14000);
    p.on('open', () => { const c = this.conn = p.connect(PREFIX + this.code, { reliable: true });
      c.on('open', () => { clearTimeout(this.wait); this.tries = 0; this.joined = true; this.seen = Date.now(); store.set('last', { code: this.code, token, name: this.name, at: Date.now() }); this.send({ t: 'hello', token, name: this.name }); });
      c.on('data', raw => { this.seen = Date.now(); let m; try { m = JSON.parse(raw); } catch { return; } if (m.t !== 'pong') this.onMsg(m); });
      c.on('close', () => { if (this.conn === c) this.again('lost'); }); });
    p.on('error', err => { if (this.peer === p) this.again(err.type); });
  }
  again(why) {
    clearTimeout(this.wait); if (this.closed || this.resting) return; this.tries++; const old = this.peer; this.peer = this.conn = null; if (old) old.destroy();
    if (!this.joined && this.tries >= 3) { this.close(); return this.onMsg({ t: 'no', why: why === 'peer-unavailable' ? `No open table with the code ${this.code}. Check the letters, and that the host still has the game open.` : 'Could not reach that table. A strict network (school, office, some mobile networks) can block direct connections.' }); }
    this.onMsg({ t: 'link', why }); this.resting = setTimeout(() => { this.resting = null; this.open(); }, Math.min(8000, 1200 * this.tries));
  }
  send(m) { try { if (this.conn && this.conn.open) this.conn.send(JSON.stringify(m)); } catch {} }
  close() { if (this.conn && this.conn.open) this.send({ t: 'leave' }); this.closed = true; clearInterval(this.timer); clearTimeout(this.wait); clearTimeout(this.resting); const p = this.peer; setTimeout(() => p && p.destroy(), 250); }
}
