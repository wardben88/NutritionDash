'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const C=require('../core.js'),A=require('../coach.js'),N=require('../nutrition-coach.js'),P=require('../progress.js'),S=require('../android/app/src/main/assets-overlay/android-sync-core.js'),G=require('../garmin.js');
const today='2026-12-28',day=(i)=>N.add(today,i),source='RENPHO · Health Connect';
const plan=(state,rows,start=today,end=day(6))=>{state.planDays=A.parsePlan('WorkoutDay,WorkoutType,Title,PlannedDuration,PlannedDistanceInMeters,WorkoutDescription\n'+rows.join('\n'),start,end).days;return state};
function seed(){const s=C.blank();s.renphoWeights=Array.from({length:14},(_,i)=>({date:day(-i-1),kg:90,source,at:day(-i-1)+'T00:00:00Z'}));return s}
const actual=(type,hours)=>({date:today,type,title:type,hours,planned:null,plannedDistance:null,distance:null,tss:null,intensity:null,power:null,hr:null});
const profiles=()=>Array.from({length:4},(_,i)=>({kcal:2600+500*i,protein:150,carbs:310+100*i,fat:90+10*i}));
const report=(s,rows=[],r={kind:'good'})=>N.weekReview(s,rows,today,r);
const compute=(s,rows=[],r={kind:'good'},selected=today)=>N.dayPlan(s,rows,selected,today,r,report(s,rows,r));
test('default goals, safe optional settings, and legacy data survive validation without migration writes',()=>{
 const s=seed(),before=JSON.stringify(s),v=C.defaultNutritionCoach();assert.equal(v.weightGoal,82);assert.equal(v.lossRate,.4);assert.equal(v.adaptive,true);assert.equal(v.fuelPriority,true);assert.equal(v.weekly,true);assert.equal(v.approved,false);assert.equal(N.settings(s).profiles.length,4);assert.equal(JSON.stringify(s),before);
 s.nutritionCoach={...v,bodyFatGoal:12};assert.deepEqual(C.validBackup(JSON.parse(JSON.stringify(s))).nutritionCoach,s.nutritionCoach);
 assert.throws(()=>C.validNutritionCoach({...v,lossRate:3}));assert.throws(()=>C.validNutritionCoach({...v,profiles:[{kcal:10},...v.profiles.slice(1)]}));
});
test('load-sensitive guides scale with plan, never double-count planned plus completed, future day excludes actuals',()=>{
 const s=plan(seed(),[today+',Bike,Endurance ride,1.5,45000,Steady',day(1)+',Bike,Long ride,4,100000,Steady']);
 const p=compute(s,[actual('Bike',1.25)]),q=compute(s,[actual('Bike',2)],{kind:'good'},day(1));assert.equal(p.hours,1.5);assert.equal(p.planned,1.5);assert.equal(p.actual,1.25);assert.equal(p.tier,2);assert.deepEqual(p.sessions[0].fuel.range,[30,60]);assert.deepEqual(p.sessions[0].fuel.total,[45,90]);assert.deepEqual(p.ref.carbs,[540,900]);assert.equal(q.tier,3);assert.equal(q.actual,0);assert.deepEqual(q.sessions[0].fuel.range,[60,90]);assert.equal(p.targets,null);
});
test('unplanned and missing-duration calendar days never are assumed rest',()=>{
 const s=C.blank();assert.equal(compute(s).tier,null);assert.equal(compute(s).ref,null);
 s.planDays=[{date:today,source:'TrainingPeaks calendar subscription',at:today+'T00:00:00Z',entries:[{type:'Bike',title:'Ride',planned:null,plannedDistance:60000,description:'',coachComments:''}]}];
 const p=compute(s);assert.equal(p.tier,null);assert.equal(p.unknown,true);assert.equal(p.targets,null);assert.equal(p.sessions[0].fuel.range,null);
});
test('explicit rest, brick and multiple disciplines adjust without summing plan and actual',()=>{
 const s=plan(seed(),[today+',Day Off,Rest,0,0,',day(1)+',Bike,Ride,1,25000,',day(1)+',Run,Brick run,.5,5000,']);
 assert.equal(N.dayLoad(s,[],today,today).explicitRest,true);
 assert.equal(N.dayLoad(s,[actual('Run',1)],today,today).tier,1);
 const p=compute(s,[],{kind:'good'},day(1));assert.equal(p.hours,1.5);assert.equal(p.sessions.length,2);assert.equal(p.tier,2);
 assert.equal(compute(s).tier,1); // prepares for demanding tomorrow
});
test('full-day agreed profiles switch automatically and are not inflated by logged food or device calories',()=>{
 const s=plan(seed(),[today+',Bike,Endurance ride,1.5,45000,Steady']);s.nutritionCoach={...C.defaultNutritionCoach(),approved:true,profiles:profiles()};
 const p=compute(s,[{...actual('Bike',1.5),energy:900}]);assert.equal(p.targets.kcal,3600);assert.equal(p.targets.carbs,510);assert.equal(p.diary,null);
 s.nutritionCoach.adaptive=false;assert.equal(compute(s).targets,null);
 s.nutritionCoach.adaptive=true;s.nutritionCoach.approved=false;assert.equal(compute(s).targets,null);
 const bad=profiles();bad[2].kcal=100;assert.throws(()=>C.validNutritionCoach({...C.defaultNutritionCoach(),profiles:bad}));
});
test('weekly adjustment only prioritises extra fuel, never reduces food when loss is slow or rapid',()=>{
 const s=plan(seed(),[today+',Run,Easy run,.75,7000,']);s.nutritionCoach={...C.defaultNutritionCoach(),approved:true,profiles:profiles()};
 const base=compute(s);assert.equal(base.tier,1);assert.equal(base.targets.kcal,3100);
 s.renphoWeights=s.renphoWeights.map(w=>({...w,kg:w.date>=day(-7)?88:90}));const p=compute(s);assert.equal(p.review.faster,true);assert.ok(p.targets.kcal>=base.targets.kcal);assert.equal(p.tier,2);
 s.nutritionCoach.weekly=false;assert.equal(compute(s).tier,1);
 s.nutritionCoach.weekly=true;assert.equal(compute(s,[],{kind:'caution'}).tier,2);
});
test('weekly review only includes closed days and complete diary energy; sparse or missing is not zero',()=>{
 const s=seed();s.nutrition=[{date:today,complete:true,kcal:11111},{date:day(-1),complete:false,kcal:1},{date:day(-2),complete:true,kcal:2500}];
 const r=report(s);assert.equal(r.current.complete,1);assert.equal(r.current.energy,2500);assert.equal(r.prior.energy,null);assert.equal(r.lowCoverage,true);assert.equal(r.delta,0);assert.equal(r.protect,false);
 assert.equal(report(C.blank()).delta,null);
});
test('sync merge preserves coach settings and all existing diary content',()=>{
 const s=seed();s.nutritionCoach={...C.defaultNutritionCoach(),bodyFatGoal:12,approved:true,profiles:profiles()};
 s.nutrition=[{date:day(-2),complete:true,kcal:2400,protein:150,carbs:320,fat:65,fiber:null,sodium:null}];
 const snap={health:{fetchedAt:today+'T01:00:00Z',nutritionProvider:S.NUTRITION_PROVIDER,nutrition:[{date:today,kcal:1000,protein:50,carbs:140,fat:20,source:S.NUTRITION_SOURCE}]}};
 const next=S.mergeNative(s,snap,today,C,G).next;assert.deepEqual(next.nutritionCoach,s.nutritionCoach);assert.deepEqual(next.nutrition[0],s.nutrition[0]);
});
test('adaptive module packaged for web and Android and app versions match',()=>{
 assert.match(fs.readFileSync('index.html','utf8'),/nutrition-coach\.js/);
 assert.match(fs.readFileSync('sw.js','utf8'),/nutrition-coach\.js/);
 assert.match(fs.readFileSync('android/app/build.gradle.kts','utf8'),/nutrition-coach\.js/);
 assert.match(fs.readFileSync('android/app/src/main/AndroidManifest.xml','utf8'),/android:label="Fitness Dashboard"/);
});

