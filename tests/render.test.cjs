const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const sources=['core.js','garmin.js','tanita.js','progress.js','app.js'];
function boot(seed){
 const main={innerHTML:'',addEventListener(){}},nodes=new Map([['#main',main]]);
 let data=seed,writeCount=0;
 const nav=['overview','training','body','data'].map(page=>({dataset:{page},classList:{toggle(){}},setAttribute(){}}));
 const fake=()=>({addEventListener(){},classList:{toggle(){}},setAttribute(){}});
 const context=vm.createContext({console,Intl,Date,structuredClone,localStorage:{getItem:()=>data,setItem:(k,v)=>{writeCount++;data=v}},document:{
  querySelector:s=>nodes.get(s)||null,querySelectorAll:()=>nav,getElementById:()=>null},
  window:{addEventListener(){},scrollTo(){}},location:{hash:''},navigator:{},requestAnimationFrame:()=>{},setTimeout,clearTimeout,setInterval,clearInterval});
 nodes.set('#nav',fake());nodes.set('#install',fake());nodes.set('#toast',fake());
 for(const path of sources)vm.runInContext(fs.readFileSync(path,'utf8'),context,{filename:path});
 return {main,context,go:p=>vm.runInContext('go('+JSON.stringify(p)+')',context),writes:()=>writeCount};
}
test('empty Home and every detail destination renders without writes',()=>{
 const b=boot(null);assert.match(b.main.innerHTML,/Insufficient data/);
 for(const [p,expected] of Object.entries({training:'Training',performance:'Performance',garmin:'Garmin',nutrition:'Nutrition',body:'Weight &amp; body composition',data:'Import & backup',race:'Race estimate',strength:'Strength training log',trends:'Training &amp; weight trends'})){
  b.go(p);assert.ok(b.main.innerHTML.includes(expected),p);
 }
 assert.equal(b.writes(),0);b.go('data');for(const id of ['tanitaPhoto','workouts','nutrition','restore','backup','circuitImport'])assert.match(b.main.innerHTML,RegExp('id="'+id+'"'));
});
test('seeded legacy storage produces goal status and existing pages stay readable',()=>{
 const C=require('../core.js'),b=C.blank();
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 for(let i=0;i<14;i++){
  const d=C.fromDay(C.day(date)-i),type=['Swim','Bike','Run'][i%3],hours={Swim:1,Bike:3,Run:1.7}[type],distance={Swim:3000,Bike:85000,Run:18000}[type];
  b.weights.push({date:d,kg:88+.4*i/7,source:'Daily weigh-in'});
  b.workouts.push({date:d,type,title:'Test '+type,hours,planned:hours,distance,plannedDistance:distance,tss:75,intensity:.7,power:null,hr:140});
 }
 const app=boot(JSON.stringify(b));assert.match(app.main.innerHTML,/goal-hero[^]*?<h2>On track<\/h2>/);
 assert.match(app.main.innerHTML,/goalWeightChart/);assert.match(app.main.innerHTML,/Estimated race time/);
 for(const p of ['body','training','race','performance','garmin','nutrition','strength','trends','data','overview'])app.go(p);
 assert.equal(app.writes(),0);
 assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(state)',app.context)).weights,b.weights);
});
test('RENPHO body readings appear separately from historical Tanita estimates',()=>{
 const C=require('../core.js'),b=C.blank();
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const at=day+'T00:00:00Z',source='RENPHO · Health Connect';
 b.renphoWeights=[{date:day,kg:86.4,at,source}];
 b.renphoBodyFat=[{date:day,fat:18.2,at,source}];
 b.scans=[{date:day,kg:88,fat:20,source:'Tanita scan'}];
 const app=boot(JSON.stringify(b));
 assert.match(app.main.innerHTML,/RENPHO body fat/);assert.match(app.main.innerHTML,/18\.2%/);
 app.go('body');assert.match(app.main.innerHTML,/RENPHO · home scale/);assert.match(app.main.innerHTML,/renphoFatChart/);assert.match(app.main.innerHTML,/Tanita body fat/);assert.match(app.main.innerHTML,/Optional Tanita scan/);
 assert.equal(app.writes(),0);
});
test('V5.3 renders compact dashboard insights and detail views without touching storage',()=>{
 const b=boot(null);
 for(const text of ['Recovery','data reminders','Weekly review','Incomplete evidence'])assert.ok(b.main.innerHTML.includes(text),text);
 b.go('performance');assert.match(b.main.innerHTML,/Personal bests · recorded sessions/);
 b.go('garmin');assert.match(b.main.innerHTML,/Recovery indicator/);
 b.go('race');assert.match(b.main.innerHTML,/Race estimate confidence/);
 b.go('data');assert.match(b.main.innerHTML,/Smart reminders/);
 assert.equal(b.writes(),0);
});
