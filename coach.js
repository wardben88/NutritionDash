/* V6: private, offline TrainingPeaks plan calendar and evidence-based review.
   Plan snapshots are independent from actual history. Never generate a training plan. */
(function(root){
'use strict';
const C=typeof module==='object'&&module.exports?require('./core.js'):root.Core;
const sum=(a,k)=>a.reduce((s,x)=>s+(x[k]>0?x[k]:0),0);
const dayRange=(start,end)=>Array.from({length:C.day(end)-C.day(start)+1},(_,i)=>C.fromDay(C.day(start)+i));
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const sport=t=>({swim:'Swim',swimming:'Swim',bike:'Bike',cycling:'Bike',ride:'Bike',run:'Run',running:'Run',strength:'Strength',weights:'Strength','weight training':'Strength','day off':'Day Off',rest:'Day Off'}[String(t||'').trim().toLowerCase()]||String(t||'Other').trim());
const isPlan=w=>w.planned>0||w.plannedDistance>0||sport(w.type)==='Day Off';
const field=(r,k,max)=>String(r[k]||'').trim().slice(0,max);
function parsePlan(txt,start,end,at=new Date().toISOString()){
 if(!C.iso(start)||!C.iso(end)||start>end||C.day(end)-C.day(start)>365)throw Error('Choose a valid import date range of up to 366 days');
 const {heads,rows}=C.csv(txt);
 if(!['WorkoutDay','WorkoutType'].every(k=>heads.includes(k))||!['PlannedDuration','PlannedDistanceInMeters'].some(k=>heads.includes(k)))throw Error('Use a TrainingPeaks CSV or the plan template with planned duration in hours and/or distance in metres');
 const byDay=new Map(dayRange(start,end).map(date=>[date,[]]));let skipped=0,duplicates=0,count=0;
 for(const r of rows){
  if(!r||!C.iso(r.WorkoutDay)||!r.WorkoutType?.trim())throw Error('Invalid plan CSV row; check date (YYYY-MM-DD) and workout type');
  if(!byDay.has(r.WorkoutDay)){skipped++;continue}
  const type=sport(r.WorkoutType),planned=C.num(r.PlannedDuration),plannedDistance=C.num(r.PlannedDistanceInMeters);
  // Reject malformed populated numeric fields rather than silently dropping them.
  if((r.PlannedDuration?.trim()&&planned===null)||(r.PlannedDistanceInMeters?.trim()&&plannedDistance===null)||planned>24||plannedDistance>1000000)throw Error('Invalid planned duration or distance on '+r.WorkoutDay);
  const e={type,title:field(r,'Title',300)||type,planned,plannedDistance,description:field(r,'WorkoutDescription',12000),coachComments:field(r,'CoachComments',12000)};
  if(!isPlan(e)){skipped++;continue}
  const a=byDay.get(r.WorkoutDay);
  if(a.some(x=>JSON.stringify(x)===JSON.stringify(e))){duplicates++;continue}
  a.push(e);count++;
 }
 if(!count)throw Error('No planned sessions or explicit rest days in this date range. Your existing schedule has not been changed.');
 const days=[...byDay].map(([date,entries])=>({date,entries,at,source:'TrainingPeaks plan import'}));
 C.validPlanDays(days);
 return {days,count,skipped,duplicates,empty:days.filter(x=>!x.entries.length).length};
}
function mergePlan(old,days){
 C.validPlanDays(days);const m=new Map((old||[]).map(x=>[x.date,x]));
 for(const d of days)m.set(d.date,d);
 return C.validPlanDays([...m.values()].sort((a,b)=>a.date.localeCompare(b.date)));
}
function planFor(state,date){
 const snap=(state.planDays||[]).find(x=>x.date===date);
 if(snap)return {date,known:true,source:snap.source,at:snap.at,entries:snap.entries};
 const entries=state.workouts.filter(w=>w.date===date&&isPlan(w)).map(w=>({type:sport(w.type),title:w.title||sport(w.type),planned:w.planned,plannedDistance:w.plannedDistance,description:w.description||'',coachComments:w.coachComments||''}));
 return {date,known:entries.length>0,source:entries.length?'TrainingPeaks workouts CSV':null,at:null,entries};
}
function calendar(state,activity,start,end,today){
 const rows=activity.filter(w=>w.date<=today&&w.hours>0&&sport(w.type)!=='Day Off');
 const byDate=new Map();for(const r of rows){if(!byDate.has(r.date))byDate.set(r.date,[]);byDate.get(r.date).push(r)}
 return dayRange(start,end).map(date=>{
  const p=planFor(state,date),completed=byDate.get(date)||[];
  const strength=(state.circuitSessions||[]).filter(h=>localDay(h.at)===date&&date<=today&&h.entries.some(e=>e.done));
  const circuitHours=sum(strength,'seconds')/3600;
  const types=[...new Set([...p.entries.map(e=>sport(e.type)),...completed.map(e=>sport(e.type)),...(circuitHours>0?['Strength']:[])])].filter(t=>t!=='Day Off');
  const groups=types.map(type=>{
   const entries=p.entries.filter(e=>sport(e.type)===type),actual=completed.filter(e=>sport(e.type)===type);
   const goal=sum(entries,'planned'),distance=sum(entries,'plannedDistance'),hours=sum(actual,'hours'),km=sum(actual,'distance');
   const localHours=type==='Strength'?circuitHours:0,creditHours=Math.max(hours,localHours);
   return {type,entries,actual,goal:goal||null,distance:distance||null,hours:actual.length?hours:null,localHours:localHours||null,creditHours:creditHours||null,actualDistance:km||null,credit:date<today&&goal>0?Math.min(goal,creditHours):null};
  });
  return {...p,groups,completed,strength,rest:p.entries.some(e=>sport(e.type)==='Day Off')&&!p.entries.some(e=>sport(e.type)!=='Day Off'),hours:sum(p.entries,'planned')||null,hasFuture:date>today};
 });
}
function localDay(at){const parts=new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(at));return ['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-')}
function compliance(state,activity,start,end,today){
 const days=calendar(state,activity,start,end,today),elapsed=days.filter(d=>d.date<today);
 const groups=elapsed.flatMap(d=>d.groups),goal=sum(groups,'goal'),credited=sum(groups,'credit');
 const known=elapsed.filter(d=>d.known).length;
 return {days,goal:goal||null,credited:goal?credited:null,ratio:goal>0?credited/goal:null,known,elapsed:elapsed.length,plannedSessions:elapsed.flatMap(d=>d.entries).filter(e=>sport(e.type)!=='Day Off').length,actualHours:sum(elapsed.flatMap(d=>d.completed),'hours')||null};
}
// Synthetic daily discipline rows are only for plan-credit comparisons; never write them as actuals.
function historyRows(state,activity){
 const snapshots=new Map((state.planDays||[]).map(d=>[d.date,d]));
 const rows=activity.filter(w=>!snapshots.has(w.date)||w.hours>0).map(w=>snapshots.has(w.date)?{...w,planned:null,plannedDistance:null}:w);
 for(const d of snapshots.values())for(const e of d.entries)rows.push({...e,date:d.date,hours:null,distance:null,tss:null,intensity:null,power:null,hr:null,maxHr:null,source:d.source,planSnapshot:true});
 return rows;
}
function creditRows(state,activity,end,days=56){
 const start=C.fromDay(C.day(end)-days),all=calendar(state,activity,start,end,end);
 return all.flatMap(d=>d.groups.filter(g=>g.goal>0||g.creditHours>0).map(g=>({date:d.date,type:g.type,title:'Daily discipline total',planned:g.goal,hours:g.creditHours})));
}
function readiness(state,activity,end,recovery){
 const keys=recovery.signals.filter(s=>s.usable),flags=keys.filter(s=>s.flag),reported=recovery.readiness;
 // Use Garmin's recorded score only; do not invent a proxy percentage from sparse data.
 const measured=reported&&reported.date===end?reported.value:null;
 const kind=flags.length||recovery.concerning?'caution':keys.filter(s=>['sleepHours','restingHr'].includes(s.key)).length===2?'good':'neutral';
 return {kind,label:flags.length||recovery.concerning?'Review recovery':kind==='good'?'Near personal baseline':'Limited recovery evidence',score:measured,scoreDate:reported?.date||null,signals:recovery.signals,reason:flags.length||recovery.concerning?recovery.reason:kind==='good'?'Recent sleep and resting pulse are near your recorded baseline. This is not clearance to train.':recovery.reason};
}
function todayAdvice(state,activity,end,r){
 const days=calendar(state,activity,end,C.fromDay(C.day(end)+2),end),d=days[0],tomorrow=days[1];
 const items=[],hasStrength=d.entries.some(e=>sport(e.type)==='Strength'),endurance=d.entries.filter(e=>['Swim','Bike','Run'].includes(sport(e.type))),long=endurance.some(e=>e.planned>=1.5)||tomorrow.entries.some(e=>['Bike','Run'].includes(sport(e.type))&&e.planned>=2);
 const todayComplete=d.completed.length>0;
 if(!d.known)items.push('No plan entries for today are available. Check TrainingPeaks before deciding what to train.');
 else if(d.rest)items.push('Your imported plan lists a rest day. Keep it as scheduled; do not fill it with extra training automatically.');
 else if(!d.entries.length)items.push('No sessions were listed for today in the imported range. Check TrainingPeaks if the schedule has changed.');
 else items.push(todayComplete?'Review the recorded activities against today’s TrainingPeaks sessions; matching is by date and discipline.':'Follow today’s imported TrainingPeaks sessions and coach instructions.');
 if(r.kind==='caution')items.push('Recovery changes are flagged. Review the evidence and check with your coach before increasing effort.');
 else if(r.kind==='neutral')items.push('Recovery evidence is limited; missing data is not evidence of readiness.');
 if(hasStrength)items.push('Strength is already in your plan. Use Circuit only if it matches the prescribed session.');
 else if(d.rest||long||r.kind==='caution'||!d.known||!tomorrow.known)items.push('Avoid automatically adding Circuit around rest, long sessions, recovery flags or an incomplete schedule.');
 else items.push('If your coach has included strength elsewhere, review Circuit as an option without adding unscheduled load.');
 const hours=sum(endurance,'planned');
 if(hours>0&&endurance.some(e=>e.planned>=1))items.push('Plan fuelling and hydration around your longer scheduled session; use your established strategy and practise race-day nutrition.');
 else if(endurance.length)items.push('Review fuelling and hydration for the planned session, independent of weight goals.');
 const food=state.nutrition.find(x=>x.date===end&&x.complete);
 if(!food)items.push('Today’s nutrition diary is not confirmed complete. Avoid interpreting partial intake as a deficit.');
 return {today:d,tomorrow,items,hours,hasStrength};
}
function coverage(state,today){
 const days=(state.planDays||[]).filter(d=>d.date>=today),legacy=state.workouts.filter(w=>w.date>=today&&isPlan(w));
 const dates=[...days.map(d=>d.date),...legacy.map(w=>w.date)].sort();
 const latest=(state.planDays||[]).map(x=>x.at).sort().at(-1)||null;
 return {through:dates.at(-1)||null,latest,known:planFor(state,today).known};
}
function raceRange(race,activity,end){
 // A transparent range of extrapolations from qualifying recent recorded sessions;
 // not statistical confidence or a predicted finish time.
 const first=C.day(end)-56;
 return race.legs.map(l=>{
  const rows=activity.filter(w=>w.type===l.sport&&w.date<=end&&C.day(w.date)>=first&&w.hours>0&&w.distance>=l.km*1000/3);
  const speeds=rows.map(w=>w.distance/1000/w.hours).filter(v=>finite(v)&&v>0&&(l.sport==='Swim'?v>=.5&&v<=10:l.sport==='Bike'?v>=8&&v<=65:v>=3&&v<=25));
  const times=speeds.map(v=>l.km/v*60).sort((a,b)=>a-b);
  return {sport:l.sport,min:times.length>=2?times[0]:null,max:times.length>=2?times.at(-1):null,count:times.length};
 });
}
// V8: subjective evidence is distinct from measured Garmin readiness.
function checkIn(state,end){return (state.checkIns||[]).find(r=>r.date===end)||null}
function combinedRecovery(state,end,recovery){
 const check=checkIn(state,end);
 const concerning=!!check&&(check.sleep==='poor'||check.fatigue!=='low'||check.soreness==='high'||check.stress==='high');
 return {...recovery,check,concerning,kind:concerning?'caution':recovery.kind,
 label:concerning?'Review how you feel':recovery.label,
 reason:concerning?'Your check-in flags sleep, fatigue, soreness or stress. '+recovery.reason:recovery.reason};
}
function dailyCoach(state,activity,end,recovery){
 const r=combinedRecovery(state,end,recovery),advice=todayAdvice(state,activity,end,r);
 const d=advice.today,missed=calendar(state,activity,C.fromDay(C.day(end)-7),C.fromDay(C.day(end)-1),end).filter(x=>x.groups.some(g=>g.goal>0&&!g.hours)).length;
 const priorities=[];
 if(r.kind==='caution')priorities.push('Review recovery before hard training. Consider an easier session or rest if you feel unwell; do not add load.');
 if(!d.known)priorities.push('Import or refresh your TrainingPeaks plan before deciding on today’s session.');
 else if(d.rest)priorities.push('Protect today’s planned rest.');
 else if(d.entries.length)priorities.push(d.completed.length?'Review completed activities against today’s plan.':'Follow today’s imported plan; review the session instructions.');
 else priorities.push('No session listed. Verify the calendar rather than adding a workout.');
 if(missed)priorities.push(missed+' recent planned day(s) lack matching recorded duration. Check the import; do not make up missed volume automatically.');
 if(advice.hours>0)priorities.push('Prepare fuel for the scheduled session and eat for recovery.');
 return {...advice,recovery:r,priorities,missed};
}
function fuelTotals(r){
 const carbs=r.gels*r.carbGel+r.mix*r.carbMix,sodium=r.gels*r.sodiumGel+r.mix*r.sodiumMix;
 return {carbs,sodium,water:r.water,carbsPerHour:carbs/r.hours,sodiumPerHour:sodium/r.hours,waterPerHour:r.water/r.hours,refill:Math.max(0,r.water-r.capacity)};
}
function readinessByDiscipline(state,activity,end,race){
 const start=C.fromDay(C.day(end)-28),days=calendar(state,activity,start,C.fromDay(C.day(end)-1),end);
 const known=days.filter(d=>d.known).length;
 const legs=race.legs.map(l=>{
  const groups=days.flatMap(d=>d.groups.filter(g=>g.type===l.sport)),plan=sum(groups,'goal'),credit=sum(groups,'credit');
  const sessions=activity.filter(w=>sport(w.type)===l.sport&&w.date>=start&&w.date<=end&&w.hours>0);
  const longest=Math.max(0,...sessions.map(w=>w.distance||0))/1000;
  return {sport:l.sport,known,planned:plan||null,credited:plan?credit:null,ratio:plan&&groups.filter(g=>g.goal>0).length>=3?credit/plan:null,sessions:sessions.length,longest:longest||null,raceKm:l.km};
 });
 const practices=(state.fuelPractices||[]).filter(r=>r.date>=C.fromDay(C.day(end)-56)&&r.date<=end&&r.tolerance!=='planned');
 return {legs,strength:(state.circuitSessions||[]).filter(h=>localDay(h.at)>=start&&localDay(h.at)<=end&&h.entries.some(e=>e.done)).length,practices:practices.length,tolerated:practices.filter(r=>r.tolerance==='comfortable').length,heat:practices.filter(r=>r.heat).length};
}
function zoneReview(state,activity,end){
 const defs=[['Bike','ftp','FTP',/\b(?:ftp|threshold power) test\b/i],['Run','runPace','Threshold pace',/\b(?:run threshold|lactate threshold|time trial) test\b/i],['Swim','css','CSS',/\b(?:css|critical swim speed) test\b/i]];
 return defs.map(([type,key,label,re])=>{
  const benchmark=C.latestBenchmark(state.benchmarks||[],key,end);
  const test=activity.filter(w=>sport(w.type)===type&&w.date<=end&&w.hours>0&&re.test(w.title||'')&&(!benchmark||w.date>benchmark.date)).sort((a,b)=>b.date.localeCompare(a.date))[0]||null;
  const stale=benchmark&&C.day(end)-C.day(benchmark.date)>56;
  return {type,key,label,benchmark,test,stale,action:test?'New test-labelled activity: verify the result before updating TrainingPeaks zones.':!benchmark?'Enter a tested threshold or current TrainingPeaks zone reference.':stale?'Review whether the recorded benchmark still reflects your current fitness.':'Use the confirmed benchmark; no automatic zone change.'};
 });
}
function circuitAdvice(state,activity,end,recovery){
 const r=combinedRecovery(state,end,recovery),a=todayAdvice(state,activity,end,r);
 if(state.circuitDraft)return 'Resume the existing draft only if you feel recovered; your saved session is unchanged.';
 if(r.kind==='caution')return 'Hold progression today. Review recovery before strength; avoid increasing load or rounds.';
 if(!a.today.known||!a.tomorrow.known)return 'Schedule unknown: confirm TrainingPeaks before adding strength.';
 if(a.today.rest||[a.today,a.tomorrow].some(d=>d.entries.some(e=>['Bike','Run'].includes(sport(e.type))&&(e.planned>=1.5||/interval|threshold|long|race/i.test(e.title)))))return 'Protect the rest day or demanding endurance session. Do not progress strength automatically.';
 if(!a.hasStrength)return 'No strength session listed today. Keep Circuit within your planned strength schedule.';
 const sessions=(state.circuitSessions||[]).filter(h=>localDay(h.at)>=C.fromDay(C.day(end)-7)&&localDay(h.at)<end&&h.entries.some(e=>e.done));
 return sessions.length<2?'Use a stable row setup, a manageable body angle and a comfortable pace. Build consistent technique and recovery before chasing more rounds.':'Compare Cindy rounds and reps only with the same exercises, row angle and movement standard. Progress gradually if technique and recovery are good.';
}
// V9: advice only, based on the same imported plan and recorded evidence.
function adaptiveDay(state,activity,end,recovery){
 const a=dailyCoach(state,activity,end,recovery),d=a.today;
 const available=(state.availability||[]).find(x=>x.date===end);
 const plannedMinutes=Math.round((d.hours||0)*60);
 const conflict=available&&d.known&&plannedMinutes>available.minutes;
 const pending=d.groups.filter(g=>g.goal>0&&(!g.hours||g.hours<g.goal));
 const flags=a.recovery.signals.filter(s=>s.flag);
 const recentChecks=(state.checkIns||[]).filter(x=>x.date<=end&&C.day(end)-C.day(x.date)<7);
 const difficult=recentChecks.filter(x=>x.fatigue==='high'||x.sleep==='poor'||x.soreness==='high'||x.stress==='high').length;
 let action=!d.known?'Confirm plan':d.rest?'Rest as planned':a.recovery.kind==='caution'?'Review / reduce effort':conflict?'Reschedule for review':!d.entries.length?'Verify schedule':a.recovery.kind==='neutral'?'Follow plan cautiously':'Follow plan';
 const reasons=[...a.priorities];
 if(conflict)reasons.unshift('Planned '+plannedMinutes+' min exceeds your available '+available.minutes+' min. Review timing or shortening with your plan; avoid stacking missed sessions.');
 if(difficult>=2)reasons.unshift(difficult+' difficult check-ins in the past seven days. Review recurring fatigue and maintain recovery fuel.');
 return {...a,action,reasons,flags,difficult,conflict,available,plannedMinutes,pending};
}
function forecast(race,activity,end){
 const ranges=raceRange(race,activity,end);
 const legs=race.legs.map(l=>({...l,range:ranges.find(x=>x.sport===l.sport)}));
 const complete=legs.every(l=>l.range.min!=null&&l.range.max!=null);
 return {legs,finish:race.finish,transition:race.transition,range:complete?[legs.reduce((s,l)=>s+l.range.min,race.transition),legs.reduce((s,l)=>s+l.range.max,race.transition)]:null,
 confidence:!race.complete?'Missing discipline data':race.limited||!complete?'Limited evidence':'Multiple long-session samples'};
}
function practiceReview(state,end){
 const rows=(state.fuelPractices||[]).filter(x=>x.date<=end&&C.day(end)-C.day(x.date)<56&&x.tolerance!=='planned').sort((a,b)=>b.date.localeCompare(a.date));
 const heat=rows.filter(x=>x.heat),simulations=rows.filter(x=>x.simulation);
 const comfortable=rows.filter(x=>x.tolerance==='comfortable'),symptoms=rows.filter(x=>x.tolerance!=='comfortable');
 return {rows,heat,simulations,comfortable,symptoms,comfortableBySport:['Swim','Bike','Run','Brick'].map(s=>({sport:s,latest:comfortable.find(x=>x.sport===s)||null}))};
}
function raceWeek(end,raceDate='2027-06-13'){
 const remaining=C.day(raceDate)-C.day(end);
 return {remaining,active:remaining>=0&&remaining<=7,phase:remaining<0?'Post race':remaining===0?'Race day':remaining<=7?'Race week':'Preparation'};
}
function scheduling(state,activity,end){
 return calendar(state,activity,end,C.fromDay(C.day(end)+6),end).map(d=>{
  const a=(state.availability||[]).find(x=>x.date===d.date),minutes=d.known&&d.hours!=null?Math.round(d.hours*60):d.rest?0:null;
  return {...d,available:a?.minutes??null,minutes,conflict:a!=null&&minutes!=null&&minutes>a.minutes};
 });
}
// Explicit offline intents rather than a simulated generative AI.
function coachIntent(q){
 const s=String(q).toLowerCase();
 if(/heat|humid|sweat|fuel|hydrat|gel|stomach|simulat/.test(s))return 'fuel';
 if(/ftp|threshold|css|test|zone/.test(s))return 'test';
 if(/weight|nutrition|\beat\b|eating|calor|protein|carb|food/.test(s))return 'nutrition';
 if(/fatigue|sleep|recovery|tired|sore|resting|body battery/.test(s))return 'recovery';
 if(/race|ironman|finish|track|limit|weak/.test(s))return 'race';
 if(/strength|circuit|kettle/.test(s))return 'strength';
 if(/schedule|tomorrow|time|work|family/.test(s))return 'schedule';
 if(/train|session|ride|run|swim|today|interval/.test(s))return 'training';
 return null;
}

const api={adaptiveDay,forecast,practiceReview,raceWeek,scheduling,coachIntent,checkIn,combinedRecovery,dailyCoach,fuelTotals,readinessByDiscipline,zoneReview,circuitAdvice,historyRows,parsePlan,mergePlan,planFor,calendar,compliance,creditRows,readiness,todayAdvice,coverage,raceRange,sport};
if(typeof module==='object'&&module.exports)module.exports=api;else root.Coach=api;
})(globalThis);

