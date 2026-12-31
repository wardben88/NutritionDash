/* Pure parsing, validation and merge routines; also usable from Node tests. */
(function(root){
const iso=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const num=v=>v===null||v===undefined||String(v).trim()===''?null:Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
function csv(txt){let rows=[],row=[],field='',quoted=false;txt=txt.replace(/^\ufeff/,'');for(let i=0;i<txt.length;i++){let c=txt[i];if(quoted){if(c==='"'&&txt[i+1]==='"'){field+='"';i++}else if(c==='"')quoted=false;else field+=c}else if(c==='"'&&field==='')quoted=true;else if(c===','){row.push(field);field=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&txt[i+1]==='\n')i++;row.push(field);if(row.some(x=>x.trim()))rows.push(row);row=[];field=''}else field+=c}if(quoted)throw Error('Unclosed CSV quote');row.push(field);if(row.some(x=>x.trim()))rows.push(row);if(rows.length<2)throw Error('No data rows found');let heads=rows.shift().map(x=>x.trim());return {heads,rows:rows.map(r=>r.length===heads.length?Object.fromEntries(heads.map((h,i)=>[h,r[i]])):null)}}
// Optional V3 fields are additive; the legacy fingerprint remains unchanged.
const WORKOUT_NUM={maxPower:'PowerMax',energy:'Energy',velocity:'VelocityAverage',cadence:'CadenceAverage',rpe:'Rpe',feeling:'Feeling'};
for(let i=1;i<=10;i++){WORKOUT_NUM['hrZone'+i]='HRZone'+i+'Minutes';WORKOUT_NUM['powerZone'+i]='PWRZone'+i+'Minutes'}
const WORKOUT_TEXT={description:'WorkoutDescription',coachComments:'CoachComments',athleteComments:'AthleteComments'};
const NUTRIENTS=[
 ['fiber','Fibre','g','Fiber (g)'],['sodium','Sodium','mg','Sodium (mg)'],['water','Logged water','g','Water (g)'],['potassium','Potassium','mg','Potassium (mg)'],['magnesium','Magnesium','mg','Magnesium (mg)'],['calcium','Calcium','mg','Calcium (mg)'],['iron','Iron','mg','Iron (mg)'],['vitaminD','Vitamin D','IU','Vitamin D (IU)'],['caffeine','Caffeine','mg','Caffeine (mg)'],['omega3','Omega-3','g','Omega-3 (g)'],['vitaminC','Vitamin C','mg','Vitamin C (mg)'],['b12','Vitamin B12','µg','B12 (Cobalamin) (µg)'],['folate','Folate','µg','Folate (µg)'],['zinc','Zinc','mg','Zinc (mg)'],['saturatedFat','Saturated fat','g','Saturated (g)'],['addedSugar','Added sugar','g','Added Sugars (g)']
];
const enrich=(old,newRow)=>({...old,...Object.fromEntries(Object.entries(newRow).filter(([,v])=>v!==null&&v!==undefined&&v!==''))});
function workouts(txt){let {heads,rows}=csv(txt);if(!['WorkoutDay','WorkoutType','TimeTotalInHours'].every(x=>heads.includes(x)))throw Error('Not a TrainingPeaks workouts.csv export');let bad=0,out=[];for(const r of rows){if(!r||!iso(r.WorkoutDay)||!r.WorkoutType){bad++;continue}let w={date:r.WorkoutDay,type:r.WorkoutType.trim(),title:(r.Title||'').trim(),hours:num(r.TimeTotalInHours),planned:num(r.PlannedDuration),distance:num(r.DistanceInMeters),plannedDistance:num(r.PlannedDistanceInMeters),tss:num(r.TSS),intensity:num(r.IF),power:num(r.PowerAverage),hr:num(r.HeartRateAverage),maxHr:num(r.HeartRateMax),source:'TrainingPeaks'};for(let [k,h] of Object.entries(WORKOUT_NUM)){let v=num(r[h]);if(v!==null)w[k]=v}for(let [k,h] of Object.entries(WORKOUT_TEXT)){if(r[h]?.trim())w[k]=r[h].trim()}out.push(w)}return {out,bad}}
const blank=()=>({version:1,workouts:[],nutrition:[],weights:[],scans:[],targets:{kcal:null,protein:null,carbs:null,fat:null},nutritionCoach:defaultNutritionCoach(),imports:[],benchmarks:[]});
const key=w=>JSON.stringify([w.date,w.type,w.title]);
const fingerprint=w=>JSON.stringify([w.date,w.type,w.title,w.hours,w.planned,w.distance,w.plannedDistance,w.tss,w.intensity,w.power,w.hr]);
function mergeWorkouts(existing,incoming){let out=[...existing],added=0,updated=0,duplicates=0,ambiguous=0;let groups=new Map;for(let w of incoming){let k=key(w);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(w)}for(let [k,ws] of groups){let old=out.filter(w=>key(w)===k);let seen=new Set;for(let w of ws){if(seen.has(fingerprint(w))){duplicates++;continue}seen.add(fingerprint(w));let exact=out.find(x=>fingerprint(x)===fingerprint(w));if(exact){let enriched=enrich(exact,w);if(JSON.stringify(enriched)!==JSON.stringify(exact)){out[out.indexOf(exact)]=enriched;updated++}else duplicates++;continue}let candidate=old.length===1&&ws.length===1?old[0]:null;
// Update a planned record only when the single matching actual session arrives, or enrich a matching actual record with the same duration/distance.
if(candidate&&candidate.hours>0&&!(w.hours>0)&&w.planned===candidate.planned){duplicates++;continue}if(candidate&&!(candidate.hours>0)&&!(w.hours>0)&&w.planned>0&&candidate.planned>0){out[out.indexOf(candidate)]=enrich(candidate,w);updated++;continue}if(candidate&&((!(candidate.hours>0)&&w.hours>0)||(candidate.hours>0&&w.hours===candidate.hours&&w.distance===candidate.distance))){out[out.indexOf(candidate)]={...candidate,...Object.fromEntries(Object.entries(w).filter(([,v])=>v!==null))};updated++}else{if(old.length&&ws.length===1)ambiguous++;out.push(w);added++}}}return {out,added,updated,duplicates,ambiguous}}
// V5.8: compatibility with v1 backups; discard retired scan measurements and their import metadata.
function removeRetiredScans(b){
 b.scans=[];
 b.weights=b.weights.filter(r=>!/tanita|body scan/i.test(String(r.source||'')));
 b.imports=b.imports.filter(r=>!/^tanita\b/i.test(r.name));
 return b;
}
// V6 plan snapshots cover explicit dates and do not replace historical activity records.
function validPlanDays(rows){
 if(!Array.isArray(rows)||rows.length>4000)throw Error('Invalid plan days');
 const seen=new Set(),text=(x,n)=>typeof x==='string'&&x.length<=n,number=(v,max)=>v===null||typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max;
 for(const d of rows){
  if(!d||!iso(d.date)||seen.has(d.date)||!['TrainingPeaks plan import','TrainingPeaks calendar subscription'].includes(d.source)||typeof d.at!=='string'||!Number.isFinite(Date.parse(d.at))||!Array.isArray(d.entries)||d.entries.length>30)throw Error('Invalid plan day');
  seen.add(d.date);
  for(const e of d.entries)if(!e||!text(e.type,100)||!e.type.trim()||!text(e.title,300)||!text(e.description,12000)||!text(e.coachComments,12000)||!number(e.planned,24)||!number(e.plannedDistance,1000000)||!(e.planned>0||e.plannedDistance>0||e.type==='Day Off'||d.source==='TrainingPeaks calendar subscription'))throw Error('Invalid planned session');
 }
 return rows;
}
// Optional V7.1 settings live inside the existing v1 backup and do not rewrite logs.
const defaultSmartProfile=()=>({enabled:true,age:null,height:null,sex:null,activity:"mostly-sitting",weight:null});
const defaultNutritionCoach=()=>({weightGoal:82,bodyFatGoal:12,lossRate:.4,adaptive:true,fuelPriority:true,weekly:true,approved:false,smartProfile:defaultSmartProfile(),profiles:Array.from({length:4},()=>({kcal:null,protein:null,carbs:null,fat:null}))});
function validNutritionCoach(v){
 if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Invalid nutrition coach settings');
 const inRange=(x,lo,hi)=>x===null||typeof x==='number'&&Number.isFinite(x)&&x>=lo&&x<=hi;
 if(!inRange(v.weightGoal,30,300)||!inRange(v.bodyFatGoal,3,70)||!inRange(v.lossRate,0,1)||v.lossRate===null||!['adaptive','fuelPriority','weekly','approved'].every(k=>typeof v[k]==='boolean')||!Array.isArray(v.profiles)||v.profiles.length!==4)throw Error('Invalid nutrition coach goals');
 if(v.smartProfile!==undefined){
  const p=v.smartProfile;
  if(!p||Array.isArray(p)||typeof p.enabled!=='boolean'||!inRange(p.age,19,78)||!inRange(p.height,120,230)||![null,'male','female'].includes(p.sex)||!['mostly-sitting','some-walking','mostly-standing'].includes(p.activity)||!inRange(p.weight,35,250))throw Error('Check smart target profile details');
 }
 const fields=['kcal','protein','carbs','fat'],limits=[[1,15000],[1,600],[1,2000],[1,700]];
 for(const t of v.profiles){
  if(!t||!fields.every((k,i)=>inRange(t[k],...limits[i])))throw Error('Invalid nutrition profile');
  const filled=fields.filter(k=>t[k]!==null).length;
  if(filled&&filled!==4)throw Error('Enter all four daily targets or leave the profile blank');
 }
 // A greater load may never select a lower target than a previously configured profile.
 for(let i=0;i<4;i++)for(let j=i+1;j<4;j++)for(const k of fields)if(v.profiles[i][k]!=null&&v.profiles[j][k]!=null&&v.profiles[j][k]<v.profiles[i][k])throw Error('Higher-load profiles must not reduce energy or macros');
 return v;
}
function validBackup(b){if(!b||b.version!==1)throw Error('Unsupported backup version');for(let k of ['workouts','nutrition','weights','imports'])if(!Array.isArray(b[k]))throw Error('Missing '+k);const numeric=(v,nullable=true)=>nullable&&v===null||typeof v==='number'&&Number.isFinite(v)&&v>=0;const dates=a=>a.every(x=>x&&iso(x.date));for(let k of ['workouts','nutrition','weights'])if(!dates(b[k]))throw Error('Invalid dates in '+k);if(b.benchmarks===undefined)b.benchmarks=[];if(!Array.isArray(b.benchmarks)||!dates(b.benchmarks)||!b.benchmarks.every(x=>BENCH_KEYS.every(k=>x[k]===undefined||x[k]===null||typeof x[k]==='number'&&Number.isFinite(x[k])&&x[k]>0&&x[k]<=LIMITS[k])&&BENCH_KEYS.some(k=>x[k]>0))||new Set(b.benchmarks.map(x=>x.date)).size!==b.benchmarks.length)throw Error('Invalid performance benchmarks');if(!b.workouts.every(x=>(x.maxHr===undefined||numeric(x.maxHr))&&Object.keys(WORKOUT_NUM).every(k=>x[k]===undefined||numeric(x[k]))&&Object.keys(WORKOUT_TEXT).every(k=>x[k]===undefined||typeof x[k]==='string')&&typeof x.type==='string'&&typeof x.title==='string'&&['hours','planned','distance','plannedDistance','tss','intensity','power','hr'].every(k=>numeric(x[k]))))throw Error('Invalid workouts');if(!b.nutrition.every(x=>typeof x.complete==='boolean'&&['kcal','protein','carbs','fat','fiber','sodium'].every(k=>numeric(x[k]))&&NUTRIENTS.every(([k])=>x[k]===undefined||numeric(x[k]))))throw Error('Invalid nutrition');if(!b.weights.every(x=>numeric(x.kg,false)&&x.kg>0))throw Error('Invalid weights');if(!b.targets||!['kcal','protein','carbs','fat'].every(k=>numeric(b.targets[k])))throw Error('Invalid targets');if(!b.imports.every(x=>x&&typeof x.name==='string'&&typeof x.at==='string'&&typeof x.message==='string'))throw Error('Invalid history');for(const [list,key,max] of [['renphoWeights','kg',500],['renphoBodyFat','fat',100]]){
 if(b[list]===undefined)continue;
 if(!Array.isArray(b[list])||!dates(b[list])||new Set(b[list].map(r=>r.date)).size!==b[list].length||!b[list].every(r=>numeric(r[key],false)&&r[key]>0&&(key==='fat'?r[key]<max:r[key]<=max)&&r.source==='RENPHO · Health Connect'&&typeof r.at==='string'&&Number.isFinite(Date.parse(r.at))))throw Error('Invalid RENPHO '+key+' records');
}if(b.nutritionCoach!==undefined)validNutritionCoach(b.nutritionCoach);if(b.planDays!==undefined)validPlanDays(b.planDays);if(b.raceGoals!==undefined)validateRaceGoals(b.raceGoals);if(b.circuitSessions!==undefined)validCircuits(b.circuitSessions);if(b.checkIns!==undefined){
 const a=b.checkIns;if(!Array.isArray(a)||a.length>4000||new Set(a.map(r=>r?.date)).size!==a.length||!a.every(r=>r&&iso(r.date)&&['poor','average','good'].includes(r.sleep)&&['low','moderate','high'].includes(r.fatigue)&&['none','mild','high'].includes(r.soreness)&&['low','moderate','high'].includes(r.stress)))throw Error('Invalid recovery check-ins');
}if(b.checkIns!==undefined&&!b.checkIns.every(x=>['pain','illness','energy','appetite'].every(k=>x[k]===undefined||({pain:['none','mild','significant'],illness:['well','unwell'],energy:['normal','low'],appetite:['normal','high','low']}[k]).includes(x[k]))))throw Error('Invalid check-in details');
if(b.sessionReviews!==undefined){
 const a=b.sessionReviews;
 if(!Array.isArray(a)||a.length>8000||new Set(a.map(x=>x?.date+'|'+x?.sport)).size!==a.length||!a.every(x=>x&&iso(x.date)&&['Swim','Bike','Run','Strength'].includes(x.sport)&&['as-planned','modified','stopped','unsure'].includes(x.execution)&&['easy','moderate','hard','unknown'].includes(x.effort)&&['unknown','comfortable','discomfort'].includes(x.aero)&&['raceSpecific','openWater','brick'].every(k=>typeof x[k]==='boolean')&&typeof x.notes==='string'&&x.notes.length<=500))throw Error('Invalid session reviews');
}
if(b.fuelPractices!==undefined){
 const a=b.fuelPractices,valid=(v,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max;
 if(!Array.isArray(a)||a.length>4000||new Set(a.map(r=>r?.date+'|'+r?.sport)).size!==a.length||!a.every(r=>r&&iso(r.date)&&['Swim','Bike','Run','Brick'].includes(r.sport)&&valid(r.hours,24)&&r.hours>0&&valid(r.gels,100)&&Number.isInteger(r.gels)&&valid(r.mix,100)&&valid(r.water,24000)&&valid(r.carbGel,150)&&valid(r.carbMix,200)&&valid(r.sodiumGel,2000)&&valid(r.sodiumMix,3000)&&valid(r.capacity,10000)&&['planned','comfortable','some symptoms','significant symptoms'].includes(r.tolerance)&&typeof r.heat==='boolean'))throw Error('Invalid race fuel practice records');
}if(b.availability!==undefined){
 const a=b.availability;if(!Array.isArray(a)||a.length>4000||new Set(a.map(x=>x?.date)).size!==a.length||!a.every(x=>x&&iso(x.date)&&Number.isInteger(x.minutes)&&x.minutes>=0&&x.minutes<=1440))throw Error('Invalid personal availability');
}if(b.eventDate!==undefined&&!iso(b.eventDate))throw Error('Invalid event date');if(b.eventMilestones!==undefined&&(!Array.isArray(b.eventMilestones)||new Set(b.eventMilestones).size!==b.eventMilestones.length||!b.eventMilestones.every(x=>['review','fuel','equipment','logistics'].includes(x))))throw Error('Invalid event milestones');if(b.raceChecklist!==undefined&&(!Array.isArray(b.raceChecklist)||new Set(b.raceChecklist).size!==b.raceChecklist.length||!b.raceChecklist.every(x=>['kit','nutrition','travel','bike','plan','sleep'].includes(x))))throw Error('Invalid race checklist');
if(b.fuelPractices!==undefined&&!b.fuelPractices.every(x=>(x.temperature==null||typeof x.temperature==='number'&&Number.isFinite(x.temperature)&&x.temperature>=-10&&x.temperature<=60)&&(x.humidity==null||typeof x.humidity==='number'&&Number.isFinite(x.humidity)&&x.humidity>=0&&x.humidity<=100)&&(x.notes===undefined||typeof x.notes==='string'&&x.notes.length<=500)&&(x.simulation===undefined||typeof x.simulation==='boolean')&&['preKg','postKg','urineMl'].every(k=>x[k]==null||typeof x[k]==='number'&&Number.isFinite(x[k])&&(k==='urineMl'?x[k]>=0&&x[k]<=24000:x[k]>0&&x[k]<=500))))throw Error('Invalid practice details');
if(b.sleepSettings!==undefined&&(!b.sleepSettings||typeof b.sleepSettings!=='object'||!Number.isFinite(b.sleepSettings.hours)||b.sleepSettings.hours<7||b.sleepSettings.hours>10||!(b.sleepSettings.wake===null||typeof b.sleepSettings.wake==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(b.sleepSettings.wake))))throw Error('Invalid sleep preferences');
if(b.activityStatus!==undefined&&b.activityStatus!==null){const x=b.activityStatus;if(!x||!['travel','disrupted','illness','injury','returning'].includes(x.mode)||!iso(x.from)||!iso(x.until)||x.until<x.from||day(x.until)-day(x.from)>30)throw Error('Invalid activity status');}
if(b.coachNotifications!==undefined&&typeof b.coachNotifications!=='boolean')throw Error('Invalid reminder setting');
return removeRetiredScans(b)}
const day=d=>new Date(d+'T00:00:00Z').getTime()/864e5;
const fromDay=n=>new Date(n*864e5).toISOString().slice(0,10);
const week=d=>fromDay(day(d)-(new Date(d+'T00:00:00Z').getUTCDay()+6)%7);
// Performance uses completed workout summaries only. Pace is total recorded duration / total available distance.
const BENCH_KEYS=['ftp','runPace','runHr','easyPace','css'];
const LIMITS={ftp:2500,runPace:1800,runHr:250,easyPace:1800,css:1800};
function parsePace(value){if(value==null||String(value).trim()==='')return null;let m=String(value).trim().match(/^(\d{1,2}):([0-5]\d)$/);if(!m)return NaN;let sec=Number(m[1])*60+Number(m[2]);return sec>0&&sec<=1800?sec:NaN}
function formatPace(sec){if(sec==null||!Number.isFinite(sec)||sec<=0)return '—';let r=Math.round(sec);return Math.floor(r/60)+':'+String(r%60).padStart(2,'0')}
function performance(rows,sport){let a=rows.filter(w=>w.type===sport&&w.hours>0),dist=a.filter(w=>w.distance>0),power=a.filter(w=>w.power>0),hr=a.filter(w=>w.hr>0),pairs=a.filter(w=>w.power>0&&w.hr>0),max=a.filter(w=>w.maxHr>0);const sum=(rs,k)=>rs.reduce((s,w)=>s+w[k],0),avg=(rs,k)=>rs.length?rs.reduce((s,w)=>s+w[k]*w.hours,0)/sum(rs,'hours'):null;
return {sessions:a.length,pace:dist.length?sum(dist,'hours')*3600/sum(dist,'distance')*(sport==='Swim'?100:1000):null,paceCount:dist.length,km:dist.length?sum(dist,'distance')/1000:null,power:avg(power,'power'),powerCount:power.length,hr:avg(hr,'hr'),hrCount:hr.length,maxHr:max.length?Math.max(...max.map(w=>w.maxHr)):null,maxHrCount:max.length,ratio:pairs.length?avg(pairs,'power')/avg(pairs,'hr'):null,ratioCount:pairs.length}}
function performanceWeeks(rows,end,count){let start=day(week(end));return Array.from({length:count},(_,i)=>{let x=start-7*(count-1-i),rs=rows.filter(w=>w.date<=end&&day(week(w.date))===x);return {x,date:fromDay(x),Run:performance(rs,'Run'),Bike:performance(rs,'Bike'),Swim:performance(rs,'Swim')}})}
function latestBenchmark(rows,key,end){return rows.filter(r=>r[key]>0&&(!end||r.date<=end)).sort((a,b)=>a.date.localeCompare(b.date)).at(-1)||null}
function saveBenchmark(rows,entry){if(!iso(entry.date))throw Error('Invalid benchmark date');let old=rows.find(r=>r.date===entry.date),newRow={...(old||{}),date:entry.date};let changed=false;for(let k of BENCH_KEYS){let v=entry[k];if(v===undefined||v===null)continue;if(typeof v!=='number'||!Number.isFinite(v)||v<=0||v>LIMITS[k])throw Error('Invalid '+k);newRow[k]=v;changed=true}if(!changed)throw Error('Enter at least one benchmark');return [...rows.filter(r=>r.date!==entry.date),newRow].sort((a,b)=>a.date.localeCompare(b.date))}
function average(rows,key){let a=rows.filter(x=>Number.isFinite(x[key]));return a.length?{value:a.reduce((s,x)=>s+x[key],0)/a.length,count:a.length}:{value:null,count:0}}
function sportDetails(rows,sport){let a=rows.filter(w=>w.type===sport&&w.hours>0),p=rows.filter(w=>w.type===sport&&w.planned>0),matched=p.filter(w=>w.hours>0),d=a.filter(w=>w.distance>0),sum=(rs,k)=>rs.reduce((s,x)=>s+x[k],0),weighted=k=>{let rs=a.filter(w=>w[k]>0);return {value:rs.length?rs.reduce((s,w)=>s+w[k]*w.hours,0)/sum(rs,'hours'):null,count:rs.length}};return {sessions:a.length,km:d.length?sum(d,'distance')/1000:null,maxKm:d.length?Math.max(...d.map(w=>w.distance))/1000:null,maxHours:a.length?Math.max(...a.map(w=>w.hours)):null,planned:p.length,completed:matched.length,planHours:p.length?sum(p,'planned'):null,actualMatchedHours:matched.length?sum(matched,'hours'):null,plannedKm:p.some(w=>w.plannedDistance>0)?sum(p.filter(w=>w.plannedDistance>0),'plannedDistance')/1000:null,cadence:weighted('cadence'),power:weighted('power'),speed:weighted('velocity'),rpe:average(a,'rpe'),feeling:average(a,'feeling'),maxPower:a.some(w=>w.maxPower>0)?Math.max(...a.filter(w=>w.maxPower>0).map(w=>w.maxPower)):null,tss:a.some(w=>w.tss!=null)?sum(a.filter(w=>w.tss!=null),'tss'):null,ifWarnings:a.filter(w=>w.intensity>1.2).length}}
function zones(rows,sport,kind){let a=rows.filter(w=>w.type===sport&&w.hours>0),keys=Array.from({length:10},(_,i)=>kind+'Zone'+(i+1)),covered=a.filter(w=>keys.some(k=>Number.isFinite(w[k]))),values=keys.map(k=>{let rs=covered.filter(w=>Number.isFinite(w[k]));return {minutes:rs.length?rs.reduce((s,w)=>s+w[k],0):null,count:rs.length}});return {sessions:a.length,covered:covered.length,values,total:values.reduce((s,x)=>s+(x.minutes??0),0)}}
function rollingWeights(rows){const sorted=rows.filter(x=>iso(x.date)).slice().sort((a,b)=>a.date.localeCompare(b.date)),byDate=new Map();let left=0,right=0;for(const w of sorted){if(byDate.has(w.date))continue;const first=fromDay(day(w.date)-6);while(left<sorted.length&&sorted[left].date<first)left++;while(right<sorted.length&&sorted[right].date<=w.date)right++;const a=sorted.slice(left,right);byDate.set(w.date,{date:w.date,kg:average(a,'kg').value,count:a.length})}return rows.map(w=>({...byDate.get(w.date)||{date:w.date,kg:null,count:0}}))}
// Race tracking uses completed training summaries only. It is a pace scenario, not a readiness or finish prediction.
const RACE_LEGS=[{sport:'Swim',km:3.8,minSpeed:0.25,maxSpeed:10},{sport:'Bike',km:180,minSpeed:3,maxSpeed:100},{sport:'Run',km:42.2,minSpeed:1,maxSpeed:30}];
const RACE_GOALS={swim:null,bike:null,run:null,transition:15,finish:null};
function raceGoals(value){return {...RACE_GOALS,...(value||{})}}
function validateRaceGoals(value){
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid race targets');
 for(const k of Object.keys(value))if(!Object.hasOwn(RACE_GOALS,k))throw Error('Unknown race target');
 const g=raceGoals(value);
 for(const [k,v] of Object.entries(g))if(k==='transition'?(!Number.isInteger(v)||v<0||v>180):(v!==null&&(!Number.isInteger(v)||v<=0||v>1440)))throw Error('Invalid '+k+' target');
 return g;
}
function raceEstimate(rows,end,target){
 const goals=raceGoals(target),first=day(end)-55,eligible=rows.filter(w=>w.date<=end&&day(w.date)>=first&&w.hours>0);
 const legs=RACE_LEGS.map(({sport,km,minSpeed,maxSpeed})=>{
  const matching=eligible.filter(w=>w.type===sport&&Number.isFinite(w.distance)&&w.distance>0&&Number.isFinite(w.hours)&&w.hours>0);
  const valid=matching.filter(w=>{const speed=w.distance/1000/w.hours;return speed>=minSpeed&&speed<=maxSpeed});
  const picked=[...valid].sort((a,b)=>b.distance-a.distance||b.date.localeCompare(a.date)).slice(0,1);
  const distance=picked.reduce((a,w)=>a+w.distance/1000,0),hours=picked.reduce((a,w)=>a+w.hours,0),longest=picked[0]?.distance/1000||0;
  const speed=distance>0?distance/hours:null,minutes=speed>0?km/speed*60:null;
  return {sport,km,minutes,speed,pace:minutes==null?null:hours*3600/distance*(sport==='Swim'?.1:1),samples:picked.length,available:valid.length,longest,sessionDate:picked[0]?.date??null,excluded:matching.length-valid.length,limited:valid.length<2||longest<km/3,target:goals[sport.toLowerCase()]};
 });
 const complete=legs.every(l=>l.minutes!==null),limited=legs.some(l=>l.limited);
 return {legs,complete,limited,transition:goals.transition,finish:complete?legs.reduce((a,l)=>a+l.minutes,goals.transition):null,target:goals.finish};
}
function racePlan(rows,end){
 // Exclude today and future sessions; cap each workout's credit at its own plan.
 const first=day(end)-28,p=rows.filter(w=>w.date<end&&day(w.date)>=first&&w.type!=='Day Off'&&Number.isFinite(w.planned)&&w.planned>0);
 const hours=p.reduce((s,w)=>s+w.planned,0),recorded=p.reduce((s,w)=>s+Math.min(w.planned,Number.isFinite(w.hours)&&w.hours>0?w.hours:0),0);
 return {sessions:p.length,matched:p.filter(w=>w.hours>0).length,hours,recorded,ratio:hours>0?recorded/hours:null,assessable:p.length>=3};
}
// Circuit export history: duration belongs to each session, not each movement row.
const CIRCUIT_HEADERS=['Date','Round','Exercise','Target','Status','Resistance','Session duration (sec)'];
const circuitTime=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const circuitInteger=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
const circuitEntryKey=e=>JSON.stringify([e.round,e.exercise]);
function validCircuits(rows){
 if(!Array.isArray(rows)||rows.length>20000)throw Error('Invalid Circuit history');
 const unique=new Set();
 for(const h of rows){
  const cindy=h?.mode==='cindy',roundLimit=cindy?400:3,entryLimit=cindy?1200:51;
  if(!h||!circuitTime(h.at)||unique.has(h.at)||!circuitInteger(h.seconds,0,604800)||
     !(h.planned===null||circuitInteger(h.planned,1,51))||!(h.rounds===null||circuitInteger(h.rounds,1,roundLimit))||(cindy&&(h.planned!==null||h.rounds===null||h.seconds>1200))||
     !Array.isArray(h.entries)||!h.entries.length||h.entries.length>entryLimit||(h.planned!==null&&h.entries.length>h.planned)||(h.rounds!==null&&h.planned!==null&&h.planned!==h.rounds*17))throw Error('Invalid Circuit session');
  unique.add(h.at);const seen=new Set();
  for(const e of h.entries){
   if(!e||!circuitInteger(e.round,1,roundLimit)||(h.rounds!==null&&e.round>h.rounds)||typeof e.exercise!=='string'||!e.exercise.trim()||e.exercise.length>150||typeof e.target!=='string'||e.target.length>120||typeof e.resistance!=='string'||e.resistance.length>120||typeof e.done!=='boolean'||(e.effort!==undefined&&!['easy','moderate','hard'].includes(e.effort))||(e.reps!==undefined&&e.reps!==null&&!circuitInteger(e.reps,0,999))||(e.repsOther!==undefined&&e.repsOther!==null&&!circuitInteger(e.repsOther,0,999))||seen.has(circuitEntryKey(e)))throw Error('Invalid Circuit exercise log');
   seen.add(circuitEntryKey(e));
  }
 }
 return rows;
}
function circuitCsv(txt){
 const {heads,rows}=csv(txt);
 if(!CIRCUIT_HEADERS.every(h=>heads.includes(h)))throw Error('Choose the Circuit workout history CSV');
 if(rows.length>100000)throw Error('Circuit history is too large');
 const sessions=new Map();
 for(const r of rows){
  if(!r||!circuitTime(r.Date)||!r.Round?.trim()||!r['Session duration (sec)']?.trim()||!['Done','Skipped'].includes(r.Status))throw Error('Invalid Circuit CSV row');
  const at=r.Date,seconds=Number(r['Session duration (sec)']),planned=r['Planned exercises']?.trim()?Number(r['Planned exercises']):null,rounds=r['Planned rounds']?.trim()?Number(r['Planned rounds']):null;
  const h=sessions.get(at)||{at,seconds,planned,rounds,entries:[]};
  if(h.seconds!==seconds||h.planned!==planned||h.rounds!==rounds)throw Error('Inconsistent Circuit session duration or plan');
  const e={round:Number(r.Round),exercise:r.Exercise,target:r.Target,resistance:r.Resistance,done:r.Status==='Done'};
  const existing=h.entries.find(x=>circuitEntryKey(x)===circuitEntryKey(e));
  if(existing){if(JSON.stringify(existing)!==JSON.stringify(e))throw Error('Conflicting Circuit entries');}
  else h.entries.push(e);
  sessions.set(at,h);
 }
 const out=[...sessions.values()].sort((a,b)=>a.at.localeCompare(b.at));
 return validCircuits(out);
}
function mergeCircuits(previous,incoming){
 const m=new Map(validCircuits(previous).map(h=>[h.at,h]));let added=0,updated=0,duplicates=0;
 for(const h of validCircuits(incoming)){
  const old=m.get(h.at);
  if(!old){m.set(h.at,h);added++;continue}
  const entries=new Map(old.entries.map(e=>[circuitEntryKey(e),e]));
  for(const e of h.entries){const p=entries.get(circuitEntryKey(e));entries.set(circuitEntryKey(e),p?{...p,...e,resistance:e.resistance||p.resistance}:e)}
  const next={...old,...h,planned:h.planned??old.planned,rounds:h.rounds??old.rounds,entries:[...entries.values()]};
  if(JSON.stringify(next)===JSON.stringify(old)){duplicates++;continue}
  m.set(h.at,next);updated++;
 }
 const out=validCircuits([...m.values()].sort((a,b)=>a.at.localeCompare(b.at)));return {out,added,updated,duplicates};
}
const circuitDayFormat=new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'});
function circuitSummary(rows,end,days){
 const first=day(end)-days+1,localDay=at=>{const parts=circuitDayFormat.formatToParts(new Date(at));const get=t=>parts.find(x=>x.type===t).value;return get('year')+'-'+get('month')+'-'+get('day')};
 const period=rows.filter(h=>{const d=localDay(h.at);return d<=end&&day(d)>=first});
 const actual=period.filter(h=>h.entries.some(e=>e.done||(h.mode==='cindy'&&e.reps>0)));
 return {sessions:actual.length,seconds:actual.reduce((s,h)=>s+h.seconds,0),done:actual.reduce((s,h)=>s+h.entries.filter(e=>e.done).length,0),skipped:period.reduce((s,h)=>s+h.entries.filter(e=>!e.done).length,0),period};
}

const api={defaultSmartProfile,defaultNutritionCoach,validNutritionCoach,validPlanDays,circuitCsv,mergeCircuits,validCircuits,circuitSummary,raceEstimate,racePlan,raceGoals,validateRaceGoals,WORKOUT_NUM,WORKOUT_TEXT,NUTRIENTS,removeRetiredScans,average,sportDetails,zones,rollingWeights,iso,num,csv,workouts,blank,mergeWorkouts,validBackup,day,fromDay,week,performance,performanceWeeks,parsePace,formatPace,latestBenchmark,saveBenchmark,BENCH_KEYS,LIMITS};if(typeof module!=='undefined')module.exports=api;else root.Core=api
})(globalThis);



