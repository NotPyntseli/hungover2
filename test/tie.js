// Forces ties at the top and checks the play-off: only tied players act and score, and the winner is ahead.
const {Game,botAnswer,WIN}=require('./load'),assert=require('assert');
(async()=>{const T={};let natural=0,n=0;for(let k=0;k<900;k++){const np=2+k%3,tied=np===2?2:2+(k>>2)%(np-1),lv=k%5?WIN:WIN+2;let g,done=false,at=0,frozen;
 g=new Game(k*7919+1,Array.from({length:np},(_,i)=>({name:'P'+i})),{beat:async(kind,d)=>{if(kind==='duel'){assert(d.who.length>1);if(!frozen){assert.equal(g.duel.length,d.who.length);frozen=g.players.map(p=>p.score);at=g.turn}}},
  ask:async(p,r)=>{if(!done&&g.ready&&g.turn===6&&r.type==='main'){done=true;const f=(p+1)%np;g.players.forEach(P=>P.score=5);for(let i=0;i<tied;i++)g.players[(f+i)%np].score=lv}
   if(g.duel){assert.equal(g.scoring&&r.hint==='ambush'?g.duel.includes(p):true,true);if(r.type==='main')assert(g.duel.includes(p),'a player who is out got a turn')}return botAnswer(g,p,r)}},[]);
 await g.run();assert(g.turn<400,'never ended');if(!frozen){natural++;continue}n++;
 const s=g.players.map(p=>p.score),w=g.over;assert(g.duel.includes(w));for(const i of g.duel)if(i!==w)assert(s[w]>s[i],'winner not ahead');
 g.players.forEach((p,i)=>{if(frozen&&!g.duel.includes(i)&&g.duel.length===tied)assert.equal(s[i],frozen[i],'a player who is out scored')});
 const t=T[np+'p, '+tied+' tied']||=[0,0,0];t[0]++;t[1]+=(g.turn-at)/g.duel.length;t[2]=Math.max(t[2],(g.turn-at)/g.duel.length)}
console.log(n,'play-offs,',natural,'games settled in the turn of the tie');for(const k in T)console.log(k+':',T[k][0],'games, average',(T[k][1]/T[k][0]).toFixed(1),'extra rounds, longest',T[k][2].toFixed(0))})().catch(e=>{console.log(e.stack);process.exit(1)});
