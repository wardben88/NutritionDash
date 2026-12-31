const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const sources=['core.js','garmin.js','progress.js','coach.js','training-calendar.js','circuit.js','nutrition-coach.js','app.js'];
function boot(seed){
 const events={};const main={innerHTML:'',addEventListener(k,f){(events[k]??=[]).push(f)}},nodes=new Map([['#main',main]]);
 let data=seed,writeCount=0;const extra=new Map();
 const nav=['overview','training','progress','strength'].map(page=>({dataset:{page},classList:{toggle(){}},setAttribute(){}}));
 const fake=()=>({addEventListener(){},classList:{toggle(){}},setAttribute(){}});
 const context=vm.createContext({console,Intl,Date,structuredClone,localStorage:{getItem:k=>k==='fitness-dashboard-v1'?data:extra.get(k)||null,setItem:(k,v)=>{if(k==='fitness-dashboard-v1'){writeCount++;data=v}else extra.set(k,v)},removeItem:k=>extra.delete(k)},document:{
  querySelector:s=>nodes.get(s)||null,querySelectorAll:()=>nav,getElementById:()=>null,addEventListener(){}},
  window:{addEventListener(){},scrollTo(){}},location:{hash:''},navigator:{},requestAnimationFrame:()=>{},setTimeout,clearTimeout,setInterval:()=>0,clearInterval:()=>{}});
 nodes.set('#nav',fake());nodes.set('#install',fake());nodes.set('#toast',fake());
 for(const path of sources)vm.runInContext(fs.readFileSync(path,'utf8'),context,{filename:path});
 return {main,context,events,go:p=>vm.runInContext('go('+JSON.stringify(p)+')',context),writes:()=>writeCount,extra};
}
test('empty Home and every detail destination renders without writes',()=>{
 const b=boot(null);assert.match(b.main.innerHTML,/Insufficient data/);
 for(const [p,expected] of Object.entries({training:'Training',performance:'Performance',garmin:'Garmin',nutrition:'Nutrition',body:'<h2>Body</h2>',data:'Settings &amp; sync',race:'Race estimate',strength:'<h2>Circuit</h2>',trends:'Training &amp; weight trends'})){
  b.go(p);assert.ok(b.main.innerHTML.includes(expected),p);
 }
 assert.equal(b.writes(),0);b.go('data');for(const id of ['syncMonitor','localBackupNow','workouts','restore','backup','circuitImport'])assert.match(b.main.innerHTML,RegExp('id="'+id+'"'));
});
test('seeded legacy storage produces goal status and existing pages stay readable',()=>{
 const C=require('../core.js'),b=C.blank();
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 for(let i=0;i<14;i++){
  const d=C.fromDay(C.day(date)-i),type=['Swim','Bike','Run'][i%3],hours={Swim:1,Bike:3,Run:1.7}[type],distance={Swim:3000,Bike:85000,Run:18000}[type];
  b.renphoWeights??=[];b.renphoWeights.push({date:d,kg:88+.4*i/7,source:'RENPHO · Health Connect',at:d+'T00:00:00Z'});
  b.workouts.push({date:d,type,title:'Test '+type,hours,planned:hours,distance,plannedDistance:distance,tss:75,intensity:.7,power:null,hr:140});
 }
 const app=boot(JSON.stringify(b));assert.match(app.main.innerHTML,/v15-readiness[^]*?Insufficient data/);app.go('dashboardDetails');
 assert.match(app.main.innerHTML,/Estimated finish/);app.go('body');assert.match(app.main.innerHTML,/goalWeightChart/);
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
 app.go('progressDetails');assert.match(app.main.innerHTML,/Body composition/);assert.match(app.main.innerHTML,/18\.2 <small>%/);
 app.go('body');assert.match(app.main.innerHTML,/RENPHO · home scale/);assert.match(app.main.innerHTML,/renphoFatChart/);assert.doesNotMatch(app.main.innerHTML,/Tanita|scanForm/);assert.match(app.main.innerHTML,/Estimated lean mass/);assert.equal(app.writes(),1);assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(state.scans)',app.context)),[]);app.go('data');assert.doesNotMatch(app.main.innerHTML,/Tanita|tanitaPhoto/);assert.match(app.main.innerHTML,/Automatic local backups/);const snapshots=JSON.parse(app.extra.get('fitness-dashboard-auto-backups-v1'));assert.equal(snapshots[0].data.scans.length,0);
});
test('V5.3 renders compact dashboard insights and detail views without touching storage',()=>{
 const b=boot(null);b.go('dashboardDetails');
 for(const text of ['Recovery','data reminders','Daily review','Estimated finish'])assert.ok(b.main.innerHTML.includes(text),text);
 b.go('insights');assert.match(b.main.innerHTML,/Weekly review/);b.go('performance');assert.match(b.main.innerHTML,/Personal bests · recorded sessions/);
 b.go('garmin');assert.match(b.main.innerHTML,/Recovery indicator/);
 b.go('raceDetails');assert.match(b.main.innerHTML,/Race estimate confidence/);
 b.go('data');assert.match(b.main.innerHTML,/Smart reminders/);
 assert.equal(b.writes(),0);
});

