'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),C=require('../core.js'),S=require('../circuit.js'),fs=require('node:fs');
const at=Date.parse('2026-12-26T01:00:00Z'),doIt=(s,a,v=null,t=at)=>a==='start'?S.startLegacy(s,t):S.action(s,a,v,t,C);
test('17 source exercises, 17 local illustrations and built-in navigation',()=>{
 assert.equal(S.legacyPlanExercises.length,17);assert.equal(new Set(S.legacyPlanExercises.map(e=>e.n)).size,17);
 for(let i=1;i<=17;i++)assert.ok(fs.statSync('circuit/exercises/'+String(i).padStart(2,'0')+'.webp').size>0);
 assert.match(fs.readFileSync('app.js','utf8'),/data-go="strength"/);
 assert.match(fs.readFileSync('android/app/build.gradle.kts','utf8'),/"circuit\/\*\*"/);
});
test('session runner persists draft, resistance, left/right rep counters, rest and entire completed session in shared state',()=>{
 let s=C.blank();s.weights.push({date:'2026-12-26',kg:90});s=doIt(s,'start');
 assert.ok(S.validDraft(s.circuitDraft));s=doIt(s,'rep',1);s=doIt(s,'load','8 kg');
 s=doIt(s,'done',null,at+10000);assert.equal(s.circuitDraft.phase,'rest');
 s=JSON.parse(JSON.stringify(s));S.validateState(C.validBackup(s));assert.equal(S.remaining(s.circuitDraft,at+10000),30);
 s=doIt(s,'pause',null,at+15000);assert.equal(S.remaining(s.circuitDraft,at+50000),25);
 s=doIt(s,'add-rest',null,at+50000);assert.equal(S.remaining(s.circuitDraft,at+50000),40);
 s=doIt(s,'pause',null,at+50000);assert.equal(S.remaining(s.circuitDraft,at+55000),35);
 s=doIt(s,'next',null,at+90000);s=doIt(s,'skip');assert.equal(s.circuitDraft.index,2);
 s=doIt(s,'rep',1);s=doIt(s,'side');s=doIt(s,'rep',1);s=doIt(s,'done');assert.equal(s.circuitDraft.logs[2].repsOther,1);
 while(s.circuitDraft){s=doIt(s,s.circuitDraft.phase==='rest'?'next':'done',null,at+120000);}
 assert.equal(s.circuitSessions.length,1);const h=s.circuitSessions[0];assert.equal(h.entries.length,17);assert.equal(h.entries[0].resistance,'8 kg');assert.equal(h.entries[0].reps,1);assert.equal(h.entries[1].done,false);
 assert.equal(s.weights[0].kg,90);assert.equal(s.circuitDraft,null);assert.doesNotThrow(()=>C.validBackup(s));
});
test('three rounds and existing imported history share source and deduplicate by session timestamp',()=>{
 let s=doIt(C.blank(),'config',{rounds:3,rest:0,roundRest:0});s=doIt(s,'start');
 for(let i=0;i<51;i++)s=doIt(s,'done',null,at+i*1000);
 assert.equal(s.circuitSessions[0].rounds,3);assert.equal(s.circuitSessions[0].planned,51);
 const h=s.circuitSessions[0],rows=h.entries.map(({reps,repsOther,...e})=>e);
 const m=C.mergeCircuits(s.circuitSessions,[{...h,entries:rows}]);assert.equal(m.out.length,1);assert.equal(m.out[0].entries[0].reps,0);
 assert.equal(C.circuitSummary(m.out,'2026-12-27',7).sessions,1);
});
test('partial finish persists only logged movements; discard does not create session; bad draft rejected',()=>{
 let s=doIt(C.blank(),'start');assert.throws(()=>doIt(s,'finish'),/at least one/);
 s=doIt(s,'done');s=doIt(s,'finish',null,at+1000);assert.equal(s.circuitSessions[0].entries.length,1);assert.equal(s.circuitSessions[0].planned,17);
 const next=doIt(s,'start',null,at+3000);const discarded=doIt(next,'discard');assert.deepEqual(discarded.circuitSessions,s.circuitSessions);assert.equal(discarded.circuitDraft,null);
 assert.throws(()=>S.validateState({...next,circuitDraft:{...next.circuitDraft,index:99}}),/draft/);
});

