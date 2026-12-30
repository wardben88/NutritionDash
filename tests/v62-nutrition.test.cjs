'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const C=require('../core.js'),G=require('../garmin.js'),P=require('../progress.js'),S=require('../android/app/src/main/assets-overlay/android-sync-core.js');
const day='2026-12-27',yesterday='2026-12-26',oldDay='2026-12-25',provider=S.NUTRITION_PROVIDER,source=S.NUTRITION_SOURCE;
const row=(date,kcal,extras={})=>({date,kcal,protein:125,carbs:260,fat:50,fiber:null,sodium:null,source,...extras});
const old=(date,kcal,complete)=>row(date,kcal,{source:'Cronometer · Health Connect',complete});
const snap=(rows,stamp=1,extra={})=>({health:{fetchedAt:'2026-12-27T0'+stamp+':00:00Z',nutritionProvider:provider,nutrition:rows,...extra}});
const merge=(state,snapshot)=>S.mergeNative(state,snapshot,day,C,G);
test('only MyNetDiary from the approved package enters new nutrition, archived imports kept',()=>{
 const prev=C.blank();prev.nutrition=[old(oldDay,2150,true),old(yesterday,1500,false),old(day,500,false)];
 const current=merge(prev,snap([row(oldDay,999),row(yesterday,999),row(day,1300,{potassium:1500,vitaminD:400,sodium:1200}),row('2026-12-24',333,{source:'Untrusted tracker'})])).next;
 assert.equal(current.nutrition.length,3);
 assert.deepEqual(current.nutrition[0],prev.nutrition[0]);
 assert.deepEqual(current.nutrition[1],prev.nutrition[1]);
 assert.equal(current.nutrition[2].source,source);assert.equal(current.nutrition[2].kcal,1300);
 assert.equal(current.nutrition[2].potassium,1500);assert.equal(current.nutrition[2].vitaminD,400);
 assert.equal(current.nutrition[2].complete,false);assert.equal(prev.nutrition[2].kcal,500);
 assert.deepEqual(C.validBackup(JSON.parse(JSON.stringify(current))).nutrition,current.nutrition);
});
test('old cached nutrition or mismatched package cannot be mistaken for a MyNetDiary record',()=>{
 const prev=C.blank();
 const a=merge(prev,snap([row(day,1000)],1,{nutritionProvider:'com.cronometer'})).next;
 assert.deepEqual(a.nutrition,[]);
 const b=merge(a,{health:{fetchedAt:'2026-12-27T02:00:00Z',nutrition:[row(day,2000,{source:'Cronometer · Health Connect'})]}}).next;
 assert.deepEqual(b.nutrition,[]);
 assert.deepEqual(merge(b,snap([row(day,2000,{source:'Other'})],3)).next.nutrition,[]);
});
test('repeated pulls do not add food twice; user-confirmed completeness persists only for unchanged totals',()=>{
 const a=merge(C.blank(),snap([row(day,1800,{sodium:1700})])).next;
 a.nutrition[0].complete=true;
 const b=merge(a,snap([row(day,1800,{sodium:1700})],2)).next;
 assert.equal(b.nutrition.length,1);assert.equal(b.nutrition[0].complete,true);
 const c=merge(b,snap([row(day,2000,{sodium:1800})],3)).next;
 assert.equal(c.nutrition.length,1);assert.equal(c.nutrition[0].kcal,2000);assert.equal(c.nutrition[0].complete,false);
 assert.equal(merge(c,snap([row(day,2000,{sodium:1800})],3)).changed,false);
 // Conflicting duplicate daily totals or absent data don't erase the last good log.
 const d=merge(c,snap([row(day,1),row(day,2)],4)).next;
 assert.deepEqual(d.nutrition,c.nutrition);
 const e=merge(d,snap([],5)).next;
 assert.deepEqual(e.nutrition,c.nutrition);
});
test('completed historical imports remain intact and old provider does not count as currently synced',()=>{
 const prev=C.blank();prev.nutrition=[old(day,2400,true)];
 const next=merge(prev,snap([row(day,1000)])).next;
 assert.deepEqual(next.nutrition,prev.nutrition);
 const status=P.syncMonitor(next,day,{healthConnected:true,auto:true,healthLast:day+'T02:00:00Z'},Date.parse(day+'T02:00:00Z')).find(x=>x.name==='MyNetDiary');
 assert.equal(status.date,null);assert.equal(status.status,'Check records');
});
test('nutrition UI removes upload control and includes a real diary action',()=>{
 const main={innerHTML:'',addEventListener(){}},nodes=new Map([['#main',main]]);
 const fake=()=>({addEventListener(){},classList:{toggle(){}},setAttribute(){}});
 for(const id of ['#nav','#install','#toast'])nodes.set(id,fake());
 const state=C.blank(),date=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 state.nutrition=[row(date,2000,{complete:false})];
 let saved=JSON.stringify(state);
 const ctx=vm.createContext({console,Intl,Date,structuredClone,confirm:()=>true,localStorage:{getItem:k=>k==='fitness-dashboard-v1'?saved:null,setItem:(k,v)=>{if(k==='fitness-dashboard-v1')saved=v},removeItem(){}},document:{querySelector:s=>nodes.get(s)||null,querySelectorAll:()=>[],getElementById:()=>null,addEventListener(){}},window:{addEventListener(){},scrollTo(){}},location:{hash:''},navigator:{},requestAnimationFrame:()=>{},setTimeout:()=>0,clearTimeout(){},setInterval:()=>0,clearInterval(){}});
 for(const f of ['core.js','garmin.js','progress.js','coach.js','training-calendar.js','circuit.js','nutrition-coach.js','app.js'])vm.runInContext(fs.readFileSync(f,'utf8'),ctx,{filename:f});
 vm.runInContext("go('data')",ctx);assert.match(main.innerHTML,/MyNetDiary nutrition sync/);assert.doesNotMatch(main.innerHTML,/Cronometer|id="nutrition"|dailysummary/);
 vm.runInContext("go('nutrition')",ctx);assert.match(main.innerHTML,/Mark complete/);assert.match(main.innerHTML,/MyNetDiary/);
 vm.runInContext('toggleDiary('+JSON.stringify(date)+')',ctx);assert.equal(JSON.parse(saved).nutrition[0].complete,true);assert.match(main.innerHTML,/Reopen/);
 vm.runInContext('toggleDiary('+JSON.stringify(date)+')',ctx);assert.equal(JSON.parse(saved).nutrition[0].complete,false);
});
test('native reader filters data origin and tags correct nutrition provider; active Cronometer code gone',()=>{
 const native=fs.readFileSync('android/app/src/main/java/com/averagedadtris/fitness/HealthReader.kt','utf8'),app=fs.readFileSync('app.js','utf8'),js=fs.readFileSync('android/app/src/main/assets-overlay/android-sync.js','utf8'),html=fs.readFileSync('index.html','utf8');
 assert.match(native,/com\.fourtechnologies\.mynetdiary\.ad/);
 assert.match(native,/setOf\(DataOrigin\(MYNETDIARY\)\)/);
 assert.match(native,/dataOrigin\.packageName == MYNETDIARY/);
 assert.doesNotMatch(native,/com\.cronometer|Cronometer/);
 assert.doesNotMatch(app,/Cronometer|dailysummary/);
 assert.doesNotMatch(js,/Cronometer/);
 assert.match(html,/V12\.0/);
});
