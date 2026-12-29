/* Garmin exports are parsed locally; never send account credentials or health data. */
(function(root){
const C=typeof module==='object'&&module.exports?require('./core.js'):root.Core;
const fields=[
 ['sleepHours','Sleep','h',0,24,1],['sleepScore','Sleep score','/100',0,100,0],
 ['hrv','Overnight HRV','ms',1,400,0],['restingHr','Resting HR','bpm',1,250,0],
 ['vo2','VO₂ max','ml/kg/min',1,120,1],['runVo2','Running VO₂ max','ml/kg/min',1,120,1],['bikeVo2','Cycling VO₂ max','ml/kg/min',1,120,1],
 ['readiness','Training readiness','/100',0,100,0],['load','Acute training load','',0,100000,0],
 ['recovery','Recovery time','h',0,336,1],['steps','Steps','',0,200000,0],
 ['battery','Body Battery','/100',0,100,0],['stress','Average stress','/100',0,100,0]
];
const norm=s=>String(s??'').toLowerCase().replace(/₂/g,'2').replace(/[^a-z0-9]/g,'');
const scalar=v=>{if(typeof v==='number')return Number.isFinite(v)?v:null;if(typeof v!=='string'||!v.trim())return null;let s=v.trim();if(/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s))s=s.replace(/,/g,'');return /^\d+(\.\d+)?$/.test(s)?Number(s):null};
function metric(k,v){let f=fields.find(x=>x[0]===k);v=scalar(v);return f&&v!==null&&v>=f[3]&&v<=f[4]?v:null}
function day(v,order='dmy'){
 if(typeof v!=='string')return null;
 let m=v.trim().match(/^(\d{4})-(\d\d)-(\d\d)(?:$|[T\s])/),s='';
 if(m)s=m.slice(1,4).join('-');
 else if((m=v.trim().match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})(?:$|\s)/))){s=m[3]+'-'+m[order==='mdy'?1:2].padStart(2,'0')+'-'+m[order==='mdy'?2:1].padStart(2,'0')}
 else if((m=v.trim().match(/^(\d{1,2})[\s-]+([a-z]{3,9})[\s,-]+(\d{4})\b/i))||(m=v.trim().match(/^([a-z]{3,9})[\s-]+(\d{1,2})[\s,-]+(\d{4})\b/i))){let month=String(/^\d/.test(m[1])?m[2]:m[1]).slice(0,3).toLowerCase(),i='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(month);if(i>=0)s=m[3]+'-'+String(i+1).padStart(2,'0')+'-'+String(/^\d/.test(m[1])?m[1]:m[2]).padStart(2,'0')}
 return C.iso(s)?s:null
}
function duration(v,unit){if(typeof v==='string'){let m=v.trim().match(/^(\d+):([0-5]\d)(?::([0-5]\d)(?:\.\d+)?)?$/);if(m)return Number(m[1])+Number(m[2])/60+Number(m[3]||0)/3600;let h=v.trim().match(/^(\d+)\s*h(?:\s*(\d+)\s*m)?$/i);if(h)return +h[1]+ +(h[2]||0)/60}let n=scalar(v);return n===null?null:unit==='seconds'?n/3600:unit==='minutes'?n/60:unit==='hours'?n:null}
const aliases={
 sleepHours:['sleephours','sleepdurationhours','totalsleephours','totalsleep','sleepduration','sleep time','total sleep time'],
 sleepScore:['sleepscore','overallsleepscore'],hrv:['hrvms','overnighthrv','hrv','overnighthrvms','avghrvms','avghrv','averagehrv','lastnightavg'],
 restingHr:['restinghrbpm','restinghr','restingheartrate','restingheartratebpm'],
 vo2:['vo2max','vo2maxmlkgmin','vo2','vo2maxprecisevalue'],runVo2:['runningvo2max','runningvo2maxmlkgmin','runvo2max'],bikeVo2:['cyclingvo2max','cyclingvo2maxmlkgmin','bikevo2max'],
 readiness:['trainingreadiness','trainingreadinessscore'],load:['acutetrainingload','trainingload','acuteload'],
 recovery:['recoveryhours','recoverytimehours','recoverytime','recoverytimeh'],
 steps:['steps','totalsteps','dailysteps'],battery:['bodybattery','bodybatteryend','bodybatterymostrecentvalue'],stress:['averagestress','avgstress','averagestresslevel','stress']
};
function csvMetric(k,v){return metric(k,['sleepHours','recovery'].includes(k)?duration(v,'hours'):v)}
const sport=v=>{let s=String(v||'').toLowerCase();if(/swim/.test(s))return 'Swim';if(/cycling|\bbike\b|biking|bicycle|cyclocross/.test(s))return 'Bike';if(/running|\brun\b|treadmill/.test(s))return 'Run';if(/strength|weight training/.test(s))return 'Strength';if(/walk/.test(s))return 'Walk';return 'Other'};
function distance(v,unit){if(typeof v==='string'){let m=v.trim().match(/^([\d.,]+)\s*(km|kilometers?|mi|miles?|m|meters?|yd|yards?)$/i);if(m){v=m[1];unit=m[2].toLowerCase()}}let x=scalar(v);if(x===null)return null;let multiplier=/^(km|kilometers?)$/.test(unit)?1000:/^(mi|miles?)$/.test(unit)?1609.344:/^(yd|yards?)$/.test(unit)?.9144:1;return x*multiplier}
function activity(date,type,title,hours,dist,hr,power,maxHr,id,stamp){
 if(!date||!type||!Number.isFinite(hours)||hours<=0||hours>168)return null;
 const key=id!=null&&String(id).trim()?'id:'+String(id):JSON.stringify(stamp?[date,stamp,norm(type),title]:[date,norm(type),title,hours,dist]);
 return {date,key,type:sport(type),activityType:String(type).slice(0,120),title:String(title||type).slice(0,300),hours,distance:dist,hr,power,maxHr,source:'Garmin'};
}
function parseCsv(txt,opts={}){
 let {heads,rows}=C.csv(txt),h=heads.map(norm),days=[],activities=[],bad=0;
 const isActivity=h.includes('activitytype')&&(h.includes('time')||h.includes('duration')||h.some(x=>/^duration(seconds|hours|minutes)$/.test(x)));
 for(let r of rows){if(!r){bad++;continue}let q=Object.fromEntries(Object.entries(r).map(([k,v])=>[norm(k),v])),raw=q.date||q.calendardate||q.starttime||q.activitydate;
 let d=day(raw,opts.order);if(!d){bad++;continue}
 if(isActivity){let t=q.activitytype,dist=q.distancekm??q.distancemi??q.distancem??q.distanceyd??q.distance,unit=q.distancekm!=null?'km':q.distancemi!=null?'mi':q.distancem!=null?'m':q.distanceyd!=null?'yd':sport(t)==='Swim'?(opts.swimUnit||'m'):(opts.otherUnit||'km');
 let hours=q.durationseconds!=null?duration(q.durationseconds,'seconds'):q.durationminutes!=null?duration(q.durationminutes,'minutes'):q.durationhours!=null?duration(q.durationhours,'hours'):duration(q.time??q.duration,null);
 let a=activity(d,t,q.title||q.activityname,hours,distance(dist,unit),scalar(q.avghr??q.averagehr??q.avgheartrate),scalar(q.avgpower??q.averagepower??q.avgpowerw),scalar(q.maxhr??q.maxheartrate),q.activityid,raw.includes(':')?raw:'');if(a)activities.push(a);else bad++;continue}
 let entry={date:d};
 for(let [k] of fields){let alias=aliases[k].map(norm).find(x=>Object.hasOwn(q,x)),v=alias?csvMetric(k,q[alias]):null;if(v===null&&opts.report===k){let vkey=['value','average','avg','dailyaverage','score','total'].find(x=>Object.hasOwn(q,x));if(vkey)v=csvMetric(k,q[vkey])}if(v!==null)entry[k]=v}
 if(Object.keys(entry).length>1)days.push(entry);else bad++;
 }
 if(!days.length&&!activities.length)throw Error('No recognised Garmin records. Check date format, report type, and units.');
 return {days,activities,bad}
}
function parseJson(txt,name=''){
 const raw=JSON.parse(txt),days=[],activities=[];let visited=0;
 function walk(o,context='',parentDate=null,depth=0){
 if(!o||typeof o!=='object'||depth>30)return;if(++visited>500000)throw Error('JSON too complex');if(Array.isArray(o)){for(let x of o)walk(x,context,parentDate,depth+1);return}
 const d=day(o.calendarDate||o.summaryDate||o.date||o.startTimeLocal||o.startTimeGMT||o.startDateLocal)||parentDate;
 const ctx=(name+' '+context).toLowerCase(),r={date:d},put=(k,v)=>{let x=metric(k,v);if(x!==null)r[k]=x};
 const atype=o.activityType?.typeKey||o.activityTypeKey||o.activityType;
 if(d&&typeof atype==='string'&&(o.durationInSeconds!==undefined)){
 let a=activity(d,atype,o.activityName||o.name,duration(o.durationInSeconds,'seconds'),scalar(o.distanceInMeters),scalar(o.averageHR??o.avgHr),scalar(o.averagePower??o.avgPower),scalar(o.maxHR??o.maxHr),o.activityId,o.startTimeLocal||o.startTimeGMT);if(a)activities.push(a)
 }
 if(d){
 put('steps',o.totalSteps??o.steps);put('restingHr',o.restingHeartRate??o.restingHr);
 const seconds=scalar(o.sleepTimeSeconds??o.sleepDurationInSeconds??o.sleepDurationSeconds);put('sleepHours',seconds===null?o.sleepHours:seconds/3600);
 put('sleepScore',o.sleepScore??o.sleepScores?.overall?.value??o.sleepScores?.overall?.score);
 put('hrv',o.overnightHrv??o.lastNightAvg??o.averageHrv??o.avgHrv);
 let vo2=o.vo2MaxPreciseValue??o.vo2MaxValue??o.vo2Max;
 put(/cycling|bike/.test(String(o.sport??o.activityType??'').toLowerCase())?'bikeVo2':/running|run/.test(String(o.sport??o.activityType??'').toLowerCase())?'runVo2':'vo2',vo2);
 put('runVo2',o.runVo2Max??o.runningVo2Max);put('bikeVo2',o.cyclingVo2Max??o.bikeVo2Max);
 put('readiness',o.trainingReadinessScore??(/trainingreadiness/.test(ctx)?o.score:null));put('load',o.acuteTrainingLoad??o.acuteLoad);
 put('recovery',o.recoveryTimeInHours??(scalar(o.recoveryTimeInMinutes)!==null?scalar(o.recoveryTimeInMinutes)/60:scalar(o.recoveryTimeInSeconds)!==null?scalar(o.recoveryTimeInSeconds)/3600:null));
 put('battery',o.bodyBatteryMostRecentValue??o.bodyBatteryEnd??o.bodyBatteryEndOfDay);
 put('stress',o.averageStressLevel??o.avgStressLevel);
 if(Object.keys(r).length>1)days.push(r)
 }
 for(let [k,v] of Object.entries(o))if(v&&typeof v==='object')walk(v,k,d,depth+1)
 }
 walk(raw);if(!days.length&&!activities.length)throw Error('No supported records in this JSON file. Other Garmin archive formats may require CSV or manual entry.');return {days,activities,bad:0}
}
function merge(old,items,key){let m=new Map(old.map(x=>[x[key],x]));for(let x of items){let prior=m.get(x[key])||{};m.set(x[key],{...prior,...Object.fromEntries(Object.entries(x).filter(([,v])=>v!==null&&v!==undefined&&v!==''))})}return [...m.values()]}
function valid(b){
 if(b.raceSource!==undefined&&!['auto','trainingpeaks','garmin'].includes(b.raceSource))throw Error('Invalid race source');
 if(b.garminDays!==undefined&&(!Array.isArray(b.garminDays)||new Set(b.garminDays.map(r=>r?.date)).size!==b.garminDays.length||!b.garminDays.every(r=>r&&C.iso(r.date)&&fields.some(([k])=>r[k]!==undefined)&&fields.every(([k])=>r[k]===undefined||(typeof r[k]==='number'&&metric(k,r[k])!==null)))))throw Error('Invalid Garmin daily data');
 if(b.garminActivities!==undefined&&(!Array.isArray(b.garminActivities)||new Set(b.garminActivities.map(r=>r?.key)).size!==b.garminActivities.length||!b.garminActivities.every(r=>r&&C.iso(r.date)&&typeof r.key==='string'&&typeof r.title==='string'&&typeof r.activityType==='string'&&['Swim','Bike','Run','Walk','Strength','Other'].includes(r.type)&&Number.isFinite(r.hours)&&r.hours>0&&r.hours<=168&&['distance','hr','power','maxHr'].every(k=>r[k]==null||typeof r[k]==='number'&&Number.isFinite(r[k])&&r[k]>=0))))throw Error('Invalid Garmin activities');
 return b
}
// A documented unavailable API metric is not a broken connection. A stored value can
// still be shown (e.g. manual import), without claiming a current successful API pull.
function syncMetric(k,rows,end,snapshot){
 const latest=rows.filter(r=>C.iso(r.date)&&r.date<=end&&typeof r[k]==='number'&&metric(k,r[k])!==null).sort((a,b)=>a.date.localeCompare(b.date)).at(-1);
 const info=snapshot?.garminConnected?snapshot?.garmin?.diagnostics?.[k]:null;
 const status=info?.status;
 let text=latest?(C.day(end)-C.day(latest.date)>7?'Stored · older than 7 days':'Recorded'):'Not received';
 if(status==='not exposed')text='Not exposed by Personal API';
 else if(status==='request issue')text='Request issue · check details';
 else if(status==='not returned')text='No value returned';
 else if(status==='received')text='Received · '+info.days+' day'+(info.days===1?'':'s');
 if(snapshot?.busy&&snapshot?.garminConnected)text='Syncing…';
 return {latest,text,status,details:info?.attempts?.filter(x=>x!=='response received').join(' · ')||'',sources:info?.sources?.join(' · ')||''};
}
function race(tp,ga,end,g,source='auto'){
 let a=C.raceEstimate(tp,end,g),b=C.raceEstimate(ga,end,g),legs=a.legs.map((l,i)=>{let use=source==='garmin'||source==='auto'&&(l.minutes===null||b.legs[i].longest>l.longest||b.legs[i].longest===l.longest&&b.legs[i].sessionDate>l.sessionDate);return {...(use?b.legs[i]:l),source:use?'Garmin':'TrainingPeaks'}});
 let complete=legs.every(l=>l.minutes!==null);return {...a,legs,complete,limited:legs.some(l=>l.limited),finish:complete?legs.reduce((s,l)=>s+l.minutes,a.transition):null}
}
const api={fields,metric,day,parseCsv,parseJson,merge,valid,race,syncMetric};if(typeof module==='object'&&module.exports)module.exports=api;else root.Garmin=api;
})(typeof globalThis!=='undefined'?globalThis:this);
