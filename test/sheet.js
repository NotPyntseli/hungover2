const fs=require('fs');const src=['cards','art'].map(f=>fs.readFileSync(__dirname+'/../src/'+f+'.js','utf8')).join('\n');
const page=(js)=>`<body style="margin:0;background:#333;color:#fff;font:12px sans-serif"><style>i{display:inline-block;margin:2px;font-style:normal;vertical-align:top}svg{display:block}</style><script>${src};document.body.innerHTML+=${js}</script>`;
const F=['tourists','gym','janitors','bargain','appliances','loophole','adjuncts','brunch','houseplants','haunts','teatime','hussars','kongs','knockoffs','shoppers','specials'];
(async()=>{const {chromium}=require('/opt/node-tools/node_modules/playwright');const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'});
const shot=async(n,js,w,h)=>{const p=await b.newPage({viewport:{width:w,height:h}});p.on('pageerror',e=>console.log('ERR',e.message));await p.setContent(page(js));await p.screenshot({path:'/tmp/'+n+'.png'});await p.close()};
for(let k=0;k<4;k++)await shot('art'+k,`${JSON.stringify(F.slice(k*4,k*4+4))}.map(f=>Object.keys(CARDS).filter(c=>CARDS[c].f===f).map(c=>'<i style="width:200px">'+artFor(c)+c+'</i>').join('')).join('<br>')`,1850,760);
await shot('bases',`Object.keys(BASES).map(c=>'<i style="width:300px">'+artFor(c)+c+'</i>').join('')+'<br>'+Object.keys(FACTIONS).map(f=>'<i style="width:60px;background:'+FACTIONS[f].c+'">'+iconFor(f)+'</i>').join('')`,1850,1180);
await b.close()})();
