const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../progress.js'),C=require('../core.js');
const end='2026-12-25',d=n=>C.fromDay(C.day(end)-n);
const workout=(n,type='Bike',hours=1,planned=1)=>({date:d(n),type,hours,planned});
const weigh=(loss=.4,start=90)=>Array.from({length:14},(_,i)=>({date:d(13-i),kg:start-loss*i/7}));
test('missing data never yields an on-track status',()=>{
 const t=P.training([],[],end),w=P.weight([],end);
 assert.equal(t.kind,'neutral');assert.equal(w.kind,'neutral');assert.equal(P.overall(t,w).kind,'neutral');
 assert.equal(t.hours,null);assert.equal(w.recent,null);
});
test('plan credit caps overtraining, excludes today, future and rest days',()=>{
 const rows=[workout(1,'Bike',10,1),workout(2,'Bike',.5,1),workout(3,'Bike',.5,1),workout(0,'Bike',0,40),workout(-1,'Bike',0,50),workout(1,'Day Off',0,100)];
 const t=P.training(rows,rows,end);
 assert.equal(t.plan.hours,3);assert.equal(t.plan.recorded,2);
 assert.equal(t.kind,'caution');assert.equal(t.hours,11);
});
test('plan off track only with recent recorded TP completion; stale and Garmin-only are neutral',()=>{
 let rows=[workout(1,'Run',.25),workout(2,'Run',null),workout(3,'Run',null)];
 assert.equal(P.training(rows,rows,end).kind,'off');
 rows=[workout(10),workout(11),workout(12)];
 assert.equal(P.training(rows,rows,end).kind,'neutral');
 assert.equal(P.training([], [workout(1)],end).kind,'neutral');
});
test('weak discipline not hidden by overall compliant duration',()=>{
 const rows=[...Array.from({length:20},(_,i)=>workout(i+1,'Bike')),workout(1,'Run',0),workout(2,'Run',0)];
 const t=P.training(rows,rows,end);assert.ok(t.plan.ratio>.85);assert.equal(t.kind,'caution');
 assert.equal(t.disciplines.find(x=>x.sport==='Run').kind,'off');
});
test('weight trend requires separate periods, uses one measurement per date, ignores future',()=>{
 let rows=weigh();rows.push({...rows[0]}, {date:d(-1),kg:1});
 const w=P.weight(rows,end);assert.deepEqual(w.counts,[7,7]);assert.ok(Math.abs(w.change+.4)<1e-10);assert.equal(w.kind,'good');
 assert.equal(P.weight([rows[0],rows[1],rows[2]],end).kind,'neutral');
 assert.equal(P.weight(rows.filter(x=>x.date<=d(8)),end).kind,'neutral');
});
test('fast loss and below-goal weight are not rewarded',()=>{
 assert.equal(P.weight(weigh(1.4),end).kind,'caution');
 assert.equal(P.weight(weigh(0,80),end).kind,'caution');
 assert.equal(P.weight(weigh(0,82),end).kind,'good');
 assert.equal(P.weight(weigh(0,90),end).kind,'caution');
});
test('freshness distinguishes stale, missing, current and incomplete data',()=>{
 const s=C.blank();s.workouts=[workout(10)];s.renphoWeights=[{date:d(1),kg:90,source:'RENPHO · Health Connect',at:d(1)+'T00:00:00Z'}];s.nutrition=[{date:d(1),complete:false}];
 const f=P.freshness(s,end);
 assert.equal(f[0].kind,'caution');assert.equal(f[2].kind,'good');assert.equal(f.find(x=>x.name==='Nutrition (complete days)').kind,'neutral');
});
test('calculations are read only',()=>{
 const rows=weigh(),curr=JSON.stringify(rows);
 P.weight(rows,end);assert.equal(JSON.stringify(rows),curr);
 const s=C.blank(),old=JSON.stringify(s);P.freshness(s,end);assert.equal(JSON.stringify(s),old);
});
test('Garmin-only activities are retained, matching imported summaries count once',()=>{
 const tp=[{...workout(1,'Bike'),distance:30000,title:'Ride'}];
 const ga=[{...tp[0],hours:1.01,title:'Garmin ride'}, {...workout(2,'Run'),distance:8500,title:'Run'}];
 const result=P.effectiveWorkouts(tp,ga);assert.equal(result.length,2);
 assert.equal(P.training(tp,result,end).hours,2);
});
test('V10.1 incomplete plan cannot claim Ironman on track; sufficient evidence can',()=>{
 const bike=[workout(1),workout(2),workout(3)];
 assert.equal(P.training(bike,bike,end,{known:3}).kind,'neutral');
 const all=Array.from({length:18},(_,i)=>workout(i+1,['Swim','Bike','Run'][i%3]));
 assert.equal(P.training(all,all,end,{known:18}).kind,'good');
 assert.equal(P.training(all,all,end,{known:18,unknownDuration:true}).kind,'neutral');
 assert.equal(P.training([workout(1,'Run',.1),workout(2,'Run',0),workout(3,'Run',0)],bike,end,{known:3}).kind,'caution');
});
