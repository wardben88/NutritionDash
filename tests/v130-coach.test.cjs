'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const C=require('../core'),P=require('../progress'),A=require('../coach');
const end='2027-05-01',d=n=>C.fromDay(C.day(end)+n);
const wellness=Array.from({length:30},(_,i)=>({date:d(-i),restingHr:i<3?55:50,hrv:60,sleepHours:i<3?7:8,battery:i===0?0:null,stress:21}));
test('personal ranges exclude recent readings, preserve zero battery and leave unavailable data unknown',()=>{
 const r=P.healthMonitor([...wellness,{date:d(1),restingHr:100}],end);
 const hr=r.find(x=>x.key==='restingHr');assert.deepEqual(hr.range,[50,50]);assert.equal(hr.current,55);assert.equal(hr.status,'Above usual range');
 const b=r.find(x=>x.key==='battery');assert.equal(b.value,0);assert.equal(b.range,null);
 const load=r.find(x=>x.key==='load');assert.equal(load.value,null);assert.equal(load.status,'Not received');
 assert.ok(load.history.every(x=>x.value===null));assert.equal(hr.history.length,14);
});
test('sleep review only calculates from sufficient recorded nights and chosen goal',()=>{
 const x=P.sleepReview(wellness,end,{hours:8,wake:'06:15'});assert.equal(x.count,7);assert.equal(x.shortfall,3);assert.equal(x.bedtime,'22:15');assert.equal(x.latest,7);
 const missing=P.sleepReview(wellness.slice(1,4),end,{hours:8,wake:'bogus'});assert.equal(missing.latest,null);assert.equal(missing.mean,null);assert.equal(missing.shortfall,null);assert.equal(missing.bedtime,null);
});
test('cardio history excludes current day and compares only recorded weeks and complete TSS',()=>{
 const a=Array.from({length:8},(_,i)=>[{date:d(-1-7*i),type:'Bike',hours:i===0?3:2,tss:50},{date:d(-2-7*i),type:'Run',hours:1,tss:i===0?null:40}]).flat();
 const x=P.cardioTrend([...a,{date:end,type:'Run',hours:20,tss:500}],end);
 assert.equal(x.recent.hours,4);assert.equal(x.baseline,3);assert.equal(x.ratio,4/3);assert.equal(x.tssRatio,null);assert.equal(x.weeks.length,8);
 assert.equal(P.cardioTrend([],end).recent.hours,null);assert.equal(P.cardioTrend([],end).ratio,null);
});
test('performance records use whole recordings; trends need three valid sessions in both windows',()=>{
 const a=[{date:d(-1),type:'Bike',hours:3,distance:110000,power:180},{date:d(-40),type:'Bike',hours:2,distance:75000,power:160}];
 const r=P.performanceRecords(a,end).find(x=>x.sport==='Bike'&&x.kind==='distance');assert.equal(r.best.value,110);assert.ok(r.newBest);
 assert.equal(P.disciplineTrend(a,end).find(x=>x.sport==='Bike').usable,false);
 const row=(date,power)=>({date,type:'Bike',hours:1,distance:33000,power});
 const b=[-1,-2,-3].map(i=>row(d(i),180)).concat([-30,-31,-32].map(i=>row(d(i),160)));
 const v=P.disciplineTrend(b,end).find(x=>x.sport==='Bike');assert.equal(v.usable,true);assert.equal(v.change,12.5);
});
test('food quality only compares complete logs with reported nutrient values and a suitable adult profile',()=>{
 const s=C.blank();s.nutritionCoach.smartProfile.age=38;s.nutritionCoach.smartProfile.sex='male';
 s.nutrition=Array.from({length:14},(_,i)=>({date:d(-i-1),complete:i<11,kcal:2500,fiber:24,calcium:i<9?800:null,iron:10,magnesium:0}));
 const x=P.nutrientReview(s,end);assert.equal(x.days,11);assert.equal(x.items[0].mean,24);assert.equal(x.items[0].below,true);assert.equal(x.items[1].mean,null);assert.equal(x.items[3].mean,null);
 s.nutritionCoach.smartProfile.sex=null;assert.equal(P.nutrientReview(s,end).items[0].reference,null);
});
test('temporary illness is not overridden by a normal baseline; travel does not change stored workouts',()=>{
 const s=C.blank();s.activityStatus={mode:'illness',from:d(-1),until:d(2)};
 const r=A.combinedRecovery(s,end,P.recovery(wellness,[],end,s));assert.equal(r.kind,'caution');assert.match(r.advice.actions.join(' '),/illness|unwell/i);
 assert.equal(A.activeStatus(s,d(3)),null);assert.doesNotThrow(()=>C.validBackup(s));
 s.activityStatus={mode:'travel',from:d(-1),until:d(2)};assert.equal(A.activeStatus(s,end).health,false);assert.deepEqual(s.workouts,[]);
 assert.throws(()=>C.validBackup({...s,activityStatus:{mode:'travel',from:end,until:d(31)}}),/Invalid activity status/);
});
test('sleep preferences remain optional and are validated in backup',()=>{
 const s=C.blank();assert.doesNotThrow(()=>C.validBackup(s));s.sleepSettings={hours:8,wake:'06:00'};assert.doesNotThrow(()=>C.validBackup(s));
 assert.throws(()=>C.validBackup({...s,sleepSettings:{hours:2,wake:'25:00'}}),/sleep preferences/);
});
test('liquid fills use actual values and support system reduced motion',()=>{
 const app=fs.readFileSync('app.js','utf8'),css=fs.readFileSync('style.css','utf8');
 assert.match(app,/100\*sleep.value\/currentSleep\(\).goal/);assert.match(app,/prefers-reduced-motion: reduce/);assert.match(css,/v13-pour/);assert.match(css,/v13-sheen/);assert.match(css,/\[data-motion="off"\]/);
 assert.match(fs.readFileSync('midnight.css','utf8'),/#nav button.active \.flow-icon/);assert.doesNotMatch(app,/nav.style.setProperty\('--nav-position'/);
});