test('V5.4 overview uses actual logs, target ring, wellness and missing activity values without data writes',()=>{
 const C=require('../core.js'),b=C.blank();
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 b.nutrition=[{date:day,complete:false,kcal:1300,protein:72,carbs:140,fat:50,fiber:null,sodium:null,water:1500}];
 b.targets={kcal:2600,protein:144,carbs:280,fat:100};
 b.garminDays=[{date:day,sleepHours:7.5,restingHr:52}];
 const app=boot(JSON.stringify(b));app.go('insights');const html=app.main.innerHTML;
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
 app.go('dashboardDetails');assert.match(app.main.innerHTML,/1 session · last 7 days/);app.go('insights');assert.match(app.main.innerHTML,/C ×1/);
 app.go('trainingHistory');assert.match(app.main.innerHTML,/Circuit · Strength/);assert.match(app.main.innerHTML,/0\.17 elapsed/);assert.match(app.main.innerHTML,/separate log/);
 app.go('strength');assert.match(app.main.innerHTML,/Start workout/);assert.match(app.main.innerHTML,/1 <small>sessions/);
 assert.equal(app.writes(),0);
});

test('V6 planned today, future calendar, recovery and advice render without writing historical records',()=>{
 const C=require('../core.js'),A=require('../coach.js'),s=C.blank();
 const d=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const next=C.fromDay(C.day(d)+1);
 s.planDays=A.parsePlan('WorkoutDay,WorkoutType,Title,PlannedDuration,PlannedDistanceInMeters,WorkoutDescription\n'+d+',Bike,Coach prescribed ride,1.5,45000,"Keep steady, easy"\n'+next+',Run,Tomorrow run,1,10000,Easy',d,next).days;
 const app=boot(JSON.stringify(s));assert.match(app.main.innerHTML,/Coach prescribed ride/);app.go('dashboardDetails');assert.match(app.main.innerHTML,/Daily review/);app.go('insights');assert.match(app.main.innerHTML,/Daily performance advisor/);assert.match(app.main.innerHTML,/Dashboard assessment/);
 app.go('plan');assert.match(app.main.innerHTML,/Training calendar/);assert.match(app.main.innerHTML,/Calendar connection &amp; imports/);
 app.go('data');assert.match(app.main.innerHTML,/TrainingPeaks plan/);assert.equal(app.writes(),0);
 assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(state.planDays)',app.context)),s.planDays);
});

