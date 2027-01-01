const L=require('./load');
// every base, arms wearer wins / loses / ties, on own or the rival's turn
(async()=>{const bad={};for(const id of Object.keys(L.BASES))for(const pin of ['','toad','hibernate'])for(const res of ['win','lose','tie'])for(const cur of [0,1]){let asked=0,step=0,g;
 const io={beat:async()=>{},ask:async(p,r)=>{if(/swing/.test(r.title)){asked++;return [0]}return Array.from({length:r.min},(_,i)=>i)}};
 g=new L.Game(5,[{name:'a',factions:['kongs','gym']},{name:'b',factions:['tourists','hussars']}],io,[],Object.keys(L.SETS));await g.setup();g.cur=cur;g.turn=3;const b=g.bases[0];b.id=id;
 const mk=(cid,p)=>{const c={uid:g.uid++,id:cid,owner:p,ctrl:p};g.reset(c);g.cards[c.uid]=c;return c};const put=(c)=>{c.at=b.uid;b.crew.push(c.uid);return c};
 const a=put(mk('pulp',0));const s=mk('spring',0);s.on=a.uid;a.att.push(s.uid);const z=put(mk('zib',1));if(pin==='toad')put(mk('toad',1));if(pin==='hibernate'){const h=mk(pin,0);h.on=a.uid;a.att.push(h.uid)}const d=g.power(z)-g.power(a);if(res==='win')a.tok=d+5;if(res==='lose')z.tok=5;if(res==='tie')a.tok=d;
 for(const P of g.players)P.hand=[];await g.score(b,cur);if(!asked||!a.at)(bad[id+' '+res]=bad[id+' '+res]||[]).push(cur)}console.log('not offered:',bad);if(Object.keys(bad).length)process.exit(1)})();
