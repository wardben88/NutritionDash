const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../progress.js'),C=require('../core.js'),G=require('../garmin.js');
const end='2026-12-25',d=n=>C.fromDay(C.day(end)-n);
const row=(n,type='Bike',hours=1,extra={})=>({date:d(n),type,title:type,hours,planned:1,...extra});
const baseline=()=>Array.from({length:12},(_,i)=>({date:d(i+3),sleepHours:7.5,restingHr:50,load:100}));
test('recovery compares observed values to personal baseline and does not invent readiness',()=>{
 const records=[...baseline(),{date:d(0),sleepHours:7.5,restingHr:50,load:100,readiness:72},{date:d(1),sleepHours:7.5,restingHr:51,load:103}];
 assert.equal(P.recovery(records,[],end).kind,'good');
 assert.deepEqual(P.recovery(records,[],end).readiness,{date:end,value:72});
 records.at(-1).sleepHours=5;records.at(-2).sleepHours=5;
 assert.equal(P.recovery(records,[],end).kind,'caution');
 assert.ok(P.recovery(records,[],end).signals[0].flag);
 assert.equal(P.recovery([],[],end).kind,'neutral');
 assert.equal(P.recovery(baseline(),[],end).kind,'neutral');
 assert.equal(P.recovery([...baseline(),{date:d(-1),sleepHours:4,restingHr:80}],[],end).kind,'neutral');
});
test('training duration is a fallback signal only when usable baseline weeks exist',()=>{
 const data=[row(1,'Bike',6),row(9,'Bike',3),row(16,'Bike',4)];
 const r=P.recovery([],data,end);assert.equal(r.signals[2].key,'duration');assert.equal(r.signals[2].usable,true);assert.equal(r.signals[2].flag,true);
 assert.equal(P.recovery([],data.slice(0,2),end).kind,'neutral');
});
test('weekly comparison excludes today, future and rest days; missing is not zero',()=>{
 const rows=[row(1),row(2,'Run',2),row(3,'Swim',1),row(8),row(9),row(10),row(0,'Bike',10),row(-1,'Bike',10),row(2,'Day Off',10)];
 const weights=[{date:d(1),kg:86},{date:d(2),kg:86},{date:d(3),kg:86},{date:d(8),kg:87},{date:d(9),kg:87},{date:d(10),kg:87},{date:d(0),kg:20}];
 const w=P.weeklyReview(rows,rows,weights,end);
 assert.equal(w.current.hours,4);assert.equal(w.prior.hours,3);assert.equal(w.change.hours,1);assert.equal(w.current.weight,86);assert.equal(w.change.weight,-1);
 assert.equal(w.current.adherence,1);assert.equal(w.change.adherence,0);
 assert.equal(P.weeklyReview([],[],[],end).change.hours,null);
 assert.equal(P.weeklyReview([],[],weights.slice(0,2),end).current.weight,null);
});
test('personal bests use complete session averages and appropriate qualifying cutoffs',()=>{
 const a=[row(10,'Run',.5,{distance:5000}),row(2,'Run',.4,{distance:5000}),row(1,'Run',.1,{distance:1000}),row(0,'Run',1,{distance:1000}),row(-1,'Run',.25,{distance:5000}),row(4,'Swim',.25,{distance:500}),row(1,'Swim',.05,{distance:200}),row(3,'Bike',.5,{power:210}),row(2,'Bike',.1,{power:480})];
 const best=P.bestSessions(a,end);
 assert.equal(best.find(x=>x.sport==='Run').best.value,288);assert.equal(best.find(x=>x.sport==='Run').newBest,true);
 assert.equal(best.find(x=>x.sport==='Bike').best.value,210);
 assert.equal(best.find(x=>x.sport==='Swim').best.value,180);
 assert.equal(P.bestSessions([],end).every(x=>x.best===null),true);
});
test('race confidence uses source coverage, recency and the weakest leg',()=>{
 const good=[...['Swim','Bike','Run'].flatMap((sport,i)=>[2,3,4].map(n=>row(n,sport,[1,4,2][i],{distance:[2000,100000,25000][i]})))];
 assert.equal(P.raceEvidence(G.race(good,[],end,{},'trainingpeaks'),end).kind,'good');
 const limited=good.filter(r=>r.type!=='Run'||r.date===d(2));
 assert.equal(P.raceEvidence(G.race(limited,[],end,{},'trainingpeaks'),end).kind,'caution');
 const missing=good.filter(r=>r.type!=='Bike');
 assert.equal(P.raceEvidence(G.race(missing,[],end,{},'trainingpeaks'),end).kind,'neutral');
 const old=good.map(r=>({...r,date:d(30)}));
 assert.equal(P.raceEvidence(G.race(old,[],end,{},'trainingpeaks'),end).kind,'caution');
});
test('reminders distinguish recorded date from last successful sync, ignore optional Tanita',()=>{
 const s=C.blank(),now=Date.parse(end+'T06:00:00Z');
 assert.ok(P.reminders(s,end).some(x=>x.name==='TrainingPeaks'));
 assert.ok(!P.reminders(s,end).some(x=>x.name.includes('Tanita')));
 s.workouts=[row(1)];s.garminDays=[{date:d(1),sleepHours:7,restingHr:50}];
 s.renphoWeights=[{date:d(1),kg:86,source:'RENPHO · Health Connect'}];s.renphoBodyFat=[{date:d(1),fat:18}];
 const old={auto:true,busy:false,garminConnected:true,healthConnected:true,garminLast:new Date(now-25*3600000).toISOString(),healthLast:new Date(now-3600000).toISOString()};
 const warnings=P.reminders(s,end,old,now);assert.deepEqual(warnings.map(x=>x.name),['Garmin sync']);
 assert.equal(P.reminders(s,end,{...old,busy:true},now).length,0);
 assert.ok(P.reminders(s,end,{...old,auto:false},now).some(x=>x.name==='Background sync'));
});
test('all insight calculations are read-only',()=>{
 const s=C.blank();s.workouts=[row(1)];const before=JSON.stringify(s);
 P.recovery([],s.workouts,end);P.weeklyReview(s.workouts,s.workouts,[],end);P.bestSessions(s.workouts,end);P.reminders(s,end);
 assert.equal(JSON.stringify(s),before);
});

