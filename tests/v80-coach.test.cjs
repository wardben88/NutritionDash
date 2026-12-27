const test=require('node:test'),assert=require('node:assert/strict'),C=require('../core'),A=require('../coach'),N=require('../nutrition-coach'),P=require('../progress');
const end='2027-02-01',day=n=>C.fromDay(C.day(end)+n);
const check={date:end,sleep:'poor',fatigue:'moderate',soreness:'mild',stress:'high'};
const plan=(s,rows)=>{s.planDays=A.parsePlan('WorkoutDay,WorkoutType,Title,PlannedDuration,PlannedDistanceInMeters\n'+rows.join('\n'),day(-7),day(1)).days;return s};
const base={signals:[],kind:'neutral',label:'Limited evidence',reason:'No current Garmin baseline'};
const actual=(date,type,hours,distance,title=type)=>({date,type,hours,distance,title});
test('V8 optional records survive legacy validation and reject invalid or duplicate check-ins',()=>{
 const s=C.blank();assert.equal(C.validBackup(s).checkIns,undefined);s.checkIns=[check];assert.deepEqual(C.validBackup(s).checkIns,[check]);assert.throws(()=>C.validBackup({...s,checkIns:[check,check]}),/check-ins/);
 assert.throws(()=>C.validBackup({...s,checkIns:[{...check,fatigue:'invented'}]}),/check-ins/);
});
test('subjective caution coexists with recorded Garmin evidence and protects nutrition',()=>{
 const s=plan(C.blank(),[end+',Bike,Ride,2,40000',day(1)+',Run,Run,1,10000']);s.checkIns=[check];
 const r=A.combinedRecovery(s,end,{...base,kind:'good',readiness:{value:72,date:end}});
 assert.equal(r.kind,'caution');assert.equal(r.readiness.value,72);assert.equal(A.readiness(s,[],end,r).kind,'caution');
 const before=JSON.stringify(s.planDays),a=A.dailyCoach(s,[],end,base);
 assert.ok(a.priorities.some(x=>x.includes('Review recovery')));assert.equal(JSON.stringify(s.planDays),before);
 assert.equal(N.weekReview(s,[],end,r).protect,true);
 assert.match(A.circuitAdvice(s,[],end,base),/Hold progression/);
 assert.equal(A.combinedRecovery(s,day(1),base).kind,'neutral');
});
test('plan missing, rest and missed duration remain distinct',()=>{
 assert.match(A.dailyCoach(C.blank(),[],end,base).priorities[0],/Import or refresh/);
 const s=plan(C.blank(),[day(-1)+',Bike,Ride,1,20000',end+',Day Off,Rest,0,0']);
 const result=A.dailyCoach(s,[],end,base);assert.equal(result.missed,1);assert.match(result.priorities.join(' '),/planned rest/);assert.match(result.priorities.join(' '),/do not make up/);
});
test('fuel arithmetic uses editable inputs and only counts completed practices as evidence',()=>{
 const r={date:end,sport:'Bike',hours:4,gels:4,mix:4,water:3000,capacity:2250,carbGel:25,carbMix:60,sodiumGel:0,sodiumMix:1000,tolerance:'comfortable',heat:true};
 assert.deepEqual(A.fuelTotals(r),{carbs:340,sodium:4000,water:3000,carbsPerHour:85,sodiumPerHour:1000,waterPerHour:750,refill:750});
 const s=C.blank();s.fuelPractices=[r,{...r,date:day(-1),tolerance:'planned'}];C.validBackup(s);
 assert.throws(()=>C.validBackup({...s,fuelPractices:[{...r,hours:0}]}),/fuel practice/);
 const race={legs:[{sport:'Swim',km:3.8},{sport:'Bike',km:180},{sport:'Run',km:42.2}]};
 let a=A.readinessByDiscipline(s,[],end,race);assert.equal(a.practices,1);assert.equal(a.heat,1);assert.equal(a.legs[0].ratio,null);
 a=A.readinessByDiscipline(s,[actual(day(-3),'Bike',3,80000),actual(day(1),'Bike',5,180000)],end,race);assert.equal(a.legs[1].longest,80);assert.equal(a.legs[1].sessions,1);
});
test('zone review never infers FTP from ordinary average power and flags newer explicit tests',()=>{
 const s=C.blank();s.benchmarks=[{date:day(-70),ftp:200}];
 const r=A.zoneReview(s,[actual(day(-2),'Bike',2,50000,'Endurance ride'),actual(day(-1),'Bike',.5,10000,'FTP test')],end)[0];
 assert.equal(r.benchmark.ftp,200);assert.equal(r.stale,true);assert.equal(r.test.title,'FTP test');assert.match(r.action,/verify/);assert.equal(s.benchmarks.length,1);
});
test('new preferences are validated and the sync merge preserves V8 fields',()=>{
 const s=C.blank();s.checkIns=[check];s.coachNotifications=true;
 const merge=require('../android/app/src/main/assets-overlay/android-sync-core.js'),G=require('../garmin');
 const result=merge.mergeNative(s,{},end,C,G);assert.deepEqual(result.next.checkIns,[check]);assert.equal(result.next.coachNotifications,true);
 assert.throws(()=>C.validBackup({...s,coachNotifications:'yes'}),/reminder/);
});
