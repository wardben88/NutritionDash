const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../core'),A=require('../coach'),P=require('../progress'),G=require('../garmin');
const end='2027-05-01',date=n=>C.fromDay(C.day(end)+n);
const race=G.race([],[],end,C.raceGoals()),neutral=P.recovery([],[],end);
const assess=(s,activity=[],recovery=neutral,nutrition=null,event=date(35))=>A.performance(s,activity,end,event,race,recovery,nutrition);
function plan(s,rows,start=date(-7),finish=end){s.planDays=A.parsePlan('WorkoutDay,WorkoutType,Title,PlannedDuration,PlannedDistanceInMeters\n'+rows.join('\n'),start,finish).days;return s}
test('V11: completed Circuit has matching duration and cannot count as a missed day or pending session',()=>{
 const s=plan(C.blank(),[date(-1)+',Strength,Circuit,0.3333333333333333,',end+',Strength,Circuit,0.3333333333333333,']);
 s.circuitSessions=[date(-1),end].map(d=>({at:d+'T00:00:00.000Z',seconds:1200,planned:null,rounds:1,mode:'cindy',entries:[{round:1,exercise:'Inverted rows',target:'5',resistance:'',done:true}]}));
 const result=assess(s);assert.equal(result.a.missed,0);assert.equal(result.a.pending.length,0);assert.equal(A.groupStatus(result.a.today.groups[0]).kind,'good');
 assert.equal(A.compliance(s,[],date(-1),date(-1),end).ratio,1);assert.match(result.priorities[0].title,/completed/);
});
test('V11: recovery warnings override incomplete plan; priorities capped and no fabricated readiness',()=>{
 const s=C.blank();s.checkIns=[{date:end,sleep:'poor',fatigue:'high',soreness:'mild',stress:'high'}];
 const result=assess(s);assert.equal(result.o.kind,'caution');assert.match(result.o.label,/Recovery/);assert.equal(result.priorities[0].target,'garmin');assert.ok(result.priorities.length<=3);assert.equal(result.t.kind,'neutral');assert.equal(result.fuel.kind,'caution');
 assert.equal(assess(C.blank()).o.kind,'neutral');
});
test('V11: 3 recorded groups without full week coverage cannot claim 100% adherence',()=>{
 const s=C.blank(),a=[-1,-2,-3].map(n=>({date:date(n),type:'Bike',title:'Ride',hours:1,planned:1}));
 s.workouts=a;let report=A.weeklyPerformance(s,a,end);assert.equal(report.current.recordedRatio,1);assert.equal(report.current.adherence,null);assert.equal(report.current.known,3);
 plan(s,[-1,-2,-3].map(n=>date(n)+',Bike,Ride,1,').concat([-4,-5,-6,-7].map(n=>date(n)+',Day Off,Rest,0,')),date(-7),date(-1));
 report=A.weeklyPerformance(s,a,end);assert.equal(report.current.adherence,1);assert.equal(report.current.known,7);
});
test('V11: weight deadline contextualises observed trend, caps projection and protects fuelling',()=>{
 const w={recent:89,goal:82,rate:.4,change:-.4,kind:'good',label:'On track',reason:'Observed trend'};
 const short=A.weightTrajectory(w,end,date(21));assert.equal(short.kind,'caution');assert.match(short.label,/Goal date uncertain/);assert.equal(short.projectionDays,21);
 const far=A.weightTrajectory(w,end,date(150));assert.equal(far.projectionDays,56);assert.equal(far.kind,'neutral');
 const rapid=A.weightTrajectory({...w,kind:'caution',change:-1},end,date(21));assert.equal(rapid.projected,null);assert.equal(rapid.kind,'caution');
 assert.equal(A.weightTrajectory({...w,change:null},end,date(21)).kind,'neutral');assert.equal(A.weightTrajectory(w,end,date(-1)).projected,null);
});
test('V11: incomplete diary never triggers intake comparison; complete records need a guide',()=>{
 const s=C.blank(),diary={date:end,kcal:1100,carbs:120,protein:50,complete:false};
 const context={s:s.nutritionCoach,known:true,diary,targets:{kcal:2200}};
 assert.equal(assess(s,[],neutral,context).fuel.label,'Logging in progress');
 assert.equal(assess(s,[],neutral,{...context,diary:{...diary,complete:true}}).fuel.kind,'caution');
 assert.equal(assess(s,[],neutral,{...context,targets:null,diary:{...diary,complete:true}}).fuel.kind,'neutral');
});
test('V11: incomplete Garmin wellness stays distinct from current activity',()=>{
 const s=C.blank();s.garminActivities=[{date:end}];s.garminDays=[{date:end,sleepHours:7.5}];
 const r=P.syncMonitor(s,end,{garminConnected:true,auto:true,garminLast:end+'T00:00:00Z'},Date.parse(end+'T00:00:00Z')).find(x=>x.name==='Garmin');
 assert.equal(r.status,'Partial wellness');assert.equal(r.missingWellness.length,6);assert.equal(r.kind,'caution');
});
test('V11: calculations leave source records untouched and distinguish unrecorded, partial and complete',()=>{
 const s=plan(C.blank(),[date(-1)+',Bike,Ride,2,',end+',Run,Run,1,']);
 const a=[{date:date(-1),type:'Bike',hours:1,planned:null}],snapshot=JSON.stringify(s),r=assess(s,a);
 assert.equal(A.groupStatus(A.calendar(s,a,date(-1),date(-1),end)[0].groups[0]).kind,'caution');
 assert.equal(A.groupStatus(r.a.today.groups[0]).kind,'neutral');assert.equal(JSON.stringify(s),snapshot);
});

test('Garmin diagnostic distinguishes explicit API limitation from transport problem and preserves recorded data',()=>{
 const G=require('../garmin.js'),end='2026-12-30';
 const snap={garminConnected:true,garmin:{diagnostics:{readiness:{status:'not exposed'},restingHr:{status:'received',days:28,sources:['Daily wellness']},battery:{status:'request issue',attempts:['HTTP 403']}}}};
 assert.equal(G.syncMetric('readiness',[{date:end,readiness:54}],end,snap).text,'Not exposed by Personal API');
 assert.equal(G.syncMetric('readiness',[{date:end,readiness:54}],end,snap).latest.readiness,54);
 assert.equal(G.syncMetric('restingHr',[{date:end,restingHr:48}],end,snap).text,'Received · 28 days');
 assert.equal(G.syncMetric('battery',[],end,snap).details,'HTTP 403');
 assert.equal(G.syncMetric('hrv',[],end,snap).text,'Not received');
});
