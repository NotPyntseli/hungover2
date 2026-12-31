const {Game,CARDS,BASES,FACTIONS,botAnswer,WIN,SETS}=require('./load');
const assert=require('assert');
for(const f in FACTIONS){const n=Object.values(CARDS).filter(c=>c.f===f).reduce((s,c)=>s+c.n,0);assert.equal(n,20,f+' '+n)}
assert.equal(Object.keys(BASES).length,32);
const names=[...Object.values(CARDS),...Object.values(BASES)].map(c=>c.name);assert.equal(new Set(names).size,names.length);
const FK=Object.keys(FACTIONS),pick=a=>a[Math.floor(Math.random()*a.length)];
const PR={};const reasons={};let heroes=0,pushes=0,felt=0,turns=0;const wins={},games={},played={},baseN={};let T={2:[0,0],3:[0,0],4:[0,0]};
function check(g){const seen={};const add=u=>{assert(!seen[u],'dup '+g.cards[u].id);seen[u]=1};
 for(const P of g.players)for(const z of['hand','deck','discard'])P[z].forEach(u=>{add(u);assert.equal(g.cards[u].owner,P.i)});
 for(const b of g.bases){b.crew.forEach(u=>{add(u);assert.equal(g.cards[u].at,b.uid);g.cards[u].att.forEach(add)});b.stunts.forEach(add)}
 return Object.keys(seen).length}
(async()=>{const N=+process.argv[2]||600,mode=process.argv[3]||'bot';
for(let k=0;k<N;k++){const np=2+k%3;const fs=[...FK].sort(()=>Math.random()-.5);const pl=Array.from({length:np},(_,i)=>({name:'P'+i}));
 const seed=Math.floor(Math.random()*1e9);let g;const seen={};
 const io={beat:async(kind,d)=>{if(kind==='push')pushes++;if(kind==='turn'){turns++;felt+=g.players[d.p].hang}if(kind==='stunt')played[d.id]=(played[d.id]||0)+1;if(kind==='play'){const i=g.cards[d.uid].id;played[i]=(played[i]||0)+1}},
  ask:async(p,r)=>{if(r.type==='main'){const c=g.players[p],o=r.opts.some(x=>x.k==='hero');if(o)assert(!c.powered&&c.hang<=5&&(c.credits.length||c.stunts));if(c.powered&&seen[p]!==g.turn){heroes++;seen[p]=g.turn}}if(g.answers.length>6000){console.log('LOOP',g.log.slice(-12).map(l=>l.text));process.exit(1)}if(r.type==='main'){assert.equal(check(g),40*np);for(const c of g.crew()){const w=g.why(c),sum=w.reduce((s,x)=>s+x.n,g.def(c).power);assert.equal(Math.max(0,sum),g.power(c),'reasons do not add up: '+c.id+JSON.stringify(w));for(const x of w){reasons[x.id]=(reasons[x.id]||0)+1;assert(x.id,'no cause for '+c.id)}}}JSON.stringify(g.view(p));
   if(mode==='random'){const n=r.min+Math.floor(Math.random()*(r.max-r.min+1));return r.opts.map((_,i)=>i).sort(()=>Math.random()-.5).slice(0,n)}return botAnswer(g,p,r)}};
 g=new Game(seed,pl,io,[],Object.keys(SETS));try{await g.run()}catch(e){console.log(e.stack,g.log.slice(-5));process.exit(1)}
 T[np][0]++;T[np][1]+=g.turn;g.players.forEach((p,i)=>p.factions.forEach(f=>{games[f]=(games[f]||0)+1;if(g.over===i)wins[f]=(wins[f]||0)+np/2}));
 g.players.forEach((p,i)=>{const q=[...p.factions].sort().join('+');const a=PR[q]=PR[q]||[0,0,0,0];const o=np===2?0:2;a[o]++;if(g.over===i)a[o+1]+=np/2});
 if(k%20===0){const h=new Game(seed,pl,{beat:async()=>{},ask:()=>{throw Error('replay ran out')}},g.answers,g.sets);await h.run();assert.deepEqual(h.players,g.players);assert.deepEqual(h.log,g.log)}
}
console.log('avg turns',Object.entries(T).map(([n,[c,t]])=>n+'p '+(t/c/n).toFixed(1)+' rounds').join(', '));
console.log(FK.map(f=>f+' '+(wins[f]/games[f]/1).toFixed(2)).join('  '),'(0.50 = fair)');
const J=process.argv[4];if(J)require('fs').writeFileSync(J,JSON.stringify(PR));console.log('hero powers/game',(heroes/N).toFixed(1));console.log('pushes/game',(pushes/N).toFixed(1),'avg hang felt',(felt/turns).toFixed(2));console.log('sources of power changes seen:',Object.keys(reasons).length);console.log('never played:',Object.keys(CARDS).filter(c=>!played[c]).join()||'none');
})();