const smart=(s)=>{s.nutritionCoach.smartProfile={enabled:true,age:40,height:180,sex:'male',activity:'mostly-sitting',weight:null};return s};
test('automatic energy and fat guides use confirmed load and current profile without prescribed deficit',()=>{
 const s=smart(plan(seed(),[today+',Day Off,Rest,0,0,',day(1)+',Bike,Endurance ride,2,50000,',day(2)+',Bike,Long ride,4,100000,']));
 const rest=compute(s),ride=compute(s,[],{kind:'good'},day(1)),long=compute(s,[],{kind:'good'},day(2));
 assert.ok(rest.smart.energy[0]>0);assert.ok(ride.smart.energy[0]>rest.smart.energy[0]);assert.ok(long.smart.energy[0]>ride.smart.energy[0]);assert.ok(long.smart.fat[1]>=ride.smart.fat[1]);
 assert.equal(ride.weightSource,'recent RENPHO weight');assert.equal(ride.targets,null);assert.ok(long.smart.energy[1]>long.smart.energy[0]);
 // Planned and actual ride are the same duration, not two exercise sessions.
 const bike=smart(plan(seed(),[today+',Bike,Ride,2,50000,']));
 assert.deepEqual(compute(bike,[actual('Bike',2)]).smart,compute(bike).smart);
 const first=compute(bike).smart;bike.nutritionCoach.lossRate=.8;bike.nutritionCoach.weightGoal=70;bike.nutritionCoach.bodyFatGoal=10;
 assert.deepEqual(compute(bike).smart,first);
});
test('smart estimates require a valid profile, recent weight/fallback and a confirmed plan',()=>{
 const s=smart(plan(seed(),[today+',Bike,Ride,2,50000,']));
 assert.ok(compute(s).smart);s.renphoWeights=s.renphoWeights.filter(w=>w.date<day(-7));assert.equal(compute(s).smart,null);
 s.nutritionCoach.smartProfile.weight=88;assert.equal(compute(s).weightSource,'manual weight');assert.ok(compute(s).smart);
 s.nutritionCoach.smartProfile.age=null;assert.equal(compute(s).smart,null);s.nutritionCoach.smartProfile.age=40;
 s.nutritionCoach.smartProfile.enabled=false;assert.equal(compute(s).smart,null);s.nutritionCoach.smartProfile.enabled=true;
 s.planDays=[];assert.equal(compute(s).smart,null);
 s.planDays=[{date:today,source:'TrainingPeaks calendar subscription',at:today+'T00:00:00Z',entries:[{type:'Bike',title:'Ride',planned:null,plannedDistance:40000,description:'',coachComments:''}]}];
 assert.equal(compute(s).smart,null);
});
test('manual and agreed profiles take precedence; weekly protection never initiates a calorie cut',()=>{
 const s=smart(plan(seed(),[today+',Run,Easy run,.75,7000,']));
 const before=compute(s).smart;s.renphoWeights=s.renphoWeights.map(w=>({...w,kg:w.date>=day(-7)?88:90}));
 const after=compute(s).smart;assert.ok(after.energy[0]>=before.energy[0]);assert.ok(after.energy[1]>=before.energy[1]);
 s.nutritionCoach.approved=true;s.nutritionCoach.profiles=profiles();assert.ok(compute(s).targets);assert.equal(compute(s).smart,null);
 s.nutritionCoach.adaptive=false;assert.equal(compute(s).smart,null);
});
test('smart profile is backward compatible and preserved in backup/native sync',()=>{
 const s=smart(seed()),profile=s.nutritionCoach.smartProfile;
 assert.deepEqual(C.validBackup(JSON.parse(JSON.stringify(s))).nutritionCoach.smartProfile,profile);
 const next=S.mergeNative(s,{health:{fetchedAt:today+'T01:00:00Z',nutritionProvider:S.NUTRITION_PROVIDER,nutrition:[]}},today,C,G).next;
 assert.deepEqual(next.nutritionCoach.smartProfile,profile);
 assert.throws(()=>C.validNutritionCoach({...s.nutritionCoach,smartProfile:{...profile,age:10}}));
 delete s.nutritionCoach.smartProfile;assert.ok(C.validNutritionCoach(s.nutritionCoach));assert.equal(N.smartProfile(s).enabled,true);assert.equal(N.smartProfile(s).age,null);
});
test('V10.1 local Circuit is never treated as a confirmed light day or snack-sized energy estimate',()=>{
 const s=smart(plan(seed(),[today+',Day Off,Rest,0,0,']));
 s.circuitSessions=[{at:today+'T01:00:00.000Z',seconds:1200,mode:'cindy',planned:null,rounds:1,entries:[{round:1,exercise:'Inverted rows',target:'5',resistance:'',done:true}]}];
 const d=N.dayLoad(s,[],today,today);
 assert.equal(d.explicitRest,false);assert.ok(d.tier>=1);
 assert.equal(compute(s).smart,null);
});
