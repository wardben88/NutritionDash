const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const sources=['core.js','garmin.js','progress.js','coach.js','circuit.js','app.js'];
function boot(seed){
 const main={innerHTML:'',addEventListener(){}},nodes=new Map([['#main',main]]);
 let data=seed,writeCount=0;const extra=new Map();
 const nav=['overview','training','body','data','strength'].map(page=>({dataset:{page},classList:{toggle(){}},setAttribute(){}}));
 const fake=()=>({addEventListener(){},classList:{toggle(){}},setAttribute(){}});
 const context=vm.createContext({console,Intl,Date,structuredClone,localStorage:{getItem:k=>k==='fitness-dashboard-v1'?data:extra.get(k)||null,setItem:(k,v)=>{if(k==='fitness-dashboard-v1'){writeCount++;data=v}else extra.set(k,v)},removeItem:k=>extra.delete(k)},document:{
  querySelector:s=>nodes.get(s)||null,querySelectorAll:()=>nav,getElementById:()=>null,addEventListener(){}},
  window:{addEventListener(){},scrollTo(){}},location:{hash:''},navigator:{},requestAnimationFrame:()=>{},setTimeout,clearTimeout,setInterval:()=>0,clearInterval:()=>{}});
 nodes.set('#nav',fake());nodes.set('#install',fake());nodes.set('#toast',fake());
 for(const path of sources)vm.runInContext(fs.readFileSync(path,'utf8'),context,{filename:path});
 return {main,context,go:p=>vm.runInContext('go('+JSON.stringify(p)+')',context),writes:()=>writeCount,extra};
}
test('empty Home and every detail destination renders without writes',()=>{
 const b=boot(null);assert.match(b.main.innerHTML,/Insufficient data/);
 for(const [p,expected] of Object.entries({training:'Training',performance:'Performance',garmin:'Garmin',nutrition:'Nutrition',body:'Weight &amp; body composition',data:'Import & backup',race:'Race estimate',strength:'Circuit 17 · Strength training',trends:'Training &amp; weight trends'})){
  b.go(p);assert.ok(b.main.innerHTML.includes(expected),p);
 }
 assert.equal(b.writes(),0);b.go('data');for(const id of ['syncMonitor','localBackupNow','workouts','nutrition','restore','backup','circuitImport'])assert.match(b.main.innerHTML,RegExp('id="'+id+'"'));
});
test('seeded legacy storage produces goal status and existing pages stay readable',()=>{
 const C=require('../core.js'),b=C.blank();
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 for(let i=0;i<14;i++){
  const d=C.fromDay(C.day(date)-i),type=['Swim','Bike','Run'][i%3],hours={Swim:1,Bike:3,Run:1.7}[type],distance={Swim:3000,Bike:85000,Run:18000}[type];
  b.renphoWeights??=[];b.renphoWeights.push({date:d,kg:88+.4*i/7,source:'RENPHO · Health Connect',at:d+'T00:00:00Z'});
  b.workouts.push({date:d,type,title:'Test '+type,hours,planned:hours,distance,plannedDistance:distance,tss:75,intensity:.7,power:null,hr:140});
 }
 const app=boot(JSON.stringify(b));assert.match(app.main.innerHTML,/goal-hero[^]*?<h2>On track<\/h2>/);
 assert.match(app.main.innerHTML,/goalWeightChart/);assert.match(app.main.innerHTML,/Estimated race time/);
 for(const p of ['body','training','race','performance','garmin','nutrition','strength','trends','data','overview'])app.go(p);
 assert.equal(app.writes(),0);
 assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(state)',app.context)).weights,b.weights);
});
test('V5.8 removes historical scan data on first open and displays only RENPHO',()=>{
 const C=require('../core.js'),b=C.blank();
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const at=day+'T00:00:00Z',source='RENPHO · Health Connect';
 b.renphoWeights=[{date:day,kg:86.4,at,source}];
 b.renphoBodyFat=[{date:day,fat:18.2,at,source}];
 b.scans=[{date:day,kg:88,fat:20,source:'Tanita scan'}];
 const app=boot(JSON.stringify(b));
 assert.match(app.main.innerHTML,/RENPHO body fat/);assert.match(app.main.innerHTML,/18\.2%/);
 app.go('body');assert.match(app.main.innerHTML,/RENPHO · home scale/);assert.match(app.main.innerHTML,/renphoFatChart/);assert.doesNotMatch(app.main.innerHTML,/Tanita|scanForm/);assert.match(app.main.innerHTML,/Estimated lean mass/);assert.equal(app.writes(),1);assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(state.scans)',app.context)),[]);app.go('data');assert.doesNotMatch(app.main.innerHTML,/Tanita|tanitaPhoto/);assert.match(app.main.innerHTML,/Automatic local backups/);const snapshots=JSON.parse(app.extra.get('fitness-dashboard-auto-backups-v1'));assert.equal(snapshots[0].data.scans.length,0);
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

test('V5.4 overview uses actual logs, target ring, wellness and missing activity values without data writes',()=>{
 const C=require('../core.js'),b=C.blank();
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 b.nutrition=[{date:day,complete:false,kcal:1300,protein:72,carbs:140,fat:50,fiber:null,sodium:null,water:1500}];
 b.targets={kcal:2600,protein:144,carbs:280,fat:100};
 b.garminDays=[{date:day,sleepHours:7.5,restingHr:52}];
 const app=boot(JSON.stringify(b)),html=app.main.innerHTML;
 assert.equal((html.match(/class="activity-day(?: current)?"/g)||[]).length,7);
 assert.match(html,/No recorded activity/);assert.match(html,/Incomplete log/);
 assert.match(html,/--progress:50%/);assert.match(html,/aria-label="1,300 kcal logged"/);
 assert.match(html,/Logged water <strong>1\.50 L/);assert.match(html,/7\.5 <small>h/);
 assert.match(html,/52 <small>bpm/);assert.match(html,/Not recorded/);
 assert.equal(app.writes(),0);
});

test('V5.5 home and combined training view read the same saved circuit session',()=>{
 const C=require('../core.js'),b=C.blank(),at=new Date().toISOString();
 b.circuitSessions=[{at,seconds:600,planned:17,rounds:1,entries:[{round:1,exercise:'Bicep curls',target:'10 reps',resistance:'8 kg',done:true,reps:10,repsOther:null}]}];
 const app=boot(JSON.stringify(b));
 assert.match(app.main.innerHTML,/C17 ×1/);
 app.go('training');assert.match(app.main.innerHTML,/Circuit 17 · Strength/);assert.match(app.main.innerHTML,/0\.17 elapsed/);assert.match(app.main.innerHTML,/separate log/);
 app.go('strength');assert.match(app.main.innerHTML,/Start workout/);assert.match(app.main.innerHTML,/1 <small>sessions/);
 assert.equal(app.writes(),0);
});

test('V6 planned today, future calendar, recovery and advice render without writing historical records',()=>{
 const C=require('../core.js'),A=require('../coach.js'),s=C.blank();
 const d=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const next=C.fromDay(C.day(d)+1);
 s.planDays=A.parsePlan('WorkoutDay,WorkoutType,Title,PlannedDuration,PlannedDistanceInMeters,WorkoutDescription\n'+d+',Bike,Coach prescribed ride,1.5,45000,"Keep steady, easy"\n'+next+',Run,Tomorrow run,1,10000,Easy',d,next).days;
 const app=boot(JSON.stringify(s));assert.match(app.main.innerHTML,/Coach prescribed ride/);assert.match(app.main.innerHTML,/Daily performance advisor/);assert.match(app.main.innerHTML,/No current Garmin score/);
 app.go('plan');assert.match(app.main.innerHTML,/Training calendar/);assert.match(app.main.innerHTML,/planImport/);
 app.go('data');assert.match(app.main.innerHTML,/TrainingPeaks plan/);assert.equal(app.writes(),0);
 assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(state.planDays)',app.context)),s.planDays);
});
