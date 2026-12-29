'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),C=require('../core.js'),P=require('../progress.js'),A=require('../coach.js'),S=require('../circuit.js'),fs=require('node:fs');
const end='2026-12-27',start='2026-12-25',at='2026-12-27T00:00:00.000Z';
const csv=(...rows)=>'WorkoutDay,WorkoutType,Title,PlannedDuration,PlannedDistanceInMeters,WorkoutDescription,CoachComments\n'+rows.join('\n');
const w=(date,type,hours,planned=null,title=type)=>({date,type,title,hours,planned,distance:null,plannedDistance:null,tss:null,intensity:null,power:null,hr:null});
test('TrainingPeaks plan snapshots accept future days, quoted instructions, duplicate rows and explicit rest',()=>{
 const r=A.parsePlan(csv('2026-12-25,Bike,Easy,1,30000,"Keep easy, aerobic",Coach','2026-12-25,Bike,Easy,1,30000,"Keep easy, aerobic",Coach','2026-12-27,Day Off,Rest,0,,,','2026-12-28,Run,Long run,1.5,14000,Easy,','2026-12-29,Swim,Out of range,1,2000,,'),start,'2026-12-28',at);
 assert.equal(r.count,3);assert.equal(r.skipped,1);assert.equal(r.duplicates,1);assert.equal(r.empty,1);assert.equal(r.days[0].entries[0].description,'Keep easy, aerobic');
 assert.equal(r.days[1].entries.length,0);assert.equal(r.days[2].entries[0].type,'Day Off');assert.equal(r.days[3].entries[0].title,'Long run');
});
test('refresh replaces planned days including removed sessions while preserving all actual and unrelated history',()=>{
 let s=C.blank();s.workouts=[w(start,'Bike',1,1,'Completed')];s.weights=[{date:start,kg:87}];s.planDays=A.parsePlan(csv('2026-12-25,Bike,Old plan,2,30000,,','2026-12-26,Run,Removed,1,10000,,','2026-12-28,Swim,Future swim,1,2000,,'),start,'2026-12-28',at).days;
 const oldHistory=structuredClone(s.workouts),weights=structuredClone(s.weights);
 const next=A.parsePlan(csv('2026-12-25,Bike,Revised,1.5,30000,,'),start,'2026-12-26',at);
 s.planDays=A.mergePlan(s.planDays,next.days);assert.deepEqual(s.workouts,oldHistory);assert.deepEqual(s.weights,weights);
 assert.equal(A.planFor(s,start).entries[0].title,'Revised');assert.deepEqual(A.planFor(s,'2026-12-26').entries,[]);assert.equal(A.planFor(s,'2026-12-28').entries[0].title,'Future swim');
 assert.deepEqual(C.validBackup(JSON.parse(JSON.stringify(s))).planDays,s.planDays);
});
test('reject malformed dates, invalid units, empty plan and corrupt backups without mutation',()=>{
 assert.throws(()=>A.parsePlan(csv('2026-12-25,Bike,Invalid,20:00,,,,'),start,end,at));
 assert.throws(()=>A.parsePlan(csv('2026-12-25,Bike,Invalid,-2,,,'),start,end,at),/Invalid planned/);
 assert.throws(()=>A.parsePlan(csv('2026-12-25,Bike,Blank,,,, '),start,end,at),/No planned/);
 assert.throws(()=>A.parsePlan(csv('2026-12-25,Bike,Easy,1,,,'),'2026-02-30',end,at),/date range/);
 const s=C.blank();s.planDays=[{date:start,entries:[],source:'untrusted',at}];assert.throws(()=>C.validBackup(s),/Invalid plan day/);
});
test('plan credit caps daily discipline actuals, excludes current and future dates and does not double-count matched Garmin sessions',()=>{
 const s=C.blank();s.planDays=A.parsePlan(csv('2026-12-25,Bike,AM,1,,,','2026-12-25,Bike,PM,1,,,','2026-12-25,Run,Easy,1,,,','2026-12-26,Day Off,Rest,0,,,','2026-12-27,Bike,Today,4,,,','2026-12-28,Bike,Tomorrow,6,,,'),start,'2026-12-28',at).days;
 s.workouts=[{...w(start,'Bike',3,2,'Ride'),distance:85000},w(start,'Run',.5,1),w(end,'Bike',2,4),w('2026-12-28','Bike',99,6)];
 const ga=[{...s.workouts[0],hours:3.01,title:'Garmin ride'}];
 const actual=P.effectiveWorkouts(s.workouts,ga),r=A.compliance(s,actual,start,'2026-12-28',end);
 assert.equal(r.goal,3);assert.equal(r.credited,2.5);assert.equal(r.ratio,2.5/3);assert.equal(r.days[3].completed.length,0);assert.equal(r.days[1].rest,true);
 assert.equal(A.historyRows(s,actual).filter(x=>x.date===start&&x.hours>0).length,2);
 assert.equal(A.historyRows(s,actual).filter(x=>x.date===start&&x.planned>0).length,3);
});
test('legacy workout plan supports future calendar; unique planned edits merge instead of adding duplicates',()=>{
 const s=C.blank();s.workouts=[w('2026-12-28','Run',null,1,'Easy')];
 assert.equal(A.planFor(s,'2026-12-28').entries[0].planned,1);
 const r=C.mergeWorkouts(s.workouts,[w('2026-12-28','Run',null,1.5,'Easy')]);assert.equal(r.out.length,1);assert.equal(r.out[0].planned,1.5);
 assert.equal(A.planFor(s,end).known,false);
});
test('readiness never invents a Garmin score; advice respects rest and missing planned sessions',()=>{
 const s=C.blank(),r=A.readiness(s,[],end,P.recovery([],[],end));assert.equal(r.score,null);assert.equal(r.kind,'neutral');
 const a=A.todayAdvice(s,[],end,r);assert.match(a.items[0],/No plan entries/);assert.ok(a.items.some(x=>x.includes('Avoid automatically adding')));
 s.planDays=A.parsePlan(csv('2026-12-27,Day Off,Rest,0,,,','2026-12-28,Bike,Long,3,,,'),end,'2026-12-28',at).days;
 const b=A.todayAdvice(s,[],end,r);assert.match(b.items[0],/rest day/);
 assert.equal(A.readiness(s,[],end,P.recovery([{date:end,readiness:78}],[],end)).score,78);
});
test('race scenario range needs multiple qualifying recorded sessions and excludes future data',()=>{
 const race={legs:[{sport:'Bike',km:180}]};
 const a=[{...w(start,'Bike',2),distance:60000},{...w('2026-12-26','Bike',3),distance:75000},{...w('2026-12-28','Bike',1),distance:90000}];
 const r=A.raceRange(race,a,end)[0];assert.equal(r.count,2);assert.equal(r.min,360);assert.equal(r.max,432);
 assert.equal(A.raceRange(race,a.slice(0,1),end)[0].min,null);
});
test('Circuit 17 quick mode and difficulty survive backup; previous history is retained',()=>{
 let s=C.blank();const run=(a,arg=null,t=Date.parse(at))=>s=['start','quick-start'].includes(a)?S.startLegacy(s,t,a==='quick-start'):S.action(s,a,arg,t,C);
 run('config',{rounds:3,rest:0,roundRest:0});run('quick-start');assert.equal(s.circuitDraft.settings.rounds,1);assert.equal(s.circuitDraft.quick,true);run('load','8 kg');run('effort','easy');for(let i=0;i<10;i++)run('rep',1);
 assert.equal(S.validateState(C.validBackup(JSON.parse(JSON.stringify(s)))).circuitDraft.effort,'easy');run('done');assert.equal(s.circuitDraft.logs[0].effort,'easy');assert.equal(s.circuitDraft.effort,null);run('finish');assert.equal(s.circuitSessions[0].entries[0].effort,'easy');
 run('start',null,Date.parse(at)+10000);assert.equal(s.circuitDraft.settings.rounds,3);
});
test('adaptive suggestion needs two separate easy complete sets at identical load and target',()=>{
 const s=C.blank(),e=S.legacyPlanExercises[0],h=(date,effort,load='8 kg')=>({at:date+'T00:00:00.000Z',seconds:60,planned:17,rounds:1,entries:[{round:1,exercise:e.n,target:e.target,resistance:load,done:true,reps:10,repsOther:null,effort}]});
 s.circuitSessions=[h(start,'easy')];assert.equal(S.progression(s,e).kind,'neutral');s.circuitSessions.push(h('2026-12-26','easy'));assert.equal(S.progression(s,e).kind,'good');assert.match(S.progression(s,e).message,/smallest available/);
 s.circuitSessions[1].entries[0].effort='hard';assert.equal(S.progression(s,e).kind,'caution');
 const a=structuredClone(s);assert.deepEqual(C.validBackup(a).circuitSessions,s.circuitSessions);
});
test('coach module included in web cache and Android assets',()=>{
 assert.match(fs.readFileSync('index.html','utf8'),/coach\.js/);assert.match(fs.readFileSync('sw.js','utf8'),/coach\.js/);assert.match(fs.readFileSync('android/app/build.gradle.kts','utf8'),/"coach\.js"/);
});
test('V10.1 Circuit credit is capped and never added to overlapping imported strength',()=>{
 const s=C.blank(),day='2026-12-26';
 s.planDays=A.parsePlan(csv(day+',Strength,Strength,0.5,,,'),day,day,at).days;
 s.circuitSessions=[{at:day+'T00:00:00.000Z',seconds:1200,planned:null,rounds:1,mode:'cindy',entries:[{round:1,exercise:'Inverted rows',target:'5',resistance:'',done:true}]}];
 const p=A.compliance(s,[],day,day,end);
 assert.equal(p.credited,1/3);assert.equal(p.actualHours,null);
 const both=A.compliance(s,[w(day,'Strength',.4)],day,day,end);
 assert.equal(both.credited,.4);assert.equal(both.actualHours,.4);
 assert.equal(A.creditRows(s,[],end).find(r=>r.type==='Strength').hours,1/3);
 assert.equal(A.compliance(s,[],day,day,day).credited,null);
});
test('V10.1 event date and milestone backup fields are optional and validated',()=>{
 const s=C.blank();s.eventDate='2027-06-20';s.eventMilestones=['equipment'];
 assert.deepEqual(C.validBackup(structuredClone(s)).eventMilestones,['equipment']);
 assert.throws(()=>C.validBackup({...s,eventDate:'2027-02-31'}),/Invalid event date/);
 assert.throws(()=>C.validBackup({...s,eventMilestones:['fake']}),/Invalid event milestones/);
});
