const {chromium}=require('/opt/node-tools/node_modules/playwright');
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',proxy:process.env.HTTPS_PROXY?{server:process.env.HTTPS_PROXY,bypass:'localhost,127.0.0.1'}:undefined,args:['--ignore-certificate-errors-spki-list']});
const run=async(name,w,h,touch)=>{const c=await b.newContext({viewport:{width:w,height:h},hasTouch:!!touch,ignoreHTTPSErrors:false});const p=await c.newPage();p.on('pageerror',e=>console.log(name,'ERR',e.message));p.on('console',m=>m.type()==='error'&&console.log(name,m.text()));
await p.goto('file://'+__dirname+'/../dist/index.html');await p.waitForTimeout(700);console.log(name,'font',await p.evaluate(()=>document.fonts.check('20px Shrikhand')&&[...document.fonts].some(f=>f.status==='loaded')));
await p.screenshot({path:`/tmp/${name}-home.png`});
await p.click('[data-do=solo]');await p.click('[data-do=bot]');await p.click('[data-do=bot]');await p.screenshot({path:`/tmp/${name}-lobby.png`});
await p.evaluate(()=>{__hungover.link.speed=.05});await p.click('[data-do=begin]');
let shot=0;for(let i=0;i<400&&shot<2;i++){await p.waitForTimeout(25);const s=await p.evaluate(()=>{const v=__hungover.V;return v&&v.req?{t:v.req.type,ready:v.ready,turn:v.turn}:null});if(!s)continue;
 if(s.t==='draft'&&!shot){shot=.5;await p.screenshot({path:`/tmp/${name}-draft.png`})}
 if(s.t==='main'&&s.turn>=14){await p.evaluate(()=>{__hungover.link.speed=1});await p.waitForTimeout(1500);await p.locator('.hc:not(.dim)').first().click();if(w>1100)await p.hover('.mini');await p.waitForTimeout(500);await p.screenshot({path:`/tmp/${name}-table.png`});shot=2;break}
 await p.evaluate(()=>{const l=__hungover.link,q=l.pending;if(q&&q.p===0){l.seats[0].bot=true;l.nudge();setTimeout(()=>{l.seats[0].bot=false},60)}})}
await c.close()};
await Promise.all([run('d',1440,900),run('m',390,844,1)]);await b.close()})();
