/* V5 goal summaries. Pure, read-only calculations shared by web and Android. */
(function(root){
'use strict';
const C=typeof module==='object'&&module.exports?require('./core.js'):root.Core;
const WEIGHT_GOAL=82, LOSS_RATE=.4, SPORTS=['Swim','Bike','Run'];
const labels={good:'On track',caution:'Needs attention',off:'Off track',neutral:'Insufficient data'};
const status=(kind,reason)=>({kind,label:labels[kind],reason});
const age=(day,end)=>day&&C.iso(day)&&day<=end?C.day(end)-C.day(day):null;
const latest=(rows,end)=>rows.filter(r=>C.iso(r.date)&&r.date<=end).reduce((v,r)=>!v||r.date>v?r.date:v,null);
const windowRows=(rows,end,days,offset=0)=>rows.filter(r=>C.iso(r.date)&&C.day(r.date)<=C.day(end)-offset&&C.day(r.date)>C.day(end)-offset-days);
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
 const used=new Set(),rows=[...manual];
 for(const a of garmin){
  const candidates=manual.map((w,i)=>({w,i})).filter(({w,i})=>!used.has(i)&&a.date===w.date&&a.type===w.type&&a.hours>0&&w.hours>0&&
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
function training(tp,activity,end){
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
 const result=overall.kind==='good'&&disciplines.some(d=>d.kind==='caution'||d.kind==='off')?
  status('caution','Overall duration is on track, but a discipline is below its logged plan.'):overall;
 return {...result,plan,latestDate,tpDate,fresh,hours,disciplines};
}
// Preserve separate raw histories; select a single weight per date for trend calculations.
function weightRecords(state){
 const map=new Map(state.scans.map(r=>[r.date,{date:r.date,kg:r.kg,source:'Tanita scan'}]));
 for(const w of state.weights)map.set(w.date,w);
 for(const r of state.renphoWeights||[]){
  const old=map.get(r.date);
  if(!old||old.source==='Health Connect'||old.source==='Tanita scan')map.set(r.date,r);
 }
 return [...map.values()].sort((a,b)=>a.date.localeCompare(b.date));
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
 ['Tanita scan',latest(state.scans,end),35],
 ['Nutrition (complete days)',latest(state.nutrition.filter(r=>r.complete),end),7]
 ].map(([name,day,maxAge])=>({name,day,age:age(day,end),kind:!day?'neutral':age(day,end)>maxAge?'caution':'good'}));
}
const api={WEIGHT_GOAL,LOSS_RATE,age,latest,effectiveWorkouts,training,weightRecords,weight,overall,freshness};
if(typeof module==='object'&&module.exports)module.exports=api;else root.Progress=api;
})(typeof globalThis!=='undefined'?globalThis:this);
