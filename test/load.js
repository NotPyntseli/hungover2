const fs=require('fs'),path=require('path'),vm=require('vm');
const S=['engine','cards','bot'].map(f=>fs.readFileSync(path.join(__dirname,'../src',f+'.js'),'utf8')).join('\n');
module.exports=vm.runInThisContext('(()=>{'+S+'\nreturn {Game,CARDS,BASES,FACTIONS,botAnswer,WIN,SETS}})()');
