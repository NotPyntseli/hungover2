// Practice opponents and stand-ins. A bot only looks at public information plus its own hand.
// Hero Power pays off with a clear head and a small hand, giving up a play there is no card for.
function heroWorth(g, p, what) {
  const P = g.players[p], crew = P.hand.filter(u => g.def(g.cards[u]).kind === 'crew').length, n = what === 'crew' ? crew : P.hand.length - crew;
  return P.hang === 0 && P.hand.length <= 3 && n === 0 ? 9 : -1;
}
function botAnswer(g, p, req) {
  const R = Math.random, idx = req.opts.map((_, i) => i);
  const top = (f, n = 1) => idx.map(i => [f(req.opts[i]) + R() * 0.3, i]).sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]);
  const val = id => { const d = CARDS[id]; return d.kind === 'crew' ? d.power + (d.arrive || d.use ? 1 : 0) : 3; };
  // how much a swing of power at a base is worth to me
  const swing = (b, add) => {
    const s = g.players.map(q => g.strength(q.i, b)), t = s.reduce((a, c) => a + c, 0), L = g.limit(b), bd = g.bdef(b), dir = bd.reverse ? -1 : 1;
    const pts = me => { const v = s.map((x, i) => i === p ? me : x), pl = v.filter((x, i) => i !== p && x > 0 && dir * (x - me) > 0).length; let r = (me > 0 ? bd.pts[pl] || 0 : 0); const riv = Math.max(0, ...v.map((x, i) => i === p || !x ? 0 : bd.pts[v.filter((y, j) => j !== i && y > 0 && dir * (y - x) > 0).length] || 0)); return r * 1.5 - riv; };
    const near = Math.min(1, (t + add) / L); const gain = pts(s[p] + add) - pts(s[p]);
    return gain * (0.4 + near) + (t + add >= L ? pts(s[p] + add) * 2 : 0) + near;
  };
  if (req.type === 'main') {
    let best = null;
    req.opts.forEach((o, i) => {
      let v = -1; if (o.k === 'end') v = 0;
      else if (o.k === 'round') { const h = g.players[p].hang; v = (h + 3 <= 3 || (h + 3 <= 5 && g.players[p].hand.length > 5)) && !g.players[p].credits.length && g.players[p].stunts < 1 ? 0.5 + (o.what === 'crew' ? 0.3 : 0) : -1; }
      else if (o.k === 'hero') v = heroWorth(g, p, o.what);
      else if (o.k === 'use') v = 0.6 + R() * (g.cards[o.uid].id === 'suitcase' ? -0.5 : 0.5);
      else {
        const d = CARDS[g.cards[o.uid].id];
        if (d.kind === 'crew') { const b = g.base(o.base); v = 3 + swing(b, d.power + (!g.mixed(p, b) && g.mine(p, b).some(c => g.def(c).f !== d.f) ? 2 : 0)) + d.power * 0.25; }
        else if (d.kind === 'now') v = 4 + R() * 2;
        else if (d.kind === 'base') { const b = g.base(o.base); v = 2 + g.mine(p, b).length + (b.stunts.some(u => g.cards[u].id === g.cards[o.uid].id) ? -3 : 0) + R(); }
        else { const c = g.cards[o.crew]; v = 2 + (d.like ? d.like(g, p, c) : g.power(c) * 0.5) + R(); }
      }
      if (!best || v > best[0]) best = [v, i];
    });
    return [best[1]];
  }
  if (req.type === 'crew') {
    const f = o => {
      const c = g.cards[o.uid], w = g.power(c), mine = c.ctrl === p, b = g.base(c.at);
      if (req.hint === 'harm4') return mine ? -9 : w <= 4 ? w + 5 : 1; if (req.hint === 'harm') return mine ? -5 - w : w + g.total(b) / g.limit(b) * 2;
      if (req.hint === 'copy') return 1 + g.def(c).power * 0.2; if (req.hint === 'again') return (g.def(c).arrive && g.def(c).power <= 3 ? 2 : -1) - (w - g.def(c).power) - g.total(b) / g.limit(b);
      if (req.hint === 'trade') return (g.def(c).farewell ? 3 : 0) - w * 0.3 + g.def(c).power * 0.4 - (w - g.def(c).power);
      if (req.hint === 'cost') return -w; if (req.hint === 'tidy') return (mine ? -1 : 1) * (g.power(c) - g.def(c).power);
      return mine ? w + swing(b, 2) : -5;
    };
    if (req.min === 0) return top(f, req.max).filter(i => f(req.opts[i]) > 0);
    return top(f, Math.max(1, req.min));
  }
  if (req.type === 'base') return top(o => {
    const b = g.base(o.uid), en = g.crewAt(b).filter(c => c.ctrl !== p).length, me = g.mine(p, b).length;
    return req.hint === 'crowd' ? en : req.hint === 'mine' ? me * 2 + swing(b, 2) : req.hint === 'away' ? -swing(b, 1) - g.strength(p, b) / 4 : req.hint === 'stunts' ? g.ents(b).filter(e => g.def(e).kind !== 'crew' && e.ctrl !== p).length : swing(b, 3);
  });
  if (req.type === 'card') {
    if (req.hint === 'cost') { if (req.min === 0) { if (R() < 0.45) return []; } return top(o => -val(o.id), Math.max(1, req.min)); }
    if (req.hint === 'spy') { const f = o => (g.cards[o.uid].owner === p ? -1 : 1) * (val(o.id) - 2.9); return top(f, req.max).filter(i => f(req.opts[i]) > 0); }
    if (req.hint === 'ambush') { const b = g.base(g.scoring), r = g.rank(b); return r.length && r[0].p === p && !g.bdef(b).reverse && r.every(x => x.p === p || x.v + 4 < r[0].v) ? [] : top(() => 0); }
    return top(o => val(o.id), req.max);
  }
  if (req.hint === 'push') return [g.players[p].hang + req.cost <= 5 ? 0 : 1];
  if (req.hint === 'yes') return [0];
  if (req.hint === 'mulligan') return [g.players[p].hand.filter(u => g.def(g.cards[u]).kind === 'crew').length < 2 ? 1 : 0];
  return [Math.floor(R() * req.opts.length)];
}
