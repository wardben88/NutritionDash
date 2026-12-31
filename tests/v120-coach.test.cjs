'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../core'),A=require('../coach'),P=require('../progress'),G=require('../garmin');
const end='2027-05-01', day=n=>C.fromDay(C.day(end)+n), event=day(43);
const review=(date,sport,more={})=>({date,sport,execution:'as-planned',effort:'moderate',raceSpecific:true,openWater:false,brick:false,aero:'unknown',notes:'',...more});
const plan=(s,activity)=>{const csv=['WorkoutDay,WorkoutType,Title,PlannedDuration,PlannedDistanceInMeters',...activity.map(x=>[x.date,x.type,'Planned session',x.hours,x.distance||''].join(',')),day(0)+',Day Off,Rest,0,'].join('\n');s.planDays=A.parsePlan(csv,day(-28),day(6)).days;return s};
const workout=(date,type,hours,distance,power=null)=>({date,type,title:'Completed',hours,distance,planned:null,plannedDistance:null,tss:null,intensity:null,power,hr:null});
const wellness=Array.from({length:28},(_,i)=>({date:day(-i),sleepHours:8,restingHr:52,hrv:60}));
test('duration alone does not establish race preparation or as-planned execution',()=>{
 const rows=Array.from({length:28},(_,i)=>{const type=['Swim','Bike','Run'][i%3];return workout(day(-i-1),type,2,type==='Swim'?3000:type==='Bike'?72000:18000)});
 const s=plan(C.blank(),rows),r=G.race(rows,[],end,C.raceGoals()),baseline=P.recovery(wellness,rows,end,s);
 const q=A.performance(s,rows,end,event,r,baseline,null);
 assert.equal(q.t.plan.ratio,1);assert.notEqual(q.o.kind,'good');assert.equal(q.execution.reviewed.length,0);assert.equal(q.execution.groups.filter(g=>g.kind==='good').length,0);assert.ok(q.priorities.length<=3);
});
test('session reviews distinguish modified, unmatched, and self-reported as planned',()=>{
 const rows=[workout(day(-1),'Bike',1,30000),workout(day(-2),'Run',1,10000),workout(day(-3),'Swim',1,1800)];
 const s=plan(C.blank(),rows);s.sessionReviews=[review(day(-1),'Bike',{execution:'modified'}),review(day(-2),'Run'),review(day(-4),'Run')];
 const x=A.sessionExecution(s,rows,end);assert.equal(x.reviewed.length,2);assert.equal(x.matched.length,1);assert.equal(x.changed.length,1);assert.equal(x.changed[0].label,'Modified session');assert.equal(x.unreviewed.length,1);
 const shorter=rows.map(r=>r.type==='Run'?{...r,distance:2000}:r);
 assert.equal(A.sessionExecution(s,shorter,end).matched.length,0);
});
test('pain or illness overrides normal measured trends and survives legacy backup',()=>{
 const s=C.blank();s.checkIns=[{date:end,sleep:'good',fatigue:'low',soreness:'none',stress:'low',pain:'mild',illness:'unwell',energy:'low',appetite:'high'}];
 const r=A.combinedRecovery(s,end,P.recovery(wellness,[],end,s));assert.equal(r.kind,'caution');assert.match(r.advice.actions[0],/Do not push through/);
 assert.doesNotThrow(()=>C.validBackup(s));assert.throws(()=>C.validBackup({...s,checkIns:[{...s.checkIns[0],pain:'fake'}]}),/check-in/);
});
test('sweat estimate needs completed practice and complete explicit quantities',()=>{
 const q={tolerance:'comfortable',hours:2,preKg:80,postKg:79,water:1000,urineMl:200};
 assert.equal(A.sweatRate(q),.9);assert.equal(A.sweatRate({...q,tolerance:'planned'}),null);assert.equal(A.sweatRate({...q,urineMl:null}),null);assert.equal(A.sweatRate({...q,postKg:90}),null);
});
test('observed practice pace uses reviewed activity and a matching plan, never unverified or ambiguous records',()=>{
 const rows=[workout(day(-1),'Bike',2,60000,150),workout(day(-2),'Bike',2,64000,160),workout(day(-3),'Run',1,10000)];
 const s=plan(C.blank(),rows);s.sessionReviews=[review(day(-1),'Bike',{aero:'comfortable'}),review(day(-2),'Bike',{aero:'comfortable'}),review(day(-3),'Run',{brick:true})];
 const evidence=A.preparationEvidence(s,rows,end,{remaining:40},A.sessionExecution(s,rows,end),A.practiceReview(s,end));
 const bike=evidence.areas.find(x=>x.title==='Bike');assert.equal(bike.count,2);assert.deepEqual(bike.power,[150,160]);assert.equal(bike.pace[0],112.5);assert.equal(bike.kind,'good');assert.equal(bike.label,'Distance evidence recorded');assert.equal(evidence.areas.find(x=>x.title==='Bike → run').kind,'neutral');
 assert.equal(A.preparationEvidence(s,[...rows,workout(day(-1),'Bike',1,30000)],end,{remaining:40},null,A.practiceReview(s,end)).areas.find(x=>x.title==='Bike').pace,null);
});
test('weekly nutrition does not infer a deficit from partial data; new reviews survive backup',()=>{
 const s=C.blank();s.sessionReviews=[review(day(-1),'Bike')];s.nutrition=[{date:day(-1),complete:false,kcal:100,protein:2,carbs:5,fat:2,fiber:null,sodium:null}];
 const x=A.integratedWeek(s,end,null,null,null,{kind:'good'});assert.equal(x.diaries,0);assert.match(x.reason,/Do not change intake/);
 assert.deepEqual(C.validBackup(structuredClone(s)).sessionReviews,s.sessionReviews);assert.throws(()=>C.validBackup({...s,sessionReviews:[{...s.sessionReviews[0],effort:'bogus'}]}),/session reviews/);
});
test('native merge preserves session reviews and expanded check-ins',()=>{
 const S=require('../android/app/src/main/assets-overlay/android-sync-core.js'),s=C.blank();
 s.sessionReviews=[review(day(-1),'Bike')];
 s.checkIns=[{date:end,sleep:'good',fatigue:'low',soreness:'none',stress:'low',energy:'normal'}];
 const synced=S.mergeNative(s,{garmin:{fetchedAt:end+'T05:00:00Z',activities:[],days:[{date:end,restingHr:51}]}},end,C,G);
 assert.deepEqual(synced.next.sessionReviews,s.sessionReviews);assert.deepEqual(synced.next.checkIns,s.checkIns);
});
test('V15.2 no manual execution-review target or dependency on missing review coverage',()=>{
 const rows=Array.from({length:28},(_,i)=>{const type=['Swim','Bike','Run'][i%3];return workout(day(-i-1),type,2,type==='Swim'?3000:type==='Bike'?72000:18000)});
 const s=plan(C.blank(),rows),r=G.race(rows,[],end,C.raceGoals()),baseline=P.recovery(wellness,rows,end,s);
 const q=A.performance(s,rows,end,day(160),r,baseline,null);
 assert.equal(q.execution.reviewed.length,0);assert.ok(q.evidence.areas.slice(0,3).every(x=>x.kind==='good'&&x.label==='Distance evidence recorded'));
 assert.ok([q.weekly,...q.priorities,...q.evidence.areas].every(x=>x.target!=='quality'));
 assert.doesNotMatch(q.weekly.title,/execution/i);assert.equal(s.sessionReviews,undefined);
});
