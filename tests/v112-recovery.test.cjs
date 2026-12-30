const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../core'),P=require('../progress'),A=require('../coach');
const end='2026-12-30',d=n=>C.fromDay(C.day(end)-n);
const row=(n,hours,extra={})=>({date:d(n),type:'Bike',title:'Ride',hours,planned:null,tss:null,intensity:null,...extra});
const wellness=(changed={})=>Array.from({length:28},(_,i)=>({date:d(i),sleepHours:7.8,restingHr:48,hrv:59,battery:65,...(i<3?changed:{})}));
test('V11.2 overnight HRV prompts review against personal trend, not a Garmin score',()=>{
 const r=P.recovery(wellness({hrv:45}),[],end);
 assert.equal(r.available,3);assert.equal(r.kind,'caution');assert.ok(r.signals.find(x=>x.key==='hrv').flag);
 assert.equal(r.readiness,null);assert.equal(A.readiness(C.blank(),[],end,r).score,null);
 const healthy=P.recovery(wellness(),[],end);assert.equal(healthy.kind,'good');
 assert.match(healthy.reason,/3\/3 primary trends/);
});
test('V11.2 sparse Body Battery is context; today is excluded from completed day comparison',()=>{
 const days=wellness().map(({battery,...r})=>r);
 days[0].battery=66;days[1].battery=10;days[2].battery=20;
 const r=P.recovery(days,[],end);assert.equal(r.battery.value,66);
 assert.equal(r.signals.find(s=>s.key==='battery').usable,false);assert.equal(r.kind,'good');
 const mixed=wellness().map((r,i)=>({...r,battery:i===0?99:i<=3?35:70}));
 const m=P.recovery(mixed,[],end);assert.equal(m.kind,'neutral');assert.equal(m.label,'Mixed recovery evidence');
 assert.equal(m.signals.find(s=>s.key==='battery').flag,false);
 assert.equal(m.battery.value,99);
});
test('V11.2 same day circuit/strength dedup, unknown TSS/IF, no planned/future activity',()=>{
 const s=C.blank();s.circuitSessions=[{at:d(1)+'T00:00:00Z',seconds:1200,entries:[{done:true}]},{at:d(2)+'T00:00:00Z',seconds:1200,entries:[{done:true}]}];
 const rows=[row(1,1,{tss:60,intensity:.7}),row(2,2,{intensity:1.5}),row(1,.5,{type:'Strength'}),row(0,3,{tss:100}),row(-1,5,{tss:200}),row(2,null,{planned:4,tss:300}),row(3,5,{type:'Day Off'})];
 const before=structuredClone({s,rows}),l=P.trainingLoad(rows,end,s);
 assert.ok(Math.abs(l.current.hours-(3.5+1/3))<1e-8);
 assert.equal(l.current.tss,60);assert.equal(l.current.tssCount,1);assert.equal(l.current.enduranceCount,2);
 assert.equal(l.current.completeTss,false);assert.equal(l.tssUsable,false);assert.equal(l.current.invalidIf,1);
 assert.equal(l.current.intensity.find(x=>x.sport==='Bike').value,.7);
 assert.equal(l.today.hours,3);assert.equal(l.weeks[1].hours,null);assert.equal(l.kind,'neutral');
 assert.deepEqual({s,rows},before);
});
test('V11.2 reported TSS comparison needs matched coverage across recorded endurance sessions',()=>{
 const a=[row(1,2,{tss:120}),row(2,2,{tss:100}),row(8,2,{tss:60}),row(9,2,{tss:60}),row(15,2,{tss:60}),row(16,2,{tss:60})];
 let r=P.trainingLoad(a,end);assert.equal(r.tssUsable,true);assert.equal(r.tssBaseline,120);assert.equal(r.tssFlag,true);assert.equal(r.volumeFlag,false);
 assert.ok(P.recovery(wellness(),a,end).signals.find(s=>s.key==='tss').flag);
 a[0].tss=null;r=P.trainingLoad(a,end);assert.equal(r.current.tss,100);assert.equal(r.tssUsable,false);assert.equal(r.tssFlag,false);
});
test('V11.2 guidance preserves rest, treats missing plan as unknown, flags subjective trends',()=>{
 const s=C.blank(),normal=P.recovery(wellness(),[],end),before=JSON.stringify(s);
 assert.equal(A.recoveryGuidance(s,[],end,normal).title,'Confirm the plan');assert.equal(JSON.stringify(s),before);
 s.planDays=A.parsePlan('WorkoutDay,WorkoutType,Title,PlannedDuration,PlannedDistanceInMeters\n'+end+',Day Off,Rest,0,\n'+d(-1)+',Bike,Ride,3,',end,d(-1)).days;
 assert.equal(A.recoveryGuidance(s,[],end,normal).title,'Protect planned rest');
 s.checkIns=[{date:d(1),fatigue:'high'},{date:d(2),sleep:'poor'}];
 const r=A.combinedRecovery(s,end,normal);assert.equal(r.kind,'caution');assert.equal(r.recurring,true);
 const g=A.recoveryGuidance(s,[],end,r);assert.equal(g.title,'Prioritise recovery');assert.match(g.reason,/planned rest/);assert.match(g.context.join(' '),/Tomorrow: 3.0 h planned/);
});
test('V11.2 completed daily plan does not prompt extra sessions',()=>{
 const s=C.blank();s.planDays=A.parsePlan('WorkoutDay,WorkoutType,Title,PlannedDuration,PlannedDistanceInMeters\n'+end+',Bike,Ride,2,',end,end).days;
 const rows=[row(0,2)],r=P.recovery(wellness(),rows,end,s);
 assert.equal(A.recoveryGuidance(s,rows,end,r).title,'Recover after today’s training');
});