test('V7 personalised cards, real date window and navigation preserve records',()=>{
 const C=require('../core.js'),s=C.blank(),app=boot(JSON.stringify(s));const run=code=>vm.runInContext(code,app.context);
 const old=run('JSON.stringify(state)');app.go('dashboardDetails');assert.equal((app.main.innerHTML.match(/class="mini-metric card"/g)||[]).length,4);
 app.go('customize');assert.match(app.main.innerHTML,/data-home-pref="weight"/);
 app.events.change[0]({target:{dataset:{homePref:'weight'},checked:false}});
 app.go('dashboardDetails');assert.equal((app.main.innerHTML.match(/class="mini-metric card"/g)||[]).length,3);assert.match(app.extra.get('fitness-dashboard-home-v7'),/weight/);
 app.go('trainingDetails');assert.match(app.main.innerHTML,/dailyTraining/);
 for(const days of [7,30,90]){app.events.click[0]({target:{closest:()=>({dataset:{days:String(days)}})}});assert.equal(run('dayPoints().length'),days);assert.equal(run('dayPoints().at(-1)-dayPoints()[0]+1'),days);assert.match(app.main.innerHTML,new RegExp(days+' days'))}
 for(const p of ['overview','training','nutrition','body','data','plan','strength','trainingHistory','insights','customize','garmin','trends','performance','race'])app.go(p);
 assert.equal(run('JSON.stringify(state)'),old);assert.equal(app.writes(),0);
});
test('V7.3 focused coach views retain fuel, diary, history and settings across navigation',()=>{
 const C=require('../core.js'),A=require('../coach.js'),s=C.blank(),d=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),next=C.fromDay(C.day(d)+1);
 s.planDays=A.parsePlan('WorkoutDay,WorkoutType,Title,PlannedDuration,PlannedDistanceInMeters\n'+d+',Bike,Ride,1.5,45000\n'+next+',Run,Long run,2,18000',d,next).days;
 s.renphoWeights=[{date:d,kg:90,source:'RENPHO · Health Connect',at:d+'T00:00:00Z'}];
 const app=boot(JSON.stringify(s)),run=code=>vm.runInContext(code,app.context),click=dataset=>app.events.click[0]({target:{closest:()=>({dataset})}});
 app.go('nutrition');assert.match(app.main.innerHTML,/Fuel training first/);assert.match(app.main.innerHTML,/30–60 <small>g carb\/h/);assert.match(app.main.innerHTML,/Fuel for the work ahead/);assert.match(app.main.innerHTML,/Weekly nutrition review/);
 assert.doesNotMatch(app.main.innerHTML,/nutritionCoachForm|nutritionChart|Daily log history|7-day weight average/);
 assert.match(app.main.innerHTML,/Set up smart targets/);click({nutritionDay:'1'});assert.match(app.main.innerHTML,/Tomorrow/);assert.match(app.main.innerHTML,/Long run/);assert.match(app.main.innerHTML,/Next 7 days/);assert.match(app.main.innerHTML,/Daily nutrition guide/);
 click({nutritionView:'progress'});assert.match(app.main.innerHTML,/Weekly nutrition review/);assert.match(app.main.innerHTML,/nutritionChart/);assert.match(app.main.innerHTML,/Daily log history/);assert.match(app.main.innerHTML,/Macros, hydration/);
 assert.doesNotMatch(app.main.innerHTML,/nutritionCoachForm/);
 click({nutritionView:'settings',nutritionSetup:'true'});assert.match(app.main.innerHTML,/Nutrition coach settings/);assert.match(app.main.innerHTML,/Daily target profiles/);assert.doesNotMatch(app.main.innerHTML,/nutritionChart|Weekly nutrition review/);
 assert.equal(app.writes(),0);
 const v={weightGoal:'82',bodyFatGoal:'12',lossRate:'.4',adaptive:'on',fuelPriority:'on',weekly:'on',approved:'on'};
 for(let i=0;i<4;i++)for(const [k,x] of Object.entries({kcal:2600+i*500,protein:150,carbs:300+i*100,fat:90+i*10}))v['p'+i+k]=String(x);
 run('saveCoachSettings('+JSON.stringify(v)+',structuredClone(state))');assert.equal(run('state.nutritionCoach.bodyFatGoal'),12);assert.deepEqual(JSON.parse(run('JSON.stringify(state.planDays)')),s.planDays);
 click({nutritionView:'today'});assert.match(app.main.innerHTML,/3,600 <small>kcal/);assert.equal(run('nutritionOffset'),0);assert.equal(app.writes(),1);
 app.go('overview');app.go('nutrition');assert.equal(run('nutritionView'),'today');
});
test('V7.3 no historical food record is mislabelled as today and missing plan is never rest',()=>{
 const C=require('../core.js'),s=C.blank(),day=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),y=C.fromDay(C.day(day)-1);
 s.nutrition=[{date:y,kcal:1917,protein:100,carbs:245,fat:65,fiber:null,sodium:null,complete:true,source:'MyNetDiary · Health Connect'}];
 const app=boot(JSON.stringify(s));app.go('nutrition');assert.match(app.main.innerHTML,/Confirm your training plan/);assert.match(app.main.innerHTML,/No food log/);assert.doesNotMatch(app.main.innerHTML,/1,917|Mark complete/);
 app.events.click[0]({target:{closest:()=>({dataset:{nutritionView:'progress'}})}});assert.match(app.main.innerHTML,/1,917/);assert.equal(app.writes(),0);
});
test('V7.3 manual mode compares existing fixed targets instead of hiding them',()=>{
 const C=require('../core.js'),s=C.blank();s.nutritionCoach.adaptive=false;s.targets={kcal:2600,protein:150,carbs:310,fat:80};
 const app=boot(JSON.stringify(s));app.go('nutrition');assert.match(app.main.innerHTML,/2,600 <small>kcal/);assert.match(app.main.innerHTML,/Your saved fixed targets/);assert.doesNotMatch(app.main.innerHTML,/Set up smart targets/);assert.equal(app.writes(),0);
});
test('V7.1 in-place migration adds settings without dropping legacy data',()=>{
 const C=require('../core.js'),s=C.blank();delete s.nutritionCoach;
 s.targets={kcal:2600,protein:150,carbs:300,fat:90};
 const app=boot(JSON.stringify(s));const saved=JSON.parse(vm.runInContext('JSON.stringify(state)',app.context));assert.equal(saved.nutritionCoach.adaptive,true);assert.deepEqual(saved.targets,s.targets);assert.equal(app.writes(),1);
});
test('smart guide shows four automatic ranges and editable settings without a coach profile',()=>{
 const C=require('../core.js'),A=require('../coach.js'),s=C.blank(),d=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 s.planDays=A.parsePlan('WorkoutDay,WorkoutType,Title,PlannedDuration,PlannedDistanceInMeters\n'+d+',Bike,Ride,2,50000',d,d).days;
 s.renphoWeights=[{date:d,kg:89,source:'RENPHO · Health Connect',at:d+'T00:00:00Z'}];
 s.nutritionCoach.smartProfile={enabled:true,age:40,height:180,sex:'male',activity:'mostly-sitting',weight:null};
 const app=boot(JSON.stringify(s)),run=code=>vm.runInContext(code,app.context),click=dataset=>app.events.click[0]({target:{closest:()=>({dataset})}});
 app.go('nutrition');assert.match(app.main.innerHTML,/Smart fuelling ranges/);assert.match(app.main.innerHTML,/Edit smart targets/);assert.match(app.main.innerHTML,/Today’s smart targets/);assert.equal((app.main.innerHTML.match(/<span class="note">Guide<\/span>/g)||[]).length,4);assert.doesNotMatch(app.main.innerHTML,/Set up smart targets/);assert.equal(app.writes(),0);
 click({nutritionView:'settings',nutritionSetup:'true'});assert.match(app.main.innerHTML,/Automatic smart nutrition targets/);assert.match(app.main.innerHTML,/name="smartAge"[^>]*value="40"/);
 const v={weightGoal:'82',bodyFatGoal:'12',lossRate:'.4',adaptive:'on',fuelPriority:'on',weekly:'on',smartForm:'1',smartEnabled:'on',smartAge:'41',smartHeight:'180',smartSex:'male',smartActivity:'some-walking',smartWeight:'88'};
 run('saveCoachSettings('+JSON.stringify(v)+',structuredClone(state))');assert.equal(run('state.nutritionCoach.smartProfile.age'),41);assert.equal(run('state.nutritionCoach.smartProfile.activity'),'some-walking');assert.equal(app.writes(),1);
});

