// One free mulligan each: rules in the engine, then the question in the page.
const {chromium}=require('/opt/node-tools/node_modules/playwright'),assert=require('assert'),L=require('./load');
(async()=>{let swaps=0;for(let k=0;k<400;k++){const np=2+k%3,asked=[];let g;const before={};const FK=Object.keys(L.FACTIONS).sort(()=>Math.random()-.5);
 const io={beat:async()=>{},ask:async(p,r)=>{assert.equal(r.hint,'mulligan');asked.push(p);before[p]=[...g.players[p].hand];const a=Math.random()<.5?1:0;swaps+=a;before['a'+p]=a;return [a]}};
 g=new L.Game(k*31+7,Array.from({length:np},(_,i)=>({name:'P'+i,factions:[FK[2*i],FK[2*i+1]]})),io,[],Object.keys(L.SETS));await g.setup();assert.deepEqual(asked,[g.first,...g.others(g.first)],'everyone is asked once');
 for(const P of g.players){assert.equal(P.hand.length,5);assert.equal(P.deck.length,35);assert.equal(new Set([...P.hand,...P.deck]).size,40);if(!before['a'+P.i])assert.deepEqual(P.hand,before[P.i])}}
console.log('400 openings ok,',swaps,'swaps');
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'}),err=[];
for(const [w,h,n] of [[1300,850,'desk'],[390,844,'phone']]){const p=await b.newPage({viewport:{width:w,height:h}});p.on('pageerror',e=>err.push(e.message));await p.goto('file://'+__dirname+'/../dist/preview.html');await p.click('[data-do=solo]');await p.evaluate(()=>{__hungover.link.speed=.02});await p.click('[data-do=begin]');
for(let i=0;i<2;i++){await p.waitForSelector('.fac [data-do=ans]');await p.waitForTimeout(150);await p.locator('.fac [data-do=ans]').first().click()}
await p.waitForSelector('.pickcards.open');await p.waitForTimeout(3600);await p.screenshot({path:`/tmp/m-${n}.png`});const H=()=>p.evaluate(()=>__hungover.link.game.players[0].hand.join());const a=await H();assert.equal(await p.locator('.pickcards.open .card').count(),5);await p.click('.chooser [data-do=ans][data-a="1"]');await p.waitForFunction(()=>!document.querySelector('.pickcards.open'));const z=await H();assert.notEqual(a,z);await p.waitForFunction(()=>__hungover.link.game.turn>0);assert.equal(await p.evaluate(()=>__hungover.link.game.log.filter(l=>/Night owl swaps/.test(l.text)).length),1);console.log(n,'swapped once, then the game starts');await p.close()}
console.log('errors',err);await b.close();process.exit(err.length?1:0)})().catch(e=>{console.log(e.stack.slice(0,700));process.exit(1)});
