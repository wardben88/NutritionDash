'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),C=require('../core.js'),P=require('../progress.js'),G=require('../garmin.js');
const end='2026-12-25',d=i=>C.fromDay(C.day(end)-i),source='RENPHO · Health Connect',row=(i,k,v)=>({date:d(i),[k]:v,at:d(i)+'T00:00:00Z',source});
test('old backup migration scrubs scan records but preserves unrelated records and settings',()=>{
 const b=C.blank();b.scans=[{date:d(1),kg:91,fat:20,muscle:60}];b.weights=[{date:d(1),kg:91,source:'Tanita scan'},{date:d(2),kg:90,source:'Daily weigh-in'}];b.renphoWeights=[row(1,'kg',89)];b.renphoBodyFat=[row(1,'fat',18)];b.imports=[{at:d(1)+'T00:00:00Z',name:'Tanita PDF',message:'scan saved'},{at:d(1)+'T00:00:00Z',name:'workouts.csv',message:'imported'}];b.targets.protein=150;b.circuitSessions=[];b.raceGoals={swim:null,bike:360,run:null,finish:null,transition:15};
 let cleaned=C.validBackup(structuredClone(b));assert.deepEqual(cleaned.scans,[]);assert.equal(cleaned.weights.length,1);assert.equal(cleaned.imports.length,1);assert.deepEqual(cleaned.renphoWeights,b.renphoWeights);assert.deepEqual(cleaned.renphoBodyFat,b.renphoBodyFat);assert.deepEqual(cleaned.targets,b.targets);assert.deepEqual(cleaned.raceGoals,b.raceGoals);assert.deepEqual(cleaned.circuitSessions,b.circuitSessions);assert.equal(b.scans.length,1);
 delete cleaned.scans;assert.deepEqual(C.validBackup(cleaned).scans,[]);
});
test('RENPHO means exclude future data and derive mass only from same-day pairs',()=>{
 const s=C.blank();s.weights=[{date:d(0),kg:50,source:'Daily weigh-in'}];s.renphoWeights=[row(0,'kg',80),row(8,'kg',84),row(-1,'kg',5)];s.renphoBodyFat=[row(0,'fat',20),row(2,'fat',21),row(-1,'fat',90)];
 const o=P.composition(s,end);assert.equal(o.latestWeight.kg,80);assert.equal(o.latestPair.fatMass,16);assert.equal(o.latestPair.leanMass,64);assert.equal(o.paired.length,1);assert.equal(o.averages[0].weight.value,80);assert.equal(o.averages[1].weight.value,82);assert.equal(o.averages[0].fat.count,2);assert.equal(P.composition(C.blank(),end).latestPair,null);
});
test('sync monitor distinguishes missing measurements, manual imports, pause and successful Health Connect pull',()=>{
 const s=C.blank(),now=Date.parse(end+'T12:00:00Z');s.renphoWeights=[row(0,'kg',80)];s.imports=[{name:'workouts.csv',at:end+'T10:00:00Z',message:'saved'}];
 const monitor=P.syncMonitor(s,end,{healthConnected:true,auto:true,healthLast:end+'T10:00:00Z',garminConnected:false},now);
 const rr=monitor.find(x=>x.name==='RENPHO');assert.equal(rr.status,'Check records');assert.equal(rr.pull,end+'T10:00:00Z');assert.equal(rr.detailDate,null);assert.equal(monitor.find(x=>x.name==='TrainingPeaks').manual,end+'T10:00:00Z');assert.equal(monitor.find(x=>x.name==='Garmin').status,'Not connected');
 assert.equal(P.syncMonitor(s,end,{healthConnected:true,auto:false},now).find(x=>x.name==='RENPHO').status,'Paused');
});
test('weekly report compares completed days and excludes unconfirmed nutrition from averages',()=>{
 const s=C.blank();s.nutrition=[{date:d(1),complete:true,kcal:2400,protein:120,carbs:300},{date:d(2),complete:false,kcal:300,protein:20,carbs:20},{date:d(0),complete:true,kcal:9999}];s.renphoWeights=[row(1,'kg',80)];s.renphoBodyFat=[row(1,'fat',20),row(2,'fat',21),row(3,'fat',22)];s.garminDays=[{date:d(1),sleepHours:7.5}];s.workouts=[{date:d(1),type:'Bike',hours:4,planned:2},{date:d(0),type:'Bike',hours:4,planned:4}];s.circuitSessions=[{at:d(1)+'T00:00:00Z',seconds:600,entries:[]}];
 const snapshot=JSON.stringify(s),r=P.extendedReview(s,s.workouts,end);assert.equal(r.current.completeDays,1);assert.equal(r.current.energy.value,2400);assert.equal(r.current.foodDays,2);assert.equal(r.current.plannedHours,2);assert.equal(r.current.credited,2);assert.equal(r.current.fat,21);assert.equal(r.current.sleep,7.5);assert.equal(r.current.circuits,1);assert.equal(r.current.circuitMinutes,10);assert.equal(r.prior.energy.value,null);assert.equal(JSON.stringify(s),snapshot);
});
test('advisory and endurance tracker use recorded evidence, not target estimates or fabricated metrics',()=>{
 const s=C.blank();const w=[{date:d(1),type:'Bike',distance:80000,hours:3},{date:d(30),type:'Bike',distance:60000,hours:2},{date:d(-1),type:'Bike',distance:200000,hours:8}],r=G.race(w,[],end,C.raceGoals());const a=P.enduranceProgress(w,end,r).find(x=>x.sport==='Bike');assert.equal(a.recentKm,80);assert.equal(a.priorKm,60);assert.equal(a.sessions,1);assert.equal(P.enduranceProgress([],end,G.race([],[],end,C.raceGoals()))[0].recentKm,null);
 const prompts=P.advisor(s,[],end,G.race([],[],end,C.raceGoals()));assert.ok(prompts.some(x=>x.title==='Nutrition log coverage'));assert.ok(prompts.some(x=>x.title==='RENPHO data gap'));assert.ok(prompts.some(x=>x.title==='Race estimate evidence'));
});
test('retired OCR and scan interface are not packaged or pre-cached',()=>{
 const app=fs.readFileSync('app.js','utf8'),html=fs.readFileSync('index.html','utf8'),sw=fs.readFileSync('sw.js','utf8'),gradle=fs.readFileSync('android/app/build.gradle.kts','utf8');assert.doesNotMatch(app,/Tanita|tanitaPhoto|scanForm/);assert.doesNotMatch(html,/tanita\.js/);assert.doesNotMatch(sw,/tanita\.js|\/ocr\/|\/pdf\//);assert.match(gradle,/exclude\("tanita\.js", "ocr\/\*\*", "pdf\/\*\*"\)/);assert.match(gradle,/versionCode = 131/);
});