test('V8 coaching surfaces render, preserve V7 records and save new fields without mutating plan',()=>{
 const C=require('../core.js'),s=C.blank(),app=boot(JSON.stringify(s)),run=x=>vm.runInContext(x,app.context);
 app.go('dashboardDetails');assert.match(app.main.innerHTML,/Daily briefing/);assert.match(app.main.innerHTML,/Morning recovery check-in/);
 run("saveV8Form({id:'v8CheckIn'},{sleep:'poor',fatigue:'high',soreness:'mild',stress:'low'},structuredClone(state))");
 assert.equal(run('state.checkIns.length'),1);assert.match(app.main.innerHTML,/Review recovery before hard/);
 app.go('nutrition');assert.match(app.main.innerHTML,/Prioritise recovery and fuelling/);
 app.go('fuel');assert.match(app.main.innerHTML,/Race fuel & hydration/);
 run("saveV8Form({id:'v8Fuel'},{date:today(),sport:'Bike',hours:'4',gels:'4',mix:'4',water:'3000',capacity:'2250',carbGel:'25',carbMix:'60',sodiumGel:'0',sodiumMix:'1000',tolerance:'comfortable',heat:'on'},structuredClone(state),{value:'save'})");
 assert.equal(run('state.fuelPractices.length'),1);assert.match(app.main.innerHTML,/85 g\/h/);assert.match(app.main.innerHTML,/750 ml/);
 app.go('raceDetails');assert.match(app.main.innerHTML,/Discipline readiness/);
 app.go('performance');assert.match(app.main.innerHTML,/Smart zone review/);
 app.go('report');assert.match(app.main.innerHTML,/Last completed week/);
 app.go('strength');assert.match(app.main.innerHTML,/Hold progression/);
 assert.deepEqual(JSON.parse(run('JSON.stringify(state.workouts)')),s.workouts);
});
test('V9 coach, scheduling, race week and nutrition surfaces render and preserve imported records',()=>{
 const C=require('../core.js'),s=C.blank(),b=boot(JSON.stringify(s)),run=x=>vm.runInContext(x,b.context);
 for(const [p,expected] of Object.entries({coach:'Private offline',schedule:'Training availability',raceDetails:'Projected finish range',nutrition:'Nutrition periodisation',fuel:'Race simulation'})){b.go(p);assert.ok(b.main.innerHTML.includes(expected),p);}
 b.go('coach');run("v9Save({id:'v9Question'},{question:'Ironman forecast'},structuredClone(state))");assert.match(b.main.innerHTML,/Not enough recorded sessions/);
 b.go('schedule');run("v9Save({id:'v9Availability'},{date:today(),minutes:'45'},structuredClone(state))");assert.equal(run('state.availability[0].minutes'),45);
 b.go('raceDetails');run("v9Save({id:'v9Checklist'},{kit:'on'},structuredClone(state))");assert.equal(run('state.raceChecklist[0]'),'kit');
 assert.deepEqual(JSON.parse(run('JSON.stringify(state.workouts)')),s.workouts);
});

