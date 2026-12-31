// Taunts: a few lines anyone can say, plus one from each of your factions. Every faction has its own voice.
const TAUNTS = {
  hi: { label: 'Greet', text: 'Evening, night owls!' }, nice: { label: 'Praise', text: 'Not bad. For a sober person.' }, oops: { label: 'Oops', text: 'That was the hot sauce talking.' },
  hurry: { label: 'Hurry up', text: 'Any day now. My kebab is getting cold.' }, mock: { label: 'Tease', text: 'I have seen scarier salads.' }, gg: { label: 'Good game', text: 'Good game. Same time tomorrow?' },
  tourists: { text: 'We crossed a galaxy for this?' }, gym: { text: 'You smell medium rare.' }, janitors: { text: 'Mind the floor. I am about to wipe it with you.' }, bargain: { text: 'I will take your points. Half price!' },
  appliances: { text: 'Error. Worthy opponent not found.' }, loophole: { text: 'Read the small print. You lose!' }, adjuncts: { text: 'I cast better spells in my sleep.' }, brunch: { text: 'Brains? No thanks. Yours looks empty.' },
  houseplants: { text: 'I am growing on you. Literally.' }, haunts: { text: 'We are closed. So are your chances.' }, teatime: { text: 'One steaming cup of defeat, coming up.' }, hussars: { text: 'Bear with me while I win.' },
  kongs: { text: 'Your plan went bananas. I blended it.' }, knockoffs: { text: 'I would copy your moves, if they were any good.' }, shoppers: { text: 'I was never here. Neither were your points.' }, specials: { text: 'I have already seen how this ends. Badly, for you.' },
};
const COMMON = ['hi', 'nice', 'oops', 'hurry', 'mock', 'gg'];
const mayTaunt = (k, factions) => typeof k === 'string' && (COMMON.includes(k) || factions.includes(k)) && Object.hasOwn(TAUNTS, k);
// pitch and speed for a speaking voice, and the note its babble sits on when the browser has no English voice
const VOICE = { tourists: [1.8, 1.1, 520], gym: [.3, .9, 95], janitors: [.8, 1.15, 210], bargain: [.6, 1, 150], appliances: [.1, .95, 180], loophole: [2, 1.25, 620], adjuncts: [1.35, 1, 380], brunch: [.2, .7, 85], houseplants: [.5, .85, 130], haunts: [1.6, .75, 440], teatime: [1.1, 1, 300], hussars: [.4, .9, 110], kongs: [.5, 1.1, 120], knockoffs: [1.7, .95, 480], shoppers: [.7, .85, 170], specials: [1.4, 1.3, 400] };
function speak(k, faction) {
  Sound.log.push('taunt:' + k); if (Sound.muted) return; const [pitch, rate, note] = VOICE[TAUNTS[k].label ? faction : k] || [1, 1, 260], text = TAUNTS[k].text, babble = () => Sound.babble(text, note, rate);
  try {
    const s = window.speechSynthesis, vs = s ? s.getVoices().filter(v => /^en/i.test(v.lang)) : [], v = vs.find(x => x.localService && x.default) || vs.find(x => x.localService) || vs[0]; if (!v) return babble();
    s.cancel(); const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.pitch = pitch; u.rate = rate; u.volume = .9; let on = false; u.onstart = () => { on = true; }; u.onerror = e => { if (!on && e.error !== 'canceled' && e.error !== 'interrupted') babble(); }; s.speak(u);
  } catch { babble(); }
}
try { window.speechSynthesis.getVoices(); } catch {} // browsers load the list late, so ask early
