/* V6: private, offline TrainingPeaks plan calendar and evidence-based review.
   Plan snapshots are independent from actual history. Never generate a training plan. */
(function(root){
'use strict';
const C=typeof module==='object'&&module.exports?require('./core.js'):root.Core;
const P=typeof module==='object'&&module.exports?require('./progress.js'):root.Progress;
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
 const circuits=new Map(),plans=new Map(),snapshots=new Map((state.planDays||[]).map(d=>[d.date,d]));
 for(const h of state.circuitSessions||[]){if(!h.entries.some(e=>e.done))continue;const d=localDay(h.at);if(d<start||d>end||d>today)continue;if(!circuits.has(d))circuits.set(d,[]);circuits.get(d).push(h)}
 for(const w of state.workouts){if(w.date<start||w.date>end||snapshots.has(w.date)||!isPlan(w))continue;if(!plans.has(w.date))plans.set(w.date,[]);plans.get(w.date).push({type:sport(w.type),title:w.title||sport(w.type),planned:w.planned,plannedDistance:w.plannedDistance,description:w.description||'',coachComments:w.coachComments||''})}
 return dayRange(start,end).map(date=>{
  const snap=snapshots.get(date),entries=plans.get(date)||[],p=snap?{date,known:true,source:snap.source,at:snap.at,entries:snap.entries}:{date,known:entries.length>0,source:entries.length?'TrainingPeaks workouts CSV':null,at:null,entries},completed=byDate.get(date)||[];
  const strength=circuits.get(date)||[];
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
const circuitDayFormat=new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'});
function localDay(at){const parts=circuitDayFormat.formatToParts(new Date(at));return ['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-')}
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
 const reported=recovery.readiness;
 // A dashboard status is evidence-based, not a replacement Garmin percentage.
 return {...recovery,score:reported&&reported.date===end?reported.value:null,scoreDate:reported?.date||null};
}
function todayAdvice(state,activity,end,r){
 const days=calendar(state,activity,end,C.fromDay(C.day(end)+2),end),d=days[0],tomorrow=days[1];
 const items=[],hasStrength=d.entries.some(e=>sport(e.type)==='Strength'),endurance=d.entries.filter(e=>['Swim','Bike','Run'].includes(sport(e.type))),long=endurance.some(e=>e.planned>=1.5)||tomorrow.entries.some(e=>['Bike','Run'].includes(sport(e.type))&&e.planned>=2);
 const todayComplete=d.completed.length>0||d.strength.length>0;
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
// V11.3: every coaching alert retains its actual evidence and a next action.
const coaching=(why,meaning,actions,recheck)=>({why,meaning,actions,recheck});
const checkFlags=x=>x?[x.sleep==='poor'?'poor sleep':null,x.fatigue==='high'?'high fatigue':x.fatigue==='moderate'?'moderate fatigue':null,x.soreness==='high'?'high soreness':null,x.stress==='high'?'high stress':null,x.pain&&x.pain!=='none'?'new or unusual pain':null,x.illness==='unwell'?'feeling unwell':null,x.energy==='low'?'low energy':null].filter(Boolean):[];
function activeStatus(state,end){
 const x=state.activityStatus;if(!x||x.from>end||x.until<end)return null;
 const label={travel:'Travelling',disrupted:'Schedule disrupted',illness:'Illness',injury:'Injury',returning:'Returning after a break'}[x.mode];
 return label?{...x,label,health:['illness','injury','returning'].includes(x.mode)}:null;
}
function combinedRecovery(state,end,recovery){
 const check=checkIn(state,end),difficult=x=>!!x&&(x.sleep==='poor'||x.fatigue==='high'||x.soreness==='high'||x.stress==='high'||x.pain&&x.pain!=='none'||x.illness==='unwell'||x.energy==='low');
 const concerning=!!check&&checkFlags(check).length>0;
 const recent=(state.checkIns||[]).filter(x=>C.iso(x.date)&&x.date<=end&&C.day(end)-C.day(x.date)<7&&difficult(x)).sort((a,b)=>b.date.localeCompare(a.date));
 const recurring=recent.length>=2&&recent.some(x=>C.day(end)-C.day(x.date)<=2);
 const activityStatus=activeStatus(state,end),flagged=concerning||recurring||!!activityStatus?.health,baseKind=recovery.baseKind||recovery.kind,baseLabel=recovery.baseLabel||recovery.label,baseReason=recovery.baseReason||recovery.reason;
 const evidence=[];
 if(activityStatus)evidence.push('Activity status: '+activityStatus.label+' through '+activityStatus.until+'.');
 if(concerning)evidence.push('Today’s check-in: '+checkFlags(check).join(', ')+'.');
 if(recurring)evidence.push(recent.length+' difficult check-ins in the last 7 days: '+recent.map(x=>x.date.slice(5).split('-').reverse().join('/')+' ('+checkFlags(x).join(', ')+')').join('; ')+'.');
 for(const x of recovery.signals||[])if(x.flag||x.supporting&&x.changed){
  const unit=x.unit?' '+x.unit:'',fmt=v=>Number.isFinite(v)?v.toFixed(x.digits??0)+unit:'not recorded';
  evidence.push(x.label+': '+fmt(x.current)+' vs '+fmt(x.baseline)+' usual recorded baseline.');
 }
 const kind=flagged?'caution':baseKind;
 const missing=(recovery.signals||[]).filter(x=>['sleepHours','restingHr','hrv'].includes(x.key)&&!x.usable).map(x=>x.label+' ('+x.counts[0]+'/2 recent, '+x.counts[1]+'/7 earlier readings needed)');
 const reason=(evidence.length?evidence.join(' ')+' ':'')+baseReason+(missing.length?' Missing baseline coverage: '+missing.join('; ')+'.':'');
 const actions=[];
 const keys=new Set((recovery.signals||[]).filter(x=>x.flag).map(x=>x.key));
 const flags=new Set([...(concerning?checkFlags(check):[]),...(recurring?recent.flatMap(checkFlags):[])]);
 if(kind==='caution'){
  if(activityStatus?.health)actions.push(activityStatus.mode==='returning'?'Review your return with your existing plan and how you feel; do not stack missed sessions.':'Avoid pushing through illness or injury. Rest if unwell and seek appropriate health advice before resuming demanding sessions.');
  if(flags.has('new or unusual pain')||flags.has('feeling unwell'))actions.push('Do not push through new pain or illness. Rest if unwell and seek health advice for persistent or worsening symptoms.');
  actions.push('Before the next demanding session, check how you feel. If unusually tired, sore or unwell, rest or choose a lighter session rather than pushing through.');
  if(flags.has('poor sleep')||keys.has('sleepHours'))actions.push('Protect your sleep tonight and make time to wind down.');
  if(flags.has('high soreness'))actions.push('Avoid pushing through unusual soreness; choose gentle movement if comfortable.');
  if(flags.has('high stress'))actions.push('Allow time away from training stress; prioritise a manageable day.');
  if(keys.has('duration')||keys.has('load')||keys.has('tss'))actions.push('Compare the last week with TrainingPeaks. Avoid adding catch-up training.');
  actions.push('Keep regular meals, fluids and a carb-and-protein recovery snack or meal. If fatigue or other concerns persist, seek advice from a qualified health professional.');
 }else if(kind==='neutral'){
  actions.push(check?'Check the recorded wellness trends and sync Garmin again.':'Complete today’s morning check-in and sync Garmin.');
  actions.push('Keep to the imported plan only if you feel well; missing data is not a reason to increase effort.');
 }else actions.push('If you feel well, follow your planned session and recover afterwards. Do not add effort just because trends look normal.');
 const advice=coaching(reason,flagged&&baseKind==='good'?'Your Garmin trends are near your normal range, but recent self-reported recovery concerns still matter. This is a caution, not a diagnosis.':kind==='caution'?'A change in your recovery evidence is a reason to be cautious, not proof of overtraining.':kind==='neutral'?'The app cannot confidently assess recovery from the available evidence.':'Available measurements have not shown a large adverse change.',actions,kind==='caution'?'Repeat your check-in tomorrow morning, and reassess how you feel before hard exercise.':kind==='neutral'?'Recheck after syncing and your next morning check-in.':'Reassess after training or tomorrow morning.');
 advice.summary=activityStatus?.health?activityStatus.label+' · review recovery':concerning?'Today: '+checkFlags(check).join(', '):recurring?recent.length+' recent check-ins: '+[...flags].join(', '):kind==='caution'?[...keys].map(k=>({sleepHours:'shorter sleep',restingHr:'higher resting HR',hrv:'lower HRV',duration:'more training hours',tss:'higher reported TSS',load:'higher reported load'})[k]||k).join(', '):kind==='neutral'?(recovery.batteryTrend?'Lower completed-day Body Battery; timing may differ':'Wellness history incomplete'):'Near recorded baseline';
 return {...recovery,activityStatus,check,concerning:flagged,recurring,recentChecks:recent,baseKind,baseLabel,baseReason,
 kind,label:flagged?'Check recovery first':baseLabel,reason,advice};
}
function recoveryGuidance(state,activity,end,recovery){
 const [d,tomorrow]=calendar(state,activity,end,C.fromDay(C.day(end)+1),end);
 const load=recovery.load||P.trainingLoad(activity,end,state);
 const scheduled=d.entries.filter(e=>sport(e.type)!=='Day Off');
 const pending=d.groups.filter(g=>g.goal>0&&groupStatus(g).kind!=='good');
 const completed=scheduled.length>0&&scheduled.every(e=>e.planned>0)&&pending.length===0&&d.groups.some(g=>g.goal>0);
 const context=[];
 if(load.last3.hours!=null)context.push('Last 3 completed days: '+load.last3.hours.toFixed(1)+' h recorded.');
 if(load.today.hours!=null)context.push('Today so far: '+load.today.hours.toFixed(1)+' h recorded.');
 if(tomorrow.known&&tomorrow.rest)context.push('Tomorrow is a planned rest day.');
 else if(tomorrow.known&&tomorrow.hours>0)context.push('Tomorrow: '+tomorrow.hours.toFixed(1)+' h planned. Review session instructions and prepare fuelling.');
 else if(!tomorrow.known)context.push('Tomorrow’s plan is not available.');
 let title,reason,kind=recovery.kind;
 if(recovery.kind==='caution'){
  title='Prioritise recovery';
  reason=d.rest?'Protect today’s planned rest. Keep regular meals, hydrate and reassess tomorrow.':completed?'Today’s planned duration is already recorded. Refuel and rest rather than adding another session.':recovery.advice?.actions[0]||'If unusually fatigued or unwell, consider rest or a lighter session; do not add load to catch up.';
 }else if(d.rest){title='Protect planned rest';reason='Keep the rest day in your imported plan. Regular meals, hydration and sleep remain priorities.';}
 else if(!d.known||!scheduled.length){title='Confirm the plan';reason='Check TrainingPeaks for today’s sessions. Missing plan or recovery data is not a reason to add a workout.';kind='neutral';}
 else if(completed){title='Recover after today’s training';reason='Recorded planned durations are matched. Review session notes, refuel and recover rather than adding extra volume.';}
 else if(recovery.kind==='neutral'){title='Check how you feel';reason='Recovery evidence is limited. Complete the check-in and review sync before judging readiness. Follow the existing plan only as appropriate; do not increase effort from this assessment.';}
 else {title='Keep to the planned session';reason='Available recovery trends are near baseline. Follow existing session instructions if you feel well; this is not medical clearance or a signal to add intensity.';}
 return {kind,title,reason,context,completed,advice:recovery.advice};
}
function dailyCoach(state,activity,end,recovery){
 const r=combinedRecovery(state,end,recovery),advice=todayAdvice(state,activity,end,r);
 const d=advice.today,missed=calendar(state,activity,C.fromDay(C.day(end)-7),C.fromDay(C.day(end)-1),end).filter(x=>x.groups.some(g=>g.goal>0&&!g.creditHours)).length;
 const priorities=[];
 if(r.kind==='caution')priorities.push('Review recovery before hard training. Consider an easier session or rest if you feel unwell; do not add load.');
 if(!d.known)priorities.push('Import or refresh your TrainingPeaks plan before deciding on today’s session.');
 else if(d.rest)priorities.push('Protect today’s planned rest.');
 else if(d.entries.length)priorities.push((d.completed.length||d.strength.length)?'Review completed activities against today’s plan.':'Follow today’s imported plan; review the session instructions.');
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
 const pending=d.groups.filter(g=>g.goal>0&&(!g.creditHours||g.creditHours+1e-8<g.goal));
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

// V11 shared, read-only assessment. No fabricated scores or plan edits.
const status=(kind,label,reason)=>({kind,label,reason});
function weightTrajectory(w,end,event){
 const remaining=C.day(event)-C.day(end),reliable=w.change!=null&&w.recent!=null&&remaining>0;
 const out={...w,remaining,event,projected:null,trendStatus:w.label,projectionDays:null};
 if(remaining<=0)return {...out,...status('neutral','Event date reached','Review your goals and event date; no forward estimate is shown.')};
 if(!reliable)return {...out,...status('neutral','Insufficient data',w.reason)};
 if(w.kind==='caution'&&(w.change<-(w.rate+.25)||w.recent<w.goal-.5))return {...out,...status('caution','Review recovery & fuel',w.reason)};
 if(Math.abs(w.recent-w.goal)<=.5)return {...out,...status('good','Near stated goal','Your recent average is close to the stated goal; prioritise maintenance, recovery and training fuel.')};
 // Limit extrapolation to 8 weeks; do not suggest a faster pace to hit a deadline.
 const horizon=Math.min(remaining,56),projected=w.recent+w.change*horizon/7;
 if(!finite(projected)||projected<=0)return {...out,...status('neutral','Projection unavailable','There is not enough reliable evidence for a projection.')};
 out.projected=projected;out.projectionDays=horizon;
 if(remaining>56){
  if(w.goal<w.recent-.5&&(w.change>=0||w.recent+w.change*remaining/7>w.goal+.5))return {...out,...status('caution','Goal date uncertain','The observed trend may not reach the stated goal by the event. Do not accelerate weight loss; protect training fuel and recovery.')};
  return {...out,...status('neutral','Long-range uncertain','The event is beyond the 8-week projection window. Review the observed trend and reassess as the event approaches.')};
 }
 if(projected>w.goal+.5)return {...out,...status('caution','Goal date uncertain','The observed trend does not currently reach the stated goal by the event. Do not accelerate weight loss; protect recovery and fuelling.')};
 if(projected<w.goal-.5)return {...out,projected:null,projectionDays:null,...status('caution','Review maintenance','The observed trend may pass the stated goal; review adequate fuelling and maintenance rather than pursuing further loss.')};
 return {...out,...status('good','Aligned with goal date','The short-range trend is broadly aligned with the stated goal date. This is an estimate, not a target to chase.')};
}
function groupStatus(g){
 if(!(g.goal>0))return status('neutral','Duration missing','TrainingPeaks has no planned duration; open the session and refresh the plan.');
 if(!(g.creditHours>0))return status('neutral','Not yet recorded','No matching activity recorded against '+Math.round(g.goal*60)+' planned minutes. If completed, sync Garmin or import the workout. If it is still scheduled, follow the plan as appropriate.');
 if(g.creditHours+1e-8<g.goal)return status('caution','Partially recorded',Math.round(g.creditHours*60)+' of '+Math.round(g.goal*60)+' planned minutes recorded. Confirm the workout or sync; do not add time just to make the bar green.');
 return status('good','Duration matched','Recorded duration meets the plan; not exact workout or intensity matching.');
}
function weeklyPerformance(state,activity,end){
 const report=P.extendedReview({...state,workouts:creditRows(state,activity,end)},activity,end);
 for(const period of [report.current,report.prior]){
  const c=compliance(state,activity,period.start,period.end,end);
  const groups=c.days.flatMap(d=>d.groups.filter(g=>g.goal>0));
  const unknown=c.days.some(d=>d.entries.some(e=>sport(e.type)!=='Day Off'&&!(e.planned>0)));
  const complete=c.known===7&&!unknown&&groups.length>=3&&groups.some(g=>g.creditHours>0);
  period.known=c.known;period.unmatched=groups.filter(g=>!g.creditHours).length;
  period.recordedRatio=c.ratio;period.adherence=complete?c.ratio:null;
  period.coverageLabel=complete?'7/7 plan days known; duration credit only':c.known+'/7 plan days known; incomplete comparison';
 }
 report.change.adherence=report.current.adherence!=null&&report.prior.adherence!=null?report.current.adherence-report.prior.adherence:null;
 return report;
}
// Specific, actionable assessments shared by dashboard and deep links.
function trainingAdvice(t){
 const p=t.plan||{},weak=t.disciplines.filter(d=>d.kind==='caution'||d.kind==='off').map(d=>d.sport+' '+Math.round(d.plan.ratio*100)+'%');
 const evidence=[p.ratio!=null?Math.round(p.ratio*100)+'% of imported planned duration credited ('+p.recorded.toFixed(1)+' of '+p.hours.toFixed(1)+' h).':null,t.known+'/28 completed plan days available.',weak.length?'Below plan: '+weak.join(', ')+'.':null,t.reason].filter(Boolean).join(' ');
 return coaching(evidence,t.kind==='neutral'?'A comparison is limited by missing or incomplete records, not evidence that you are behind.':t.kind==='good'?'Recorded duration is broadly aligned with the plan, not proof of race readiness.':'Some recorded training is below the imported plan. This may reflect missing sync, changed sessions or a real shortfall.',t.kind==='good'?['Keep following your TrainingPeaks plan.']:['Open the training calendar and check unrecorded or partially recorded sessions'+(weak.length?' in '+weak.map(x=>x.split(' ')[0]).join(' and '):'')+'.','Refresh your TrainingPeaks plan and sync Garmin; if sessions really were missed, continue the planned schedule rather than making them up.'],'Recheck after the next sync and at your weekly review.');
}
function weightAdvice(w){
 const evidence=(w.counts?'Weigh-ins: '+w.counts[0]+'/7 recent days and '+w.counts[1]+'/7 prior days. ':'')+(w.change!=null?'Observed weekly trend: '+(w.change>0?'+':'')+w.change.toFixed(2)+' kg/week. ':'')+w.reason;
 return coaching(evidence,w.kind==='neutral'?'The app cannot establish a reliable trend or long-range projection yet. This is not a signal to change your food.':w.kind==='caution'?'The trend needs context, not a stricter diet or a race-day weight deadline.':'Your observed trend is compatible with the stated goal, but training and recovery take priority.',w.change==null?['Sync RENPHO through Health Connect; if comfortable, record consistent weigh-ins on at least three days in each week.','Keep eating and fuelling training normally while the data accumulates.']:['Review the weekly trend rather than reacting to a single reading.','Maintain regular meals and training fuel; if the trend or recovery concerns you, discuss a sustainable approach with a sports dietitian.'],'Reassess the weekly trend after another week of consistent records.');
}
function loadAdvice(l){
 const cur=l.current,why=[l.volumeUsable?'Recorded time: '+cur.hours.toFixed(1)+' h vs '+l.volumeBaseline.toFixed(1)+' h across '+l.volumeWeeks+' earlier recorded weeks.':null,l.tssUsable?'Reported endurance TSS: '+Math.round(cur.tss)+' vs '+Math.round(l.tssBaseline)+'.':'Comparable TSS coverage unavailable.',l.reason].filter(Boolean).join(' ');
 return coaching(why,l.kind==='caution'?'Your recorded load has risen; check whether the increase was planned and how you are recovering. It is not an injury-risk score.':l.kind==='neutral'?'Not enough comparable training history to judge a trend.':'No large increase was detected in the available records.',l.kind==='caution'?['Check this week’s sessions against TrainingPeaks and confirm imports are complete.','Protect recovery and avoid extra catch-up training.']:l.kind==='neutral'?['Sync Garmin and import completed TrainingPeaks sessions.','Continue the planned schedule rather than guessing your load.']:['Continue your plan and review how you feel.'],'Recheck after sync and the next completed training week.');
}
function fuelAssessment(state,r,nutrition){
 const diary=nutrition?.diary,manual=!nutrition?.s?.adaptive,targets=manual?state.targets:nutrition?.targets;
 const fields=[['kcal','energy',nutrition?.smart?.energy],['carbs','carbohydrate',nutrition?.ref?.carbs],['protein','protein',nutrition?.ref?.protein]];
 const below=diary?.complete?fields.filter(([k,l,g])=>finite(diary[k])&&(targets?.[k]>0?diary[k]<targets[k]:g&&diary[k]<g[0])).map(([k,l])=>l):[];
 const comparable=!!(targets&&fields.some(([k])=>targets[k]>0)||nutrition?.smart||nutrition?.ref);
 const diaryFields=!!diary&&fields.every(([k])=>finite(diary[k]));
 const review=nutrition?.review,why=[],actions=[];
 if(r.kind==='caution')why.push('Recovery is flagged: '+(r.advice?.why||r.reason));
 if(review?.faster)why.push('Your recent weight average is falling faster than your stated preference.');
 if(review?.reached)why.push('Your recent weight average is at or below the stated goal.');
 if(review?.heavy)why.push('Recorded training duration increased from '+review.prior.actual.toFixed(1)+' to '+review.current.actual.toFixed(1)+' h in the last two completed weeks.');
 if(below.length)why.push('Confirmed full-day diary is below the saved target or reference for '+below.join(', ')+'.');
 if(!diary)why.push('No food log received for today.');else if(!diary.complete)why.push('Today’s food log is still in progress. It cannot establish under-fuelling.');
 const caution=r.kind==='caution'||review?.protect||below.length>0;
 let label,kind,meaning;
 if(caution){kind='caution';label=below.length?'Check confirmed intake':r.kind==='caution'?'Fuel recovery':'Support training fuel';meaning=below.length?'Your completed log is below some guidance values. Check that exercise fuel and meals were recorded; the app cannot diagnose a nutrition deficit.':'Recovery or weekly training/weight evidence suggests prioritising adequate food. This does not mean the app detected inadequate intake.';actions.push('Eat regular meals and snacks; include familiar carbohydrate-rich foods, protein and fluids around training.');}
 else if(!diary){kind='neutral';label='No food log';meaning='The app cannot assess intake until food is logged.';}
 else if(!diary.complete){kind='neutral';label='Logging in progress';meaning='Partial intake is not an assessment of the whole day.';}
 else if(!diaryFields){kind='neutral';label='Diary values missing';meaning='A confirmed diary is missing energy or macro values.';why.push(meaning);}
 else if(!nutrition?.known||!comparable){kind='neutral';label='Guide pending';meaning='A full diary is available, but the plan or fuelling reference is incomplete.';why.push(meaning);actions.push('Confirm your training duration, current weight and nutrition profile in Settings.');}
 else{kind='good';label='Diary reviewed';meaning='No low-intake cue in the available comparisons; this does not establish adequate fuelling.';why.push(meaning);actions.push('Continue regular meals and training fuel.');}
 const sessions=(nutrition?.sessions||[]).filter(x=>x.hours>0);
 if(sessions.length&&caution)actions.push('For '+sessions.map(x=>Math.round(x.hours*60)+'-min '+x.type.toLowerCase()).join(' + ')+', use familiar food before exercise and a recovery meal afterwards; bring suitable fluids.');
 if(!diary||!diary.complete||!diaryFields)actions.push('Log meals, snacks and workout fuel in MyNetDiary, sync, then mark the diary complete only after your last intake.');
 else if(below.length)actions.push('Check the log for missing food and drinks. Do not cut food or compensate on another day.');
 if(caution)actions.push('If low energy, fatigue or recovery concerns persist, consider a sports dietitian or healthcare professional.');
 const reason=why.join(' ')||meaning;
 const advice=coaching(reason,meaning,actions,'Recheck once today’s diary is complete and review recovery tomorrow morning.');advice.summary=[below.length?'Confirmed intake below guide: '+below.join(', '):r.kind==='caution'?'Recovery flag, not a food deficit':review?.protect?'Weekly recovery / training trend':null,!diary?'No diary':!diary.complete?'Diary incomplete':null].filter(Boolean).join(' · ')||meaning;return {...status(kind,label,reason),advice};
}
// V12: duration credit and execution evidence are separate. A review is self-report,
// not verified interval or lap compliance. Missing evidence is never a failed workout.
function sessionExecution(state,activity,end,days=28){
 const records=state.sessionReviews||[], from=C.fromDay(C.day(end)-days);
 const groups=calendar(state,activity,from,end,end).flatMap(d=>d.groups.filter(g=>['Swim','Bike','Run','Strength'].includes(g.type)&&(g.entries.length||g.actual.length||g.localHours)).map(g=>{
  const review=records.find(x=>x.date===d.date&&x.sport===g.type)||null;
  const recorded=!!g.creditHours,planned=g.entries.length>0;
  const durationShort=g.goal>0&&recorded&&g.creditHours<g.goal*.85;
  const distanceShort=g.distance>0&&g.actualDistance>0&&g.actualDistance<g.distance*.85;
  let kind='neutral',label=recorded?'Execution unreviewed':'No activity confirmed';
  if(recorded&&review&&['modified','stopped'].includes(review.execution)){kind='caution';label=review.execution==='stopped'?'Stopped early':'Modified session';}
  else if(recorded&&planned&&review?.execution==='as-planned'&&!durationShort&&!distanceShort&&(g.goal>0||g.distance>0)){kind='good';label='Reported as planned';}
  else if(recorded&&(durationShort||distanceShort)){kind='caution';label='Review time / distance';}
  else if(recorded&&!planned)label='Unplanned activity';
  return {...g,date:d.date,review,recorded,planned,kind,label};
 }));
 const closed=groups.filter(g=>g.date<end&&g.planned&&g.recorded);
 const reviewed=closed.filter(g=>g.review&&g.review.execution!=='unsure');
 const recent=groups.filter(g=>C.day(end)-C.day(g.date)<=7&&g.recorded);
 return {groups,closed,reviewed,matched:reviewed.filter(g=>g.kind==='good'),changed:recent.filter(g=>g.kind==='caution'),unreviewed:recent.filter(g=>g.planned&&(!g.review||g.review.execution==='unsure')),coverage:closed.length?reviewed.length/closed.length:null};
}
function sweatRate(p){
 if(!p||p.tolerance==='planned'||!['preKg','postKg','urineMl','water','hours'].every(k=>finite(p[k]))||p.preKg<=0||p.postKg<=0||p.urineMl<0||p.water<0||p.hours<=0)return null;
 const rate=(p.preKg-p.postKg+(p.water-p.urineMl)/1000)/p.hours;
 return rate>0&&rate<=4?rate:null;
}
function preparationEvidence(state,activity,end,phase,execution,practice){
 const start=C.day(end)-56, reviews=(state.sessionReviews||[]).filter(q=>q.date<=end&&C.day(q.date)>=start);
 const recorded=(date,type)=>activity.filter(w=>w.date===date&&sport(w.type)===type&&w.hours>0);
 const confirmed=reviews.filter(q=>q.execution==='as-planned'&&recorded(q.date,q.sport).length&&(()=>{const plan=planFor(state,q.date).entries.filter(e=>sport(e.type)===q.sport);const a=recorded(q.date,q.sport);return plan.length>0&&(sum(plan,'planned')>0||sum(plan,'plannedDistance')>0)&&(!sum(plan,'planned')||sum(a,'hours')>=sum(plan,'planned')*.85)&&(!sum(plan,'plannedDistance')||sum(a,'distance')>=sum(plan,'plannedDistance')*.85)})());
 const zones=zoneReview(state,activity,end);
 const areas=['Swim','Bike','Run'].map(type=>{
  const z=zones.find(x=>x.type===type), actual=activity.filter(w=>w.date<=end&&C.day(w.date)>=start&&sport(w.type)===type&&w.hours>0);
  const tagged=confirmed.filter(q=>q.sport===type&&q.raceSpecific), samples=tagged.flatMap(q=>{const a=recorded(q.date,type);return a.length===1&&a[0].distance>0&&a[0].distance/1000/a[0].hours>=(type==='Swim'?.5:type==='Bike'?8:3)&&a[0].distance/1000/a[0].hours<=(type==='Swim'?10:type==='Bike'?65:25)?[a[0]]:[];});
  const pace=samples.map(w=>w.hours*3600/w.distance*(type==='Swim'?100:1000)).filter(v=>v>0&&finite(v));
  const power=samples.filter(w=>w.power>0).map(w=>w.power);
  const distanceSessions=actual.filter(w=>w.distance>0&&w.distance/1000/w.hours>=(type==='Swim'?.5:type==='Bike'?8:3)&&w.distance/1000/w.hours<=(type==='Swim'?10:type==='Bike'?65:25));
  const good=distanceSessions.length>=2;
  const action=good?'Continue the existing plan. Recorded pace and distance do not verify every interval or race-day readiness.':!actual.length?'Sync recorded '+type.toLowerCase()+' sessions.':'Check the recorded distances and durations of planned '+type.toLowerCase()+' sessions. More comparable records are needed, not extra workouts.';
  return {title:type,kind:good?'good':'neutral',label:good?'Distance evidence recorded':'Build evidence',reason:actual.length+' activities · '+distanceSessions.length+' with usable distance and duration'+(z.benchmark?' · '+z.label+' '+z.benchmark.date:'')+(tagged.length?' · '+tagged.length+' historical race-practice records':''),action,target:good?'performance':'trainingHistory',pace:pace.length>=2?[Math.min(...pace),Math.max(...pace)]:null,power:power.length>=2?[Math.min(...power),Math.max(...power)]:null,count:samples.length};
 });
 const bricks=confirmed.filter(q=>q.sport==='Run'&&q.brick&&recorded(q.date,'Bike').length);
 const fuel=practice.comfortable.filter(q=>['Bike','Brick'].includes(q.sport)),runFuel=practice.comfortable.filter(q=>['Run','Brick'].includes(q.sport));
 const heat=practice.heat, measured=heat.filter(x=>sweatRate(x)!==null);
 const area=(title,good,reason,action,target)=>({title,kind:good?'good':'neutral',label:good?'Evidence recorded':'Build evidence',reason,action,target});
 const sameDay=Array.from(new Set(activity.filter(w=>w.hours>0&&sport(w.type)==='Bike'&&w.date<=end&&C.day(w.date)>=start).map(w=>w.date))).filter(d=>recorded(d,'Run').length);
 const labelledBrick=sameDay.some(d=>recorded(d,'Bike').concat(recorded(d,'Run')).some(w=>/\bbrick\b/i.test(w.title||'')));
 areas.push(area('Bike → run',bricks.length>0||labelledBrick,(bricks.length?bricks.length+' historical confirmed brick records · ':'')+sameDay.length+' same-day bike and run dates'+(labelledBrick?' · brick-labelled activity':'')+' (order and transition not verified)','Follow your planned brick sessions; same-day records alone do not verify a brick or race readiness.','trainingHistory'));
 areas.push(area('Race fuelling',fuel.length>0&&runFuel.length>0&&!practice.symptoms.some(x=>C.day(end)-C.day(x.date)<=14),fuel.length+' comfortable bike / brick logs · '+runFuel.length+' run / brick logs',practice.symptoms.length?'Review recorded gut symptoms before changing fuel.':'Log familiar race fuel and tolerance during planned practices.','fuel'));
 areas.push(area('Heat & hydration',heat.length>=2,heat.length+' warm / humid practice logs · '+measured.length+' sweat estimates','Record conditions and tolerance on suitable planned sessions; avoid extra heat exposure.','fuel'));
 const required=phase.remaining>84?areas.slice(0,3):areas;
 const next=required.find(x=>x.kind!=='good')||areas.find(x=>x.kind!=='good');
 return {areas,next,complete:required.every(x=>x.kind==='good'),early:phase.remaining>84,zones};
}
function integratedWeek(state,end,execution,evidence,nutrition,recovery){
 const weekStart=C.fromDay(C.day(end)-7);
 const weights=P.weightRecords(state).filter(x=>x.date>=weekStart&&x.date<end);
 const diaries=(state.nutrition||[]).filter(x=>x.date>=weekStart&&x.date<end&&x.complete&&finite(x.kcal)&&finite(x.protein)&&finite(x.carbs));
 const checks=(state.checkIns||[]).filter(x=>x.date>=weekStart&&x.date<=end);
 const energy=checks.filter(x=>x.energy==='low'||x.appetite==='high').length;
 const review=nutrition?.review;
 let title='Keep fuelling the plan',reason='Keep regular meals and familiar workout fuel; review the next completed week.';
 if(recovery.kind==='caution'||energy>=2||review?.protect){title='Recovery and fuelling first';reason='Recovery, appetite, energy or weekly trends warrant attention. Keep regular meals and workout fuel; consider a sports dietitian if concerns persist.';}
 else if(diaries.length<5||weights.length<3){title='Build a reliable trend';reason='Sync RENPHO and log complete days in MyNetDiary. Do not change intake from incomplete records.';}
 else if(review?.faster||review?.reached){title='Review weight trend';reason='Prioritise training fuel and recovery rather than pursuing further loss automatically.';}
 return {title,reason,diaries:diaries.length,weights:weights.length,checkIns:checks.length,energy};
}
function performance(state,activity,end,event,race,recovery,nutrition){
 const start=C.fromDay(C.day(end)-28),until=C.fromDay(C.day(end)-1),coverage=compliance(state,activity,start,until,end);
 const t=P.training(creditRows(state,activity,end),activity,end,{known:coverage.known,unknownDuration:coverage.days.some(d=>d.entries.some(e=>sport(e.type)!=='Day Off'&&!(e.planned>0)))});
 const settings=state.nutritionCoach||C.defaultNutritionCoach(),raw=P.weight(P.weightRecords(state),end,settings.weightGoal??P.WEIGHT_GOAL,settings.lossRate),w=weightTrajectory(raw,end,event);
 const a=adaptiveDay(state,activity,end,recovery),r=a.recovery,guidance=recoveryGuidance(state,activity,end,r),ev=P.raceEvidence(race,end),details=readinessByDiscipline(state,activity,end,race);
 const legs=details.legs.map(l=>{
  const p=t.disciplines.find(d=>d.sport===l.sport);
  let assessment=!p||p.plan.sessions<2||coverage.known<14||!p.plan.matched||!t.fresh?status('neutral','Limited evidence','Need more known plan days and recorded '+l.sport.toLowerCase()+' sessions.'):p.kind==='good'?status('good','Plan aligned',p.reason):status('caution','Review '+l.sport.toLowerCase(),p.reason);
  if(coverage.days.some(d=>d.entries.some(e=>sport(e.type)===l.sport&&!(e.planned>0))))assessment=status('neutral','Durations missing','Some '+l.sport.toLowerCase()+' plan entries lack duration; check TrainingPeaks.');
  return {...l,...assessment,planRatio:p?.plan.ratio??null,planSessions:p?.plan.sessions??0};
 });
 const weakest=legs.filter(l=>l.kind==='caution').sort((x,y)=>x.planRatio-y.planRatio)[0]||legs.find(l=>l.kind==='neutral');
 const phase=raceWeek(end,event),practice=practiceReview(state,end);
 if(phase.remaining>7)phase.phase=phase.remaining>84?'Early preparation':phase.remaining>56?'Plan review':phase.remaining>28?'Race practice':phase.remaining>14?'Equipment & logistics':'Final preparation';
 const execution=sessionExecution(state,activity,end), evidence=preparationEvidence(state,activity,end,phase,execution,practice), integrated=integratedWeek(state,end,execution,evidence,nutrition,r), upcoming=calendar(state,activity,end,C.fromDay(C.day(end)+6),end);
 let preparation;
 if(r.kind==='caution')preparation=status('caution','Recovery needs attention',r.reason);
 else if(r.activityStatus)preparation=status('neutral','Schedule under review','Activity status: '+r.activityStatus.label+'. Review upcoming sessions; do not make up missed sessions.');
 else if(phase.remaining<0)preparation=status('neutral','Event passed','Review your next event date and recovery.');
 else if(t.kind==='off'||t.kind==='caution')preparation=status('caution','Plan needs review',t.reason);
 else if(t.kind!=='good'||r.kind==='neutral'||ev.kind==='neutral')preparation=status('neutral','Insufficient data',t.kind!=='good'?t.reason:r.kind==='neutral'?r.reason:'Race evidence is incomplete. Review source sessions.');
 else if(execution.changed.length)preparation=status('caution','Review recorded training','Recent recorded activities differed from the plan or had a historical adjustment. Check the calendar; do not make up sessions.');
 else if(ev.kind==='caution')preparation=status('neutral','Limited race evidence',ev.label+'. Plan duration alone does not establish race readiness.');
 else if(!evidence.complete||upcoming.filter(d=>d.known).length<7)preparation=status('neutral','Building race evidence','Duration credit alone is insufficient. '+(evidence.next?.action||'Review recorded sessions and upcoming plan coverage.'));
 else preparation=status('good','Evidence aligned','Available plan, recovery and recorded phase-specific evidence are aligned; not proof of race readiness or precise interval completion.');
 t.advice=trainingAdvice(t); w.advice=weightAdvice(w);
 for(const l of legs)l.advice=coaching(l.reason,l.kind==='neutral'?'Insufficient plan or completed-session evidence.':l.kind==='caution'?'Recorded '+l.sport.toLowerCase()+' duration is below the imported plan.':'Duration credit is aligned with the plan.',l.kind==='good'?['Keep to the planned sessions.']:['Check '+l.sport.toLowerCase()+' sessions in the calendar and sync missing activities.','If sessions were missed, resume your existing plan; do not add catch-up volume.'],'Review after sync and at the weekly review.');
 t.advice.summary=(t.plan.ratio!=null?Math.round(t.plan.ratio*100)+'% of planned duration credited; ':'')+t.known+'/28 known plan days';
 w.advice.summary=w.change==null?'Recent weigh-ins: '+w.counts[0]+'/7; previous: '+w.counts[1]+'/7':'Observed trend '+(w.change>0?'+':'')+w.change.toFixed(2)+' kg/week';
 const fuel=fuelAssessment(state,r,nutrition);
 preparation.advice=phase.remaining<0&&r.kind!=='caution'?coaching(preparation.reason,'No forward race preparation assessment after the saved event date.',['Review your recovery and update the event date if you have another race.'],'Recheck after updating the event.'):r.kind==='caution'?r.advice:t.kind!=='good'?t.advice:r.kind==='neutral'?r.advice:coaching(preparation.reason,'The race estimate uses recorded sessions, not a guarantee of readiness.', [execution.changed.length?'Check recorded training against the calendar; do not add catch-up volume.':upcoming.filter(d=>d.known).length<7?'Refresh the next seven days of TrainingPeaks.':evidence.next?.action||'Keep following the existing plan and review your race-practice evidence.'],'Review weekly as preparation progresses.');
 const trainingLoad=r.load||P.trainingLoad(activity,end,state);trainingLoad.advice=loadAdvice(trainingLoad);
 const priorities=[],add=(title,reason,target)=>priorities.push({title,reason,target});
 if(r.kind==='caution')add('Recovery first',guidance.reason,'garmin');
 if(r.activityStatus&&!r.activityStatus.health)add('Adjust around '+r.activityStatus.label.toLowerCase(),'Review timing in your existing plan; avoid catching up missed sessions.','schedule');
 if(a.conflict)add('Review schedule',a.reasons[0],'schedule');
 if(!a.today.known||!a.today.entries.length)add('Confirm today’s TrainingPeaks plan','No confirmed session details. Avoid adding unscheduled training.','plan');
 else if(a.today.rest)add('Protect your planned rest','Keep recovery and regular meals a priority.','plan');
 else {
  const pending=a.today.groups.filter(g=>g.goal>0&&groupStatus(g).kind!=='good');
  const unknown=a.today.entries.some(e=>sport(e.type)!=='Day Off'&&!(e.planned>0));
  if(unknown)add('Review session instructions','Some planned durations are unavailable. Follow the existing plan.','plan');
  else if(pending.length)add('Focus on '+pending.map(g=>g.type.toLowerCase()).join(' + '),'Review the scheduled sessions and recorded activities; duration is not exact workout matching.','training');
  else add('Recover after completed training','Today’s recorded duration matches the available plan. Replenish and recover; no extra volume is needed.','trainingHistory');
 }
 if(fuel.kind==='caution'||priorities.length<3)add('Fuel training and recovery',fuel.advice.actions[0]||fuel.reason,'nutrition');
 if(r.kind==='neutral'&&priorities.length<3)add('Check recovery data',r.advice.actions[0],'garmin');
 if(a.missed&&priorities.length<3)add('Review recent unrecorded sessions',a.missed+' day(s) lack matching duration. Check sync, not catch-up volume.','training');
 let weekly=r.kind==='caution'?{title:'Recovery and consistency',reason:r.advice.actions[0],target:'garmin'}:weakest?{title:weakest.kind==='caution'?weakest.sport+' plan review':'Improve '+weakest.sport.toLowerCase()+' evidence',reason:weakest.advice.actions[0],target:'training'}:phase.active?{title:'Race-week preparation',reason:'Follow the existing taper and confirm logistics and familiar fuelling.',target:'race'}:practice.symptoms.length||!practice.comfortable.length?{title:'Race fuelling practice',reason:'Review tolerance in appropriate planned sessions; use familiar strategies.',target:'fuel'}:{title:'Maintain consistent preparation',reason:'Keep following TrainingPeaks and review recorded recovery and practice.',target:'training'};
 if(r.kind!=='caution'&&r.activityStatus)weekly={title:'Protect consistency around '+r.activityStatus.label.toLowerCase(),reason:'Review upcoming TrainingPeaks sessions and available time. No catch-up training.',target:'schedule'};
 else if(r.kind!=='caution'&&t.kind==='good'){
  if(execution.changed.length)weekly={title:'Review recorded training',reason:'Compare recent recorded sessions with the calendar. Keep deliberate recovery changes; no catch-up training.',target:'trainingHistory'};
  else if(upcoming.filter(d=>d.known).length<7)weekly={title:'Confirm the upcoming plan',reason:'Refresh the next seven days of TrainingPeaks so the coach can review your schedule.',target:'plan'};
  else if(!phase.active&&evidence.next)weekly={title:evidence.next.title+' · '+evidence.next.label,reason:evidence.next.action,target:evidence.next.target};
 }
 const dataCoverage={past:coverage.known,upcoming:upcoming.filter(d=>d.known).length,reviewed:execution.reviewed.length,recorded:execution.closed.length,diaries:integrated.diaries,weights:integrated.weights,wellness:(r.signals||[]).filter(x=>['sleepHours','restingHr','hrv'].includes(x.key)&&x.usable).length};
 return {execution,evidence,integrated,dataCoverage,t,w,o:preparation,r:race,recovery:r,guidance,trainingLoad,a,ev,details:{...details,legs},fuel,priorities:priorities.slice(0,3),weekly,phase,practice};
}

// V15 advice-only presentation model. Never modifies the source plan.
function personalReadiness(q){
 const r=q.recovery,d=q.a.today,check=r.check,flags=(r.signals||[]).filter(x=>x.flag);
 if(r.activityStatus?.health||check?.illness==='unwell'||(check?.pain&&check.pain!=='none')||r.recurring||check?.fatigue==='high'||flags.length>=2)
  return {kind:'caution',title:'Prioritise recovery',reason:r.advice?.actions?.[0]||q.guidance.reason};
 if(r.kind==='caution')return {kind:'caution',title:'Maintain',reason:r.advice?.actions?.[0]||q.guidance.reason};
 if(d.rest)return {kind:'good',title:'Planned recovery',reason:q.guidance.reason};
 if(q.guidance.completed)return {kind:'good',title:'Recover after training',reason:q.guidance.reason};
 if(!d.known||!d.entries.length||r.kind!=='good'||!check||r.available<3)
  return {kind:'neutral',title:'Insufficient data',reason:!d.known?'Confirm today’s TrainingPeaks plan.':!check?'Complete your morning check-in and review available Garmin data.':'Available recovery evidence is incomplete; do not increase intensity from this assessment.'};
 const favourable=check.sleep==='good'&&check.fatigue==='low'&&check.soreness==='none'&&check.stress==='low'&&check.illness==='well'&&check.pain==='none'&&check.energy!=='low'&&!r.activityStatus;
 return {kind:'good',title:favourable?'Ready to push':'Train as planned',reason:favourable?'Recovery evidence supports normal training if you feel well. Complete only the intensity already planned.':'Available evidence supports following the existing plan if you feel well. No additional load.'};
}
function personalWeight(w,end){
 const recent=w.recent??null,change=w.change??null;
 let eta=null;
 if(recent!=null&&change!=null&&change<-.05&&recent>w.goal+.5&&w.kind!=='caution'){
  const days=Math.ceil(7*(recent-w.goal)/-change);
  if(days<=56)eta=C.fromDay(C.day(end)+days);
 }
 return {value:recent??w.last?.kg??null,change,goal:w.goal,eta,label:w.kind==='good'?'On track':w.kind==='caution'?'Review trend':'Not enough data',kind:w.kind};
}
function personalRace(r,activity,end,prior=null){
 const range=forecast(r,activity,end),target=780,benchmark=[80,360,310,15],complete=Number.isFinite(r.finish),delta=complete?target-r.finish:null;
 return {finish:complete?r.finish:null,delta,target,benchmark,legs:range.legs,transition:r.transition,range:range.range,confidence:range.confidence,
  change:complete&&Number.isFinite(prior?.finish)&&!r.limited&&!prior.limited?r.finish-prior.finish:null,
  label:!complete?'Data needed':r.limited||!range.range?'Provisional':range.range[1]<target?'Within goal range':range.range[0]>=target?'Review race goal':'Range crosses goal',
  kind:!complete||r.limited||!range.range?'neutral':range.range[1]<target?'good':range.range[0]>=target?'caution':'neutral'};
}
function personalWeek(state,activity,end){
 const monday=C.week(end),report=weeklyPerformance(state,activity,monday),c=report.current;
 const days=calendar(state,activity,c.start,c.end,monday),rest=days.filter(d=>d.known&&d.rest).length;
 const checks=(state.checkIns||[]).filter(x=>x.date>=c.start&&x.date<=c.end);
 const reviewed=(state.sessionReviews||[]).filter(x=>x.date>=c.start&&x.date<=c.end&&['modified','stopped'].includes(x.execution));
 const extra=days.flatMap(d=>d.groups).filter(g=>g.type==='Strength').reduce((n,g)=>n+Math.max(0,(g.localHours||0)-(g.hours||0)),0);
 return {from:c.start,to:c.end,hours:c.hours==null&&!extra?null:(c.hours||0)+extra,ratio:c.adherence,known:c.known,weight:report.change.weight,rest,checks:checks.length,circuits:c.circuits,reviewed:reviewed.length,coverage:c.coverageLabel};
}

const api={personalReadiness,personalWeight,personalRace,personalWeek,activeStatus,sessionExecution,sweatRate,preparationEvidence,integratedWeek,performance,fuelAssessment,trainingAdvice,weightAdvice,loadAdvice,recoveryGuidance,weightTrajectory,weeklyPerformance,groupStatus,adaptiveDay,forecast,practiceReview,raceWeek,scheduling,coachIntent,checkIn,combinedRecovery,dailyCoach,fuelTotals,readinessByDiscipline,zoneReview,circuitAdvice,historyRows,parsePlan,mergePlan,planFor,calendar,compliance,creditRows,readiness,todayAdvice,coverage,raceRange,sport};
if(typeof module==='object'&&module.exports)module.exports=api;else root.Coach=api;
})(globalThis);