test('V10 simplified views use real inputs, hide analysis and retain navigation',()=>{
 const b=boot(null),run=code=>vm.runInContext(code,b.context);b.go('legacyToday');
 assert.match(b.main.innerHTML,/simple-race[^]*Insufficient data/);
 assert.match(b.main.innerHTML,/No diary for today/);
 assert.match(b.main.innerHTML,/No plan imported for today/);
 assert.doesNotMatch(b.main.innerHTML,/mini-metric card|Estimated finish|race-hero-v7/);
 assert.match(b.main.innerHTML,/<details class="card simple-fold"><summary>Recovery check-in/);
 b.go('legacyTraining');assert.match(b.main.innerHTML,/Plan duration credited/);assert.match(b.main.innerHTML,/No elapsed plan data/);assert.match(b.main.innerHTML,/data-go="strength"/);
 b.go('nutrition');assert.match(b.main.innerHTML,/No food log/);assert.match(b.main.innerHTML,/simple-fold/);
 b.go('progressDetails');assert.match(b.main.innerHTML,/Aspirational goal/);assert.match(b.main.innerHTML,/12 <small>%/);assert.match(b.main.innerHTML,/82 kg/);
 for(const [page,root] of Object.entries({race:'progress',body:'progress',coach:'overview',fuel:'progress',strength:'strength',data:'overview'}))assert.equal(run('navPage('+JSON.stringify(page)+')'),root);
 assert.equal(b.writes(),0);
});
test('V10.1 editable event date, milestones, Garmin diagnostics and back navigation render',()=>{
 const C=require('../core.js'),s=C.blank();s.eventDate='2027-07-01';s.eventMilestones=['fuel'];
 const app=boot(JSON.stringify(s)),run=x=>vm.runInContext(x,app.context);
 assert.match(app.main.innerHTML,/1 July 2027/);
 app.go('training');assert.match(app.main.innerHTML,/premium-week/);
 app.go('plan');assert.equal(run('window.dashboardBack()'),true);assert.equal(run('page'),'training');
 app.go('progressDetails');assert.match(app.main.innerHTML,/1\/4 completed/);
 app.go('garmin');assert.match(app.main.innerHTML,/Recovery sync diagnostics/);assert.match(app.main.innerHTML,/Not received/);
 app.go('data');assert.match(app.main.innerHTML,/name="eventDate"[^>]*2027-07-01/);
 assert.equal(app.writes(),0);
});
test('V10.2 race analysis shortcut and weekly credit dial retain existing evidence labels',()=>{
 const b=boot(null);b.go('legacyToday');
 assert.match(b.main.innerHTML,/class="race-open" data-go="race"/);
 assert.match(b.main.innerHTML,/Plan adherence, not a readiness score/);
 b.go('legacyTraining');
 assert.match(b.main.innerHTML,/class="credit-dial" style="--credit:0%" aria-label="Plan duration credit unavailable"/);
 assert.match(b.main.innerHTML,/Plan days known/);
 assert.match(b.main.innerHTML,/Missing records may reflect incomplete imports/);
 assert.equal(b.writes(),0);
});
test('V11 shared overview shows reasons, priority and evidence on all four tabs without storage writes',()=>{
 const b=boot(null);b.go('legacyToday');assert.match(b.main.innerHTML,/Am I on track\?/);assert.match(b.main.innerHTML,/Today’s focus/);assert.match(b.main.innerHTML,/This week’s focus/);
 b.go('training');assert.match(b.main.innerHTML,/Discipline preparation/);
 b.go('nutrition');assert.match(b.main.innerHTML,/Fuelling assessment/);
 b.go('progressDetails');assert.match(b.main.innerHTML,/Weight trajectory/);assert.match(b.main.innerHTML,/Race fuel & heat practice/);assert.match(b.main.innerHTML,/Weekly coaching report/);
 assert.equal(b.writes(),0);
});

