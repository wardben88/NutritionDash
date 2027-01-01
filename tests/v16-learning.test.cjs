const test=require('node:test'),assert=require('node:assert/strict'),C=require('../core'),P=require('../progress'),N=require('../android/app/src/main/assets-overlay/android-sync-core'),G=require('../garmin'),{boot,seed}=require('../scripts/benchmark-v152.cjs');
const end='2027-01-01',d=n=>C.fromDay(C.day(end)-n);
function sample(kind){
 const state=C.blank(),activity=[];
 state.garminDays=[];state.sessionReviews=[];
 for(let i=0;i<12;i++){
  const date=d(i<6?i+1:i+30),higher=i%2===0;
  activity.push({date,type:kind==='bike'?'Bike':'Run',hours:1,power:kind==='bike'?(i<6?180:155):null,hr:kind==='bike'?140:null,title:'Synthetic',distance:10000});
  state.garminDays.push({date,sleepHours:higher?8:6.5});
  state.sessionReviews.push({date,sport:'Run',execution:'as-planned',effort:higher?'easy':'hard'});
  state.nutrition.push({date:C.fromDay(C.day(date)-1),complete:true,source:'MyNetDiary',carbs:higher?350:240});
 }
 if(kind==='bike'){state.sessionReviews=[];state.nutrition=[];state.garminDays=[]}
 if(kind==='carbs')state.garminDays=[];
 return {state,activity};
}
test('personal learning detects only measured, recent comparable bike observations',()=>{
 const {state,activity}=sample('bike'),before=JSON.stringify({state,activity});
 const v=P.personalLearning(state,activity,end);assert.equal(v.kind,'bike');assert.equal(v.count,12);assert.match(v.detail,/180 W vs 155 W/);assert.match(v.note,/Association only/);assert.equal(JSON.stringify({state,activity}),before);
 assert.equal(P.personalLearning(state,activity.slice(0,9),end),null);
 assert.equal(P.personalLearning(state,activity.map(w=>({...w,hr:w.date>=d(28)?149:140})),end),null);
});
test('paired reported effort learns sleep and completed previous-day diary patterns',()=>{
 for(const kind of ['sleep','carbs']){
  const {state,activity}=sample(kind);if(kind==='sleep')state.nutrition=[];
  assert.equal(P.personalLearning(state,activity,end).kind,kind);
  const r=structuredClone(state);r.sessionReviews.forEach(x=>x.effort='moderate');
  assert.equal(P.personalLearning(r,activity,end),null);
  if(kind==='carbs'){state.nutrition.forEach(x=>x.complete=false);assert.equal(P.personalLearning(state,activity,end),null)}
 }
});
test('missing, stale, future, duplicate and dissimilar sessions do not fabricate observations',()=>{
 const {state,activity}=sample('bike');
 assert.equal(P.personalLearning(state,activity,'2027-05-01'),null);
 assert.equal(P.personalLearning(state,activity.map(w=>({...w,date:end})),end),null);
 assert.equal(P.personalLearning(state,activity.flatMap(w=>[w,{...w}]),end),null);
 assert.equal(P.personalLearning(state,activity.map(w=>({...w,hours:w.date>=d(28)?3:1})),end),null);
 assert.equal(P.personalLearning({},[],end),null);
});
test('unchanged native cursors skip validation and clone, changed cursor still validates',()=>{
 const state={androidSyncCursor:{garmin:'g',health:'h'}},snapshot={garmin:{fetchedAt:'g'},health:{fetchedAt:'h'}};
 assert.equal(N.mergeNative(state,snapshot,end,null,null).next,state);
 assert.throws(()=>N.mergeNative(state,{garmin:{fetchedAt:'new'}},end,C,G),/Unsupported backup/);
});
test('indexed activity matching retains one-to-one ordering and does not mutate history',()=>{
 const a={date:d(1),type:'Bike',title:'Ride',hours:1,distance:30000,power:null,hr:null};
 const manual=[a,{...a,title:'Second ride',hours:1.01}],garmin=[{...a,key:'id:1',power:170,hr:140},{...a,key:'id:2',power:180,hr:142,hours:1.01}];
 for(const f of [N.effectiveWorkouts,P.effectiveWorkouts]){
  const result=f(manual,garmin);assert.equal(result.length,2);assert.deepEqual(result.map(x=>x.power),[170,180]);assert.equal(manual[0].power,null);
 }
});
test('Today displays at most one insight and does not write history when rendered',()=>{
 const data=JSON.parse(seed(30)),today=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 data.workouts=[];data.garminActivities=[];
 for(let i=0;i<12;i++)data.workouts.push({date:C.fromDay(C.day(today)-(i<6?i+1:i+30)),type:'Bike',title:'Synthetic',hours:1,planned:null,distance:30000,plannedDistance:null,tss:null,intensity:null,power:i<6?180:155,hr:140});
 const app=boot('.',JSON.stringify(data)),before=app.run('JSON.stringify(state)'),writes=app.writes();
 assert.match(app.main.innerHTML,/Cycling power has been higher/);assert.equal((app.main.innerHTML.match(/class="v16-observation"/g)||[]).length,1);
 app.run('render();render()');assert.equal(app.run('JSON.stringify(state)'),before);assert.equal(app.writes(),writes);
 app.run('page="training";render()');assert.doesNotMatch(app.main.innerHTML,/class="v16-observation"/);
});
test('existing TrainingPeaks RPE and morning check-ins work without legacy review form',()=>{
 const {state,activity}=sample('sleep');state.sessionReviews=[];state.nutrition=[];
 activity.forEach((w,i)=>Object.assign(w,{source:'TrainingPeaks',rpe:i%2===0?3:7}));
 assert.equal(P.personalLearning(state,activity,end).kind,'sleep');
 assert.match(P.personalLearning(state,activity,end).detail,/recorded RPE/);
 state.checkIns=state.garminDays.map((r,i)=>({date:r.date,fatigue:i%2===0?'low':'high'}));
 assert.equal(P.personalLearning(state,[],end).kind,'fatigue');
});
test('native polling avoids unchanged full snapshots, pauses hidden polling and forces visible refresh',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),events={},timers=new Map();let seq=0,reads=0,revision='one';
 const state={androidSyncCursor:{garmin:'g'}},snapshot={garmin:{fetchedAt:'g'},health:{}};
 const document={hidden:false,querySelector:()=>null,addEventListener:(k,f)=>events[k]=f};
 const AndroidSync={getSnapshotRevision:()=>revision,getSnapshot:()=>{reads++;return JSON.stringify(snapshot)}};
 const context=vm.createContext({document,window:{AndroidSync},AndroidSync,state,page:'overview',main:{},render(){},loadError:'',AndroidSyncCore:N,today:()=>end,C,G,console,setInterval:f=>{timers.set(++seq,f);return seq},clearInterval:i=>timers.delete(i)});
 vm.runInContext(fs.readFileSync('android/app/src/main/assets-overlay/android-sync.js','utf8'),context);
 assert.equal(reads,1);assert.equal(timers.size,1);
 [...timers.values()][0]();assert.equal(reads,1);
 revision='two';[...timers.values()][0]();assert.equal(reads,2);
 document.hidden=true;events.visibilitychange();assert.equal(timers.size,0);
 document.hidden=false;events.visibilitychange();assert.equal(timers.size,1);assert.equal(reads,3);
});
test('automatic checkpoint follows successful save, and restore data remains isolated from its cached checkpoint',()=>{
 const a=boot('.',seed(30));
 a.run('const beforeRestore = JSON.stringify(state);autoBackup(state,true);const copied=structuredClone(backupRows()[0].data);copied.workouts.length=0;');
 assert.equal(a.run('backupRows()[0].data.workouts.length'),60);
 assert.equal(a.run('JSON.stringify(state)===beforeRestore'),true);
 a.run('const changed=structuredClone(state);changed.workouts.pop();save(changed,false);');
 assert.equal(a.run('backupRows()[0].data.workouts.length'),59);
 assert.equal(a.run('backupRows()[1].data.workouts.length'),60);
});
