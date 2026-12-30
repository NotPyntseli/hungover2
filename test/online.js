// Plays full games through real, separate browser contexts by clicking the page. usage: online.js players [drop]
const {chromium}=require('/opt/node-tools/node_modules/playwright');const np=+process.argv[2]||2;const drop=process.argv.includes('drop');
const P=process.env.HTTPS_PROXY;
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',proxy:P?{server:P,bypass:'localhost,127.0.0.1'}:undefined,args:['--disable-features=WebRtcHideLocalIpsWithMdns']});
const ps=[];const errs=[];const names=['Aino','Bo','Cleo','Dax'];const url='file://'+__dirname+'/../dist/index.html';
const mk=async i=>{const c=await b.newContext({viewport:{width:1300,height:850},reducedMotion:'reduce'});const p=await c.newPage();p.on('pageerror',e=>errs.push(names[i]+': '+e.message));p.on('dialog',d=>d.accept());await p.goto(url);await p.fill('#name',names[i]);return ps[i]=p};
const h=await mk(0);await h.click('[data-do=host]');await h.waitForFunction(()=>__hungover.link.status==='open',null,{timeout:30000});const code=await h.textContent('.codebox b');console.log('table open on the real matchmaking service');
for(let i=1;i<np;i++){const p=await mk(i);await p.fill('#code',code.toLowerCase());await p.click('#joinf button');await p.waitForSelector('.seats',{timeout:30000})}
await h.waitForFunction(n=>document.querySelectorAll('.seats li:not(.empty)').length===n,np);
await h.evaluate(()=>{__hungover.link.speed=.02});await h.click('[data-do=begin]');
let clicks=0,types={},roars=0,dropped=false,maxTurn=0,leak=0;const t0=Date.now();
const step=async(p,i)=>p.evaluate(([i])=>{const v=__hungover.V;if(!v)return null;if(v.over!=null)return{over:v.over,scores:v.players.map(p=>p.score)};
 const r=v.req;const vis=[...document.querySelectorAll('.chooser .pick,.chooser [data-do=ans],.fac [data-do=ans]')];const R=a=>a[Math.floor(Math.random()*a.length)];const ck=s=>{const e=typeof s==='string'?R([...document.querySelectorAll(s)].filter(x=>!x.disabled)):s;if(!e)return false;e.click();return true};
 if(document.querySelector('#modal.open'))return ck('#modal [data-do=use]')?{t:'use'}:(ck('#modal [data-do=close]'),{t:'close'});
 if(!r)return{wait:1,turn:v.turn};
 if(r.type==='main'&&!!document.querySelector('.cap:not(:disabled)')!==r.opts.some(o=>o.k==='hero'))return{t:'hero',bad:'Hero Power button is out of step'};const t=r.type;let ok=true;
 if(t==='draft'||t==='option'||t==='player')ok=ck(vis.length?R(vis):null);
 else if(t==='card'){if(document.querySelector('.chooser [data-do=done]:not([disabled])'))ok=ck('.chooser [data-do=done]');else if(r.min===0&&Math.random()<.3)ok=ck('.chooser [data-do=none]');else ok=ck('.chooser .pick:not(.picked)');const need=document.querySelectorAll('.pick.picked').length;}
 else if(t==='main'){if(document.querySelector('.hc.sel')){ok=ck('.prompt [data-do=ans]')||ck('.mini.target')||ck('.basecard[data-do=base]')||ck('[data-do=unsel]')}else{const u=document.querySelector('.usable');const king=[...document.querySelectorAll('.mini[data-id=rexina]')].find(x=>/roar/.test(x.getAttribute('aria-label')));if(king&&Math.random()<.3){king.click();return{t:'king'}}if(u&&Math.random()<.3)ok=ck(u);else ok=Math.random()<.25&&ck('.cap')||Math.random()<.12&&ck('.round')||ck('.hc:not(.dim)')||ck('.prompt .main')}}
 else if(t==='crew'){if(r.max>1)ok=(Math.random()<.5&&ck('.mini.target:not(.picked)'))||ck('.prompt [data-do=done]')||ck('.mini.target:not(.picked)');else ok=ck('.mini.target')}
 else if(t==='base')ok=ck('.basecard[data-do=base]');
 return{t,ok,turn:v.turn,bad:!ok&&r?JSON.stringify(r).slice(0,300):0}},[i]);
let done=false,stuck=0;while(!done&&Date.now()-t0<150000){let any=false;for(let i=0;i<ps.length;i++){const s=await step(ps[i],i);if(!s)continue;if(s.over!=null){done=s;continue}if(s.t){any=true;clicks++;types[s.t]=(types[s.t]||0)+1}if(s.bad){console.log('STUCK',names[i],s.bad);await ps[i].screenshot({path:'/tmp/stuck.png'});process.exit(1)}maxTurn=Math.max(maxTurn,s.turn||0);
  if(drop&&!dropped&&maxTurn>=6&&i===1){dropped=true;await ps[1].reload();await ps[1].waitForSelector('[data-do=rejoin]');await ps[1].click('[data-do=rejoin]');await ps[1].waitForSelector('.table',{timeout:30000});console.log('guest reloaded and rejoined mid-game');
   const before=await h.evaluate(()=>[__hungover.link.game.answers.length,JSON.stringify(__hungover.link.game.players.map(p=>[p.hand,p.score]))]);await h.reload();await h.click('[data-do=resume]');await h.waitForSelector('.table',{timeout:30000});await h.waitForFunction(()=>__hungover.link.pending);const after=await h.evaluate(()=>[__hungover.link.game.answers.length,JSON.stringify(__hungover.link.game.players.map(p=>[p.hand,p.score]))]);console.log('host reloaded, same state:',JSON.stringify(before)===JSON.stringify(after));await h.evaluate(()=>{__hungover.link.speed=.02});
   await ps[1].waitForFunction(()=>__hungover.link.conn&&__hungover.link.conn.open&&document.querySelector('.table')&&!/Reconnecting/.test(document.body.innerText),null,{timeout:60000});console.log('guest found the host again')}}
 if(!any)await new Promise(r=>setTimeout(r,8))}
const views=await Promise.all(ps.map(p=>p.evaluate(()=>({s:__hungover.V.players.map(p=>p.score),o:__hungover.V.over,hidden:!JSON.stringify(__hungover.V.players).includes('"deck":['),roar:__hungover.Sound.log.includes('roar')}))));
console.log(np+' players',done?'FINISHED':'TIMEOUT','turns',maxTurn,'clicks',clicks,JSON.stringify(types),'in',((Date.now()-t0)/1000).toFixed(0)+'s');console.log('all screens agree:',views.every(v=>JSON.stringify(v.s)===JSON.stringify(views[0].s)&&v.o===views[0].o),JSON.stringify(views));console.log('Hero Power used',await h.evaluate(()=>__hungover.link.game.log.filter(l=>/uses Hero Power/.test(l.text)).length),'times');console.log('page errors:',errs.length?errs:'none');
await b.close();process.exit(done&&!errs.length?0:1)})().catch(e=>{console.log('FAIL',e.message.slice(0,600));process.exit(1)});
