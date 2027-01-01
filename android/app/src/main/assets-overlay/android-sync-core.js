(function(root){
'use strict';
const NUTRITION_PROVIDER='com.fourtechnologies.mynetdiary.ad',NUTRITION_SOURCE='MyNetDiary · Health Connect';
const NUTRITION_KEYS=['kcal','protein','carbs','fat','fiber','sodium','potassium','magnesium','calcium','iron','caffeine','vitaminC','b12','folate','vitaminD','zinc','saturatedFat'];
const finite=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const isDate=(d,end)=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&!isNaN(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d&&d<=end;
const pick=(o,keys)=>Object.fromEntries(keys.filter(k=>finite(o[k])).map(k=>[k,o[k]]));
const near=(a,b)=>a.date===b.date&&a.type===b.type&&a.hours>0&&b.hours>0&&Math.abs(a.hours-b.hours)<=Math.max(2/60,Math.max(a.hours,b.hours)*.04)&&
  (a.distance>0&&b.distance>0?Math.abs(a.distance-b.distance)<=Math.max(100,Math.max(a.distance,b.distance)*.04):String(a.title).toLowerCase()===String(b.title).toLowerCase());
function effectiveWorkouts(manual,garmin){
  const used=new Set(),rows=[...manual],index=new Map();
  manual.forEach((w,i)=>{const k=w.date+"|"+w.type;if(!index.has(k))index.set(k,[]);index.get(k).push({w,i})});
  for(const a of garmin){
    const candidates=(index.get(a.date+"|"+a.type)||[]).filter(({w,i})=>!used.has(i)&&near(a,w));
    if(candidates.length){
      const {i}=candidates.sort((x,y)=>Math.abs(x.w.hours-a.hours)-Math.abs(y.w.hours-a.hours))[0];
      used.add(i);
      const w=rows[i];
      rows[i]={...w,power:w.power??a.power??null,hr:w.hr??a.hr??null,maxHr:w.maxHr??a.maxHr??null,distance:w.distance??a.distance??null};
      continue;
    }
    rows.push({date:a.date,type:a.type,title:a.title,hours:a.hours,planned:null,distance:a.distance??null,plannedDistance:null,tss:null,intensity:null,power:a.power??null,hr:a.hr??null,maxHr:a.maxHr??null,source:'Garmin'});
  }
  return rows;
}
// Only accept explicitly identified RENPHO records. Latest valid value per date/metric wins.
function mergeRenpho(previous, incoming, end, key){
 const dates=new Map((previous||[]).map(r=>[r.date,r]));
 let changed=0;
 for(const r of Array.isArray(incoming)?incoming:[]){
  if(!r||r.source!=='RENPHO · Health Connect'||!isDate(r.date,end)||!finite(r[key])||r[key]<=0||
    (key==='fat'&&r[key]>=100)||(key==='kg'&&r[key]>500)||typeof r.at!=='string'||!Number.isFinite(Date.parse(r.at)))continue;
  const old=dates.get(r.date),row={date:r.date,[key]:r[key],at:r.at,source:'RENPHO · Health Connect'};
  if(old&&Date.parse(old.at)>Date.parse(row.at))continue;
  if(!old||old[key]!==row[key]||old.at!==row.at){dates.set(r.date,row);changed++}
 }
 return {rows:[...dates.values()].sort((a,b)=>a.date.localeCompare(b.date)),changed};
}
function mergeNative(previous,snapshot,end,C,G){
  const g=snapshot.garmin||{},h=snapshot.health||{},prior=previous.androidSyncCursor||{};
  if(!(typeof g.fetchedAt==='string'&&prior.garmin!==g.fetchedAt)&&!(typeof h.fetchedAt==='string'&&prior.health!==h.fetchedAt))return {next:previous,changed:false};
  const next=C.validBackup(structuredClone(previous)),cursor={...prior},messages=[];
  if(typeof g.fetchedAt==='string'&&cursor.garmin!==g.fetchedAt){
    const incoming=(Array.isArray(g.activities)?g.activities:[]).filter(a=>a&&isDate(a.date,end)&&typeof a.key==='string'&&a.key.startsWith('id:')&&typeof a.title==='string'&&a.title.length<=300&&typeof a.activityType==='string'&&['Swim','Bike','Run','Walk','Strength','Other'].includes(a.type)&&finite(a.hours)&&a.hours>0&&a.hours<=168)
      .map(a=>({date:a.date,key:a.key,title:a.title,type:a.type,activityType:a.activityType,hours:a.hours,source:'Garmin',distance:finite(a.distance)?a.distance:null,hr:finite(a.hr)?a.hr:null,power:finite(a.power)?a.power:null,maxHr:finite(a.maxHr)?a.maxHr:null}));
    let existing=[...(next.garminActivities||[])];
    for(const a of incoming){
      // Only replace an ID-less legacy import when both the workout and title uniquely match.
      if(existing.some(x=>x.key===a.key))continue;
      const matches=existing.filter(x=>!x.key.startsWith('id:')&&near(a,x)&&a.title===x.title);
      if(matches.length===1)existing=existing.filter(x=>x!==matches[0]);
    }
    const days=(Array.isArray(g.days)?g.days:[]).filter(r=>r&&isDate(r.date,end)).map(r=>{
      const row={date:r.date};for(const [k] of G.fields){const v=G.metric(k,r[k]);if(v!==null)row[k]=v}return row;
    }).filter(r=>Object.keys(r).length>1);
    next.garminActivities=G.merge(existing,incoming,'key');next.garminDays=G.merge(next.garminDays||[],days,'date');
    cursor.garmin=g.fetchedAt;messages.push(incoming.length+' Garmin activities · '+days.length+' wellness days');
  }
  if(typeof h.fetchedAt==='string'&&cursor.health!==h.fetchedAt){
    const nutrition=new Map(next.nutrition.map(r=>[r.date,r]));
    let count=0;
    // An old cached Cronometer payload must never be relabelled as MyNetDiary.
    // Only the current source, explicitly identified by the native reader, is accepted.
    if(h.nutritionProvider===NUTRITION_PROVIDER){
      const candidates=(Array.isArray(h.nutrition)?h.nutrition:[]).filter(r=>r&&r.source===NUTRITION_SOURCE&&isDate(r.date,end));
      const repeated=new Set(candidates.filter((r,i)=>candidates.findIndex(x=>x.date===r.date)!==i).map(r=>r.date));
      for(const r of candidates){
        if(repeated.has(r.date))continue; // conflicting daily totals: leave the prior row intact
        const old=nutrition.get(r.date);
        // Prior history is protected. Today's incomplete archived row may be replaced
        // by the selected provider, never merged or added to it.
        if(old&&old.source!==NUTRITION_SOURCE&&(old.complete||r.date!==end))continue;
        const vals=pick(r,NUTRITION_KEYS);
        if(!Object.keys(vals).length)continue;
        const same=old?.source===NUTRITION_SOURCE&&NUTRITION_KEYS.every(k=>(old[k]??null)===(vals[k]??null));
        if(same)continue; // including a user-confirmed completed day
        const row={date:r.date,kcal:null,protein:null,carbs:null,fat:null,fiber:null,sodium:null,...vals,source:NUTRITION_SOURCE,complete:false};
        nutrition.set(r.date,row);count++;
      }
    }
    next.nutrition=[...nutrition.values()].sort((a,b)=>a.date.localeCompare(b.date));
    const rw=mergeRenpho(next.renphoWeights,h.renphoWeights,end,'kg'),rf=mergeRenpho(next.renphoBodyFat,h.renphoBodyFat,end,'fat');
    next.renphoWeights=rw.rows;next.renphoBodyFat=rf.rows;
    cursor.health=h.fetchedAt;messages.push(count+' MyNetDiary food-log days updated · '+rw.changed+' RENPHO weights updated · '+rf.changed+' RENPHO body fat updated');
  }
  if(!messages.length)return {next:previous,changed:false};
  next.androidSyncCursor=cursor;
  next.imports.push({name:'Android auto sync',at:new Date().toISOString(),message:messages.join(' · ')});
  G.valid(C.validBackup(next));
  return {next,changed:true};
}
const api={effectiveWorkouts,mergeNative,NUTRITION_SOURCE,NUTRITION_PROVIDER,NUTRITION_KEYS};if(typeof module==='object'&&module.exports)module.exports=api;else root.AndroidSyncCore=api;
})(globalThis);
