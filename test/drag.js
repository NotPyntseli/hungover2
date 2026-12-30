// Plays the table by dragging only: mouse on desktop, real touch events on a phone-sized screen. usage: drag.js
const {chromium}=require('/opt/node-tools/node_modules/playwright');
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'});let bad=0;
const run=async(name,vw,vh,touch)=>{const c=await b.newContext({viewport:{width:vw,height:vh},hasTouch:touch,isMobile:touch}),p=await c.newPage();p.setDefaultTimeout(15000);const err=[];p.on('pageerror',e=>err.push(e.message));p.on('dialog',d=>d.accept());await p.goto('file://'+__dirname+'/../index.html');
 const cdp=await c.newCDPSession(p);const T=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
 const down=(x,y)=>touch?T('touchStart',x,y):p.mouse.move(x,y).then(()=>p.mouse.down()),move=async(x0,y0,x,y)=>{for(let i=1;i<=6;i++){touch?await T('touchMove',x0+(x-x0)*i/6*(i<3?.3:1),y0+(y-y0)*i/6):await p.mouse.move(x0+(x-x0)*i/6,y0+(y-y0)*i/6)}},up=()=>touch?T('touchEnd'):p.mouse.up();
 const S={back:0,crew:0,now:0,aim:0,oncrew:0,base:0,refused:0};
 await p.evaluate(()=>localStorage.clear());await p.click('[data-do=solo]');await p.evaluate(()=>{__hungover.link.speed=.01;__hungover.link.begin()});
 const bot=()=>p.evaluate(()=>{const l=__hungover.link;l.seats[0].bot=true;l.nudge();l.seats[0].bot=true;setTimeout(()=>{l.seats[0].bot=false},8)});
 // stack my deck with cards that go on a crew or ask for a base, so those drops come up often
 await p.waitForFunction(()=>__hungover.link.game);let stacked=false;const {CARDS}=require('./load');const ids=Object.keys(CARDS).filter(k=>CARDS[k].kind==='oncrew'||(CARDS[k].kind==='now'&&/^Choose a base/.test(CARDS[k].text)));
 const t0=Date.now();let shot=false;
 while(Date.now()-t0<45000&&!await p.evaluate(()=>__hungover.V&&__hungover.V.over!=null)){
  if(!stacked)stacked=await p.evaluate(ids=>{const g=__hungover.link.game;if(!g.ready)return false;g.players[0].deck.forEach((u,i)=>{if(i%4)g.cards[u].id=ids[Math.floor(Math.random()*ids.length)]});return true},ids);
  const s=await p.evaluate(()=>{const V=__hungover.V,q=V&&V.req,l=__hungover.link;if(!q||!l.pending||l.pending.p!==0||!document.querySelector('.table'))return q?{t:'other'}:null;if(q.type!=='main')return{t:'other'};
   const o=q.opts.filter(x=>x.k==='play');if(!o.length)return{t:'other'};const pl=o.filter(x=>!x.aims||x.aims.length)[0]&&o.filter(x=>!x.aims||x.aims.length)[Math.floor(Math.random()*o.filter(x=>!x.aims||x.aims.length).length)];if(!pl)return{t:'other'};const el=document.querySelector(`.hc[data-uid="${pl.uid}"]`);document.getAnimations().forEach(a=>{try{a.finish()}catch{}});el.scrollIntoView({inline:'center',block:'nearest',behavior:'instant'});
   const to=pl.base?document.querySelector(`.base[data-uid="${pl.base}"] .basecard`):pl.crew?document.querySelector(`.mini[data-uid="${pl.crew}"]`):document.querySelector(`.base[data-uid="${(pl.aims||V.bases.map(b=>b.uid))[Math.floor(Math.random()*(pl.aims||V.bases).length)]}"] .basecard`);
   to.scrollIntoView({inline:'center',block:'nearest',behavior:'instant'});const c=e=>{const r=e.getBoundingClientRect();return[r.left+r.width/2,r.top+Math.min(r.height/2,45)]};const text=el.querySelector('.txt').innerText;const kind=pl.base?(el.querySelector('.crewcard')?'crew':'base'):pl.crew?'oncrew':pl.aims?'aim':'now';
   return{t:'main',from:c(el),to:c(to),kind,uid:pl.uid,n:l.game.answers.length,base:to.closest('.base').dataset.uid}});
  if(!s){await p.waitForTimeout(5);continue}if(s.t==='other'){await bot();await p.waitForTimeout(14);continue}
  await p.waitForTimeout(30);const inHand=()=>p.evaluate(u=>__hungover.link.game.players[0].hand.includes(u),s.uid);
  // first drop it nowhere: it must come back
  if(S.back<4){await down(...s.from);const no=[s.from[0],vh<900&&touch?4:4];await move(...s.from,...no);const lit=await p.locator('.dragging').count();await up();await p.waitForFunction(()=>!document.querySelector('.dragcard')&&!document.querySelector('.dragging'),null,{timeout:3000}).catch(()=>{});if(!lit||!await inHand()||await p.locator('.dragcard').count()||await p.evaluate(()=>__hungover.link.game.answers.length)!==s.n){console.log(name,'BAD return',lit);bad++}S.back++;}
  await p.waitForTimeout(20);await down(...s.from);await move(...s.from,...s.to);const lit=await p.evaluate(()=>[document.querySelectorAll('.over').length,document.querySelectorAll('.target,.dropzone').length]);if(!shot&&s.kind==='crew'&&S.crew>1){shot=true;await p.screenshot({path:`/tmp/drag-${name}.png`})}const dbg=await p.evaluate(([x,y])=>{const e=document.elementFromPoint(x,y);return[e&&e.className&&String(e.className.baseVal??e.className),e&&e.closest('.hc')?.dataset.uid,!!__hungover.V.req,document.querySelector('.prompt').innerText.slice(0,60),__hungover.link.seats[0].bot]},s.from);await up();await p.waitForFunction(()=>!document.querySelector('.dragcard'),null,{timeout:3000}).catch(()=>{});await p.waitForTimeout(40);
  const r=await p.evaluate(([n,u])=>{const g=__hungover.link.game;const k=g.cards[u];return{played:g.answers.length>n,at:k.at,on:k.on}},[s.n,s.uid]);
  if(!r.played||lit[0]!==1){console.log(name,'BAD drop',s.kind,s.uid,r,lit,dbg);bad++;if(bad>3)break}else S[s.kind]++;
  if(s.kind==='aim'){await p.waitForTimeout(80);const a=await p.evaluate(n=>{const g=__hungover.link.game;const q=__hungover.V.req;return{len:g.answers.length-n,q:q&&q.type==='base'&&q.title}},s.n);if(a.len<2)console.log(name,'BAD aim not used',a),S.refused++,bad++}
 }
 if(!S.aim||!S.oncrew||!S.crew){console.log(name,'did not cover every kind of drop');bad++}console.log(name,JSON.stringify(S),'errors',err.length?err:'none');bad+=err.length;await c.close()};
await Promise.all([run('mouse',1300,850,false),run('touch',390,844,true)]);await b.close();process.exit(bad?1:0)})().catch(e=>{console.log('FAIL',e.message);process.exit(1)});