test('V11.2 daily readiness, load and guidance appear across existing routes with no storage writes',()=>{
 const b=boot(null);b.go('legacyToday');assert.match(b.main.innerHTML,/Daily readiness/);assert.match(b.main.innerHTML,/v112-guidance-link/);
 b.go('training');assert.match(b.main.innerHTML,/Training load/);assert.match(b.main.innerHTML,/Reported endurance TSS/);assert.match(b.main.innerHTML,/Intensity &amp; four-week evidence/);
 b.go('garmin');assert.match(b.main.innerHTML,/Daily readiness/);assert.match(b.main.innerHTML,/Recovery guidance/);assert.match(b.main.innerHTML,/Recovery sync diagnostics/);assert.match(b.main.innerHTML,/No recorded value/);
 assert.equal(b.writes(),0);
});

test('V11.3 deep coaching views expose specific causes and actions, and profile drafts are not silently saved',()=>{
 const C=require('../core'),A=require('../coach'),s=C.blank(),d=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 s.checkIns=[{date:d,sleep:'poor',fatigue:'high',soreness:'none',stress:'low'}];
 s.garminDays=Array.from({length:28},(_,i)=>({date:C.fromDay(C.day(d)-i),sleepHours:8,restingHr:52,hrv:60}));
 s.renphoWeights=[{date:d,kg:90,source:'RENPHO · Health Connect',at:d+'T00:00:00Z'}];s.nutritionCoach.smartProfile={enabled:true,age:40,height:180,sex:'male',activity:'mostly-sitting',weight:null};
 s.planDays=A.parsePlan('WorkoutDay,WorkoutType,Title,PlannedDuration,PlannedDistanceInMeters\n'+d+',Run,Easy run,.8,7000',d,d).days;
 s.nutrition=[{date:d,kcal:250,carbs:40,protein:5,fat:3,fiber:null,sodium:null,complete:false}];
 const b=boot(JSON.stringify(s));b.go('legacyToday');assert.match(b.main.innerHTML,/Today: poor sleep, high fatigue/);
 b.go('garmin');for(const phrase of ['Why this appeared','What it means','What to do','When to reassess','Today’s check-in: poor sleep, high fatigue'])assert.ok(b.main.innerHTML.includes(phrase),phrase);
 b.go('nutrition');assert.match(b.main.innerHTML,/food log is still in progress/);assert.match(b.main.innerHTML,/48-min run/);assert.match(b.main.innerHTML,/Daily target profiles/);
 b.events.click[0]({target:{closest:()=>({dataset:{nutritionView:'settings'}})}});assert.match(b.main.innerHTML,/four estimates are pre-filled/);assert.match(b.main.innerHTML,/name="p0kcal"[^>]*value="[1-9]\d+"/);assert.match(b.main.innerHTML,/name="p3carbs"[^>]*value="[1-9]\d+"/);assert.equal(b.writes(),0);
 b.go('legacyTraining');assert.match(b.main.innerHTML,/When to reassess/);b.go('raceDetails');assert.match(b.main.innerHTML,/What to do/);b.go('progressDetails');assert.match(b.main.innerHTML,/Weigh-ins:/);assert.equal(b.writes(),0);
});

