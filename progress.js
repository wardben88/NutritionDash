/* V5 goal summaries. Pure, read-only calculations shared by web and Android. */
(function(root){
'use strict';
const C=typeof module==='object'&&module.exports?require('./core.js'):root.Core;
const WEIGHT_GOAL=82, LOSS_RATE=.4, SPORTS=['Swim','Bike','Run'];
const labels={good:'On track',caution:'Needs attention',off:'Off track',neutral:'Insufficient data'};
const status=(kind,reason)=>({kind,label:labels[kind],reason});
const age=(day,end)=>day&&C.iso(day)&&day<=end?C.day(end)-C.day(day):null;
const latest=(rows,end)=>rows.filter(r=>C.iso(r.date)&&r.date<=end).reduce((v,r)=>!v||r.date>v?r.date:v,null);
const windowRows=(rows,end,days,offset=0)=>{const last=C.fromDay(C.day(end)-offset),first=C.fromDay(C.day(end)-offset-days+1);return rows.filter(r=>r.date>=first&&r.date<=last&&C.iso(r.date))};
const avg=xs=>xs.reduce((s,x)=>s+x,0)/xs.length;
function planStatus(plan,fresh,minSessions=3){
 if(!fresh)return status('neutral','Training records are missing or older than 7 days.');
 if(plan.sessions<minSessions||plan.ratio===null)return status('neutral','Not enough logged planned sessions for comparison.');
 if(plan.ratio>=.85)return status('good','At least 85% of logged planned duration credited.');
 if(plan.ratio>=.6)return status('caution','60–84% of logged planned duration credited; check for missing sessions.');
 return status('off','Less than 60% of logged planned duration credited; check imports and review the plan.');
}
// Match the Android import view's existing one-to-one near-match rules, without mutating records.
function effectiveWorkouts(manual,garmin){
 const used=new Set(),rows=[...manual],index=new Map();
 manual.forEach((w,i)=>{const k=w.date+'|'+w.type;if(!index.has(k))index.set(k,[]);index.get(k).push({w,i})});
 for(const a of garmin){
  const candidates=(index.get(a.date+'|'+a.type)||[]).filter(({w,i})=>!used.has(i)&&a.date===w.date&&a.type===w.type&&a.hours>0&&w.hours>0&&
   Math.abs(a.hours-w.hours)<=Math.max(2/60,Math.max(a.hours,w.hours)*.04)&&
   (a.distance>0&&w.distance>0?Math.abs(a.distance-w.distance)<=Math.max(100,Math.max(a.distance,w.distance)*.04):String(a.title).toLowerCase()===String(w.title).toLowerCase()));
  if(candidates.length){
   const i=candidates.sort((x,y)=>Math.abs(x.w.hours-a.hours)-Math.abs(y.w.hours-a.hours))[0].i;
   used.add(i);const w=rows[i];
   rows[i]={...w,power:w.power??a.power??null,hr:w.hr??a.hr??null,maxHr:w.maxHr??a.maxHr??null,distance:w.distance??a.distance??null};
   continue;
  }
  rows.push(a);
 }
 return rows;
}
function training(tp,activity,end,coverage=null){
 const eligible=activity.filter(r=>Number.isFinite(r.hours)&&r.hours>0&&r.type!=='Day Off');
 const latestDate=latest(eligible,end),fresh=age(latestDate,end)!=null&&age(latestDate,end)<=7;
 // Plan credit must come from the logged TrainingPeaks plan, not duplicate Garmin rows.
 const tpDate=latest(tp.filter(r=>r.hours>0&&r.type!=='Day Off'),end);
 const tpFresh=age(tpDate,end)!=null&&age(tpDate,end)<=7;
 const plan=C.racePlan(tp,end),overall=planStatus(plan,tpFresh);
 const recent=windowRows(eligible,end,7),hours=recent.length?recent.reduce((a,w)=>a+w.hours,0):null;
 const disciplines=SPORTS.map(s=>{
  const rows=tp.filter(r=>r.type===s),p=C.racePlan(rows,end),recorded=recent.filter(r=>r.type===s);
  return {sport:s,...planStatus(p,tpFresh,2),plan:p,hours:recorded.length?recorded.reduce((a,w)=>a+w.hours,0):null};
 });
 // A discipline below plan warrants attention, even if aggregate hours are high.
 const known=coverage?.known??coverage??new Set(tp.filter(r=>r.date<end&&C.day(r.date)>=C.day(end)-28&&r.planned>0).map(r=>r.date)).size;
 const enough=known>=14&&!coverage?.unknownDuration&&disciplines.every(d=>d.plan.sessions>=2&&d.plan.matched>0);
 const result=overall.kind==='good'&&disciplines.some(d=>d.kind==='caution'||d.kind==='off')?
  status('caution','Recorded overall duration is high, but a discipline is below its logged plan.'):overall.kind==='good'&&!enough?status('neutral','Incomplete plan evidence: at least 14 of 28 known days, duration-based plans and two planned sessions with recorded completion evidence in each discipline are needed for an on-track assessment.'):coverage!==null&&!enough&&overall.kind==='off'?status('caution','Recorded duration is below the imported plan, but plan or completion coverage is incomplete. Check imports before interpreting this as off track.'):overall;
 return {...result,plan,latestDate,tpDate,fresh,hours,disciplines,known,completeEvidence:enough};
}
// Preserve separate raw histories; select a single weight per date for trend calculations.
function weightRecords(state){
 return [...(state.renphoWeights||[])].filter(r=>r.source==='RENPHO · Health Connect'&&finite(r.kg)&&r.kg>0).sort((a,b)=>a.date.localeCompare(b.date));
}
function weight(rows,end,goal=WEIGHT_GOAL,rate=LOSS_RATE){
 const byDate=new Map();
 for(const r of rows)if(C.iso(r.date)&&r.date<=end&&Number.isFinite(r.kg)&&r.kg>0)byDate.set(r.date,r);
 const valid=[...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date)),last=valid.at(-1)||null;
 const a=windowRows(valid,end,7),b=windowRows(valid,end,7,7),recent=a.length?avg(a.map(r=>r.kg)):null,prior=b.length?avg(b.map(r=>r.kg)):null;
 const base={last,recent,prior,counts:[a.length,b.length],goal,rate,change:null};
 if(!last||age(last.date,end)>7)return {...base,...status('neutral','Add a recent weigh-in to assess your trend.')};
 if(a.length<3||b.length<3)return {...base,...status('neutral','At least 3 weigh-ins in each of the last two 7-day periods are needed.')};
 // Account for uneven measurement days rather than assuming exactly a week between means.
 const span=avg(a.map(r=>C.day(r.date)))-avg(b.map(r=>C.day(r.date)));
 const change=(recent-prior)*7/span,loss=-change,gap=recent-goal;
 let assessment;
 if(loss>rate+.25)assessment=status('caution','Weight is falling faster than your stated trend; prioritise fuelling and recovery.');
 else if(gap<-.5)assessment=status('caution','Your average is below the stated goal; review maintenance and fuelling.');
 else if(Math.abs(gap)<=.5)assessment=status('good','Your recent average is close to your stated goal.');
 else if(loss>=Math.max(0,rate-.25))assessment=status('good','Your observed trend is broadly aligned with your stated rate.');
 else assessment=status('caution','Your observed trend is slower than the stated rate; review the trend over time, not individual days.');
 return {...base,change,...assessment};
}
function overall(t,w){
 if(t.kind==='off')return status('off','Logged training is below plan.');
 if(t.kind==='caution'||w.kind==='caution')return status('caution','Review the items highlighted below.');
 if(t.kind==='neutral'||w.kind==='neutral')return status('neutral','More current training or weight data is needed.');
 return status('good','Logged training and weight trend are aligned with your goals.');
}
function freshness(state,end){
 return [
 ['TrainingPeaks (completed)',latest(state.workouts.filter(r=>r.hours>0),end),7],
 ['Garmin (activity / wellness)',latest([...(state.garminActivities||[]),...(state.garminDays||[])],end),7],
 ['Weight',latest(weightRecords(state),end),7],
 ['RENPHO body fat',latest(state.renphoBodyFat||[],end),7],
 ['Nutrition (complete days)',latest(state.nutrition.filter(r=>r.complete),end),7]
 ].map(([name,day,maxAge])=>({name,day,age:age(day,end),kind:!day?'neutral':age(day,end)>maxAge?'caution':'good'}));
}
// V5.3: read-only, coverage-aware summaries. No new stored schema.
const finite=v=>typeof v==='number'&&Number.isFinite(v);
// V11.2: describe observed training, not a proprietary physiological load estimate.
// Complete calendar windows exclude today; missing records and missing TSS remain unknown.
function trainingLoad(activity,end,state={}){
 const rows=activity.filter(r=>C.iso(r.date)&&r.date<=end&&finite(r.hours)&&r.hours>0&&r.type!=='Day Off');
 const strength=new Map();
 for(const h of state.circuitSessions||[]){
  if(!finite(h.seconds)||h.seconds<=0||!Array.isArray(h.entries)||!h.entries.some(e=>e.done))continue;
  if(!Number.isFinite(Date.parse(h.at)))continue;
  const d=circuitDay(h.at);if(d>end)continue;
  strength.set(d,(strength.get(d)||0)+h.seconds/3600);
 }
 const observed=(from,to)=>{
  const a=rows.filter(r=>r.date>=from&&r.date<=to),byDay=new Map(),importedStrength=new Map();
  for(const r of a){
   byDay.set(r.date,(byDay.get(r.date)||0)+r.hours);
   if(/^(strength|weights|weight training)$/i.test(r.type))importedStrength.set(r.date,(importedStrength.get(r.date)||0)+r.hours);
  }
  // Larger of local / imported strength duration per day, never both.
  for(const [d,h] of strength)if(d>=from&&d<=to){
   const extra=Math.max(0,h-(importedStrength.get(d)||0));
   if(extra>0)byDay.set(d,(byDay.get(d)||0)+extra);
  }
  const endurance=a.filter(r=>SPORTS.includes(r.type)),tssRows=endurance.filter(r=>finite(r.tss)&&r.tss>=0);
  const ints=SPORTS.map(sport=>{
   const sportRows=endurance.filter(r=>r.type===sport),valid=sportRows.filter(r=>finite(r.intensity)&&r.intensity>0&&r.intensity<=1.2);
   const hours=valid.reduce((v,w)=>v+w.hours,0);
   return {sport,recorded:sportRows.length,count:valid.length,value:hours>0?valid.reduce((v,w)=>v+w.intensity*w.hours,0)/hours:null};
  });
  return {from,to,hours:byDay.size?[...byDay.values()].reduce((v,h)=>v+h,0):null,
   days:byDay.size,recorded:a.length,circuitDays:[...strength.keys()].filter(d=>d>=from&&d<=to).length,
   tss:tssRows.length?tssRows.reduce((v,w)=>v+w.tss,0):null,tssCount:tssRows.length,enduranceCount:endurance.length,
   completeTss:endurance.length>=2&&tssRows.length===endurance.length,
   intensity:ints,invalidIf:endurance.filter(r=>finite(r.intensity)&&r.intensity>1.2).length};
 };
 const weeks=Array.from({length:4},(_,i)=>observed(C.fromDay(C.day(end)-7*(i+1)),C.fromDay(C.day(end)-7*i-1)));
 const [current,...prior]=weeks,volumeWeeks=prior.filter(w=>finite(w.hours)&&w.hours>0);
 const volumeBaseline=volumeWeeks.length>=2?avg(volumeWeeks.map(w=>w.hours)):null;
 const volumeUsable=current.hours!=null&&volumeBaseline!=null;
 const tssWeeks=prior.filter(w=>w.completeTss&&w.tss>0);
 const tssBaseline=tssWeeks.length>=2?avg(tssWeeks.map(w=>w.tss)):null;
 const tssUsable=current.completeTss&&tssBaseline!=null;
 const volumeFlag=volumeUsable&&current.hours>=volumeBaseline*1.3&&current.hours-volumeBaseline>=1;
 const tssFlag=tssUsable&&current.tss>=tssBaseline*1.3&&current.tss-tssBaseline>=30;
 const kind=volumeFlag||tssFlag?'caution':volumeUsable?'good':'neutral';
 return {weeks,current,volumeBaseline,volumeWeeks:volumeWeeks.length,volumeUsable,volumeFlag,tssBaseline,tssWeeks:tssWeeks.length,tssUsable,tssFlag,
  today:observed(end,end),last3:observed(C.fromDay(C.day(end)-3),C.fromDay(C.day(end)-1)),
  kind,label:kind==='caution'?'Review recorded increase':kind==='good'?'No large recorded increase':'Limited history',
  reason:volumeFlag||tssFlag?[volumeFlag?'Recorded hours increased by at least 30% and 1 h':null,tssFlag?'Reported endurance TSS increased by at least 30% and 30 points':null].filter(Boolean).join(' · ')+'. Check import coverage and recovery.':volumeUsable?'No large increase in the available recorded comparison. This does not establish safe load or full training coverage.':'At least two earlier weeks with recorded duration are needed for a comparison.'};
}
function recovery(days,activity,end,state={}){
 const specs=[
  {key:'sleepHours',label:'Sleep duration',unit:'h',threshold:1,direction:-1,digits:1},
  {key:'restingHr',label:'Resting heart rate',unit:'bpm',threshold:5,direction:1,digits:0},
  {key:'load',label:'Garmin reported acute load',unit:'',threshold:.3,direction:1,digits:0,relative:true},
  {key:'hrv',label:'Overnight HRV',unit:'ms',threshold:.15,direction:-1,digits:0,relative:true,minChange:5},
  // Compare completed days only. Today's latest Body Battery is not comparable with prior end-of-day samples.
  {key:'battery',label:'Body Battery · completed days',unit:'/100',threshold:15,direction:-1,digits:0,offset:1,supporting:true}
 ];
 const byDate=new Map();
 for(const row of days)if(C.iso(row.date)&&row.date<=end)byDate.set(row.date,{...byDate.get(row.date),...row});
 const unique=[...byDate.values()];
 const signals=specs.map(spec=>{
  const offset=spec.offset||0,valid=r=>finite(r[spec.key])&&(spec.key==='battery'?r[spec.key]>=0&&r[spec.key]<=100:r[spec.key]>0);
  const a=windowRows(unique,end,3,offset).filter(valid),b=windowRows(unique,end,28,3+offset).filter(valid);
  const last=latest(a,end),current=a.length?avg(a.map(r=>r[spec.key])):null,baseline=b.length?avg(b.map(r=>r[spec.key])):null;
  const usable=a.length>=2&&b.length>=7&&last!==null&&age(last,end)<=2+offset&&baseline>0;
  const delta=usable?current-baseline:null,cut=Math.max(spec.minChange||0,spec.relative?baseline*spec.threshold:spec.threshold);
  const changed=usable&&delta*spec.direction>=cut;
  return {...spec,current,baseline,counts:[a.length,b.length],last,usable,changed,flag:changed&&!spec.supporting};
 });
 const load=trainingLoad(activity,end,state);
 const duration={key:'duration',label:'Recorded training duration',unit:'h',digits:1,current:load.current.hours,baseline:load.volumeBaseline,counts:[load.current.days,load.volumeWeeks],usable:load.volumeUsable,flag:load.volumeFlag,relative:true,threshold:.3,direction:1};
 if(!signals[2].usable)signals[2]=duration;else signals.push(duration);
 if(load.tssUsable)signals.push({key:'tss',label:'Reported endurance TSS',unit:'',digits:0,current:load.current.tss,baseline:load.tssBaseline,counts:[load.current.tssCount,load.tssWeeks],usable:true,flag:load.tssFlag,direction:1,relative:true,threshold:.3});
 const primary=signals.filter(s=>['sleepHours','restingHr','hrv'].includes(s.key)),available=primary.filter(s=>s.usable).length;
 const flags=signals.filter(s=>s.flag);
 const battery=signals.find(s=>s.key==='battery'),latestBattery=unique.filter(r=>finite(r.battery)&&r.battery>=0&&r.battery<=100).sort((a,b)=>b.date.localeCompare(a.date))[0]||null;
 const readiness=unique.filter(r=>finite(r.readiness)&&age(r.date,end)<=2).sort((a,b)=>b.date.localeCompare(a.date))[0]||null;
 // Sleep and RHR are required for a near-baseline label; HRV, if usable, can independently flag review.
 const kind=flags.length?'caution':battery.changed?'neutral':primary.filter(s=>['sleepHours','restingHr'].includes(s.key)).every(s=>s.usable)?'good':'neutral';
 const text=kind==='caution'?'Review recovery':kind==='good'?'Near available baseline':battery.changed?'Mixed recovery evidence':'More wellness data needed';
 const reason=flags.length?flags.map(x=>x.label+(x.direction<0?' below':' above')+' baseline').join(' · ')+(battery.changed?' · Body Battery also lower (context only)':'')+'.':battery.changed?'Completed-day Body Battery is lower than its recorded baseline; sample timing can vary. Check how you feel rather than inferring recovery from this value alone.':kind==='good'?'Available recent sleep and resting pulse'+(primary.find(s=>s.key==='hrv')?.usable?' and HRV':'')+' are near your recorded baseline ('+available+'/3 primary trends). Not clearance to train.':'At least 2 of the last 3 days and 7 earlier readings per primary wellness metric are needed.';
 return {kind,label:text,signals,readiness:readiness?{date:readiness.date,value:readiness.readiness}:null,
  reason,available,primaryCount:3,load,battery:latestBattery?{date:latestBattery.date,value:latestBattery.battery}:null,batteryTrend:battery.changed};
}
function weeklyReview(tp,activity,weights,end){
 const rows=activity.filter(r=>C.iso(r.date)&&finite(r.hours)&&r.hours>0&&r.type!=='Day Off');
 const periods=[1,8].map(offset=>{
  const a=windowRows(rows,end,7,offset),w=windowRows(weights,end,7,offset).filter(r=>finite(r.kg)&&r.kg>0);
  const days=new Map(w.map(r=>[r.date,r.kg]));
  const plan=windowRows(tp,end,7,offset).filter(r=>r.type!=='Day Off'&&finite(r.planned)&&r.planned>0);
  const planHours=plan.reduce((a,r)=>a+r.planned,0);
  return {start:C.fromDay(C.day(end)-offset-6),end:C.fromDay(C.day(end)-offset),hours:a.length?a.reduce((s,r)=>s+r.hours,0):null,
   sessions:a.length||null,weight:days.size>=3?avg([...days.values()]):null,weightCount:days.size,
   adherence:plan.length>=3&&planHours>0?plan.reduce((s,r)=>s+Math.min(r.planned,finite(r.hours)&&r.hours>0?r.hours:0),0)/planHours:null,
   sports:SPORTS.map(s=>{const rs=a.filter(r=>r.type===s);return {sport:s,hours:rs.length?rs.reduce((sum,r)=>sum+r.hours,0):null,sessions:rs.length||null}})};
 });
 const [current,prior]=periods,delta=k=>finite(current[k])&&finite(prior[k])?current[k]-prior[k]:null;
 return {current,prior,change:{hours:delta('hours'),sessions:delta('sessions'),weight:delta('weight'),adherence:delta('adherence')}};
}
function bestSessions(activity,end){
 const valid=activity.filter(r=>C.iso(r.date)&&r.date<=end&&finite(r.hours)&&r.hours>0);
 const definitions=[
  {sport:'Swim',label:'Fastest swim average',qualifier:'500 m or longer',kind:'pace',unit:'/100 m',value:r=>r.distance>=500?r.hours*3600*100/r.distance:null,min:36,max:1440,asc:true},
  {sport:'Bike',label:'Highest bike average power',qualifier:'20 min or longer',kind:'power',unit:'W',value:r=>r.hours>=1/3?r.power:null,min:1,max:1000,asc:false},
  {sport:'Run',label:'Fastest run average',qualifier:'5 km or longer',kind:'pace',unit:'/km',value:r=>r.distance>=5000?r.hours*3600*1000/r.distance:null,min:120,max:3600,asc:true}
 ];
 return definitions.map(d=>{
  const records=valid.filter(r=>r.type===d.sport).map(r=>({date:r.date,title:r.title,distance:r.distance,hours:r.hours,value:d.value(r)}))
   .filter(r=>finite(r.value)&&r.value>=d.min&&r.value<=d.max).sort((a,b)=>(d.asc?a.value-b.value:b.value-a.value)||a.date.localeCompare(b.date));
  const best=records[0]||null,prior=best?records.filter(r=>C.day(r.date)<C.day(end)-6)[0]||null:null;
  return {sport:d.sport,label:d.label,qualifier:d.qualifier,kind:d.kind,unit:d.unit,best,prior,count:records.length,newBest:!!(best&&prior&&age(best.date,end)<=6&&(d.asc?best.value<prior.value:best.value>prior.value))};
 });
}
function raceEvidence(result,end){
 const legs=result.legs.map(l=>{
  const ageDays=age(l.sessionDate,end),coverage=l.km>0?l.longest/l.km:0,available=l.available||0;
  const kind=l.minutes===null?'neutral':available<2||coverage<1/3||ageDays===null||ageDays>28?'caution':available>=3&&coverage>=.5&&ageDays<=14?'good':'moderate';
  return {sport:l.sport,kind,coverage,age:ageDays,available,source:l.source,label:kind==='neutral'?'No usable data':kind==='caution'?'Limited evidence':kind==='good'?'Stronger evidence':'Moderate evidence'};
 });
 const kind=legs.some(l=>l.kind==='neutral')?'neutral':legs.some(l=>l.kind==='caution')?'caution':legs.every(l=>l.kind==='good')?'good':'moderate';
 return {kind,label:kind==='neutral'?'Incomplete evidence':kind==='caution'?'Limited confidence':kind==='good'?'Stronger evidence':'Moderate confidence',legs};
}
function reminders(state,end,native=null,now=Date.now()){
 const items=[],add=(name,message,target='data')=>items.push({name,message,target});
 const records=freshness(state,end);
 const data=(name)=>records.find(r=>r.name===name);
 const outdated=(r,max=7)=>!r?.day||r.age>max;
 const weight=data('Weight'),bf=data('RENPHO body fat'),tp=data('TrainingPeaks (completed)');
 if(outdated(tp))add('TrainingPeaks',tp.day?'Latest completed plan record is '+tp.age+' days old. Refresh your plan and import recent workouts.csv.':'Import completed and planned workouts.','data');
 if(outdated(weight)||outdated(bf))add('RENPHO / weight','Recent '+(outdated(weight)&&outdated(bf)?'weight and body-fat records are missing':outdated(weight)?'weight records are missing':'RENPHO body-fat records are missing')+'. Check scale or Health Connect.');
 const wellness=latest((state.garminDays||[]).filter(r=>r.sleepHours>0||r.restingHr>0),end);
 if(!wellness||age(wellness,end)>3)add('Garmin wellness','Recent sleep or resting heart rate is missing. Sync your watch to Garmin Connect, then sync the dashboard.','garmin');
 const food=data('Nutrition (complete days)');
 if(state.nutrition.length&&outdated(food))add('Nutrition','No recently confirmed complete diary day. Finish logging in MyNetDiary, sync and mark days complete.','nutrition');
 if(native){
  for(const [prefix,label] of [['garmin','Garmin sync'],['health','Health Connect sync']]){
   if(!native[prefix+'Connected'])continue;
   const last=Date.parse(native[prefix+'Last']),elapsed=Number.isFinite(last)?now-last:null;
   if(!native.busy&&(elapsed===null||elapsed>24*3600000))add(label,elapsed===null?'No successful sync reported yet.':'Last successful sync was over 24 hours ago.');
  }
  if(!native.auto&&(native.garminConnected||native.healthConnected))add('Background sync','Automatic syncing is paused. Enable it in Sync settings.');
 }
 return items;
}
// V5.8: RENPHO-only estimates, coverage-aware reports, and data-quality monitoring.
function composition(state,end){
 const weights=weightRecords(state).filter(r=>r.date<=end),fats=(state.renphoBodyFat||[]).filter(r=>r.source==='RENPHO · Health Connect'&&C.iso(r.date)&&r.date<=end&&finite(r.fat)&&r.fat>0&&r.fat<100).slice().sort((a,b)=>a.date.localeCompare(b.date));
 const byDay=new Map(weights.map(r=>[r.date,r.kg]));
 const paired=fats.filter(r=>byDay.has(r.date)).map(r=>({date:r.date,kg:byDay.get(r.date),fat:r.fat,fatMass:byDay.get(r.date)*r.fat/100,leanMass:byDay.get(r.date)*(1-r.fat/100)}));
 const roll=(rows,key,days)=>{let left=0,right=0;return rows.map(r=>{const first=C.fromDay(C.day(r.date)-days+1);while(left<rows.length&&rows[left].date<first)left++;while(right<rows.length&&rows[right].date<=r.date)right++;const range=rows.slice(left,right);return {date:r.date,[key]:avg(range.map(x=>x[key])),count:range.length}})};
 const mean=(rows,key,days)=>{const range=windowRows(rows,end,days);return {value:range.length?avg(range.map(x=>x[key])):null,count:range.length}};
 return {weights,fats,paired,latestWeight:weights.at(-1)||null,latestFat:fats.at(-1)||null,latestPair:paired.at(-1)||null,
  averages:[7,28].map(days=>({days,weight:mean(weights,'kg',days),fat:mean(fats,'fat',days)})),weightRoll:roll(weights,'kg',7),fatRoll:roll(fats,'fat',7)};
}
const circuitDayFormat=new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'});
function circuitDay(at){const parts=circuitDayFormat.formatToParts(new Date(at));return ['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-')}
function syncMonitor(state,end,native=null,now=Date.now()){
 const latestImport=re=>[...(state.imports||[])].filter(x=>re.test(x.name)&&Number.isFinite(Date.parse(x.at))).sort((a,b)=>b.at.localeCompare(a.at))[0]?.at||null;
 const rows=[
 {name:'Garmin',prefix:'garmin',date:latest([...(state.garminActivities||[]),...(state.garminDays||[])],end),manual:latestImport(/garmin/i),target:'garmin'},
 {name:'RENPHO',prefix:'health',date:latest(weightRecords(state),end),detailDate:latest(state.renphoBodyFat||[],end),target:'body'},
 {name:'MyNetDiary',prefix:'health',date:latest((state.nutrition||[]).filter(r=>r.source==='MyNetDiary · Health Connect'),end),target:'nutrition'},
 {name:'TrainingPeaks',date:latest(state.workouts.filter(r=>r.hours>0),end),manual:latestImport(/trainingpeaks|workouts\.csv/i),target:'data'},
 {name:'Circuit 17',date:latest((state.circuitSessions||[]).map(h=>({date:circuitDay(h.at)})),end),target:'strength'}
 ];
 return rows.map(r=>{
  const enabled=!!(r.prefix&&native),connected=enabled&&!!native[r.prefix+'Connected'],pull=connected?native[r.prefix+'Last']||null:null,elapsed=Date.parse(pull);
  const wellness=r.name==='Garmin'?['restingHr','battery','sleepHours','hrv','readiness','load','recovery'].map(key=>({key,date:latest((state.garminDays||[]).filter(x=>finite(x[key])),end)})):null;
  const missingWellness=wellness?.filter(x=>(!x.date||age(x.date,end)>7)&&native?.garmin?.diagnostics?.[x.key]?.status!=='not exposed')||[];
  const stale=!r.date||age(r.date,end)>7||(r.name==='RENPHO'&&(!r.detailDate||age(r.detailDate,end)>7));
  const status=enabled&&connected&&native.busy?'Syncing':enabled&&!connected?'Not connected':enabled&&connected&&!native.auto?'Paused':enabled&&connected&&(!Number.isFinite(elapsed)||now-elapsed>24*3600000||/fail|error|denied|expired|unauthori[sz]ed/i.test(String(native[r.prefix+'Message']||'')))?'Check sync':stale?'Check records':missingWellness.length?'Partial wellness':connected?'Current records':r.name==='Circuit 17'?'Local records':'Manual records';
  const sourceAction={Garmin:'Check the watch has synced to Garmin Connect, then run Sync now. Missing Personal API metrics can be entered manually if required.',RENPHO:'Open RENPHO and sync your scale, then check Weight and Body fat permissions in Health Connect and tap Sync now.',MyNetDiary:'Log meals in MyNetDiary, allow Nutrition write in Health Connect and Nutrition read here, then sync.',TrainingPeaks:'Refresh the plan calendar and import the latest completed workouts.csv if available.', 'Circuit 17':'No recent Circuit record. Only complete strength when scheduled; no extra session is needed to clear this indicator.'}[r.name];
  const action=status==='Paused'?'Enable automatic sync in Settings, then Sync now.':status==='Not connected'?'Connect '+(r.prefix==='health'?'Health Connect':'Garmin')+' in Settings. '+sourceAction:status==='Check sync'?'Open connection settings, verify permissions and tap Sync now. '+sourceAction:sourceAction;
  return {...r,wellness,missingWellness,connected,pull,status,kind:stale||['Not connected','Paused','Check sync','Partial wellness'].includes(status)?'caution':status==='Syncing'?'neutral':'good',message:enabled?native[r.prefix+'Message']||'':null,action};
 });
}
function extendedReview(state,activity,end){
 const report=weeklyReview(state.workouts,activity,weightRecords(state),end);
 for(const period of [report.current,report.prior]){
  const within=r=>C.iso(r.date)&&r.date>=period.start&&r.date<=period.end;
  const food=state.nutrition.filter(within),complete=food.filter(r=>r.complete),avgMetric=k=>{const a=complete.filter(r=>finite(r[k]));return {value:a.length?avg(a.map(r=>r[k])):null,count:a.length}};
  const plan=state.workouts.filter(r=>within(r)&&r.planned>0&&r.type!=='Day Off');
  period.plannedHours=plan.length?plan.reduce((a,r)=>a+r.planned,0):null;
  period.credited=plan.length?plan.reduce((a,r)=>a+Math.min(r.planned,r.hours>0?r.hours:0),0):null;
  const wellness=(state.garminDays||[]).filter(within).filter(r=>finite(r.sleepHours)&&r.sleepHours>0);
  period.foodDays=food.length;period.completeDays=complete.length;period.energy=avgMetric('kcal');period.protein=avgMetric('protein');period.carbs=avgMetric('carbs');period.sleep=wellness.length?avg(wellness.map(r=>r.sleepHours)):null;period.sleepDays=wellness.length;
  const circuits=(state.circuitSessions||[]).filter(h=>within({date:circuitDay(h.at)}));
  period.circuits=circuits.length;period.circuitMinutes=circuits.length?circuits.reduce((a,h)=>a+h.seconds/60,0):null;
  const fats=(state.renphoBodyFat||[]).filter(within).filter(r=>r.source==='RENPHO · Health Connect'&&finite(r.fat));period.fat=fats.length>=3?avg(fats.map(r=>r.fat)):null;period.fatDays=fats.length;
 }
 return report;
}
function enduranceProgress(activity,end,race){
 const recent=windowRows(activity,end,28).filter(r=>r.hours>0),prior=windowRows(activity,end,28,28).filter(r=>r.hours>0);
 return race.legs.map(l=>{const longest=rows=>{const a=rows.filter(r=>r.type===l.sport&&finite(r.distance)&&r.distance>0&&r.hours>0).sort((a,b)=>b.distance-a.distance);return a[0]?a[0].distance/1000:null};
 return {sport:l.sport,raceKm:l.km,recentKm:longest(recent),priorKm:longest(prior),sessions:recent.filter(r=>r.type===l.sport).length,coverage:l.longest>0?l.longest/l.km:null,selectedDate:l.sessionDate||null};});
}
function advisor(state,activity,end,race,native=null){
 const items=[],add=(priority,title,reason,action,target)=>items.push({priority,title,reason,action,target});
 const t=training(state.workouts,activity,end),r=recovery(state.garminDays||[],activity,end),comp=composition(state,end),week=extendedReview(state,activity,end).current,ev=raceEvidence(race,end);
 if(t.kind!=='good')add(1,'Training plan',t.reason,'Check uploaded planned and completed sessions; do not make up missed hours automatically.','training');else add(3,'Training consistency',Math.round(t.plan.ratio*100)+'% of recorded plan duration credited.','Review your schedule and discipline balance.','training');
 if(r.kind==='caution')add(1,'Recovery review',r.reason,'Review the recorded wellness trends and discuss adjustments with your coach if needed.','garmin');
 if(!comp.latestWeight||!comp.latestFat||age(comp.latestWeight.date,end)>7||age(comp.latestFat.date,end)>7)add(2,'RENPHO data gap','Recent weight or body fat is missing.','Check scales and Health Connect sync before interpreting trends.','data');
 if(comp.latestWeight&&comp.latestFat&&age(comp.latestWeight.date,end)<=7&&age(comp.latestFat.date,end)<=7)add(3,'Body-composition trend','RENPHO has recent weight and body-fat records.','Compare 7- and 28-day averages rather than individual readings.','body');
 if(week.completeDays<5)add(2,'Nutrition log coverage',week.completeDays+' of 7 completed diary days.','Confirm finished diary days in Fitness Dashboard after logging food in MyNetDiary; partial diaries do not establish intake.','nutrition');else add(3,'Nutrition records',week.completeDays+' of 7 completed diary days.','Review recorded intake and fuelling against your own training-aware plan.','nutrition');
 if(ev.kind!=='good')add(2,'Race estimate evidence',ev.label+'.','Review the longest recorded sessions and gaps in each discipline.','race');
 if(r.kind==='neutral')add(3,'Wellness coverage',r.reason,'Review your imported Garmin wellness records.','garmin');
 if(!items.length)add(3,'Recorded data is current','Plan and evidence checks have no flagged gaps.','Continue reviewing your training and recovery with your coach.','training');
 return items.sort((a,b)=>a.priority-b.priority);
}
// V13: descriptive personal ranges, independent of the readiness assessment.
const HEALTH_METRICS=[['restingHr','Resting heart rate','bpm',0,true],['hrv','Overnight HRV','ms',0,true],['sleepHours','Sleep duration','h',1,true],['sleepScore','Garmin sleep score','/100',0,true],['battery','Body Battery','/100',0,false],['stress','Average stress','/100',0,false],['runVo2','Running VO₂ max','ml/kg/min',1,false],['bikeVo2','Cycling VO₂ max','ml/kg/min',1,false],['readiness','Garmin training readiness','/100',0,false],['load','Garmin acute load','',0,false],['recovery','Garmin recovery time','h',1,false]];
function healthMonitor(days,end){
 const byDate=new Map();
 for(const r of days)if(C.iso(r.date)&&r.date<=end)byDate.set(r.date,{...byDate.get(r.date),...r});
 const rows=[...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date));
 return HEALTH_METRICS.map(([key,label,unit,digits,baseline])=>{
  const v=r=>finite(r[key])&&r[key]>=0&&(!['restingHr','hrv','sleepHours','runVo2','bikeVo2'].includes(key)||r[key]>0);
  const all=rows.filter(v),last=all.at(-1)||null;
  const prior=windowRows(all,end,60,3),recent=windowRows(all,end,3),sorted=prior.map(r=>r[key]).sort((a,b)=>a-b);
  const quantile=q=>{const at=(sorted.length-1)*q,lo=Math.floor(at),hi=Math.ceil(at);return sorted[lo]+(sorted[hi]-sorted[lo])*(at-lo)};
  const range=baseline&&prior.length>=14?[quantile(.1),quantile(.9)]:null,current=recent.length>=2?avg(recent.map(x=>x[key])):null;
  const stale=last&&age(last.date,end)>(['runVo2','bikeVo2'].includes(key)?14:2);
  let labelStatus=!last?'Not received':stale?'Older reading':!baseline?'Latest recorded':!range||current==null?'Building baseline':current<range[0]-.00001?'Below usual range':current>range[1]+.00001?'Above usual range':'Within usual range';
  // Range labels are descriptive. Do not colour above/below as health diagnoses.
  const history=Array.from({length:14},(_,i)=>{const date=C.fromDay(C.day(end)-13+i),r=byDate.get(date);return {date,value:r&&v(r)?r[key]:null}});
  return {key,label,unit,digits,last,value:last?.[key]??null,range,current,baselineCount:prior.length,recentCount:recent.length,stale,status:labelStatus,history};
 });
}
function sleepReview(days,end,settings={}){
 const goal=finite(settings.hours)&&settings.hours>=7&&settings.hours<=10?settings.hours:8;
 const wake=/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(settings.wake||'')?settings.wake:null;
 const map=new Map();for(const r of days)if(C.iso(r.date)&&r.date<=end&&finite(r.sleepHours)&&r.sleepHours>0&&r.sleepHours<=24)map.set(r.date,r.sleepHours);
 const history=Array.from({length:7},(_,i)=>{const date=C.fromDay(C.day(end)-6+i);return {date,value:map.get(date)??null}});
 const values=history.filter(x=>x.value!==null),count=values.length;
 const mean=count>=5?avg(values.map(x=>x.value)):null,shortfall=count>=5?values.reduce((a,x)=>a+Math.max(0,goal-x.value),0):null;
 const below=count>=5?values.filter(x=>x.value<goal).length:null;
 let bedtime=null;
 if(wake){const [h,m]=wake.split(':').map(Number),mins=(h*60+m-Math.round(goal*60)+1440)%1440;bedtime=String(Math.floor(mins/60)).padStart(2,'0')+':'+String(mins%60).padStart(2,'0')}
 const action=count<5?'Sync Garmin and build at least five nights of records before judging your weekly pattern.':below>=3?'Several recorded nights were shorter than your chosen goal. Protect a consistent sleep window and review your recovery.':'Keep a consistent bedtime and wake time; review how rested you feel.';
 return {goal,wake,bedtime,history,count,mean,shortfall,below,latest:map.get(end)??null,action};
}
// Long view of recorded training; missing days remain unobserved rather than rest or zero load.
function cardioTrend(activity,end,state={}){
 const rows=activity.filter(r=>C.iso(r.date)&&r.date<end&&r.hours>0&&SPORTS.includes(r.type));
 const weeks=Array.from({length:8},(_,i)=>{
  const to=C.fromDay(C.day(end)-7*i-1),from=C.fromDay(C.day(to)-6);
  const a=rows.filter(x=>x.date>=from&&x.date<=to),t=a.filter(x=>finite(x.tss)&&x.tss>=0);
  return {from,to,hours:a.length?a.reduce((v,x)=>v+x.hours,0):null,days:new Set(a.map(x=>x.date)).size,sessions:a.length,tss:t.length?t.reduce((v,x)=>v+x.tss,0):null,tssCount:t.length,completeTss:a.length>=2&&a.length===t.length};
 });
 const recent=weeks[0],prior=weeks.slice(1,5).filter(w=>w.hours!==null),baseline=prior.length>=3?avg(prior.map(w=>w.hours)):null;
 const tssPrior=weeks.slice(1,5).filter(w=>w.completeTss),tssBaseline=tssPrior.length>=3?avg(tssPrior.map(w=>w.tss)):null;
 const ratio=recent.hours!==null&&baseline>0?recent.hours/baseline:null,tssRatio=recent.completeTss&&tssBaseline>0?recent.tss/tssBaseline:null;
 const focus=SPORTS.map(sport=>{
  const a=windowRows(rows,end,28,1).filter(x=>x.type===sport);
  const covered=a.filter(x=>Array.from({length:10},(_,i)=>x['hrZone'+(i+1)]).some(v=>finite(v)));
  const zone=Array.from({length:10},(_,i)=>{let v=covered.filter(x=>finite(x['hrZone'+(i+1)])&&x['hrZone'+(i+1)]>=0);return {zone:i+1,minutes:v.length?v.reduce((t,x)=>t+x['hrZone'+(i+1)],0):null}});
  const review=(state.sessionReviews||[]).filter(x=>x.sport===sport&&x.date>=C.fromDay(C.day(end)-28)&&x.date<end&&a.some(w=>w.date===x.date)&&['easy','moderate','hard'].includes(x.effort));
  return {sport,sessions:a.length,covered:covered.length,zone,effort:['easy','moderate','hard'].map(k=>[k,review.filter(x=>x.effort===k).length])};
 });
 return {weeks,recent,baseline,baselineWeeks:prior.length,tssBaseline,tssBaselineWeeks:tssPrior.length,ratio,tssRatio,focus};
}
function performanceRecords(activity,end){
 const rows=activity.filter(x=>C.iso(x.date)&&x.date<=end&&x.hours>0&&SPORTS.includes(x.type));
 const out=bestSessions(rows,end);
 for(const sport of SPORTS){
  const valid=rows.filter(x=>x.type===sport&&finite(x.distance)&&x.distance>0&&x.distance/1000/x.hours>=(sport==='Swim'?.5:sport==='Bike'?8:3)&&x.distance/1000/x.hours<=(sport==='Swim'?10:sport==='Bike'?65:25)).map(x=>({date:x.date,title:x.title,value:x.distance/1000,distance:x.distance,hours:x.hours})).sort((a,b)=>b.value-a.value||a.date.localeCompare(b.date));
  const best=valid[0]||null,prior=best?valid.find(x=>x.date<best.date)||null:null;
  out.push({sport,label:'Longest recorded '+sport.toLowerCase(),qualifier:'Whole recorded activity',kind:'distance',unit:'km',best,prior,count:valid.length,newBest:!!(best&&prior&&age(best.date,end)<=27&&best.value>prior.value)});
 }
 return out;
}
function disciplineTrend(activity,end){
 return SPORTS.map(sport=>{
  const a=windowRows(activity,end,28,1).filter(x=>x.type===sport&&x.hours>0),b=windowRows(activity,end,28,29).filter(x=>x.type===sport&&x.hours>0);
  const current=C.performance(a,sport),prior=C.performance(b,sport),key=sport==='Bike'?'power':'pace',count=key+'Count',usable=current[count]>=3&&prior[count]>=3;
  return {sport,key,current,prior,usable,change:usable&&prior[key]>0?(current[key]/prior[key]-1)*100:null};
 });
}
// General adult male 31-50 reference comparisons only where profile is confirmed;
// averages are not a clinical deficiency assessment or supplement advice.
function nutrientReview(state,end){
 const p=state.nutritionCoach?.smartProfile,eligible=p?.sex==='male'&&finite(p.age)&&p.age>=31&&p.age<=50;
 const days=windowRows(state.nutrition||[],end,14,1).filter(x=>x.complete===true&&finite(x.kcal)&&x.kcal>0);
 const defs=[['fiber','Fibre','g',30,'AI','dietary-fibre','Whole grains, fruit, vegetables and legumes'],['calcium','Calcium','mg',1000,'RDI','calcium','Milk, yoghurt or calcium-fortified alternatives'],['iron','Iron','mg',8,'RDI','iron','Beans, lentils, iron-rich meats or fortified foods'],['magnesium','Magnesium','mg',420,'RDI','magnesium','Nuts, seeds, legumes and whole grains']];
 const items=defs.map(([key,label,unit,reference,type,source,foods])=>{
  // Missing or zero micronutrient readings may reflect incomplete food composition data.
  const a=days.filter(x=>finite(x[key])&&x[key]>0),mean=a.length>=10?avg(a.map(x=>x[key])):null;
  return {key,label,unit,reference:eligible?reference:null,type,source,foods,count:a.length,mean,below:eligible&&mean!==null&&mean<reference};
 });
 return {days:days.length,eligible,items};
}
// V16: bounded, read-only personal observations; no new scores or prescriptions.
// One observation per workout day, with explicit coverage and comparable cohorts.
function personalLearning(state,activity,end){
 if(!C.iso(end))return null;
 const day=C.day(end),first=C.fromDay(day-84),recent=C.fromDay(day-28);
 const validDate=r=>r&&C.iso(r.date)&&r.date>=first&&r.date<end;
 const median=xs=>{const a=[...xs].sort((a,b)=>a-b),m=Math.floor(a.length/2);return a.length%2?a[m]:(a[m-1]+a[m])/2};
 const valid=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max;
 // Conflicting or duplicated days are not counted as independent evidence.
 const unique=(rows,key)=>{const m=new Map();for(const r of rows||[])if(validDate(r)){const k=key(r);m.set(k,m.has(k)?null:r)}return m};
 const workouts=unique(activity.filter(w=>w&&w.hours>0&&['Swim','Bike','Run','Strength','Other','Walk'].includes(w.type)),r=>r.date);
 const sleep=unique(state.garminDays,r=>r.date),food=unique(state.nutrition,r=>r.date);
 const reviews=unique(state.sessionReviews,r=>r.date+'|'+r.sport),checkIns=unique(state.checkIns,r=>r.date),groups=new Map(),candidates=[];
 const bucket=(w)=>w.type+'|'+(w.hours<.75?'30–44 min':w.hours<1.5?'45–89 min':w.hours<2.5?'90–149 min':'150–240 min');
 const add=(key,row)=>{if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row)};
 for(const w of workouts.values()){
  if(!w||!['Swim','Bike','Run'].includes(w.type)||!valid(w.hours,.5,4))continue;
  const cohort=bucket(w),report=reviews.get(w.date+'|'+w.type),reported=({easy:0,moderate:1,hard:2})[report?.effort];
  const fromReview=reported!==undefined&&report.execution==='as-planned';
  const fromRpe=!report&&w.source==='TrainingPeaks'&&valid(w.rpe,1,10);
  const effort=fromReview?reported:fromRpe?w.rpe:null,measure=fromReview?'review':'rpe';
  if(effort!==null){
   const h=sleep.get(w.date)?.sleepHours;
   if(valid(h,2,15))add('sleep|'+cohort+'|'+measure,{date:w.date,x:h,y:effort});
   const f=food.get(C.fromDay(C.day(w.date)-1));
   if(f?.complete&&valid(f.carbs,1,1500)&&typeof f.source==='string'&&f.source)
    add('carbs|'+cohort+'|'+measure+'|'+f.source,{date:w.date,x:f.carbs,y:effort});
  }
  if(w.type==='Bike'&&valid(w.hr,60,220)&&valid(w.power,40,700))
   add('bike|'+cohort+'|'+Math.floor(w.hr/10),{date:w.date,x:w.hr,y:w.power});
 }
 for(const r of checkIns.values()){
  const y=({low:0,moderate:1,high:2})[r?.fatigue],x=r?sleep.get(r.date)?.sleepHours:null;
  if(y!==undefined&&valid(x,2,15))add('fatigue|Morning|check-in|review',{date:r.date,x,y});
 }
 for(const [key,rows] of groups){
  const [kind,sport,duration,measure]=key.split('|');
  if(rows.length<10||rows.filter(r=>r.date>=recent).length<3)continue;
  let a,b,title,detail,score;
  if(kind==='bike'){
   a=rows.filter(r=>r.date<recent);b=rows.filter(r=>r.date>=recent);
   if(a.length<5||b.length<5)continue;
   const old=median(a.map(r=>r.y)),now=median(b.map(r=>r.y)),hrDiff=Math.abs(median(a.map(r=>r.x))-median(b.map(r=>r.x)));
   if(hrDiff>3||now-old<Math.max(8,old*.06))continue;
   title='Cycling power has been higher at a similar pulse';
   detail='Median '+Math.round(now)+' W vs '+Math.round(old)+' W on '+duration+' rides in a similar average heart-rate band. '+b.length+' recent / '+a.length+' earlier rides.';
   score=(now-old)/old;
  }else{
   const split=median(rows.map(r=>r.x));a=rows.filter(r=>r.x<split);b=rows.filter(r=>r.x>split);
   if(a.length<5||b.length<5||!a.some(r=>r.date>=recent)||!b.some(r=>r.date>=recent))continue;
   const low=median(a.map(r=>r.x)),high=median(b.map(r=>r.x)),change=median(a.map(r=>r.y))-median(b.map(r=>r.y));
   if(change<1||high-low<(kind==='carbs'?50:.75))continue;
   const unit=kind==='carbs'?' g carbohydrate logged the previous day':' h sleep',format=v=>kind==='carbs'?Math.round(v):v.toFixed(1);
   title=kind==='fatigue'?'Morning fatigue was reported lower after longer sleep':sport+' sessions tended to feel easier '+(kind==='sleep'?'after longer sleep':'after higher logged carbohydrate intake');
   detail='Median '+format(high)+unit+' vs '+format(low)+unit+'; '+b.length+' vs '+a.length+(kind==='fatigue'?' morning check-ins.':' '+duration+' sessions with '+(measure==='rpe'?'TrainingPeaks recorded RPE.':'reported effort.'));
   score=change/(measure==='rpe'?9:2);
  }
  candidates.push({title,detail,kind,count:a.length+b.length,score});
 }
 candidates.sort((a,b)=>b.count-a.count||b.score-a.score||a.kind.localeCompare(b.kind));
 const best=candidates[0];return best?{...best,note:'Observed in the last 84 completed days. Association only; terrain, intensity, conditions and other factors may differ.'}:null;
}
const api={personalLearning,healthMonitor,sleepReview,cardioTrend,performanceRecords,disciplineTrend,nutrientReview,composition,syncMonitor,extendedReview,enduranceProgress,advisor,WEIGHT_GOAL,LOSS_RATE,age,latest,effectiveWorkouts,training,weightRecords,weight,overall,freshness,recovery,trainingLoad,weeklyReview,bestSessions,raceEvidence,reminders};
if(typeof module==='object'&&module.exports)module.exports=api;else root.Progress=api;
})(typeof globalThis!=='undefined'?globalThis:this);

