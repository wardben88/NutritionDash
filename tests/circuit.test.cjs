'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),C=require('../core.js'),S=require('../circuit.js'),fs=require('node:fs');
const at=Date.parse('2026-12-26T01:00:00Z'),doIt=(s,a,v=null,t=at)=>S.action(s,a,v,t,C);
test('17 source exercises, 17 local illustrations and built-in navigation',()=>{
 assert.equal(S.exercises.length,17);assert.equal(new Set(S.exercises.map(e=>e.n)).size,17);
 for(let i=1;i<=17;i++)assert.ok(fs.statSync('circuit/exercises/'+String(i).padStart(2,'0')+'.webp').size>0);
 assert.match(fs.readFileSync('index.html','utf8'),/data-page="strength"/);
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

test('all 17 movements need only a kettlebell or bodyweight, with original muscle groups and targets',()=>{
 assert.equal(S.exercises.length,17);
 assert.ok(S.exercises.every(e=>['Kettlebell','Bodyweight'].includes(e.gear)&&e.type.length===1&&e.type[0]===e.gear));
 const expected={0:['Kettlebell bicep curls','Arms','10 reps'],1:['Prone T raises','Upper back','10 reps'],4:['Quadruped glute kickbacks','Glutes','12 reps per side'],5:['Side-lying hip abductions','Glutes · Hips','12 reps per side'],6:['Single-arm kettlebell floor press','Chest','10 reps per side'],7:['Plank shoulder taps','Core','6 reps per side'],8:['Single-arm kettlebell row','Back','10 reps per side'],9:['Controlled rotational punches','Core · Shoulders','10 reps per side']};
 for(const [i,[n,area,target]] of Object.entries(expected))assert.deepEqual([S.exercises[i].n,S.exercises[i].area,S.exercises[i].target],[n,area,target]);
 assert.match(S.view(C.blank(),C,'2026-12-27'),/no bands required/);
});
test('legacy workout draft preserves recorded band movements but resets an unfinished replacement',()=>{
 let s=doIt(C.blank(),'config',{rounds:1,rest:0,roundRest:0});
 s=doIt(s,'start');s=doIt(s,'load','8 kg and band');s=doIt(s,'rep',1);s=doIt(s,'done');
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
 let s=doIt(C.blank(),'start');s=doIt(s,'done');s=doIt(s,'pause');
 delete s.circuitDraft.plan;s.circuitDraft.logs[0].exercise='Bicep curls';
 const old=structuredClone(s.circuitDraft);
 S.validateState(s);
 assert.deepEqual(s.circuitDraft.logs,old.logs);assert.equal(s.circuitDraft.paused,old.paused);
 s=doIt(s,'next');assert.equal(s.circuitDraft.index,1);assert.equal(s.circuitDraft.reps,0);
 s=doIt(s,'done');s=doIt(s,'finish');
 const hist=structuredClone(s.circuitSessions);S.validateState(C.validBackup(s));
 assert.deepEqual(s.circuitSessions,hist);
});