test('V12 focused navigation and session review save without changing imported records',()=>{
 const C=require('../core'),s=C.blank(),b=boot(JSON.stringify(s)),run=x=>vm.runInContext(x,b.context);
 const d=run('today()');
 run("state.workouts.push({date:today(),type:'Bike',title:'Completed ride',hours:1,distance:30000,planned:1,plannedDistance:30000,tss:null,intensity:null,power:150,hr:null})");
 const before=run('JSON.stringify(state.workouts)');
 b.go('legacyToday');assert.ok(b.main.innerHTML.indexOf('Today’s focus')<b.main.innerHTML.indexOf('Am I on track?'));
 b.go('quality');assert.match(b.main.innerHTML,/Workout execution/);assert.match(b.main.innerHTML,/How did it go/);
 run("saveSessionReview({date:today(),sport:'Bike',execution:'as-planned',effort:'moderate',raceSpecific:'on',aero:'comfortable'},structuredClone(state))");
 assert.equal(run('state.sessionReviews[0].execution'),'as-planned');assert.equal(run('JSON.stringify(state.workouts)'),before);
 b.go('progressDetails');assert.match(b.main.innerHTML,/Race preparation evidence/);assert.match(b.main.innerHTML,/Coaching data coverage/);
 b.go('fuel');assert.match(b.main.innerHTML,/Optional sweat estimate/);
 b.go('nutrition');assert.match(b.main.innerHTML,/Weekly nutrition focus/);
});

test('V13 health, sleep, cardio and records work without data mutation; appearance local only',async()=>{
 const b=boot(null);
 for(const [p,title] of Object.entries({health:'Health monitor',sleep:'Sleep coach',cardio:'Cardio load',records:'Personal records'})){b.go(p);assert.match(b.main.innerHTML,new RegExp(title))}
 b.go('data');assert.match(b.main.innerHTML,/Motion effects/);assert.match(b.main.innerHTML,/Activity status/);
 await b.events.click[0]({target:{closest:()=>({dataset:{appearance:'light'}})}});assert.equal(b.extra.get('fitness-dashboard-appearance-v13'),'light');
 await b.events.change[0]({target:{dataset:{motion:''},value:'off'}});assert.equal(b.extra.get('fitness-dashboard-motion-v13'),'off');assert.equal(b.writes(),0);
 b.go('legacyToday');assert.match(b.main.innerHTML,/Daily overview/);assert.doesNotMatch(b.main.innerHTML,/aria-valuenow="NaN"/);
});

test('V15.1 wellness without a current Garmin score uses a qualitative mark, never an empty or estimated score',()=>{
 const C=require('../core'),s=C.blank(),d=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 s.garminDays=Array.from({length:28},(_,i)=>({date:C.fromDay(C.day(d)-i),sleepHours:8,restingHr:52,hrv:60}));
 s.garminDays[1].readiness=82;
 s.checkIns=[{date:d,sleep:'good',fatigue:'low',soreness:'none',stress:'low',pain:'none',illness:'well'}];
 const app=boot(JSON.stringify(s)),run=x=>vm.runInContext(x,app.context);
 assert.match(app.main.innerHTML,/3\/3 wellness trends/);
 assert.match(app.main.innerHTML,/Coach assessment/);
 assert.match(app.main.innerHTML,/separate Training Readiness score was not returned for today/);
 assert.doesNotMatch(app.main.innerHTML,/Garmin not reported|class="studio-ring"/);
 assert.match(run('v151ReadinessMark({readiness:{date:today(),value:0}})'),/Garmin Training Readiness 0 out of 100/);
 assert.match(run('v151ReadinessMark({readiness:{date:today(),value:82}})'),/--ring:82%/);
 assert.match(run('v151ReadinessMark({readiness:{date:today(),value:101}})'),/Coach assessment/);
 s.garminDays[0].readiness=74;const current=boot(JSON.stringify(s));
 assert.match(current.main.innerHTML,/Garmin Training Readiness 74 out of 100/);
 assert.doesNotMatch(current.main.innerHTML,/<small>Coach assessment<\/small>/);assert.equal(app.writes(),0);assert.equal(current.writes(),0);
});

