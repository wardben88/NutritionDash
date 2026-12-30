'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../core'),P=require('../progress'),A=require('../coach'),N=require('../nutrition-coach');
const end='2026-12-30',day=(n)=>C.fromDay(C.day(end)+n);
const state=()=>{const s=C.blank();s.renphoWeights=Array.from({length:14},(_,i)=>({date:day(-i),kg:90,at:day(-i)+'T00:00:00Z',source:'RENPHO · Health Connect'}));s.nutritionCoach.smartProfile={enabled:true,age:40,height:180,sex:'male',activity:'mostly-sitting',weight:null};s.planDays=A.parsePlan('WorkoutDay,WorkoutType,Title,PlannedDuration,PlannedDistanceInMeters\n'+end+',Run,Steady run,0.8,7000\n'+day(1)+',Day Off,Rest,0,',end,day(1)).days;return s};
const days=Array.from({length:28},(_,i)=>({date:day(-i),sleepHours:8,restingHr:52,hrv:60}));
test('recurring subjective evidence shows actual dates and concerns despite normal Garmin trends',()=>{
 const s=state();s.checkIns=[{date:day(-1),sleep:'poor',fatigue:'low',soreness:'none',stress:'low'},{date:day(-2),sleep:'average',fatigue:'high',soreness:'mild',stress:'high'}];
 const r=A.combinedRecovery(s,end,P.recovery(days,[],end,s));
 assert.equal(r.kind,'caution');assert.match(r.advice.why,/2 difficult check-ins/);assert.match(r.advice.why,/29\/12 \(poor sleep\)/);assert.match(r.advice.why,/28\/12 \(high fatigue, high stress\)/);assert.match(r.advice.meaning,/near your normal range/);assert.match(r.advice.actions.join(' '),/wind down/);assert.match(r.advice.recheck,/tomorrow/);
});
test('measured recovery gives values, not a fabricated Garmin score',()=>{
 const s=state(),r=A.combinedRecovery(s,end,P.recovery(days.map((d,i)=>i<3?{...d,sleepHours:6.5}:d),[],end,s));
 assert.equal(r.kind,'caution');assert.match(r.advice.why,/6\.5 h vs 8\.0 h/);assert.match(r.advice.actions.join(' '),/sleep tonight/);assert.equal(r.readiness,null);
});
test('partial diary with recovery alert gives advice, not under-fuelling diagnosis or inflated category',()=>{
 const s=state();s.checkIns=[{date:end,sleep:'poor',fatigue:'high',soreness:'none',stress:'low'}];s.nutrition=[{date:end,kcal:250,carbs:40,protein:3,fat:3,complete:false}];
 const r=A.combinedRecovery(s,end,P.recovery(days,[],end,s)),p=N.dayPlan(s,[],end,end,r),f=A.fuelAssessment(s,r,p);
 assert.equal(p.tier,1);assert.match(p.reason.join(' '),/Recovery warnings alone/);assert.ok(p.ref.carbs[1]<900);
 assert.equal(f.label,'Fuel recovery');assert.match(f.reason,/still in progress/);assert.match(f.advice.meaning,/does not mean/);assert.match(f.advice.actions.join(' '),/48-min run/);assert.match(f.advice.actions.join(' '),/mark the diary complete only after/);
});
test('incomplete diary alone is neutral; complete low comparison identifies exact macros',()=>{
 const s=state(),r=A.combinedRecovery(s,end,P.recovery(days,[],end,s));s.nutrition=[{date:end,kcal:250,carbs:40,protein:3,fat:3,complete:false}];
 let p=N.dayPlan(s,[],end,end,r),f=A.fuelAssessment(s,r,p);assert.equal(f.kind,'neutral');assert.match(f.advice.meaning,/Partial intake/);
 s.nutrition[0].complete=true;p=N.dayPlan(s,[],end,end,r);f=A.fuelAssessment(s,r,p);assert.equal(f.kind,'caution');assert.match(f.advice.why,/energy, carbohydrate, protein/);assert.match(f.advice.actions.join(' '),/missing food and drinks/);
});
test('four estimated templates use current weight and verified profile, are monotonic and do not change saved records',()=>{
 const s=state(),before=JSON.stringify(s),v=N.suggestedProfiles(s,end);
 assert.ok(v);assert.equal(v.kg,90);assert.equal(v.profiles.length,4);assert.equal(v.weightSource,'recent RENPHO weight');
 assert.equal(JSON.stringify(s),before);assert.equal(s.nutritionCoach.approved,false);
 for(let i=0;i<4;i++){const p=v.profiles[i];assert.equal(p.kcal,4*(p.carbs+p.protein)+9*p.fat);assert.ok(p.fat>0);if(i)for(const k of N.KEYS)assert.ok(p[k]>=v.profiles[i-1][k]);}
 assert.doesNotThrow(()=>C.validNutritionCoach({...s.nutritionCoach,profiles:v.profiles,approved:false}));
 assert.equal(N.suggestedProfiles(C.blank(),end),null);
 s.nutritionCoach.smartProfile.age=null;assert.equal(N.suggestedProfiles(s,end),null);
});
test('load and training and weight warnings give evidence, a next step and a reassessment',()=>{
 const s=C.blank(),t=P.training([],[],end),w=A.weightTrajectory(P.weight([],end),end,'2027-06-13'),l=P.trainingLoad([],end,s);
 for(const a of [A.trainingAdvice(t),A.weightAdvice(w),A.loadAdvice(l)]){assert.ok(a.why);assert.ok(a.meaning);assert.ok(a.actions.length);assert.ok(a.recheck);}
 assert.match(A.weightAdvice(w).why,/0\/7/);
 assert.match(A.trainingAdvice(t).actions.join(' '),/Garmin/);
 assert.match(A.loadAdvice(l).actions.join(' '),/TrainingPeaks/);
});
