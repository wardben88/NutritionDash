const test=require('node:test'),assert=require('node:assert/strict'),C=require('../core'),Coach=require('../coach'),P=require('../progress'),G=require('../garmin'),fs=require('node:fs');
const end='2026-12-31';
const goodCheck={date:end,sleep:'good',fatigue:'low',soreness:'none',stress:'low',pain:'none',illness:'well'};
function mock(over={}){
 return {recovery:{kind:'good',check:goodCheck,available:3,signals:[],...over},a:{today:{known:true,entries:[{type:'Bike',planned:1.5}]}},guidance:{reason:'Follow your plan',completed:false}};
}
test('advice-only readiness refuses to push without evidence or with illness',()=>{
 assert.equal(Coach.personalReadiness(mock()).title,'Ready to push');
 assert.equal(Coach.personalReadiness(mock({check:null})).kind,'neutral');
 assert.equal(Coach.personalReadiness(mock({available:2})).kind,'neutral');
 assert.equal(Coach.personalReadiness(mock({check:{...goodCheck,illness:'unwell'}})).title,'Prioritise recovery');
 assert.equal(Coach.personalReadiness(mock({kind:'caution',signals:[{flag:true}]})).title,'Maintain');
 const rest=mock();rest.a.today.rest=true;assert.equal(Coach.personalReadiness(rest).title,'Planned recovery');
 const done=mock();done.guidance.completed=true;assert.equal(Coach.personalReadiness(done).title,'Recover after training');
});
test('weight forecast needs a stable trend, does not extrapolate beyond 56 days',()=>{
 assert.equal(Coach.personalWeight({recent:84,goal:82,change:-.4,kind:'good'},end).eta,'2027-02-04');
 assert.equal(Coach.personalWeight({recent:91,goal:82,change:-.4,kind:'good'},end).eta,null);
 assert.equal(Coach.personalWeight({recent:84,goal:82,change:-1.4,kind:'caution'},end).eta,null);
 assert.equal(Coach.personalWeight({last:{kg:85},goal:82,change:null,kind:'neutral'},end).eta,null);
});
test('race target is distinct from illustrative benchmark; no fabricated missing split',()=>{
 const r=G.race([],[],end,C.raceGoals(), 'auto'),m=Coach.personalRace(r,[],end);
 assert.equal(m.finish,null);assert.equal(m.delta,null);assert.equal(m.target,780);assert.equal(m.benchmark.reduce((a,b)=>a+b,0),765);
 assert.equal(m.kind,'neutral');assert.equal(m.range,null);
});
test('completed calendar week excludes current week and tracks explicit rest days separately',()=>{
 const s=C.blank();s.planDays=Coach.parsePlan('WorkoutDay,WorkoutType,Title,PlannedDuration\n2026-12-21,Day Off,Rest,0','2026-12-21','2026-12-27').days;
 const w=Coach.personalWeek(s,[],end);assert.equal(w.from,'2026-12-21');assert.equal(w.to,'2026-12-27');assert.equal(w.rest,1);assert.equal(w.ratio,null);
 assert.equal(w.hours,null);
});
test('source archive and preview are isolated from operational health data',()=>{
 const code=fs.readFileSync('app.js','utf8');assert.match(code,/localStorage.setItem\('fitness-dashboard-v14-archive-v1',saved\)/);
 const preview=code.slice(code.indexOf('function v15Preview'),code.indexOf('function v15Settings'));
 assert.match(preview,/Illustrative data only/);assert.doesNotMatch(preview,/save\(|state\.|localStorage/);
});
