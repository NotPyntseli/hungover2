// All sounds are made on the spot with Web Audio; nothing is sampled.
const Sound = (() => {
  let ac = null, muted = false; try { muted = localStorage.getItem('hungover-mute') === '1'; } catch {}
  const ctx = () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch {} return ac; };
  const tone = (f, t, d, type = 'triangle', v = .12, to) => { const a = ctx(); if (!a) return; const o = a.createOscillator(), n = a.createGain(), s = a.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, s); if (to) o.frequency.exponentialRampToValueAtTime(to, s + d); n.gain.setValueAtTime(0, s); n.gain.linearRampToValueAtTime(v, s + .012); n.gain.exponentialRampToValueAtTime(.001, s + d); o.connect(n).connect(a.destination); o.start(s); o.stop(s + d + .05); };
  const FX = {
    play() { tone(190, 0, .12, 'triangle', .2, 90); }, stunt() { tone(420, 0, .12, 'square', .05, 760); tone(620, .09, .16, 'triangle', .1); },
    tick() { tone(900, 0, .04, 'square', .035); },
    turn() { tone(660, 0, .3, 'sine', .14); tone(990, .12, .45, 'sine', .12); }, destroy() { tone(240, 0, .28, 'sawtooth', .07, 50); },
    push() { [0, .11, .22, .33].forEach((t, i) => tone(260 + i * 45, t, .1, 'sine', .16, 180 + i * 45)); },
    full() { [0, .14, .28].forEach(t => tone(520, t, .12, 'square', .05)); }, score() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .1, .4, 'triangle', .13)); },
    feat() { [784, 988, 1319].forEach((f, i) => tone(f, .1 + i * .09, .5, 'sine', .11)); tone(2637, .4, .5, 'sine', .035); },
    babble(text, note = 260, rate = 1) { // a cartoon voice: one buzz for each vowel, up at the end for a question
      const v = text.toLowerCase().match(/[aeiouy]+/g) || ['a'], step = .13 / rate, up = text.endsWith('?'); v.forEach((c, i) => { const f = note * ({ a: 1.12, e: 1.25, i: 1.4, o: .95, u: .88, y: 1.3 }[c[0]]) * (up && i > v.length - 3 ? 1.3 : 1); tone(f, i * step, step * .92, 'sawtooth', .05, f * .86); tone(f * 2, i * step, step * .8, 'triangle', .07, f * 1.7); });
    },
    over() { [523, 523, 659, 784, 659, 1047].forEach((f, i) => tone(f, i * .15, .5, 'triangle', .14)); },
    roar() {
      const a = ctx(); if (!a) return; const t = a.currentTime, D = 1.9, out = a.createGain(), shape = a.createWaveShaper(), k = new Float32Array(256);
      for (let i = 0; i < 256; i++) { const x = i / 128 - 1; k[i] = Math.tanh(x * 5); } shape.curve = k;
      out.gain.setValueAtTime(.0001, t); out.gain.exponentialRampToValueAtTime(.42, t + .16); out.gain.setValueAtTime(.42, t + .9); out.gain.exponentialRampToValueAtTime(.001, t + D);
      const growl = a.createGain(), lfo = a.createOscillator(), depth = a.createGain(); growl.gain.value = .6; lfo.frequency.setValueAtTime(34, t); lfo.frequency.linearRampToValueAtTime(19, t + D); depth.gain.value = .45; lfo.connect(depth).connect(growl.gain); lfo.start(t); lfo.stop(t + D);
      for (const m of [1, 1.51, 2.02]) { const o = a.createOscillator(), n = a.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(70 * m, t); o.frequency.exponentialRampToValueAtTime(150 * m, t + .3); o.frequency.exponentialRampToValueAtTime(42 * m, t + D); n.gain.value = .28 / m; o.connect(n).connect(growl); o.start(t); o.stop(t + D); }
      const buf = a.createBuffer(1, a.sampleRate * D, a.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = a.createBufferSource(), bp = a.createBiquadFilter(), ng = a.createGain(); src.buffer = buf; bp.type = 'bandpass'; bp.Q.value = 1.1; bp.frequency.setValueAtTime(380, t); bp.frequency.linearRampToValueAtTime(1100, t + .35); bp.frequency.linearRampToValueAtTime(240, t + D); ng.gain.value = .5; src.connect(bp).connect(ng).connect(growl); src.start(t);
      const mouth = a.createBiquadFilter(); mouth.type = 'peaking'; mouth.gain.value = 11; mouth.Q.value = 1.6; mouth.frequency.setValueAtTime(420, t); mouth.frequency.linearRampToValueAtTime(820, t + .4); mouth.frequency.linearRampToValueAtTime(300, t + D);
      const low = a.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 2600; growl.connect(shape).connect(mouth).connect(low).connect(out).connect(a.destination);
    },
  };
  let last = null; // one ace sound at a time: a new one fades the old one out
  const ace = id => { const a = ctx(), f = ACE_FX[ACES[id]]; if (!a || !f) return; if (last) { last.gain.cancelScheduledValues(a.currentTime); last.gain.setTargetAtTime(0, a.currentTime, .03); } const o = last = a.createGain(), c = a.createDynamicsCompressor(); o.gain.value = .75; o.connect(c).connect(a.destination); f(aceKit(a, o)); setTimeout(() => { o.disconnect(); c.disconnect(); if (last === o) last = null; }, 3200); };
  return { log: [], ace(id) { const n = ACES[id]; if (!n) return; if (n === 'roar') return this.play(n); this.log.push(n); if (this.log.length > 50) this.log.shift(); if (!muted) try { ace(id); } catch {} }, play(n) { this.log.push(n); if (this.log.length > 50) this.log.shift(); if (!muted && FX[n]) try { FX[n](); } catch {} }, babble(...a) { if (!muted) try { FX.babble(...a); } catch {} }, get muted() { return muted; }, toggle() { muted = !muted; try { localStorage.setItem('hungover-mute', muted ? '1' : '0'); } catch {} return muted; }, wake: ctx };
})();
