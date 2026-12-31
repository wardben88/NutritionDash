// Synthetic data only. Compare source-level route generation, not Android or DOM paint.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),{performance}=require('node:perf_hooks'),C=require('../core.js'),A=require('../coach.js');
const sources=['core.js','garmin.js','progress.js','coach.js','training-calendar.js','circuit.js','nutrition-coach.js','app.js'];
const routes=['overview','training','progress','strength','data','garmin','recoveryCheck','performance','trainingHistory','plan','nutrition','nutritionSettings','body','race','fuel'];
const end=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function seed(days){
 const s=C.blank();for(const k of ['renphoWeights','renphoBodyFat','garminDays','circuitSessions'])s[k]??=[];
 for(let i=0;i<days;i++){
  const date=C.fromDay(C.day(end)-i),type=['Swim','Bike','Run'][i%3],hours={Swim:1,Bike:3,Run:1.5}[type],distance={Swim:2600,Bike:85000,Run:14000}[type];
  for(let j=0;j<2;j++)s.workouts.push({date,type,title:'Synthetic '+type+' '+j,hours:hours/(j+1),planned:hours/(j+1),distance:distance/(j+1),plannedDistance:distance/(j+1),tss:55,intensity:.7,power:type==='Bike'?167:null,hr:140});
  const source='RENPHO · Health Connect';
  s.renphoWeights.push({date,kg:88+Math.sin(i/8)*.4,source,at:date+'T00:00:00Z'});
  s.renphoBodyFat.push({date,fat:18+Math.sin(i/9)*.4,source,at:date+'T00:00:00Z'});
  s.garminDays.push({date,sleepHours:7.4,hrv:54,restingHr:50,battery:70,readiness:i===0?68:undefined});
  s.nutrition.push({date,source:'MyNetDiary · Health Connect',kcal:2600,protein:150,carbs:320,fat:85,fiber:null,sodium:null,complete:true});
  if(i%10===0)s.circuitSessions.push({at:date+'T00:00:00.000Z',seconds:1200,planned:17,rounds:1,entries:[{round:1,exercise:'Inverted rows',target:'5 reps',resistance:'',done:true}]});
 }
 s.planDays=A.parsePlan('WorkoutDay,WorkoutType,Title,PlannedDuration,PlannedDistanceInMeters\n'+end+',Bike,Synthetic endurance ride,1.5,45000',end,end).days;
 return JSON.stringify(s);
}
function boot(root,seed){
 let writes=0,data=seed;const extra=new Map(),events={},main={innerHTML:'',addEventListener(k,f){(events[k]??=[]).push(f)}},nodes=new Map([['#main',main]]),fake=()=>({addEventListener(){},classList:{toggle(){}},setAttribute(){}});
 for(const id of ['#nav','#install','#toast'])nodes.set(id,fake());
 const ctx=vm.createContext({console,Intl,Date,structuredClone,localStorage:{getItem:k=>k==='fitness-dashboard-v1'?data:extra.get(k)||null,setItem:(k,v)=>{if(k==='fitness-dashboard-v1'){writes++;data=v}else extra.set(k,v)},removeItem:k=>extra.delete(k)},document:{querySelector:s=>nodes.get(s)||null,querySelectorAll:()=>[],getElementById:()=>null,addEventListener(){}},window:{addEventListener(){},scrollTo(){}},location:{hash:''},navigator:{},requestAnimationFrame:()=>{},setTimeout:()=>0,clearTimeout(){},setInterval:()=>0,clearInterval(){}});
 for(const f of sources){let js=fs.readFileSync(path.join(root,f),'utf8');if(f==='app.js'){const native=path.join(root,'android-sync-core.js');vm.runInContext(fs.readFileSync(fs.existsSync(native)?native:path.join(root,'android/app/src/main/assets-overlay/android-sync-core.js'),'utf8'),ctx);if(!js.includes('function androidWorkoutRows()'))js+='\nfunction androidWorkoutRows(){return AndroidSyncCore.effectiveWorkouts(state.workouts,state.garminActivities||[])}\n'}vm.runInContext(js,ctx,{filename:f})}
 const run=code=>vm.runInContext(code,ctx);
 return {run,main,events,writes:()=>writes};
}
function measure(root,data){
 const a=boot(root,data),rows=[];if(a.run('loadError'))throw Error('Invalid benchmark input: '+a.run('loadError'));
 for(let p of routes){
  const route=p==='nutritionSettings'?'nutrition':p;
  a.run("page="+JSON.stringify(route)+";nutritionView="+JSON.stringify(p==='nutritionSettings'?'settings':'today')+";trainingRange=52;performanceRange=52;render()");
  const times=[];
  for(let i=0;i<5;i++){const t=performance.now();a.run('render();charts()');times.push(performance.now()-t)}
  const html=a.main.innerHTML;rows.push({route:p,ms:+times.sort((a,b)=>a-b)[2].toFixed(2),kb:+(Buffer.byteLength(html)/1024).toFixed(2),elements:(html.match(/<[a-z][\w-]*(?:\s|>)/gi)||[]).length});
 }
 return rows;
}
if(require.main===module){
 for(const days of [90,365,730]){
  const data=seed(days),base=process.argv[2]==='--new-only'?null:measure(process.argv[2]||'.',data),next=measure('.',data);
  console.log(JSON.stringify({days,workouts:days*2,base,next}));
 }
}
module.exports={boot,seed,routes};