test('all 17 new movements use a single kettlebell, cover the full body and have cached illustrations',()=>{
 assert.equal(S.legacyPlanExercises.length,17);
 assert.ok(S.legacyPlanExercises.every(e=>e.gear==='Kettlebell'&&e.type.length===1&&e.type[0]==='Kettlebell'));
 const areas=S.legacyPlanExercises.map(e=>e.area).join(' ');
 for(const group of ['Quads','Glutes','Hamstrings','Back','Chest','Shoulders','Arms','Triceps','Calves','Core','Grip'])assert.ok(areas.includes(group),group);
 const sw=fs.readFileSync('sw.js','utf8');
 for(const e of S.legacyPlanExercises){assert.ok(fs.statSync(e.img).size>0,e.img);if(e.img.includes('fullbody'))assert.ok(sw.includes(e.img.split('/').pop().replace('.webp','')));}
 assert.match(S.view(C.blank(),C,'2026-12-27'),/20-minute AMRAP/);
});
test('V5.8 draft continues its saved sequence without rewriting existing entries or counters',()=>{
 let s=doIt(C.blank(),'config',{rounds:1,rest:0,roundRest:0});
 s=doIt(s,'start');assert.equal(s.circuitDraft.plan,3);s.circuitDraft.plan=2;
 s=doIt(s,'load','8 kg');s=doIt(s,'rep',1);s=doIt(s,'done');s=doIt(s,'rep',1);
 const old=structuredClone(s.circuitDraft);S.validateState(s);assert.deepEqual(s.circuitDraft,old);
 s=doIt(s,'done');s=doIt(s,'finish');assert.equal(s.circuitSessions[0].entries[0].exercise,'Kettlebell bicep curls');assert.equal(s.circuitSessions[0].entries[1].exercise,'Prone T raises');
 const history=structuredClone(s.circuitSessions);s=doIt(s,'start',null,at+3000);assert.equal(s.circuitDraft.plan,3);s=doIt(s,'done');assert.equal(s.circuitDraft.logs[0].exercise,'Kettlebell goblet squat');assert.deepEqual(s.circuitSessions,history);
});
test('legacy workout draft preserves recorded band movements but resets an unfinished replacement',()=>{
 let s=doIt(C.blank(),'config',{rounds:1,rest:0,roundRest:0});
 s=doIt(s,'start');s.circuitDraft.plan=2;s=doIt(s,'load','8 kg and band');s=doIt(s,'rep',1);s=doIt(s,'done');
 const d=s.circuitDraft;delete d.plan;d.logs[0].exercise='Bicep curls';d.load='medium band';d.reps=4;
 const oldLogs=structuredClone(d.logs);
 assert.ok(S.validDraft(d));S.validateState(s);
 assert.deepEqual(s.circuitDraft.logs,oldLogs);assert.equal(s.circuitDraft.plan,2);
 assert.equal(s.circuitDraft.load,'');assert.equal(s.circuitDraft.reps,0);assert.equal(s.circuitDraft.updatedMovement,true);
 s=doIt(s,'done');s=doIt(s,'finish');
 assert.equal(s.circuitSessions[0].entries[0].exercise,'Bicep curls');
 assert.equal(s.circuitSessions[0].entries[0].resistance,'8 kg and band');
 assert.equal(s.circuitSessions[0].entries[1].exercise,'Prone T raises');
});
test('legacy paused rest and completed workout history retain their original values',()=>{
 let s=doIt(C.blank(),'start');s.circuitDraft.plan=2;s=doIt(s,'done');s=doIt(s,'pause');
 delete s.circuitDraft.plan;s.circuitDraft.logs[0].exercise='Bicep curls';
 const old=structuredClone(s.circuitDraft);
 S.validateState(s);
 assert.deepEqual(s.circuitDraft.logs,old.logs);assert.equal(s.circuitDraft.paused,old.paused);
 s=doIt(s,'next');assert.equal(s.circuitDraft.index,1);assert.equal(s.circuitDraft.reps,0);
 s=doIt(s,'done');s=doIt(s,'finish');
 const hist=structuredClone(s.circuitSessions);S.validateState(C.validBackup(s));
 assert.deepEqual(s.circuitSessions,hist);
});

