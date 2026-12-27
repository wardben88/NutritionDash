/* Read-only iCalendar adapter. No network or credentials in the JS layer. */
(function(root){
'use strict';
const C=typeof module==='object'&&module.exports?require('./core.js'):root.Core;
const Coach=typeof module==='object'&&module.exports?require('./coach.js'):root.Coach;
const SOURCE='TrainingPeaks calendar subscription';
const unescapeText=s=>String(s||'').replace(/\\([nN,;\\])/g,(_,c)=>/[nN]/.test(c)?'\n':c);
const trim=(s,n)=>String(s||'').trim().slice(0,n);
const first=(e,k)=>e[k]?.[0]||null;
const val=(e,k)=>first(e,k)?.value||'';
const capped=(n,max)=>Number.isFinite(n)&&n>0&&n<=max?n:null;
function dateValue(p){
 if(!p)return null;
 const m=/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(p.value);
 if(!m)return null;
 const date=m.slice(1,4).join('-');
 if(!C.iso(date))return null;
 if(!m[4])return {date,allDay:true,ms:null};
 const iso=date+'T'+m[4]+':'+m[5]+':'+m[6]+'Z',ms=Date.parse(iso);
 if(!Number.isFinite(ms)||+m[4]>23||+m[5]>59||+m[6]>59)return null;
 // UTC times are converted to Cairns. Floating and TZID dates retain the calendar's local day.
 let local=date;
 if(m[7]){
  const parts=new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(ms));
  local=['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-');
 }
 return {date:local,allDay:false,ms,utc:!!m[7],tz:p.params};
}
function duration(s){
 const v=String(s||'').trim();
 let m=/^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i.exec(v);
 if(m)return capped(168*(+m[1]||0)+24*(+m[2]||0)+(+m[3]||0)+(+m[4]||0)/60+(+m[5]||0)/3600,24);
 m=/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(v);
 if(m&&+m[2]<60&&(!m[3]||+m[3]<60))return capped(+m[1]+ +m[2]/60+(+m[3]||0)/3600,24);
 m=/^(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)(?:\s*(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|m))?$/i.exec(v);
 if(m)return capped(+m[1]+(+m[2]||0)/60,24);
 m=/^(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|m)$/i.exec(v);
 if(m)return capped(+m[1]/60,24);
 return null;
}
function distance(s){
 const m=/^(\d+(?:\.\d+)?)\s*(km|kilomet(?:er|re)s?|m|met(?:er|re)s?|mi|miles?|yd|yards?)$/i.exec(String(s||'').trim());
 if(!m)return null;
 const u=m[2].toLowerCase();
 return capped(+m[1]*(u==='km'||u.startsWith('kilo')?1000:u==='mi'||u.startsWith('mile')?1609.344:u==='yd'||u.startsWith('yard') ? .9144:1),1000000);
}
function labeled(text,label){
 const r=new RegExp('(?:^|\\n)\\s*(?:planned\\s+)?'+label+'\\s*[:=]\\s*([^\\n]+)','i').exec(text);
 return r?r[1].trim():null;
}
function discipline(title,description,categories){
 const labels=[...categories.split(/[,;]/),labeled(description,'(?:workout\\s+type|sport|type)'),title];
 const patterns=[['Swim',/^(?:swim(?:ming)?|pool swim|open water swim|ows)(?:\b|:)/i],['Bike',/^(?:bike|cycling|ride|indoor bike|road bike|mtb)(?:\b|:)/i],['Run',/^(?:run(?:ning)?|treadmill|trail run)(?:\b|:)/i],['Strength',/^(?:strength|weights?|gym|weight training|resistance|kettlebell)(?:\b|:)/i],['Day Off',/^(?:day off|rest day|rest|off day)(?:\b|:)/i],['Walk',/^(?:walk|hike)(?:\b|:)/i],['Yoga',/^yoga\b/i],['Brick',/^brick\b/i]];
 for(const label of labels){if(!label)continue;for(const [type,re] of patterns)if(re.test(label.trim()))return type}
 return 'Other';
}
function eventEntry(event){
 const title=trim(unescapeText(val(event,'SUMMARY')),300)||'Calendar event';
 const description=trim(unescapeText(val(event,'DESCRIPTION')),12000);
 const categories=unescapeText(val(event,'CATEGORIES'));
 const type=discipline(title,description,categories);
 const start=dateValue(first(event,'DTSTART')),end=dateValue(first(event,'DTEND'));
 if(!start)throw Error('Calendar contains a workout without a valid date');
 // All-day entries commonly end at midnight the following day; that is NOT a 24-hour workout.
 const explicit=duration(labeled(description,'(?:workout\\s+)?(?:duration|time)'))||(!start.allDay?duration(val(event,'DURATION')):null);
 const sameClock=end&&start.utc===end.utc&&start.tz===end.tz;
 const scheduled=!start.allDay&&end&&!end.allDay&&sameClock?capped((end.ms-start.ms)/3600000,24):null;
 const summaryDuration=/(?:^|\s|[:|–-])\s*(\d{1,2}:\d{2}:\d{2}|\d+(?:\.\d+)?\s*(?:hours?|hrs?|mins?|minutes?))\s*(?:$|[–-]|\))/i.exec(title);
 const planned=type==='Day Off'?null:explicit||(!start.allDay?scheduled:null)||duration(summaryDuration?.[1])||null;
 const plannedDistance=type==='Day Off'?null:distance(labeled(description,'(?:workout\\s+)?distance'));
 return {date:start.date,entry:{type,title,planned,plannedDistance,description,coachComments:''}};
}
function events(ics){
 if(typeof ics!=='string'||ics.length>2*1024*1024)throw Error('Invalid or oversized calendar feed');
 const lines=ics.replace(/^\uFEFF/,'').replace(/\r\n|\r/g,'\n').replace(/\n[ \t]/g,'').trim().split('\n');
 if(lines[0].toUpperCase()!=='BEGIN:VCALENDAR'||lines.at(-1).toUpperCase()!=='END:VCALENDAR')throw Error('Not an iCalendar feed');
 const out=[],stack=[];let event=null;
 for(const line of lines){
  const m=/^([^:]+):(.*)$/.exec(line);
  if(!m)continue;
  const [name,...params]=m[1].split(';'),key=name.toUpperCase(),value=m[2];
  if(key==='BEGIN'){
   const part=value.toUpperCase();stack.push(part);
   if(part==='VEVENT'){if(event||stack.length!==2)throw Error('Malformed calendar event');event={}}
   continue;
  }
  if(key==='END'){
   const part=value.toUpperCase();
   if(stack.pop()!==part)throw Error('Malformed calendar');
   if(part==='VEVENT'){out.push(event);event=null}
   continue;
  }
  if(event&&stack.at(-1)==='VEVENT') (event[key]||=[]).push({params:params.join(';'),value});
 }
 if(stack.length||event)throw Error('Incomplete calendar');
 if(out.length>1000)throw Error('Too many calendar events');
 return out;
}
function parse(ics,today,at=new Date().toISOString()){
 if(!C.iso(today))throw Error('Invalid current date');
 const through=C.fromDay(C.day(today)+14);
 const byDay=new Map(),seen=new Map();let skipped=0,unknown=0,count=0;
 for(const e of events(ics)){
  if(val(e,'STATUS').toUpperCase()==='CANCELLED'){skipped++;continue}
  if(val(e,'RRULE')||val(e,'RECURRENCE-ID')||val(e,'RDATE'))throw Error('Recurring calendar entries are not supported; use the CSV fallback for this calendar');
  const {date,entry}=eventEntry(e);
  if(date<today||date>through){skipped++;continue}
  const uid=val(e,'UID');
  if(uid){
   const fingerprint=JSON.stringify({date,entry});
   if(seen.has(uid)){if(seen.get(uid)!==fingerprint)throw Error('Conflicting calendar entries; previous plan retained');skipped++;continue}
   seen.set(uid,fingerprint);
  }
  const set=byDay.get(date)||[];
  if(!uid&&set.some(x=>JSON.stringify(x)===JSON.stringify(entry))){skipped++;continue}
  set.push(entry);byDay.set(date,set);count++;
  if(entry.type!=='Day Off'&&!entry.planned&&!entry.plannedDistance)unknown++;
 }
 if(!count)throw Error('No upcoming events returned; your existing plan has been kept. Check your TrainingPeaks calendar.');
 // Do not assert coverage after the final event in the provider's rolling window.
 const last=[...byDay.keys()].sort().at(-1);
 const days=Array.from({length:C.day(last)-C.day(today)+1},(_,i)=>{
  const date=C.fromDay(C.day(today)+i);
  return {date,entries:byDay.get(date)||[],at,source:SOURCE}
 });
 C.validPlanDays(days);
 return {days,count,skipped,unknown,through:last,windowEnd:through};
}
function merge(old,result,today){
 // Updated feed is authoritative in its observed span. Remove previously subscribed dates
 // beyond that span within the rolling window; leave manual snapshots outside it untouched.
 const m=new Map((old||[]).filter(d=>!(d.source===SOURCE&&d.date>=today&&d.date<=result.windowEnd)).map(d=>[d.date,d]));
 for(const d of result.days)m.set(d.date,d);
 return C.validPlanDays([...m.values()].sort((a,b)=>a.date.localeCompare(b.date)));
}
const api={SOURCE,parse,merge,duration,distance};
if(typeof module==='object'&&module.exports)module.exports=api;else root.TrainingCalendar=api;
})(globalThis);