test('V15.1 swim, bike and run pictograms are distinct and used in sessions, calendar, race and preview',()=>{
 const C=require('../core'),A=require('../coach'),s=C.blank(),d=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 s.planDays=A.parsePlan('WorkoutDay,WorkoutType,Title,PlannedDuration\n'+['Swim','Bike','Run'].map(t=>d+','+t+',Test '+t+',1').join('\n'),d,d).days;
 const app=boot(JSON.stringify(s)),run=x=>vm.runInContext(x,app.context);
 const icons=['Swim','Bike','Run'].map(t=>run('v151SportIcon('+JSON.stringify(t)+')'));assert.equal(new Set(icons).size,3);
 for(const t of ['swim','bike','run'])assert.match(app.main.innerHTML,RegExp('v151-sport-icon '+t+'" aria-hidden="true"><svg'));
 assert.doesNotMatch(app.main.innerHTML,/v15-sport-dot/);
 for(const t of ['Swim','Bike','Run'])assert.match(run('planSession({type:'+JSON.stringify(t)+',title:"Workout",planned:1})'),RegExp('v151-sport-icon '+t.toLowerCase()));
 app.go('race');for(const t of ['swim','bike','run','transition'])assert.match(app.main.innerHTML,RegExp('v151-sport-icon '+t));
 app.go('preview');assert.match(app.main.innerHTML,/v151-sport-icon bike/);assert.match(app.main.innerHTML,/Illustrative data only/);
 assert.doesNotMatch(fs.readFileSync('index.html','utf8'),/<h1>Fitness<\/h1>/);
 assert.equal(app.writes(),0);
});

test('V15.1 Settings has one heading and compact closed groups while preserving every data tool',()=>{
 const b=boot(null),run=x=>vm.runInContext(x,b.context);b.go('data');const html=b.main.innerHTML;
 assert.equal((html.match(/<h2>/g)||[]).length,1);
 assert.match(html,/<h2>Settings &amp; sync<\/h2>/);
 assert.deepEqual([...html.matchAll(/<details class="card v151-settings-group" data-settings-key="([^"]+)"([^>]*)>/g)].map(m=>[m[1],m[2]]),['connections','goals','appearance','reminders','records','advanced'].map(k=>[k,'']));
 assert.ok(html.indexOf('id="settingsSyncQuick"')<html.indexOf('id="settingsUpdateMount"'));
 assert.ok(html.indexOf('id="settingsUpdateMount"')<html.indexOf('data-settings-key="connections"'));
 for(const id of ['settingsConnectionsMount','syncMonitor','eventSettings','activityStatus','workouts','planImport','circuitImport','backup','restore','localBackupNow','persist','reset','reminderDetails'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 for(const target of ['legacyToday','legacyTraining','nutrition','preview','dashboardDetails'])assert.ok(html.includes('data-go="'+target+'"'),target);
 assert.match(run('v151SettingsGroup("goals","Goals","Details","Content",new Set(["goals"]))'),/data-settings-key="goals" open/);
 assert.equal(b.writes(),0);
});

test('V15.1 native sync and update quick actions mount separately from expanded connection setup',()=>{
 const ui=fs.readFileSync('android/app/src/main/assets-overlay/android-sync.js','utf8');
 assert.match(ui,/#settingsSyncQuick'\)\?\.append\(syncQuickPanel\(\)\)/);
 assert.match(ui,/#settingsConnectionsMount'\)\?\.append\(syncPanel\(\)\)/);
 assert.match(ui,/#settingsUpdateMount'\)\?\.append\(updates\)/);
 for(const id of ['androidSyncNow','androidGarminConnect','androidHealthConnect','androidAuto','checkAppUpdates','installLocalUpdate'])assert.equal((ui.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 assert.match(ui,/AndroidSync.syncNow\(\);if\(window.AndroidSync.refreshCalendar\)/);
 assert.match(ui,/AndroidSync.checkAppUpdates\(\)/);
 assert.match(ui,/AndroidSync.chooseUpdateApk\(\)/);
});