test('Cindy starts a 20-minute AMRAP, counts rounds, saves partial reps and preserves old data',()=>{
 let s=C.blank();s.weights=[{date:'2026-12-26',kg:90}];s=S.action(s,'start',null,at,C);
 assert.equal(s.circuitDraft.plan,4);delete s.circuitDraft.simple;delete s.circuitDraft.variant;assert.equal(S.cindyRemaining(s.circuitDraft,at),1200);
 assert.deepEqual(S.exercises.map(e=>[e.n,e.count]),[['Inverted rows',5],['Push-ups',10],['Air squats',15]]);
 for(let i=0;i<12;i++)s=S.action(s,'done',null,at+1000*(i+1),C);
 assert.equal(s.circuitDraft.round,5);assert.deepEqual(S.cindyScore(s.circuitDraft.logs),{rounds:4,reps:0});
 s=S.action(s,'load','8 kg',at+13000,C);s=S.action(s,'rep',1,at+14000,C);s=S.action(s,'rep',1,at+15000,C);
 s=S.validateState(C.validBackup(JSON.parse(JSON.stringify(s))));
 s=S.action(s,'done',null,at+1200000,C);
 const h=s.circuitSessions[0];assert.equal(h.mode,'cindy');assert.equal(h.seconds,1200);
 assert.equal(h.entries.at(-1).resistance,'8 kg');assert.equal(h.entries.at(-1).done,false);
 assert.deepEqual(S.cindyScore(h.entries),{rounds:4,reps:2});assert.equal(s.circuitDraft,null);assert.equal(s.weights[0].kg,90);
 assert.doesNotThrow(()=>C.validBackup(s));
});
test('Cindy completion never invents reps after timer expiration, and empty drafts are not saved',()=>{
 let s=S.start(C.blank(),at);s=S.action(s,'finish',null,at+1200000,C);assert.equal(s.circuitDraft,null);assert.equal(s.circuitSessions?.length||0,0);
 s=S.start(s,at+2000000);s=S.action(s,'done',null,at+2001000,C);
 assert.equal(s.circuitDraft.index,1);assert.equal(s.circuitDraft.logs[0].reps,5);
 s=S.action(s,'finish',null,at+2002000,C);assert.deepEqual(S.cindyScore(s.circuitSessions[0].entries),{rounds:0,reps:5});
});

test('single tap Circuit starts at 20:00 and advances one whole prescribed exercise per tap',()=>{
 let s=S.start(C.blank(),at);assert.equal(s.circuitDraft.simple,true);assert.equal(s.circuitDraft.variant,'inverted-row');assert.equal(S.cindyRemaining(s.circuitDraft,at),1200);
 let html=S.view(s,C,'2026-12-27');assert.match(html,/data-c17="done"/);assert.match(html,/Inverted rows/);assert.match(html,/5 reps/);
 assert.doesNotMatch(html,/data-c17="rep"|data-c17="effort"|c17Load|Rep counter/);
 assert.throws(()=>S.action(s,'rep',1,at+1000,C),/prescribed exercise/);
 assert.throws(()=>S.action(s,'effort','easy',at+1000,C),/prescribed exercise/);
 s=S.action(s,'done',null,at+8000,C);assert.equal(s.circuitDraft.logs[0].reps,5);assert.equal(s.circuitDraft.logs[0].exercise,'Inverted rows');assert.equal(s.circuitDraft.index,1);
 assert.equal(S.cindyRemaining(s.circuitDraft,at+8000),1192);
 html=S.view(s,C,'2026-12-27');assert.match(html,/Push-ups/);assert.match(html,/10 reps/);
 s=S.action(s,'done',null,at+20000,C);s=S.action(s,'done',null,at+36000,C);
 assert.equal(s.circuitDraft.round,2);assert.equal(s.circuitDraft.index,0);
 assert.deepEqual(S.cindyScore(s.circuitDraft.logs),{rounds:1,reps:0});
 s=S.validateState(C.validBackup(JSON.parse(JSON.stringify(s))));
 s=S.action(s,'done',null,at+1200000,C);assert.equal(s.circuitDraft,null);assert.equal(s.circuitSessions[0].entries.length,3);
 assert.equal(s.circuitSessions[0].seconds,1200);assert.ok(s.circuitSessions[0].entries.every(e=>e.done&&!e.effort));
});

test('older push press drafts remain readable and finish using their original exercise sequence',()=>{
 let s=S.start(C.blank(),at);delete s.circuitDraft.variant;delete s.circuitDraft.simple;
 s=S.action(s,'done',null,at+5000,C);
 assert.equal(s.circuitDraft.logs[0].exercise,'Kettlebell push press');
 s=S.validateState(C.validBackup(JSON.parse(JSON.stringify(s))));
 s=S.action(s,'done',null,at+10000,C);s=S.action(s,'done',null,at+15000,C);
 assert.match(S.view(s,C,'2026-12-27'),/Kettlebell push press/);
 s=S.action(s,'finish',null,at+20000,C);
 assert.equal(s.circuitSessions[0].entries[0].exercise,'Kettlebell push press');
 s=S.start(s,at+21000);assert.match(S.view(s,C,'2026-12-27'),/Inverted rows/);
});

test('Studio timer renders only real seconds as accessible dot numerals, without a state mutation',()=>{
 assert.match(S.studioTimerDigits(1200),/aria-label="20:00"/);
 assert.match(S.studioTimerDigits(599),/aria-label="09:59"/);
 assert.match(S.studioTimerDigits(0),/aria-label="00:00"/);
 assert.match(S.studioTimerDigits(599),/<circle cx=/);
 const s=C.blank(),before=JSON.stringify(s),html=S.view(s,C,'2026-12-26');
 assert.match(html,/studio-timer-orbit" aria-hidden="true"/);
 assert.doesNotMatch(html,/studio-circuit-ring running/);
 assert.equal(JSON.stringify(s),before);
});
