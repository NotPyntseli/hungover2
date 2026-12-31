// The ace card (or strongest pair) of every faction has its own sound, made on the spot with Web Audio. The table hears it when the card is played.
// King Char's is Sound's roar. Nothing here touches the rules.
const ACES = { zib: 'saucer', rexina: 'roar', quiet: 'blades', kage: 'blades', markdown: 'foghorn', fridge: 'bootup', nettle: 'gavel', dean: 'sparkle', golem: 'sparkle', maitre: 'dinner', regina: 'jungle', draughty: 'haunting', duchess: 'steam', marshal: 'charge', pulp: 'chestbeat', original: 'fanfare', regular: 'agent', chef: 'rewind' };
const ACE_MS = 1500; // how long the game waits, so the next card doesn't talk over it
// a: audio context, out: where the sound goes. Works on an offline context too, which is how test/aces.js checks every sound.
const aceKit = (a, out) => {
  const T = a.currentTime + .03, dest = n => n.connect(out);
  const env = (t, d, v, at = .01, hold = .3) => { const g = a.createGain(), s = T + t; g.gain.setValueAtTime(.0001, s); g.gain.exponentialRampToValueAtTime(v, s + at); g.gain.setValueAtTime(v, s + Math.max(at, d * hold)); g.gain.exponentialRampToValueAtTime(.0008, s + d); return g; };
  const filt = (type, f, q = 1, t, d, to) => { const b = a.createBiquadFilter(); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, T + (t || 0)); if (to) b.frequency.exponentialRampToValueAtTime(to, T + t + d); return b; };
  // path: list of [seconds, hertz] the pitch glides through
  const osc = (type, path, t, d, v, o = {}) => {
    const s = a.createOscillator(), p = typeof path === 'number' ? [[0, path]] : path; s.type = type; s.detune.value = o.cents || 0; s.frequency.setValueAtTime(p[0][1], T + t); for (const [x, f] of p.slice(1)) s.frequency.exponentialRampToValueAtTime(f, T + t + x);
    if (o.vib) { const l = a.createOscillator(), g = a.createGain(); l.frequency.value = o.vib[0]; g.gain.value = o.vib[1]; l.connect(g).connect(s.detune); l.start(T + t); l.stop(T + t + d); }
    let n = s; if (o.lp) { const f = filt('lowpass', o.lp, o.q || 1, t, d, o.lpTo); n.connect(f); n = f; } const e = env(t, d, v, o.at, o.hold);
    if (o.form) for (const [f, g] of o.form) { const b = filt('bandpass', f, 7), w = a.createGain(); w.gain.value = g; n.connect(b).connect(w).connect(e); } else n.connect(e); // form: a mouth shape
    dest(e); s.start(T + t); s.stop(T + t + d + .02);
  };
  const noise = (t, d, v, type, f, o = {}) => {
    const len = Math.ceil(a.sampleRate * d), b = a.createBuffer(1, len, a.sampleRate), x = b.getChannelData(0); for (let i = 0; i < len; i++) x[i] = Math.random() * 2 - 1;
    const s = a.createBufferSource(); s.buffer = b; const e = env(t, d, v, o.at, o.hold); s.connect(filt(type, f, o.q || 1, t, d, o.to)).connect(e); dest(e); s.start(T + t);
  };
  const bell = (f, t, d, v) => [[1, 1], [2.76, .5], [5.4, .25], [8.9, .12]].forEach(([m, g]) => osc('sine', f * m, t, d / Math.sqrt(m), v * g, { at: .003, hold: 0 }));
  const thump = (t, f, v, d = .22) => { osc('sine', [[0, f * 2.2], [.05, f], [d, f * .7]], t, d, v, { at: .004, hold: .1 }); noise(t, .05, v * .5, 'lowpass', 900, { hold: 0 }); };
  return { osc, noise, bell, thump };
};
const ACE_FX = {
  saucer({ osc, noise }) { // a flying saucer swoops in, hovers and beams down
    osc('sine', [[0, 1500], [.55, 420], [1.05, 760], [1.7, 300]], 0, 1.75, .26, { vib: [9, 120], at: .12, hold: .7 }); osc('triangle', [[0, 1510], [.55, 425], [1.05, 765], [1.7, 302]], 0, 1.75, .12, { vib: [13, 160], at: .12, hold: .7 });
    for (let i = 0; i < 7; i++) osc('square', [[0, 1900 - i * 190], [.07, 1300 - i * 150]], .72 + i * .09, .08, .045); noise(.6, 1, .07, 'bandpass', 2600, { q: 6, to: 500, at: .2 });
  },
  blades({ osc, noise, bell }) { // two quick swishes, then steel
    noise(0, .2, .5, 'bandpass', 900, { q: 1.6, to: 5200, at: .08 }); noise(.24, .2, .5, 'bandpass', 5000, { q: 1.6, to: 900, at: .07 });
    for (const f of [2130, 2890, 3710, 5230]) osc('triangle', [[0, f], [1, f * 1.012]], .46, 1.05, .085, { at: .002, hold: 0 }); noise(.46, .12, .4, 'highpass', 4200, { hold: 0 }); bell(1480, .46, .8, .06);
  },
  foghorn({ osc, noise }) { // a harbour horn and two hawks
    for (const [f, c] of [[92, 0], [138, 6], [185, -5]]) osc('sawtooth', [[0, f * .93], [.12, f], [1.1, f], [1.3, f * .92]], 0, 1.3, .2, { cents: c, lp: 620, at: .09, hold: .8 }); noise(0, 1.2, .05, 'lowpass', 500, { at: .1 });
    for (const [t, k] of [[1.0, 1], [1.32, 1.12]]) osc('sawtooth', [[0, 1700 * k], [.06, 2500 * k], [.36, 1450 * k]], t, .38, .09, { vib: [34, 90], lp: 5000, at: .02, hold: .4 });
  },
  bootup({ osc, noise, thump }) { // a coin drops, the machine wakes and stomps
    osc('sine', 2093, 0, .1, .13, { hold: 0 }); osc('sine', 2794, .08, .35, .13, { hold: 0 }); noise(.3, .1, .3, 'bandpass', 1500, { q: 3, hold: 0 });
    osc('sawtooth', [[0, 55], [.6, 330]], .38, .62, .13, { lp: 900, lpTo: 2600, at: .08, hold: .8 }); osc('square', [[0, 110], [.6, 660]], .38, .62, .05, { lp: 1800, at: .08, hold: .8 });
    for (const t of [1.06, 1.42]) { thump(t, 62, .55, .3); noise(t, .16, .2, 'bandpass', 2300, { q: 4, hold: 0 }); } [880, 1175, 1760].forEach((f, i) => osc('square', f, 1.56 + i * .075, .08, .05));
  },
  gavel({ osc, noise, thump }) { // three knocks and a goblin's cackle
    for (const t of [0, .2, .4]) { thump(t, 190, .5, .14); noise(t, .06, .5, 'bandpass', 1100, { q: 2, hold: 0 }); }
    [[.68, 520], [.81, 610], [.94, 560], [1.07, 660], [1.2, 590], [1.34, 480]].forEach(([t, f]) => osc('sawtooth', [[0, f * 1.18], [.1, f * .86]], t, .115, .6, { form: [[850, 1], [1700, .8], [3000, .35]], at: .012, hold: .3 }));
  },
  sparkle({ osc, noise, bell }) { // sugar magic: a quick climb, then a shower of sparks
    [523, 659, 784, 988, 1175, 1568].forEach((f, i) => bell(f, i * .075, .7, .12)); noise(.1, .75, .06, 'bandpass', 3000, { q: 3, to: 9000, at: .4 });
    [3136, 2637, 3951, 3520, 4699, 4186, 5274].forEach((f, i) => osc('sine', f, .5 + i * .085, .3, .065, { hold: 0, at: .003 })); for (const f of [784, 988, 1175, 1480]) osc('triangle', f, .5, 1.1, .05, { vib: [5, 14], at: .05, hold: .2 });
  },
  dinner({ osc, noise, bell }) { // the maître d's bell, and a very hungry guest
    bell(1760, 0, .9, .2); bell(1760, .2, 1, .22); osc('sawtooth', [[0, 88], [.35, 128], [.8, 104], [1.25, 66]], .5, 1.3, .95, { vib: [7, 60], form: [[430, 1], [820, .9], [2300, .25]], at: .16, hold: .6 }); noise(.55, 1.1, .05, 'bandpass', 700, { q: 2, at: .2 });
  },
  jungle({ osc, noise }) { // stems creak, leaves unfold, and it bites
    for (let i = 0; i < 9; i++) osc('sawtooth', [[0, 150 + i * 26], [.05, 230 + i * 30]], i * .085, .06, .16, { lp: 1500, q: 6, hold: 0 }); osc('triangle', [[0, 98], [.95, 392]], 0, 1, .16, { vib: [6, 30], at: .1, hold: .8 });
    for (let i = 0; i < 6; i++) noise(.12 + i * .14, .2, .13 + i * .02, 'bandpass', 3600 + (i % 3) * 900, { q: 1.5, at: .06 }); for (const t of [1.06, 1.24]) { noise(t, .09, .75, 'bandpass', 1500, { q: 1.2, hold: 0 }); osc('square', [[0, 240], [.06, 90]], t, .08, .16, { lp: 1200, hold: 0 }); }
  },
  haunting({ osc, noise, bell }) { // last call: the bar bell and a long "oooh"
    bell(1175, 0, 1.1, .17); bell(1175, .22, 1.1, .17); for (const c of [-9, 8]) osc('sawtooth', [[0, 330], [.55, 494], [1.1, 415], [1.6, 262]], .35, 1.6, .55, { cents: c, vib: [5.5, 45], form: [[360, 1], [780, .7]], at: .3, hold: .55 }); noise(.3, 1.6, .07, 'bandpass', 500, { q: 5, to: 1100, at: .5 });
  },
  steam({ osc, noise, bell }) { // gears wind up, then the espresso machine lets go
    for (let i = 0; i < 7; i++) { noise(i * .085, .03, .5, 'bandpass', 2600 + (i % 2) * 900, { q: 5, hold: 0 }); osc('square', 420 + i * 45, i * .085, .025, .07, { hold: 0 }); }
    noise(.62, 1, .28, 'highpass', 2400, { at: .04, hold: .5 }); for (const f of [1244, 1568, 1865]) osc('triangle', [[0, f * .82], [.1, f], [.7, f], [.9, f * .8]], .64, .92, .1, { vib: [28, 25], at: .05, hold: .7 }); bell(2349, 1.5, .5, .12);
  },
  charge({ osc, noise }) { // a cavalry bugle, answered by a bear
    const horn = (f, t, d) => { osc('sawtooth', [[0, f * .97], [.03, f]], t, d, .16, { lp: 1200, lpTo: 2600, at: .02, hold: .75 }); osc('square', f, t, d, .045, { lp: 2200, at: .02, hold: .75 }); };
    horn(392, 0, .12); horn(523, .13, .12); horn(659, .26, .12); horn(784, .39, .24); horn(659, .65, .12); horn(784, .78, .5); osc('sawtooth', [[0, 82], [.2, 118], [.75, 58]], 1.12, .8, .9, { vib: [27, 170], form: [[380, 1], [900, .8], [1900, .3]], at: .08, hold: .5 }); noise(1.12, .75, .16, 'bandpass', 600, { q: 1.2, to: 260, at: .1 });
  },
  chestbeat({ osc, thump, noise }) { // fists on a metal chest, then hoots
    for (let i = 0; i < 8; i++) { thump(i * .095, i % 2 ? 92 : 112, .5, .13); osc('triangle', i % 2 ? 410 : 470, i * .095, .07, .07, { hold: 0 }); }
    [[.84, 260], [1.05, 310], [1.26, 380], [1.47, 470]].forEach(([t, f]) => { osc('sawtooth', [[0, f], [.08, f * 1.5], [.17, f * 1.05]], t, .19, .75, { form: [[480, 1], [980, .8]], at: .03, hold: .5 }); noise(t, .12, .06, 'bandpass', 900, { q: 2, at: .03 }); });
  },
  fanfare({ osc }) { // a proud fanfare, and then the cheap copy of it
    const tune = (t, k, type, v, o) => [[0, 523, .1], [.11, 523, .1], [.22, 698, .16], [.4, 880, .32]].forEach(([s, f, d], i) => { osc(type, f * k * (o.off ? [1, 1.03, .955, 1.045][i] : 1), t + s, d, v, o); if (!o.off) osc(type, f * k * 1.26, t + s, d, v * .5, o); });
    tune(0, 1, 'sawtooth', .15, { lp: 2800, at: .015, hold: .75 }); tune(.86, .97, 'square', .085, { lp: 1500, q: 7, vib: [8, 55], at: .01, hold: .8, off: 1 });
  },
  agent({ osc, noise }) { // sneaking bass, finger snaps and a sting
    [[0, 82.4], [.2, 98], [.4, 116.5], [.6, 110]].forEach(([t, f]) => { osc('sawtooth', f, t, .19, .3, { lp: 900, lpTo: 200, q: 4, at: .005, hold: .1 }); osc('sine', f, t, .19, .3, { at: .005, hold: .2 }); }); for (const t of [.2, .6]) noise(t, .05, .6, 'bandpass', 2300, { q: 2.5, hold: 0 });
    for (const f of [329.6, 392, 466.2, 622.3]) osc('sawtooth', f, .84, .95, .075, { lp: 3000, lpTo: 700, vib: [5.5, 18], at: .01, hold: .15 });
  },
  rewind({ osc, noise, bell }) { // the tape runs backwards, and the same clock strikes twice
    osc('sawtooth', [[0, 240], [.3, 1500], [.6, 380], [.8, 2100]], 0, .82, .1, { lp: 3200, vib: [19, 260], at: .04, hold: .85 }); noise(0, .8, .14, 'bandpass', 700, { q: 3, to: 4200, at: .1, hold: .9 });
    for (const t of [.86, 1.3]) { noise(t, .025, .5, 'bandpass', 3200, { q: 4, hold: 0 }); bell(698, t + .04, .7, .2); bell(880, t + .04, .5, .08); }
  },
};
