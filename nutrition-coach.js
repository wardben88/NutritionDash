/* V7.3. Local, read-only assessment; targets are fuelling guides, never calorie limits.
 * Source: Thomas et al. Nutrition and Athletic Performance (2016), table p.508 and
 * AIS Sports Gels infographic; IOC REDs consensus (2023). See V7.1-NOTES.md.
 */
(function(root){
'use strict';
const C=typeof module==='object'&&module.exports?require('./core.js'):root.Core;
const A=typeof module==='object'&&module.exports?require('./coach.js'):root.Coach;
const P=typeof module==='object'&&module.exports?require('./progress.js'):root.Progress;
const LABELS=['Rest / light','Moderate','Long / multiple sessions','Very long'];
const KEYS=['kcal','protein','carbs','fat'];
const positive=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
const sum=(rows,k)=>rows.reduce((s,r)=>s+(positive(r[k])?r[k]:0),0);
const mean=(rows,k)=>rows.length?sum(rows,k)/rows.length:null;
const add=(date,n)=>C.fromDay(C.day(date)+n);
const round5=x=>Math.round(x/5)*5;
function settings(state){return state.nutritionCoach||C.defaultNutritionCoach()}
function smartProfile(state){return {...C.defaultSmartProfile(),...(settings(state).smartProfile||{})}}
const PAL={'mostly-sitting':[1.4,1.5],'some-walking':[1.6,1.7],'mostly-standing':[1.8,1.9]};
// Broad illustrative MET ranges based on the Adult Compendium of Physical Activities.
// Net session expenditure removes resting expenditure, already included in the base.
const MET={Bike:[6,11],Run:[8,12],Swim:[6,10],Brick:[6,12],Strength:[3.5,6]};
const ceil100=x=>Math.ceil(x/100)*100;
function smartGuide(profile,d,kg,ref,protectWeight=kg){
 if(!profile.enabled||!d.known||!ref||!positive(kg)||!positive(profile.age)||!positive(profile.height)||!['male','female'].includes(profile.sex)||!PAL[profile.activity])return null;
 // Circuit records are reps/sets, not elapsed times. Do not silently estimate their energy.
 if(d.plan.strength.length&&!d.groups.some(g=>g.type==='Strength'&&g.load>0))return null;
 const modelWeight=Math.max(kg,protectWeight||kg);
 const rest=10*modelWeight+6.25*profile.height-5*profile.age+(profile.sex==='male'?5:-161);
 const exercise=[0,0];
 for(const g of d.groups){const met=MET[g.type]||[4,9];for(let i=0;i<2;i++)exercise[i]+=(met[i]-1)*modelWeight*g.load}
 // Periodised carbohydrate recommendations can need more food on recovery/long-session days.
 // Check that the lower estimate has room for the lower carb/protein guides and dietary fat.
 // These are broad maintenance/fuelling estimates, never deficit prescriptions or ceilings.
 const macroEnergy=(ref.carbs[0]+ref.protein[0])*4/.8;
 const lower=ceil100(Math.max(rest*PAL[profile.activity][0]+exercise[0],macroEnergy));
 const upper=ceil100(Math.max(rest*PAL[profile.activity][1]+exercise[1],lower+200));
 return {energy:[lower,upper],fat:[Math.round(lower*.2/9/5)*5,Math.round(upper*.35/9/5)*5]};
}
function dayLoad(state,activity,date,today){
 const d=A.calendar(state,activity,date,date,today)[0];
 // The plan and actual sessions may refer to the same workout: compare discipline totals,
 // using the larger, never add planned plus actual. Multiple planned sessions are retained.
 const groups=d.groups.map(g=>({...g,load:Math.max(g.goal||0,g.hours||0)}));
 const planned=sum(groups,'goal'),actual=sum(groups,'hours'),hours=sum(groups,'load');
 const unknown=d.entries.some(e=>A.sport(e.type)!=='Day Off'&&!positive(e.planned));
 const explicitRest=d.rest&&!actual&&!d.strength.length;
 const active=d.entries.filter(e=>A.sport(e.type)!=='Day Off');
 const hard=active.some(e=>/\b(intervals?|threshold|tempo|vo2|race pace|hill reps|hard effort)\b/i.test(e.title+' '+e.description));
 const multiple=active.length>1||groups.filter(g=>g.load>0).length>1;
 const known=d.known&&!unknown&&(active.length>0||d.rest);
 let tier=hours>=4?3:hours>=1.5||multiple?2:hours>=.75||hard?1:0;
 if(d.strength.length&&!groups.some(g=>g.type==='Strength'&&g.load>0))tier=Math.max(tier,1);
 if(hard)tier=Math.max(tier,1);
 // No plan or incomplete duration cannot certify a light day. Keep guidance qualitative.
 if(!known)tier=null;
 return {date,plan:d,planned,actual,hours,groups,tier,unknown,known,explicitRest,hard,multiple};
}
function weekReview(state,activity,today,recovery){
 // Compare closed calendar weeks of seven rolling days; no partial current-day intake.
 const weights=P.weightRecords(state),composition=P.composition(state,today),food=state.nutrition||[];
 const window=(rows,i)=>rows.filter(r=>r.date>=add(today,-7*(i+1))&&r.date<=add(today,-1-7*i));
 const periods=[0,1].map(i=>{
  const w=window(weights,i),f=window(composition.fats,i),log=window(food,i).filter(r=>r.complete&&positive(r.kcal));
  const start=add(today,-7*(i+1)),end=add(today,-1-7*i);
  const days=A.calendar(state,activity,start,end,today),p=sum(days,'hours');
  return {start,end,weight:w.length>=4?mean(w,'kg'):null,weightCount:w.length,
   fat:f.length>=4?mean(f,'fat'):null,fatCount:f.length,complete:log.length,energy:log.length?mean(log,'kcal'):null,
   planned:p||null,actual:sum(days.flatMap(d=>d.completed),'hours')||null,
   planKnown:days.filter(d=>d.known).length};
 });
 const [current,prior]=periods,delta=current.weight!=null&&prior.weight!=null?current.weight-prior.weight:null,
 fatDelta=current.fat!=null&&prior.fat!=null?current.fat-prior.fat:null,s=settings(state);
 const faster=delta!=null&&delta<-(s.lossRate+.15),reached=current.weight!=null&&s.weightGoal!=null&&current.weight<=s.weightGoal;
 const recoveryFlag=recovery?.kind==='caution',lowCoverage=current.complete<5||prior.complete<5||delta==null;
 const heavy=current.actual!=null&&prior.actual!=null&&current.actual>prior.actual*1.25;
 const flags=[];
 if(faster)flags.push('Weight is falling faster than your stated preference. Review energy intake and recovery; do not reduce food.');
 if(reached)flags.push('Your recent weight average is at or below your stated goal. Discuss maintenance rather than further weight loss.');
 if(recoveryFlag)flags.push('Recent recovery check-in or training-load changes need attention. Prioritise food, rest and professional advice.');
 if(heavy)flags.push('Recorded training volume has increased. Review fuelling for the added work.');
 if(lowCoverage)flags.push('Not enough complete diary and weigh-in data to evaluate the trend confidently.');
 if(!flags.length)flags.push('Review the two-week trend alongside training and recovery. No calorie reduction is initiated by the app.');
 return {current,prior,delta,fatDelta,faster,reached,recoveryFlag,lowCoverage,heavy,flags,
  protect:!!(faster||reached||recoveryFlag||heavy)};
}
function during(e){
 const hours=e.hours,type=e.type;
 if(!positive(hours))return {text:'Duration unavailable — confirm your session and fuel plan.',range:null};
 if(!['Bike','Run','Swim','Brick'].includes(type))return {text:'Follow your session-specific food and hydration plan.',range:null};
 if(hours<1)return {text:'For shorter sessions, follow your usual fuel and hydration plan; harder sessions may benefit from carbohydrate.',range:null};
 const range=hours>=2.5?[60,90]:[30,60];
 return {range,total:range.map(x=>Math.round(hours*x)),text:(type==='Swim'?'Plan safe access to drinks and fuel at breaks. ':'')+(hours>=2.5?'Build tolerance gradually; higher intakes require a practised strategy. ':'')+'General sports-fuelling reference, not a maximum.'};
}
function dayPlan(state,activity,date,today,recovery,review=weekReview(state,activity,today,recovery)){
 const s=settings(state),d=dayLoad(state,activity,date,today),next=dayLoad(state,activity,add(date,1),today),prev=dayLoad(state,activity,add(date,-1),today);
 let tier=d.tier,reason=[];
 if(s.fuelPriority&&tier!=null){
  if((next.tier??-1)>=2||(prev.tier??-1)>=2){tier=Math.max(tier,1);reason.push('Fuel a demanding session nearby in the calendar.')}
  if(s.weekly&&review.protect)reason.push('Recovery review: keep meals and training fuel adequate. Recovery warnings alone do not change the training-duration category.')
 }
 const weight=P.composition(state,today).averages[0].weight,sp=smartProfile(state);
 const recentWeight=weight.count>=1?weight.value:null,kg=positive(recentWeight)?recentWeight:sp.enabled&&positive(sp.weight)?sp.weight:null;
 const weightSource=positive(recentWeight)?'recent RENPHO weight':positive(kg)?'manual weight':'';
 const protecting=s.fuelPriority&&s.weekly&&review.protect;
 const guideWeight=protecting&&positive(kg)?Math.max(kg,review.prior.weight||0):kg;
 const ref=s.adaptive&&tier!=null&&positive(guideWeight)?{carbs:[[3,5],[5,7],[6,10],[8,12]][tier].map(x=>round5(guideWeight*x)),protein:[1.2,2].map(x=>round5(guideWeight*x))}:null;
 const profile=s.adaptive&&tier!=null&&s.approved?s.profiles[tier]:null;
 // Templates are total-day values, including exercise fuel. No exercise calories or
 // macro fuel estimates are added to them (or to food logs).
 const targets=profile&&KEYS.every(k=>positive(profile[k]))?profile:null;
 const smart=s.adaptive&&!targets?smartGuide(sp,d,kg,ref,guideWeight):null;
 const sessions=d.plan.entries.filter(e=>A.sport(e.type)!=='Day Off').map(e=>({...e,type:A.sport(e.type),hours:e.planned}));
 if(!sessions.length&&d.plan.completed.length)for(const a of d.plan.completed)sessions.push({...a,completed:true});
 const diary=date<=today?(state.nutrition||[]).find(r=>r.date===date)||null:null;
 return {...d,s,tier,reason,ref,kg,weightSource,weightCount:weight.count,targets,smart,smartProfile:sp,sessions:sessions.map(e=>({...e,fuel:during(e)})),diary,next,review};
}
// Estimated full-day template examples. These are generated on the device using the
// saved profile and recent scale record; never active unless the user agrees to them.
function suggestedProfiles(state,today){
 const sp=smartProfile(state),weight=P.composition(state,today).averages[0].weight;
 const kg=positive(weight.value)?weight.value:positive(sp.weight)?sp.weight:null;
 if(!positive(kg)||!positive(sp.age)||!positive(sp.height)||!['male','female'].includes(sp.sex)||!PAL[sp.activity])return null;
 const hours=[0,1,2.5,4.5],carbsPerKg=[4,5.5,7,9];
 let previousFat=0;
 const profiles=hours.map((h,i)=>{
  const carbs=round5(kg*carbsPerKg[i]),protein=round5(kg*1.6);
  const ref={carbs:[carbs,carbs],protein:[protein,protein]};
  const d={known:true,plan:{strength:[]},groups:h?[{type:'Bike',load:h}]:[]};
  const guide=smartGuide({...sp,enabled:true},d,kg,ref,kg);
  const energy=(guide.energy[0]+guide.energy[1])/2;
  const fat=Math.max(previousFat,round5(Math.max(energy*.2/9,(energy-4*(carbs+protein))/9)));previousFat=fat;
  const kcal=4*(carbs+protein)+9*fat;
  return {kcal,protein,carbs,fat};
 });
 try{C.validNutritionCoach({...settings(state),profiles,approved:false});}catch(e){return null;}
 return {profiles,kg,weightSource:positive(weight.value)?'recent RENPHO weight':'saved manual weight',hours};
}
const api={suggestedProfiles,LABELS,KEYS,settings,smartProfile,smartGuide,dayLoad,dayPlan,weekReview,during,add};
if(typeof module==='object'&&module.exports)module.exports=api;else root.NutritionCoach=api;
})(globalThis);

