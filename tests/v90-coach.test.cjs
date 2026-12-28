const test=require('node:test'),assert=require('node:assert/strict'),C=require('../core'),A=require('../coach'),P=require('../progress');
const end='2026-12-28',day=i=>C.fromDay(C.day(end)+i),row=(sport,hours,distance,i=-1)=>({date:day(i),type:sport,title:sport,hours,distance,planned:null,plannedDistance:null,tss:null,intensity:null,power:null,hr:null});
const plan=s=>{s.planDays=A.parsePlan('WorkoutDay,WorkoutType,Title,PlannedDuration,PlannedDistanceInMeters\n'+end+',Bike,Long ride,3,80000\n'+day(1)+',Day Off,Rest,0,0',end,day(1)).days;return s};
test('adaptive advice preserves plan and detects personal calendar conflict without treating missing data as readiness',()=>{
 const s=plan(C.blank());s.availability=[{date:end,minutes:60}];const before=JSON.stringify(s);const r=P.recovery([],[],end),a=A.adaptiveDay(s,[],end,r);
 assert.equal(a.action,'Reschedule for review');assert.equal(a.plannedMinutes,180);assert.equal(a.recovery.kind,'neutral');assert.equal(JSON.stringify(s),before);
 assert.equal(A.scheduling(s,[],end)[0].conflict,true);
 s.checkIns=[{date:end,sleep:'poor',fatigue:'high',soreness:'high',stress:'high'}];
 assert.equal(A.adaptiveDay(s,[],end,r).action,'Review / reduce effort');
});
test('forecast retains longest-session base and only shows aggregate range with enough observed long sessions',()=>{
 const rows=[row('Bike',3,85000),row('Run',2,20000),row('Swim',1,2500)];
 let r=C.raceEstimate(rows,end),f=A.forecast(r,rows,end);assert.equal(f.finish,r.finish);assert.equal(f.range,null);
 rows.push(row('Bike',3.5,90000,-2),row('Run',2.2,21000,-2),row('Swim',1.2,2600,-2),row('Bike',2,120000,1));
 r=C.raceEstimate(rows,end);f=A.forecast(r,rows,end);assert.ok(f.range[0]<=f.finish&&f.range[1]>=f.finish);assert.equal(f.legs.find(x=>x.sport==='Bike').longest,90);
});
test('heat and simulation evidence excludes planned and future records; optional V9 fields survive v1 backup',()=>{
 const s=C.blank(),base={date:end,sport:'Bike',hours:3,gels:3,mix:2,water:2000,carbGel:25,carbMix:60,sodiumGel:0,sodiumMix:1000,capacity:3000,tolerance:'comfortable',heat:true,temperature:30,humidity:70,simulation:true,notes:'Comfortable'};
 s.fuelPractices=[base,{...base,date:day(-1),tolerance:'planned'},{...base,date:day(1)}];s.availability=[{date:end,minutes:60}];s.raceChecklist=['kit'];
 const b=C.validBackup(JSON.parse(JSON.stringify(s)));assert.deepEqual(b.fuelPractices,s.fuelPractices);assert.deepEqual(b.availability,s.availability);
 const r=A.practiceReview(b,end);assert.equal(r.heat.length,1);assert.equal(r.simulations.length,1);
 assert.throws(()=>C.validBackup({...s,availability:[{date:end,minutes:-1}]}),/availability/);
 assert.throws(()=>C.validBackup({...s,fuelPractices:[{...base,humidity:101}]}),/practice details/);
 assert.equal(A.raceWeek('2027-06-06').active,true);assert.equal(A.raceWeek('2027-06-14').active,false);
});
test('offline coach handles topic questions honestly',()=>{assert.equal(A.coachIntent('Am I on track for Ironman?'),'race');assert.equal(A.coachIntent('Why am I tired?'),'recovery');assert.equal(A.coachIntent('What is the weather?'),null)});
