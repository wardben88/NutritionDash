'use strict';
const C=Core, KEY='fitness-dashboard-v1', $=s=>document.querySelector(s), main=$('#main');
const BACKUP_KEY='fitness-dashboard-auto-backups-v1'; let backupIssue='';
let state=C.blank(),page='overview',trainingRange=12,performanceRange=12,installPrompt=null,loadError='';
try{const saved=localStorage.getItem(KEY);if(saved){const raw=JSON.parse(saved);try{if(!localStorage.getItem('fitness-dashboard-v14-archive-v1'))localStorage.setItem('fitness-dashboard-v14-archive-v1',saved)}catch{backupIssue='Original V14 archive could not be stored. Export a JSON backup.'}state=Circuit17.validateState(Garmin.valid(C.validBackup(raw)));state.nutritionCoach??=C.defaultNutritionCoach();const normalized=JSON.stringify(state);if(normalized!==saved&&!backupIssue)localStorage.setItem(KEY,normalized)}}catch(e){loadError='Stored data could not be read. Restore a valid backup before editing.'}
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const brisbaneDayFormat=new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}),displayDateFormat=new Intl.DateTimeFormat('en-AU',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const localDay=at=>{const parts=brisbaneDayFormat.formatToParts(new Date(at));const get=t=>parts.find(x=>x.type===t).value;return get('year')+'-'+get('month')+'-'+get('day')};
let renderDay=null;
const today=()=>renderDay||localDay(Date.now());
const n=(v,d=1)=>v===null||v===undefined?'—':Number(v).toLocaleString('en-AU',{maximumFractionDigits:d,minimumFractionDigits:d});
const date=d=>d?displayDateFormat.format(new Date(d+'T00:00:00Z')):'—';
const sorted=a=>[...a].sort((a,b)=>a.date.localeCompare(b.date));
const last=a=>sorted(a).at(-1);
const actual=w=>w.hours>0, planned=w=>w.planned>0;
const sum=(a,k)=>a.reduce((s,x)=>s+(x[k]??0),0);
const recent=(a,days)=>{const end=today(),start=C.fromDay(C.day(end)-days+1);return a.filter(x=>x.date>=start&&x.date<=end)};
const weightRecords=()=>{if(performanceRendering&&renderWeightCache)return renderWeightCache;const result=Progress.weightRecords(state);if(performanceRendering)renderWeightCache=result;return result};
const card=(label,val,unit,detail,cls='')=>'<div class="card '+cls+'"><div class="label">'+esc(label)+'</div><div class="value">'+esc(val)+' <small>'+esc(unit)+'</small></div><div class="note">'+esc(detail)+'</div></div>';
const chart=(id,title,legend='')=>'<div class="card wide"><h3>'+esc(title)+'</h3><canvas class="chart" id="'+id+'" role="img" aria-label="'+esc(title)+'"></canvas><div class="legend">'+legend+'</div></div>';
const legend=(color,label)=>'<span><i class="dot" style="background:'+color+'"></i>'+esc(label)+'</span>';
const empty=t=>'<div class="empty">'+esc(t)+'</div>';
const button=(label,target)=>'<button class="subtle" data-go="'+target+'">'+esc(label)+'</button>';
// A single, short acknowledgement for a real event, without shifting layout.
function toast(msg,feedback='neutral'){
 const node=$('#toast');if(!node)return;
 node.textContent=msg;node.setAttribute('data-feedback',feedback==='success'||feedback==='error'?feedback:'neutral');
 toast.animation?.cancel();toast.animation=null;
 if(document.documentElement?.dataset.motion==='on'&&node.animate)toast.animation=node.animate([{opacity:0,transform:'translate(-50%, 6px)'},{opacity:1,transform:'translate(-50%, 0)'}],{duration:180,easing:'cubic-bezier(.2,.7,.2,1)'});
 clearTimeout(toast.t);toast.t=setTimeout(()=>{node.textContent='';node.setAttribute('data-feedback','neutral')},5500)
}
function save(next,redraw=true){try{next.nutritionCoach??=C.defaultNutritionCoach();Circuit17.validateState(Garmin.valid(C.validBackup(next)));localStorage.setItem(KEY,JSON.stringify(next));state=next;loadError='';autoBackup(state,false,true);if(redraw)render();return true}catch(e){toast('Not saved: '+e.message,'error');return false}}
// V5.8 automatic on-device backups; never keep retired scan records in snapshots.
let backupCacheRaw=null,backupCacheRows=null;
function backupRows(){
 try{const raw=localStorage.getItem(BACKUP_KEY)||'[]';if(raw===backupCacheRaw&&backupCacheRows)return backupCacheRows;const data=JSON.parse(raw);if(!Array.isArray(data))return [];const rows=data.filter(x=>x&&typeof x.at==='string'&&C.iso(x.day)&&x.data).map(x=>({...x,data:Circuit17.validateState(Garmin.valid(C.validBackup(x.data)))}));backupCacheRaw=raw;backupCacheRows=rows;return rows}catch{backupIssue='A local checkpoint could not be read; use a backup file if needed.';return []}
}
function hasRecords(b){return ['workouts','planDays','nutrition','weights','renphoWeights','renphoBodyFat','garminDays','garminActivities','benchmarks','circuitSessions','imports'].some(k=>b[k]?.length)||!!b.sessionReviews?.length||!!b.sleepSettings||!!b.activityStatus||!!b.availability?.length||!!b.raceChecklist?.length||!!b.checkIns?.length||!!b.fuelPractices?.length||!!b.coachNotifications||!!b.circuitDraft||!!b.raceGoals||(b.nutritionCoach&&JSON.stringify(b.nutritionCoach)!==JSON.stringify(C.defaultNutritionCoach()))||Object.values(b.targets||{}).some(v=>v!=null)}
function autoBackup(b,force=false,refreshDay=false){
 if(loadError||!hasRecords(b))return false;
 try{
  const all=backupRows(),day=today();
  if(!force&&!refreshDay&&all.some(x=>x.day===day)){return true}
  const rows=[{day,at:new Date().toISOString(),data:Circuit17.validateState(Garmin.valid(C.validBackup(structuredClone(b)))),...(force?{manual:true}:{})},...all.filter(x=>force||x.day!==day||x.manual)].slice(0,3);
  // Keep the newest checkpoint if storage quota cannot accommodate three.
  for(let count=rows.length;count>=1;count--){try{const kept=rows.slice(0,count),raw=JSON.stringify(kept);localStorage.setItem(BACKUP_KEY,raw);backupCacheRaw=raw;backupCacheRows=kept;backupIssue='';return true}catch{}}
  backupIssue='Local storage is full or unavailable. Export a JSON backup to a separate file.';return false;
 }catch{backupIssue='Automatic backup could not be created. Export a JSON backup.';return false}
}
function backupPanel(){
 const rows=backupRows();return '<section class="card"><h3>Automatic local backups</h3><p class="note">Up to three on-device checkpoints: latest saved data per day, plus manual and before-restore checkpoints. These do not survive clearing app storage. Also export a JSON backup to a separate location.</p>'+(backupIssue?'<p class="status">'+esc(backupIssue)+'</p>':'')+(rows.length?rows.map((r,i)=>'<div class="insight-row"><div><strong>'+esc(date(r.day))+'</strong><small>'+esc(new Date(r.at).toLocaleTimeString('en-AU',{hour:'2-digit',minute:'2-digit'}))+' · '+r.data.workouts.length+' workouts · '+r.data.nutrition.length+' nutrition logs</small></div><button type="button" class="subtle" data-local-restore="'+i+'">Restore</button></div>').join(''):'<p class="note">No automatic checkpoints yet. A checkpoint is created when records are saved.</p>')+'<button type="button" class="subtle" id="localBackupNow">Create checkpoint now</button></section>'
}
function table(headers,rows){return rows.length?'<div class="tablewrap"><table><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':empty('No records yet')}
const circuitDate=at=>new Date(at).toLocaleDateString('en-AU',{timeZone:'Australia/Brisbane',day:'numeric',month:'short',year:'numeric'});
function circuitDuration(seconds){if(!Number.isFinite(seconds))return '—';const m=Math.round(seconds/60);return m>=60?Math.floor(m/60)+'h '+String(m%60).padStart(2,'0')+'m':m+' min'}
function circuitImportButton(){return '<label class="filebutton circuit-import">Import Circuit CSV<input type="file" id="circuitImport" accept=".csv,text/csv" hidden></label>'}
function circuitSection(){
 const rows=state.circuitSessions||[],all=[...rows].sort((a,b)=>b.at.localeCompare(a.at)),week=C.circuitSummary(rows,today(),7),month=C.circuitSummary(rows,today(),28);
 const latest=all.find(h=>h.entries.some(e=>e.done)),lastImport=state.imports.slice().reverse().find(x=>['Circuit 17 sync','Circuit 17 CSV','Circuit sync','Circuit CSV'].includes(x.name));
 const loads=new Map();
 for(const h of all)for(const e of h.entries.slice().reverse())if(e.done&&e.resistance.trim()&&!loads.has(e.exercise))loads.set(e.exercise,[e.exercise,e.resistance,circuitDate(h.at)]);
 const has=rows.length>0;
 return '<h2>Circuit · Strength training</h2><section class="card circuit-panel"><div class="row circuit-panel-head"><div><h3>Strength training log</h3><p class="note">'+(lastImport?'Last imported '+esc(circuitDate(lastImport.at)):'Workouts saved directly from the built-in Circuit section.')+'</p></div><button class="subtle" type="button" data-go="strength">Open Circuit</button></div><div class="circuit-metrics">'+
 [['Sessions · 7 days',has?n(week.sessions,0):'—'],['Elapsed time · 7 days',has?circuitDuration(week.seconds):'—'],['Exercises done · 7 days',has?n(week.done,0):'—'],['Sessions · 28 days',has?n(month.sessions,0):'—']].map(([label,value])=>'<div class="circuit-metric"><div class="label">'+label+'</div><div class="value">'+esc(value)+'</div></div>').join('')+'</div>'+
 (latest?'<div class="circuit-latest"><div><span class="label">Latest session</span><strong>'+esc(circuitDate(latest.at))+'</strong></div><span>'+esc(circuitDuration(latest.seconds))+' · '+latest.entries.filter(e=>e.done).length+(latest.planned!==null?'/'+latest.planned:'')+' completed'+(latest.entries.some(e=>!e.done)?' · '+latest.entries.filter(e=>!e.done).length+' skipped':'')+'</span></div>':'<p class="note">No completed strength sessions recorded yet.</p>')+
 (has?'<details class="circuit-details"><summary>Recent sessions &amp; exercise resistance</summary>'+table(['Date','Elapsed time','Completed','Skipped'],all.slice(0,12).map(h=>[circuitDate(h.at),circuitDuration(h.seconds),h.entries.filter(e=>e.done).length+(h.planned!==null?'/'+h.planned:''),h.entries.filter(e=>!e.done).length]))+'<h3 style="margin-top:14px">Latest resistance by movement</h3>'+table(['Movement','Resistance','Logged'],[...loads.values()])+'</details>':'')+
 '<div class="row circuit-foot">'+circuitImportButton()+'<p class="note">Saved in the same dashboard database. Circuit elapsed time includes rest and is kept separate from imported training totals and race estimates to avoid double counting.</p></div></section>';
}
function saveCircuitCsv(txt,source){
 if(loadError)throw Error('Restore a valid backup first');
 if(typeof txt!=='string'||txt.length>20*1024*1024)throw Error('Invalid or oversized Circuit history');
 const incoming=C.circuitCsv(txt),next=structuredClone(state),merged=C.mergeCircuits(next.circuitSessions||[],incoming);
 next.circuitSessions=merged.out;
 const message=merged.added+' sessions added · '+merged.updated+' updated · '+merged.duplicates+' already imported';
 if(!merged.added&&!merged.updated){toast('Circuit already up to date');return {ok:true,message}}
 next.imports.push({name:source,at:new Date().toISOString(),message});
 if(!save(next))throw Error('Could not save Circuit history');
 toast('Circuit: '+message);return {ok:true,message};
}
// V5: the home answers "am I on track?" before exposing deeper analytics.
const badge=s=>'<span class="goal-badge v153-status '+esc(s.kind)+'"><i aria-hidden="true"></i>'+esc(s.label)+'</span>';
// V11.3: show why, what it means, a short action list and when to check again.
function coachingDetails(x,compact=false){
 const a=x?.advice;if(!a)return '';
 const actions=a.actions||[];
 if(compact)return '<span class="v113-inline-advice">'+esc(a.summary||a.meaning)+'</span>';
 return '<div class="v113-advice"><p class="v113-why"><strong>Why this appeared</strong><span>'+esc(a.why||x.reason)+'</span></p><p><strong>What it means</strong><span>'+esc(a.meaning)+'</span></p>'+(actions.length?'<div><strong>What to do</strong><ul>'+actions.map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul></div>':'')+'<p class="v113-recheck"><strong>When to reassess</strong><span>'+esc(a.recheck)+'</span></p></div>';
}
let performanceSnapshot=null,performanceRendering=false,renderActivityCache=null,renderWeightCache=null,renderRecoveryCache=null,renderNutritionCache=null;
const goalSummary=()=>{
 if(performanceSnapshot)return performanceSnapshot;
 const end=today(),activity=summaryWorkoutRows(),race=G.race(state.workouts,garminActivities(),end,C.raceGoals(state.raceGoals),state.raceSource||'auto'),recovery=rawRecovery();
 const context=nutritionContext();
 const result=Coach.performance(state,activity,end,eventDate(),race,recovery,context.get(0));if(performanceRendering)performanceSnapshot=result;return result;
};
// Native APK keeps its deduplicated workout view; web falls back to imported TrainingPeaks workouts.
function coachPlanRows(){return Coach.creditRows(state,summaryWorkoutRows(),today())}
function trainingDisplayRows(){return Coach.historyRows(state,summaryWorkoutRows())}
function summaryWorkoutRows(){if(performanceRendering&&renderActivityCache)return renderActivityCache;const result=typeof androidWorkoutRows==='function'?androidWorkoutRows():Progress.effectiveWorkouts(state.workouts,garminActivities());if(performanceRendering)renderActivityCache=result;return result}
function goalLink(title,subtitle,target){return '<button type="button" data-go="'+target+'" class="goal-link"><span><strong>'+esc(title)+'</strong><small>'+esc(subtitle)+'</small></span><span aria-hidden="true">›</span></button>'}
function sectionLinks(items){return '<div class="goal-links">'+items.map(([a,b,c])=>goalLink(a,b,c)).join('')+'</div>'}
function syncMonitorPanel(){
 const rows=Progress.syncMonitor(state,today(),nativeReminderStatus),fmt=ts=>ts&&Number.isFinite(Date.parse(ts))?new Date(ts).toLocaleString('en-AU',{timeZone:'Australia/Brisbane',dateStyle:'medium',timeStyle:'short'}):'Not reported';
 return '<section class="card" id="syncMonitor"><h3>Source sync monitor</h3><p class="note">Latest record dates and last successful transfer are separate. Health Connect pull time is shared by RENPHO and MyNetDiary.</p>'+rows.map(r=>'<div class="insight-row"><div><strong>'+esc(r.name)+'</strong><small>Latest record: '+esc(date(r.date))+(r.name==='RENPHO'?' · Body fat: '+esc(date(r.detailDate)):'')+'</small><small>'+(r.pull?'Successful pull: '+esc(fmt(r.pull)):r.manual?'Last import: '+esc(fmt(r.manual)):'Transfer time: not reported')+'</small>'+(r.missingWellness?.length?'<small>'+r.missingWellness.length+' of 7 wellness metrics missing or stale; open details</small>':'')+(r.message?'<small>'+esc(r.message)+'</small>':'')+(r.kind==='caution'?'<small><strong>Next:</strong> '+esc(r.action)+'</small>':'')+'</div><div class="insight-measure"><span class="goal-badge '+r.kind+'">'+esc(r.status)+'</span>'+button('Details',r.target)+'</div></div>').join('')+'<p class="note">Automatic sync requires Android permissions and connections. Completed TrainingPeaks workouts use CSV; the upcoming plan can refresh from your TrainingPeaks calendar link. Circuit is stored locally. A successful pull does not prove a new measurement arrived.</p></section>'
}
function advisorCard(r){
 const a=goalSummary(),items=[...a.priorities,a.weekly];
 return '<section class="card goal-card insight-card"><div class="goal-card-heading"><h3>Performance advisor</h3><span class="note">Based on recorded data</span></div>'+items.map(x=>'<div class="insight-row"><div><strong>'+esc(x.title)+'</strong><p class="note">'+esc(x.reason)+'</p></div>'+button('Review',x.target)+'</div>').join('')+'<p class="note">Rule-based review prompts, not medical advice or a replacement training plan.</p></section>';
}

function enduranceCard(r){
 const rows=Progress.enduranceProgress(summaryWorkoutRows(),today(),r);
 return '<section class="card"><h3>Endurance progression</h3><p class="note">Longest recorded distance in the last 28 days versus the previous 28 days. Race estimate still uses the longest qualifying session from its own 56-day window.</p>'+table(['Leg','Last 28d km','Prior 28d km','Sessions'],rows.map(x=>[x.sport,n(x.recentKm),n(x.priorKm),x.sessions]))+rows.map(x=>'<div class="listline"><strong>'+esc(x.sport)+'</strong><span>'+ (x.coverage==null?'No qualifying estimate':n(x.coverage*100,0)+'% of race distance · '+date(x.selectedDate))+'</span></div>').join('')+'<p class="note">Distance coverage is not a fitness score or a training target. Race conditions and fatigue matter.</p></section>';
}
function freshnessPanel(manage=true){
 const rows=Progress.freshness(state,today());
 return '<section class="card freshness-card"><div class="goal-card-heading"><h3>Data freshness</h3>'+(manage?button('Manage data','data'):'')+'</div>'+rows.map(x=>'<div class="freshness-row"><span>'+esc(x.name)+'</span><span class="freshness-value '+x.kind+'">'+(x.day?esc(date(x.day))+(x.kind==='caution'?' · stale':''):'Not recorded')+'</span></div>').join('')+'<p class="note">Dates are the latest recorded measurements, not upload times. Missing or old records can limit assessments.</p></section>';
}
function weightGoalCard(w,showLink=true){
 const delta=w.change==null?'—':(w.change>0?'+':w.change<0?'−':'')+n(Math.abs(w.change))+' kg/wk';
 const points=weightRecords().filter(x=>x.date<=today()&&C.day(x.date)>C.day(today())-prefs.days);
 const rf=last((state.renphoBodyFat||[]).filter(x=>x.date<=today()));
 return '<section class="card goal-card weight-goal"><div class="goal-card-heading"><h3>Weight progress</h3>'+badge(w)+'</div><div class="goal-primary">'+n(w.recent??w.last?.kg)+' <small>kg</small></div><p class="note">'+(w.recent!=null?'Recent 7-day average':w.last?'Latest measurement · '+date(w.last.date):'No weight recorded')+' · stated goal '+n(w.goal,0)+' kg</p>'+
 '<div class="goal-pairs"><div><span>Weight trend</span><strong>'+delta+'</strong></div><div><span>Goal gap</span><strong>'+(w.recent!=null?n(Math.abs(w.recent-w.goal))+' kg '+(w.recent>=w.goal?'above':'below'):'—')+'</strong></div></div>'+
 (points.length>=2?'<canvas id="goalWeightChart" class="goal-sparkline" role="img" aria-label="Measured weight and rolling average in selected period"></canvas><div class="legend"><span><i class="dot" style="background:#bd450f"></i>Measured</span><span><i class="dot" style="background:#23648b"></i>7-day average</span>'+(page==='progress'&&w.projected!=null?'<span><i class="dot" style="background:#756b85"></i>Trend estimate (dashed)</span>':'')+'</div>':'')+
 (showLink&&rf?'<div class="goal-pairs"><div><span>RENPHO body fat</span><strong>'+n(rf.fat)+'%</strong></div><div><span>Recorded</span><strong>'+esc(date(rf.date))+'</strong></div></div><p class="note">RENPHO scale estimate</p>':'')+coachingDetails(w)+(showLink?goalLink('Body composition','RENPHO weight and composition trends','body'):'')+'</section>';
}
function trainingGoalCard(t){
 const pct=t.plan.ratio==null?null:Math.round(t.plan.ratio*100);
 return '<section class="card goal-card training-home"><div class="goal-card-heading"><h3>Training</h3>'+badge(t)+'</div><div class="goal-primary">'+n(t.hours)+' <small>hrs</small></div><p class="note">Recorded last 7 days · TP / Garmin near-matches deduplicated · '+(t.latestDate?'latest '+date(t.latestDate):'no activities yet')+'</p>'+
 '<div class="goal-plan"><div class="row"><strong>Plan adherence</strong><strong>'+(pct==null?'—':pct+'%')+'</strong></div>'+(pct==null?'':'<div class="meter goal-meter" role="meter" aria-label="Plan duration credited" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+pct+'"><i style="width:'+pct+'%"></i></div>')+'<p class="note">'+(t.plan.hours?n(t.plan.recorded)+' / '+n(t.plan.hours)+' planned hrs credited':'No elapsed plan data')+' · previous 28 completed days (TrainingPeaks · daily discipline credit)</p></div>'+
 '<div class="goal-sports">'+t.disciplines.map(d=>'<div><span>'+d.sport+'</span><strong>'+n(d.hours)+' h</strong><span class="sport-status '+d.kind+'">'+esc(d.label)+'</span></div>').join('')+'</div><p class="goal-explanation">'+esc(t.reason)+'</p>'+coachingDetails(t)+goalLink('Training details','Sessions, fitness, recovery and strength','training')+'</section>';
}
// V5.3: compact insights; full evidence lives on the detail pages.
let nativeReminderStatus=null;
const insightBadge=x=>badge({...x,kind:x.kind==='moderate'?'neutral':x.kind});
const signed=(v,d=1,unit='')=>v==null?'—':(Math.abs(v)<.5*10**(-d)?'':v>0?'+':'−')+n(Math.abs(v),d)+unit;
function loadCard(load=goalSummary().trainingLoad){
 const c=load.current,tssLabel=c.tss==null?'No reported TSS':c.tssCount===c.enduranceCount?'All recorded endurance sessions':'Partial TSS · '+c.tssCount+'/'+c.enduranceCount+' sessions';
 const change=load.volumeUsable?signed((c.hours/load.volumeBaseline-1)*100,0,'%')+' vs earlier recorded weeks':'Baseline unavailable';
 const sportRows=c.intensity.filter(x=>x.recorded>0);
 const weeks=load.weeks;
 return '<section class="card simple-card v112-load"><div class="goal-card-heading"><h3>Training load</h3>'+badge(load)+'</div><p class="note">Dashboard assessment · last 7 completed days (through '+esc(date(c.to))+')</p>'+
 '<div class="v112-load-grid"><div><span class="label">Recorded duration</span><strong>'+n(c.hours,1)+' <small>h</small></strong><small>'+esc(change)+'</small></div><div><span class="label">Reported endurance TSS</span><strong>'+n(c.tss,0)+'</strong><small>'+esc(tssLabel)+'</small></div></div>'+
 coachingDetails(load)+'<p class="note">'+c.days+'/7 days with activity records'+(c.circuitDays?' · '+c.circuitDays+' Circuit day(s), overlap adjusted':'')+' · Today so far: '+(load.today.hours==null?'not recorded':n(load.today.hours,1)+' h')+'</p>'+
 '<details><summary>Intensity &amp; four-week evidence</summary><p class="note">Intensity factor (IF) is duration-weighted within each discipline, using only valid recorded IF values. Missing Garmin intensity/TSS remains unknown; it is not assigned zero or estimated from heart rate.</p>'+
 (sportRows.length?table(['Discipline','Recorded mean IF','Coverage'],sportRows.map(x=>[x.sport,n(x.value,2),x.count+'/'+x.recorded+' sessions'])):'<p class="note">No recorded endurance sessions in this period.</p>')+
 (c.invalidIf?'<p class="note">'+c.invalidIf+' IF reading(s) above 1.2 excluded from the intensity average; review zones.</p>':'')+
 '<p class="note">TSS comparison: '+(load.tssUsable?signed((c.tss/load.tssBaseline-1)*100,0,'%')+' vs '+load.tssWeeks+' earlier weeks with TSS on all recorded endurance sessions.':'Insufficient comparable recorded TSS coverage.')+'</p>'+
 table(['7 days ending','Hours','Reported TSS','TSS coverage'],weeks.map(w=>[date(w.to),n(w.hours,1),n(w.tss,0),w.enduranceCount?w.tssCount+'/'+w.enduranceCount:'—']))+
 '<p class="note">Hours include deduplicated imported activities and only additional local Circuit duration beyond imported strength for the same day. Weeks without records are unknown. Comparisons use available recorded weeks, not confirmed total training. This is not Garmin Acute Load, CTL, ATL or an injury-risk score.</p></details></section>';
}
function guidanceCard(g=goalSummary().guidance){
 return '<section class="card simple-card v112-guidance"><div class="goal-card-heading"><h3>Recovery guidance</h3><span class="goal-badge '+g.kind+'"><i aria-hidden="true"></i>Dashboard</span></div><h4>'+esc(g.title)+'</h4><p>'+esc(g.reason)+'</p>'+(g.context.length?'<p class="note">'+esc(g.context.join(' '))+'</p>':'')+(g.advice?'<p class="note">'+esc(g.advice.recheck)+'</p>':'')+button('Review training plan','plan')+'<p class="note">Guidance, not Garmin recovery hours or a prescribed change to your plan.</p></section>';
}
function recoveryCard(brief=false){
 const q=goalSummary(),r=q.recovery;
 if(brief)return '<button type="button" class="insight-shortcut" data-go="garmin"><div><strong>Daily readiness</strong><small>'+esc(r.reason)+'</small></div>'+insightBadge(r)+'<span class="insight-chevron" aria-hidden="true">›</span></button>';
 const show=(s,v)=>v==null?'—':n(v,s.digits)+(s.unit?' '+s.unit:'');
 const titleFor=s=>s.key==='duration'||s.key==='tss'?'7 completed days vs earlier recorded weeks':s.key==='battery'?'Completed-day context · sample time can vary':'Last 3 days vs preceding 28 days';
 return '<section class="card goal-card insight-card v112-recovery"><div class="goal-card-heading"><h3>Daily readiness</h3>'+insightBadge(r)+'</div><p class="note">Recovery indicator · dashboard assessment · '+r.available+'/3 primary wellness trends available</p>'+coachingDetails(r)+
 '<div class="v112-recovery-context"><div><span class="label">Latest Body Battery</span><strong>'+(r.battery?n(r.battery.value,0)+'/100':'—')+'</strong><small>'+esc(r.battery?date(r.battery.date)+' · sample time unknown':'No recorded value')+'</small></div><div><span class="label">Morning check-in</span><strong>'+(r.check?'Recorded':'Not entered')+'</strong><small>'+ (r.check?'Fatigue: '+esc(r.check.fatigue):'Optional personal context')+'</small></div></div>'+
 '<div class="insight-signals">'+r.signals.map(s=>'<div class="insight-row"><div><strong>'+esc(s.label)+'</strong><small>'+esc(titleFor(s))+'</small></div><div class="insight-measure"><strong>'+show(s,s.current)+'</strong><small>'+esc(s.usable?'Baseline '+show(s,s.baseline):'Insufficient baseline')+'</small>'+(s.flag?'<span class="sport-status caution">Review change</span>':s.supporting&&s.changed?'<span class="sport-status caution">Lower · context only</span>':'')+'</div></div>').join('')+'</div>'+
 (r.readiness?'<div class="insight-row"><div><strong>Garmin reported readiness</strong><small>'+esc(date(r.readiness.date))+'</small></div><strong>'+n(r.readiness.value,0)+'/100</strong></div>':'')+
 '<details><summary>How this assessment works</summary><p>Primary trends compare at least two recent days to at least seven earlier readings. Review cues: sleep at least 1 h lower, resting pulse at least 5 bpm higher, HRV at least 15% and 5 ms lower than your own baseline. Body Battery uses completed days only and is supporting context, not an independent readiness verdict. Recorded volume and reported TSS increases, where comparisons are available, also prompt review. Check-ins can override near-baseline measurements. These are conservative review heuristics, not validated medical thresholds, a Garmin score or clearance to train. Missing readings remain unknown.</p></details></section>';
}
function weeklyReviewCard(t,w,r){
 const a=Coach.weeklyPerformance(state,summaryWorkoutRows(),today()),c=a.current,p=a.prior;
 const metrics=[['Recorded training',c.hours,n(c.hours)+' h',signed(a.change.hours,1,' h')],['Recorded sessions',c.sessions,n(c.sessions,0),signed(a.change.sessions,0)],['Average weight',c.weight,n(c.weight)+' kg',signed(a.change.weight,1,' kg')],['Plan adherence',c.adherence,c.adherence==null?'—':n(c.adherence*100,0)+'%',signed(a.change.adherence==null?null:a.change.adherence*100,0,' pp')]];
 return '<section class="card goal-card insight-card weekly-review"><div class="goal-card-heading"><h3>Weekly review</h3><span class="note">7 completed days</span></div><p class="note">'+esc(date(c.start)+' – '+date(c.end))+'</p><div class="goal-pairs review-metrics">'+metrics.map(([label,value,display,change])=>'<div><span>'+esc(label)+'</span><strong>'+(value==null?'—':esc(display))+'</strong><small>'+esc(change==='—'?'No comparison':change+' vs prior')+'</small></div>').join('')+'</div>'+
 '<details><summary>Weekly breakdown &amp; focus</summary><p class="note">Previous period: '+esc(date(p.start)+' – '+date(p.end))+'</p>'+table(['Discipline','Recent hours','Prior hours'],c.sports.map((s,i)=>[s.sport,n(s.hours),n(p.sports[i].hours)]))+'<p class="note">Weight averages require at least 3 recorded days per period ('+c.weightCount+' and '+p.weightCount+' recorded). Plan comparisons require all seven plan days, assessable durations and recorded activity evidence. Credit is capped by day and discipline. An absent record is not a zero; partial imports can limit comparisons.</p>'+table(['Recorded metric','Recent','Prior'],[['Planned hours',n(c.plannedHours),n(p.plannedHours)],['Hours credited',n(c.credited),n(p.credited)],['Complete nutrition days',c.completeDays+'/7',p.completeDays+'/7'],['Energy on complete days (kcal)',n(c.energy.value,0),n(p.energy.value,0)],['Protein on complete days (g)',n(c.protein.value,0),n(p.protein.value,0)],['Carbs on complete days (g)',n(c.carbs.value,0),n(p.carbs.value,0)],['Mean sleep (h)',n(c.sleep),n(p.sleep)],['Sleep records',c.sleepDays,p.sleepDays],['RENPHO mean body fat (%)',n(c.fat),n(p.fat)],['RENPHO body-fat readings',c.fatDays,p.fatDays],['Circuit sessions (separate)',c.circuits,p.circuits],['Circuit elapsed minutes',n(c.circuitMinutes,0),n(p.circuitMinutes,0)]])+'<p class="note">Nutrition averages use complete logged days only; sleep and body fat use recorded measurements. Circuit minutes are not added to endurance totals.</p>'+weeklyFocus(t,w,r)+'</details></section>';
}
function personalBests(){
 const rows=Progress.bestSessions(summaryWorkoutRows(),today());
 return '<h2>Personal bests · recorded sessions</h2><section class="card goal-card insight-card"><div class="insight-signals">'+rows.map(x=>{
  const b=x.best,val=b?(x.kind==='pace'?C.formatPace(b.value):n(b.value,0))+' '+x.unit:'—',detail=b?date(b.date)+' · '+n(b.distance==null?null:b.distance/1000,2)+' km · '+raceTime(b.hours*60):'No qualifying session';
  return '<div class="insight-row"><div><strong>'+esc(x.label)+'</strong><small>'+esc(x.qualifier)+' · '+x.count+' qualifying records</small><small>'+esc(detail)+'</small></div><div class="insight-measure"><strong>'+esc(val)+'</strong>'+(x.newBest?'<span class="goal-badge good">New best</span>':'')+'</div></div>';
 }).join('')+'</div><p class="note">Best full-session averages from your imported history, not distance-specific race records or an FTP test. Different terrain, pool, conditions and effort can affect comparisons.</p></section>';
}
function raceConfidence(r,brief=false){
 const e=Progress.raceEvidence(r,today());
 if(brief)return insightBadge(e);
 return '<section class="card goal-card insight-card"><div class="goal-card-heading"><h3>Race estimate confidence</h3>'+insightBadge(e)+'</div><div class="insight-signals">'+e.legs.map(l=>'<div class="insight-row"><div><strong>'+esc(l.sport)+'</strong><small>'+esc(l.source)+' · '+l.available+' qualifying sessions</small></div><div class="insight-measure"><strong>'+ (l.age==null?'—':Math.round(l.coverage*100)+'% race distance')+'</strong><small>'+esc(l.age==null?'No qualifying session':l.age===0?'Selected today':l.age+' days since selected session')+'</small>'+insightBadge(l)+'</div></div>').join('')+'</div>'+(e.kind!=='good'?'<p><strong>What to do:</strong> Confirm the recorded swim, bike and run distances and durations. Follow your planned endurance sessions and sync their records; never add a long session just to improve this indicator.</p>':'')+'<details><summary>About confidence</summary><p>Evidence is limited if any leg has fewer than two qualifying recent sessions, its selected longest session covers less than a third of race distance, or it is over 28 days old. Stronger evidence requires at least three sessions, at least half the race distance and a selected session within 14 days for every leg. Otherwise coverage is moderate. These are evidence checks on recorded sessions, not probabilities, a prediction interval or a guarantee of your race time.</p></details></section>';
}
function reminderSummary(){
 const a=Progress.reminders(state,today(),nativeReminderStatus);
 return a.length?'<button type="button" class="reminder-shortcut" data-go="data"><span class="reminder-dot" aria-hidden="true"></span><span><strong>'+a.length+' data reminder'+(a.length===1?'':'s')+'</strong><small>'+esc(a[0].name+': '+a[0].message)+'</small></span><span class="insight-chevron" aria-hidden="true">›</span></button>':'';
}
function reminderDetails(){
 const a=Progress.reminders(state,today(),nativeReminderStatus);
 return '<section class="card goal-card insight-card"><div class="goal-card-heading"><h3>Smart reminders</h3><span class="goal-badge '+(a.length?'caution':'good')+'">'+(a.length?a.length+' to review':'No flagged gaps')+'</span></div>'+
 (a.length?a.map(x=>'<div class="insight-row"><div><strong>'+esc(x.name)+'</strong><small>'+esc(x.message)+'</small></div>'+(x.target!=='data'?button('View',x.target):'')+'</div>').join(''):'<p>No missing or stale records flagged by these checks.</p>')+
 '<p class="note">Data reminders are shown in the app; optional Android coach notifications are configured in Settings → Reminders. Diary completeness is separate from nutrition sync. Imports may be incomplete.</p></section>';
}
function refreshNativeReminders(snapshot){
 nativeReminderStatus=snapshot;
 updateSyncIndicator();
 const home=$('#reminderSummary'),data=$('#reminderDetails');
 if(home)home.innerHTML=reminderSummary();
 if(data)data.innerHTML=reminderDetails();const monitor=$('#syncMonitor');if(monitor)monitor.outerHTML=syncMonitorPanel();const md=$('#myNetDiaryPanel');if(md)md.outerHTML=diaryCompletionPanel();const gd=$('#garminDiagnostics');if(gd)gd.outerHTML=garminDiagnostics();
}
function raceGoalCard(r){
 return '<section class="card goal-card race-home"><div class="goal-card-heading"><h3>Estimated race time</h3>'+raceConfidence(r,true)+'</div><div class="goal-primary">'+(r.finish==null?'—':'~ '+raceTime(r.finish,true))+'</div><p class="note">'+(r.finish==null?'Waiting for qualifying swim, bike and run data':'Extrapolated from longest qualifying sessions in 56 days')+'</p><div class="goal-sports race-times">'+r.legs.map(l=>'<div><span>'+l.sport+'</span><strong>'+(l.minutes==null?'—':raceTime(l.minutes,true))+'</strong><span class="note">'+(l.minutes==null?'No data':l.limited?'Limited evidence':esc(l.source))+'</span></div>').join('')+'</div><p class="note">Includes '+r.transition+' min transitions. Not a finish prediction; race-day conditions and fatigue can change the result.</p>'+goalLink('Race estimate details','Source sessions, assumptions and optional goals','race')+'</section>';
}
function weeklyFocus(){
 const x=goalSummary().weekly;
 return '<section class="card goal-card weekly-focus"><h3>This week’s focus</h3><strong>'+esc(x.title)+'</strong><p>'+esc(x.reason)+'</p>'+button('Review focus',x.target)+'</section>';
}

function activityStrip(){
 const end=C.day(today()),rows=recent(summaryWorkoutRows().filter(x=>actual(x)&&x.type!=='Day Off'),7);
 const values=Array.from({length:7},(_,i)=>{
  const day=C.fromDay(end-6+i),a=rows.filter(x=>x.date===day);
  const strength=(state.circuitSessions||[]).filter(h=>Circuit17.dayKey(h.at)===day&&h.entries.some(e=>e.done)).length;return {day,h:a.length?sum(a,'hours'):null,strength};
 });
 const peak=Math.max(1,...values.map(v=>v.h??0));
 return '<section class="card activity-strip"><div class="goal-card-heading"><h3>Training week</h3><span class="note">Last 7 days · recorded hours</span></div><div class="activity-days">'+values.map((v,i)=>{
  const d=new Date(v.day+'T00:00:00Z'),lbl=d.toLocaleDateString('en-AU',{weekday:'short',timeZone:'UTC'}),amount=v.h==null?'—':n(v.h,1)+'h';
  return '<div class="activity-day'+(i===6?' current':'')+'" aria-label="'+esc(date(v.day)+': '+(v.h==null?'No recorded activity':n(v.h,1)+' imported hours')+(v.strength?' · '+v.strength+' Circuit sessions':''))+'"><span>'+esc(lbl)+'</span><strong>'+d.getUTCDate()+'</strong><div class="activity-day-track" aria-hidden="true">'+(v.h==null?'':'<i style="height:'+Math.max(8,100*v.h/peak)+'%"></i>')+'</div><small>'+amount+'</small>'+(v.strength?'<span class="c17-day-mark">C ×'+v.strength+'</span>':'<span class="c17-day-mark empty-mark">·</span>')+'</div>';
 }).join('')+'</div><p class="note">Dash = no imported activity, not confirmed rest. C marks completed Circuit sessions separately.</p></section>';
}
function nutritionHome(){
 const a=last(state.nutrition.filter(x=>x.date<=today())),t=state.targets,ratio=a?.kcal!=null&&t.kcal>0?Math.min(100,100*a.kcal/t.kcal):null;
 const meter=(key,label,color)=>{
  const v=a?.[key],target=t[key],pct=v!=null&&target>0?Math.min(100,100*v/target):null;
  return '<div class="macro-row"><div class="row"><span>'+label+'</span><strong>'+n(v,0)+' g'+(target>0?' <small>/ '+n(target,0)+' g</small>':'')+'</strong></div><div class="macro-track" aria-hidden="true">'+(pct==null?'':'<i style="width:'+pct+'%;background:'+color+'"></i>')+'</div></div>';
 };
 return '<section class="card goal-card nutrition-home"><div class="goal-card-heading"><h3>Nutrition</h3><span class="goal-badge '+(a?.complete?'good':'neutral')+'">'+(a?a.complete?'Complete log':'Incomplete log':'No log')+'</span></div>'+
 '<div class="nutrition-summary"><div class="progress-disc" style="--progress:'+(ratio??0)+'%;--disc-color:var(--accent)" role="img" aria-label="'+esc(a?.kcal==null?'No energy logged':n(a.kcal,0)+' kcal logged')+'"><div><strong>'+n(a?.kcal,0)+'</strong><small>kcal</small></div></div><div><strong class="summary-label">Energy logged</strong><p class="note">'+(a?esc(date(a.date)+' · '+(a.source==='MyNetDiary · Health Connect'?'MyNetDiary':'Historical log')):'No nutrition record')+'</p><p class="note">'+(t.kcal>0?'Your target: '+n(t.kcal,0)+' kcal':'No energy target set')+'</p>'+(a?.water!=null?'<p class="water-value">Logged water <strong>'+n(a.water/1000,2)+' L</strong></p>':'')+'</div></div>'+
 '<div class="macro-list">'+meter('protein','Protein','var(--accent)')+meter('carbs','Carbs','var(--blue)')+meter('fat','Fat','var(--orange)')+'</div><p class="note">Bars compare logged values with your own targets when set. Incomplete diaries may underreport intake.</p>'+(page==='nutrition'?'':goalLink('Nutrition details','MyNetDiary logs, hydration and targets','nutrition'))+'</section>';
}
function overviewRecovery(){
 const rows=garminDays(),r=Progress.recovery(rows,summaryWorkoutRows(),today(),state),metrics=[['sleepHours','Sleep','h',1,'var(--blue)'],['restingHr','Resting HR','bpm',0,'var(--orange)'],['hrv','Overnight HRV','ms',0,'var(--accent)'],['battery','Body Battery','/100',0,'var(--violet)']];
 return '<section class="card goal-card recovery-home"><div class="goal-card-heading"><h3>Recovery</h3>'+insightBadge(r)+'</div><div class="recovery-metrics">'+metrics.map(([k,l,u,d,c])=>{
  const a=last(rows.filter(x=>Number.isFinite(x[k])));
  return '<div class="recovery-metric" style="--metric:'+c+'"><span>'+l+'</span><strong>'+n(a?.[k],d)+' <small>'+u+'</small></strong><small>'+ (a?esc(date(a.date)):'Not recorded')+'</small></div>';
 }).join('')+'</div><p class="goal-explanation">'+esc(r.reason)+'</p>'+goalLink('Recovery details','Garmin trends and personal baseline','garmin')+'</section>';
}
// V6 plan-first home and calendar. No remote credentials or invented sessions.
let planOffset=0;
function coachEvidence(){const rows=summaryWorkoutRows(),end=today();return Coach.readiness(state,rows,end,v8Recovery())}
function planSession(e){
 const sport=({Swim:"swim",Bike:"bike",Run:"run",Strength:"strength","Day Off":"rest"})[e.type]||"other";
 return '<div class="plan-session sport-'+sport+'"><div class="v151-plan-content">'+v151SportIcon(e.type)+'<div class="v151-plan-copy"><span class="sport-pill">'+esc(e.type==='Day Off'?'Rest':e.type)+'</span><strong>'+esc(e.title||e.type)+'</strong><small>'+esc(e.type)+(e.planned>0?' · '+n(e.planned*60,0)+' min':e.type!=='Day Off'?' · duration not supplied':'')+(e.plannedDistance>0?' · '+n(e.plannedDistance/1000,1)+' km':'')+'</small></div></div>'+(e.description||e.coachComments?'<details><summary>Workout instructions</summary>'+(e.description?'<p class="workout-note">'+esc(e.description)+'</p>':'')+(e.coachComments?'<p class="workout-note"><strong>Coach notes</strong> '+esc(e.coachComments)+'</p>':'')+'</details>':'')+'</div>'
}
function planCoverageText(){
 const c=Coach.coverage(state,today());return c.through?'Plan records through '+date(c.through)+(c.latest?' · snapshot imported '+date(c.latest.slice(0,10)):' · from workouts CSV'):'No current or upcoming plan records imported';
}
function coachHome(){
 const rows=summaryWorkoutRows(),r=coachEvidence(),a=Coach.dailyCoach(state,rows,today(),r),d=a.today;
 return '<section class="card coach-today"><div class="goal-card-heading"><h3>Today · TrainingPeaks plan</h3>'+button('Calendar','plan')+'</div><p class="note">'+esc(planCoverageText())+'</p>'+
 (d.entries.length?d.entries.map(planSession).join(''):empty(d.known?'No session listed in imported plan':'Import your upcoming plan to see today’s sessions'))+
 (d.completed.length?'<p class="note">'+d.completed.length+' recorded activities · '+n(d.completed.reduce((v,w)=>v+w.hours,0)*60,0)+' min (not exact session matching)</p>':'')+
 '<div class="coach-readiness"><div><span class="label">Daily recovery</span><h3>'+esc(r.label)+'</h3><p class="note">'+esc(r.reason)+'</p></div>'+(r.score==null?'<span class="goal-badge neutral">Dashboard assessment</span>':'<div class="coach-score"><strong>'+n(r.score,0)+'</strong><small>Garmin / 100</small></div>')+'</div>'+
 nutritionPlanContext(a)+'<h3>Daily performance advisor</h3><ul class="coach-list">'+a.priorities.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul><details><summary>Plan and recovery details</summary><ul class="coach-list">'+a.items.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></details>'+button('Recovery details','garmin')+'<p class="note">Your TrainingPeaks plan remains unchanged. Review cues are not a medical assessment or clearance to train.</p></section>';
}
function nutritionPlanContext(a){
 const d=state.nutrition.find(x=>x.date===today()),complete=d?.complete,carb=complete&&d.carbs!=null?n(d.carbs,0)+' g':'—',energy=complete&&d.kcal!=null?n(d.kcal,0)+' kcal':'—';
 return '<details><summary>Fuelling context</summary><div class="coach-metrics"><div><span class="label">Planned endurance</span><strong>'+n(a.hours>0?a.hours*60:null,0)+' min</strong></div><div><span class="label">Complete diary carbs</span><strong>'+carb+'</strong></div><div><span class="label">Complete diary energy</span><strong>'+energy+'</strong></div></div><p class="note">'+(state.targets.carbs>0?'Your configured daily carbohydrate target: '+n(state.targets.carbs,0)+' g. ':'No personal carbohydrate target configured. ')+(complete?'Review fuel needs for the planned sessions; the diary total is not a measure of workout fuelling.':'Incomplete diary is not evidence of insufficient intake.')+'</p>'+button('Nutrition details','nutrition')+'</details>';
}
function planWeekCard(compact=false){
 const end=today(),start=C.fromDay(C.day(C.week(end))+(compact?0:planOffset)*7),last=C.fromDay(C.day(start)+6),p=Coach.compliance(state,summaryWorkoutRows(),start,last,end);
 const progress=p.ratio===null?'—':Math.round(p.ratio*100)+'%';
 return '<section class="card plan-calendar"><div class="goal-card-heading"><h3>TrainingPeaks · '+esc(date(start))+' – '+esc(date(last))+'</h3>'+(compact?button('Full calendar','plan'):'')+'</div>'+
 weekStrip(p.days,end)+(compact?'':'<div class="c17-actions"><button class="subtle" id="planPrev">‹ Previous week</button><button class="subtle" id="planToday">This week</button><button class="subtle" id="planNext">Next week ›</button></div>')+
 '<div class="coach-metrics"><div><span class="label">Planned this week</span><strong>'+n(p.days.reduce((s,d)=>s+(d.hours||0),0)||null,1)+' h</strong></div><div><span class="label">Elapsed plan credit</span><strong>'+progress+'</strong></div><div><span class="label">Plan days known</span><strong>'+p.days.filter(d=>d.known).length+'/7</strong></div></div>'+
 '<p class="note">'+(p.goal>0?n(p.credited,1)+' of '+n(p.goal,1)+' planned hours credited through yesterday · ':'No elapsed duration-based plan credit · ')+'Plan credit capped per day and discipline, not exact session matching.</p>'+
 p.days.map(d=>'<div id="plan-day-'+d.date+'" class="plan-day'+(d.date===end?' plan-today':'')+'"><div class="plan-date"><strong>'+esc(new Date(d.date+'T00:00:00Z').toLocaleDateString('en-AU',{weekday:'short',timeZone:'UTC'}))+'</strong><small>'+esc(date(d.date))+'</small></div><div class="plan-day-content">'+
 (d.entries.length?d.entries.map(planSession).join(''):'<p class="note">'+(d.known?'No session listed':'Plan not imported')+'</p>')+
 (d.date<=end?d.groups.filter(g=>g.creditHours>0||g.goal>0).map(g=>'<div class="plan-actual"><span>'+esc(g.type)+'</span><span>'+ (g.creditHours>0?n(g.creditHours*60,0)+' min logged'+(g.localHours?' (includes Circuit credit)':''):'No actual recorded')+(g.goal>0?' / '+n(g.goal*60,0)+' min planned':'')+'</span></div>').join(''):'')+
 (d.strength.length?'<p class="note">Circuit: '+d.strength.length+' recorded session'+(d.strength.length===1?'':'s')+' (separate strength log)</p>':'')+'</div></div>').join('')+
 '<p class="note">Rest is shown only if explicitly recorded. Future entries are planned only. Missing activities may reflect incomplete imports. '+esc(planCoverageText())+'.</p>'+(compact?'':button('Import or refresh plan','data'))+'</section>';
}
function planPage(){return v15Heading('Training calendar','Upcoming plan and recorded duration')+planWeekCard()}
let calendarNativeStatus={connected:false,busy:false,message:''},calendarResult='',calendarError=false;
function calendarSubscriptionPanel(){
 const supported=typeof window.AndroidSync!=='undefined'&&typeof window.AndroidSync.calendarStatus==='function';
 if(!supported)return '<section class="card"><h3>TrainingPeaks calendar link</h3><p class="note">The calendar subscription is available in Fitness Dashboard on Android. CSV import is the fallback on the web.</p></section>';
 const c=calendarNativeStatus,days=(state.planDays||[]).filter(d=>d.source==='TrainingPeaks calendar subscription');
 const latest=days.map(d=>d.at).sort().at(-1),last=days.filter(d=>d.date>=today()).map(d=>d.date).sort().at(-1);
 const status=c.busy?'Refreshing…':calendarResult||c.message|| (c.connected?'Connected · ready to refresh':'Not connected');
 return '<section class="card" id="calendarSubscription"><div class="goal-card-heading"><h3>TrainingPeaks calendar link</h3>'+v153Status(c.busy?'busy':calendarError?'caution':c.connected?'good':'neutral',c.busy?'Syncing':calendarError?'Needs attention':c.connected?'Connected':'Not connected')+'</div>'+
 '<p class="note">TrainingPeaks → Settings → Account → Calendar. Your private link is encrypted and excluded from backups.</p>'+
 '<p role="status" class="status">'+esc(status)+'</p><p class="note">Last imported: '+esc(latest?new Date(latest).toLocaleString('en-AU',{timeZone:'Australia/Brisbane',dateStyle:'medium',timeStyle:'short'}):'Not yet imported')+' · Upcoming entries through '+esc(last?date(last):'—')+'</p>'+
 '<form id="calendarConnect"><label>'+ (c.connected?'Replace calendar link':'Calendar subscription URL')+'<input type="password" name="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="webcal://…" required maxlength="4096" '+(c.busy?'disabled':'')+'></label><button type="submit" '+(c.busy?'disabled':'')+'>'+(c.connected?'Replace &amp; sync':'Connect &amp; sync')+'</button></form>'+
 (c.connected?'<div class="c17-actions"><button type="button" id="calendarRefresh" class="subtle" '+(c.busy?'disabled':'')+'>Refresh calendar</button><button type="button" id="calendarDisconnect" class="subtle" '+(c.busy?'disabled':'')+'>Disconnect</button></div>':'')+
 v153Disclosure('Calendar sync information','<p class="note">Refreshes on demand or foreground, at most every 6 hours per open session. TrainingPeaks supplies a 14-day future window; changes may take up to 24 hours. Only covered upcoming days are updated. Completed history is unchanged.</p>')+'</section>';
}
function connectTrainingCalendar(form){
 if(loadError){toast('Restore a valid backup first');return}
 if(calendarNativeStatus.busy)return;
 const url=String(new FormData(form).get('url')||'').trim();
 if(!url){toast('Paste the calendar link');return}
 if(!confirm('Connect this TrainingPeaks calendar and refresh the upcoming plan? Manual plan entries within the covered dates will be replaced; actual workouts are untouched.'))return;
 calendarResult='';calendarError=false;form.reset();
 window.AndroidSync.connectCalendar(url);
}
window.refreshTrainingCalendar=function(){
 if(!window.AndroidSync||typeof window.AndroidSync.calendarStatus!=='function')return;
 try{
  const previous=calendarNativeStatus,cur=JSON.parse(window.AndroidSync.calendarStatus());
  calendarNativeStatus=cur;updateSyncIndicator();
  if(cur.busy){calendarResult='';calendarError=false}
  if(cur.length>0){
   try{
    if(loadError)throw Error('Restore a valid backup first');
    if(cur.length>2*1024*1024)throw Error('Calendar feed exceeds the supported size');
    let chunks=[];
    for(let offset=0;offset<cur.length;offset+=32768){
     const part=window.AndroidSync.calendarChunk(offset);
     if(!part)throw Error('Calendar transfer interrupted');
     chunks.push(part);
    }
    const text=chunks.join('');
    if(text.length!==cur.length)throw Error('Calendar transfer interrupted');
    const result=TrainingCalendar.parse(text,today()),next=structuredClone(state);
    next.planDays=TrainingCalendar.merge(next.planDays||[],result,today());
    calendarResult=result.count+' upcoming entries imported'+(result.unknown?' · '+result.unknown+' without duration or distance':'');
    next.imports.push({name:'TrainingPeaks calendar',at:new Date().toISOString(),message:calendarResult});
    if(!save(next,false))throw Error('Unable to save calendar; existing plan retained');
    calendarError=false;
    toast('TrainingPeaks calendar refreshed','success');
   }catch(err){calendarError=true;calendarResult='Calendar not imported: '+err.message;toast(calendarResult)}
   finally{window.AndroidSync.clearCalendarPayload();calendarNativeStatus.length=0}
   syncRender();
  }else if(cur.busy!==previous.busy||cur.connected!==previous.connected||cur.message!==previous.message){
   if(!cur.busy&&cur.message){calendarResult=cur.message;calendarError=/could not|invalid|paste a valid/i.test(cur.message)}
   const panel=$('#calendarSubscription');if(panel&&!panel.querySelector('input')?.value)panel.outerHTML=calendarSubscriptionPanel();
  }
 }catch(_){calendarError=true;calendarResult='Calendar status could not be read';toast(calendarResult)}
};
function planImportPanel(){
 const start=today(),end=C.fromDay(C.day(start)+13);
 return '<section class="card" id="planImportPanel"><h3>Import upcoming TrainingPeaks plan · CSV fallback</h3><p class="note">Use a CSV with WorkoutDay, WorkoutType, Title, PlannedDuration (hours), PlannedDistanceInMeters, and optional WorkoutDescription or CoachComments. Use a calendar export containing these fields or copy your plan into the template. If you have a calendar subscription link, use Settings → Manage connections instead. No TrainingPeaks login/API access is required.</p><p>'+esc(planCoverageText())+'</p><button type="button" class="subtle" id="planTemplate">Download blank plan CSV template</button><form id="planImport"><div class="fields"><label>Replace plan from<input type="date" name="start" value="'+start+'" required></label><label>Through<input type="date" name="end" value="'+end+'" required></label></div><label>Plan CSV<input type="file" id="planFile" name="file" accept=".csv,text/csv"></label><label>Or paste CSV text<textarea name="csv" rows="4" placeholder="WorkoutDay,WorkoutType,Title,PlannedDuration,PlannedDistanceInMeters"></textarea></label><p class="note">Import only the full schedule for the chosen date range. Existing planned entries in that range will be replaced, including dates with no sessions. Actual activities, nutrition, body composition and recorded strength history are untouched. Import completed workouts separately.</p><button type="submit">Review and import plan</button></form></section>';
}
function downloadPlanTemplate(){
 const headings='WorkoutDay,WorkoutType,Title,PlannedDuration,PlannedDistanceInMeters,WorkoutDescription,CoachComments\n';
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([headings],{type:'text/csv'}));a.download='TrainingPeaks-plan-template.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
async function importPlan(f){
 if(loadError){toast('Restore a valid backup first');return}
 try{
  const v=new FormData(f),file=v.get('file'),paste=String(v.get('csv')||'').trim();if(file?.size>20*1024*1024||paste.length>20*1024*1024)throw Error('Plan exceeds 20 MB');if(file?.size&&paste)throw Error('Choose either a file or pasted CSV, not both');
  const txt=file?.size?await file.text():paste;if(!txt)throw Error('Choose a plan file or paste CSV');
  const r=Coach.parsePlan(txt,v.get('start'),v.get('end'));
  if(!confirm('Replace planned entries from '+v.get('start')+' through '+v.get('end')+' with '+r.count+' imported entries? '+r.empty+' dates contain no plan entries, '+r.skipped+' rows outside the range or without plan fields, '+r.duplicates+' exact duplicates. Actual history is unchanged.'))return;
  const next=structuredClone(state);next.planDays=Coach.mergePlan(next.planDays||[],r.days);
  next.imports.push({name:'TrainingPeaks plan',at:new Date().toISOString(),message:r.count+' entries · '+r.days.length+' days · '+r.empty+' empty days'});
  if(save(next)){toast('TrainingPeaks plan refreshed','success');go('plan')}
 }catch(err){toast('Plan not imported: '+err.message)}
}
function raceRangeCard(r){
 const rows=Coach.raceRange(r,summaryWorkoutRows(),today());
 return '<section class="card"><h3>Recent-session pace scenarios</h3>'+table(['Leg','Illustrative time range','Qualifying sessions'],rows.map(x=>[x.sport,x.min==null?'Insufficient data':raceTime(x.min,true)+' – '+raceTime(x.max,true),x.count]))+'<p class="note">Range is the fastest to slowest full-distance extrapolation of recorded sessions covering at least a third of their race leg over 56 days. This is variation in training pace, not a race prediction or statistical confidence interval. The primary estimate still uses the longest qualifying session.</p></section>';
}
// V7: display preferences are separate from workout and measurement history.
const THEME_KEY='fitness-dashboard-appearance-v13',MOTION_KEY='fitness-dashboard-motion-v13';
let motion='system';try{if(localStorage.getItem(MOTION_KEY)==='off')motion='off'}catch{}
const motionQuery=window.matchMedia?.('(prefers-reduced-motion: reduce)');
const motionEnabled=()=>motion!=='off'&&!motionQuery?.matches;
function applyMotion(){if(document.documentElement)document.documentElement.dataset.motion=motionEnabled()?'on':'off'}
function changeMotion(value){if(!['system','off'].includes(value))return;motion=value;try{localStorage.setItem(MOTION_KEY,value)}catch{toast('Motion preference could not be saved')}applyMotion();render()}
motionQuery?.addEventListener?.('change',applyMotion);
let appearance='dark';try{const a=localStorage.getItem(THEME_KEY);if(['dark','light','system'].includes(a))appearance=a}catch{}
const schemeQuery=window.matchMedia?.('(prefers-color-scheme: dark)');
const darkMode=()=>appearance==='dark'||appearance==='system'&&!!schemeQuery?.matches;
function paintQuickTheme(dark){
 const b=document.getElementById?.('quickThemeToggle');if(!b)return;
 const label=dark?'Switch to light mode':'Switch to dark mode';
 b.setAttribute('aria-label',label);b.setAttribute('title',label);b.setAttribute('aria-pressed',String(dark));
 const icon=b.querySelector('.quick-theme-icon');if(icon){const glyph=dark?'☾':'☀';if(icon.textContent!==glyph){icon.textContent=glyph;if(motionEnabled()&&icon.animate){icon.getAnimations?.().forEach(a=>a.cancel());icon.animate([{opacity:.45,transform:'rotate(-12deg) scale(.88)'},{opacity:1,transform:'rotate(0) scale(1)'}],{duration:220,easing:'cubic-bezier(.2,.7,.2,1)'})}}}
}
function applyAppearance(){
 const dark=darkMode();paintQuickTheme(dark);
 if(document.documentElement){document.documentElement.dataset.theme=dark?'dark':'light';document.documentElement.style.colorScheme=dark?'dark':'light'}
 const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute('content',dark?'#090a0b':'#eeefee');
 try{window.AndroidSync?.setAppearance?.(dark)}catch{}
}
function changeAppearance(value,redraw=true){if(!['dark','light','system'].includes(value))return;appearance=value;try{localStorage.setItem(THEME_KEY,value)}catch{toast('Appearance could not be saved')}applyAppearance();if(redraw)render();else{document.querySelectorAll?.('[data-appearance]').forEach(b=>{const selected=b.dataset.appearance===appearance;b.setAttribute('aria-pressed',String(selected));b.classList.toggle('chosen',selected)});scheduleCharts()}}
document.getElementById?.('quickThemeToggle')?.addEventListener('click',()=>{haptic();changeAppearance(darkMode()?'light':'dark',false)});
schemeQuery?.addEventListener?.('change',()=>{if(appearance==='system'){applyAppearance();scheduleCharts()}});
function chartColor(color){if(!darkMode())return color;return {'#bd450f':'#ffb377','#23648b':'#7fb7fd','#a66b2b':'#edc078','#7355a0':'#baadf8','#716d80':'#a6b2c2','#756b85':'#c9b7e7','#666761':'#aab6c5','#d9d8d2':'#34414e'}[color]||color}
function appearanceCard(){return '<section class="card v13-panel"><div class="goal-card-heading"><h3>Theme</h3></div><div class="v13-theme-choice" role="group" aria-label="Appearance">'+[['dark','Dark'],['light','Light'],['system','System']].map(([k,l])=>'<button type="button" data-appearance="'+k+'" aria-pressed="'+(appearance===k)+'" class="'+(appearance===k?'selected':'')+'">'+l+'</button>').join('')+'</div><label class="preference-row"><span>Motion effects</span><select data-motion aria-label="Motion effects"><option value="system" '+(motion==='system'?'selected':'')+'>Follow system</option><option value="off" '+(motion==='off'?'selected':'')+'>Off</option></select></label></section>'}
const HOME_PREF_KEY='fitness-dashboard-home-v7';
const HOME_LABELS={weight:'Weight',fat:'Body fat',nutrition:'Nutrition',recovery:'Recovery',advisor:'Daily review',strength:'Circuit'};
let prefs={days:30,hidden:[]};
try{const x=JSON.parse(localStorage.getItem(HOME_PREF_KEY)||'{}');if([7,30,90].includes(x.days))prefs.days=x.days;if(Array.isArray(x.hidden))prefs.hidden=x.hidden.filter(k=>Object.hasOwn(HOME_LABELS,k))}catch{}
function storePrefs(){try{localStorage.setItem(HOME_PREF_KEY,JSON.stringify(prefs))}catch{toast('Preferences could not be saved')}}
function shown(key,html){return prefs.hidden.includes(key)?'':html}
function period(){return '<div class="range-heading"><span>Chart period</span><div class="range-switch" role="group" aria-label="Chart period">'+[7,30,90].map(d=>'<button type="button" data-days="'+d+'" aria-pressed="'+(d===prefs.days)+'" class="'+(d===prefs.days?'chosen':'')+'">'+d+'d</button>').join('')+'</div></div>'}
function dayPoints(){return Array.from({length:prefs.days},(_,i)=>C.day(today())-prefs.days+1+i)}
function miniMetric(key,label,value,unit,detail,target,sport){return shown(key,'<button type="button" class="mini-metric card" data-go="'+target+'"><div class="mini-title"><span>'+esc(label)+'</span><span class="mini-arrow" aria-hidden="true">›</span></div><strong style="color:var(--'+sport+')">'+esc(value)+' <small>'+esc(unit)+'</small></strong><span class="mini-note">'+esc(detail)+'</span></button>')}
function homeSettings(){return '<h2>Customise detailed dashboard</h2><section class="card"><p class="note">Choose which optional cards appear in the detailed dashboard. The simplified Today screen is unchanged.</p>'+Object.entries(HOME_LABELS).map(([key,label])=>'<label class="preference-row"><span>'+esc(label)+'</span><input type="checkbox" data-home-pref="'+key+'" '+(!prefs.hidden.includes(key)?'checked':'')+'></label>').join('')+'</section>'+button('Back to detailed dashboard','dashboardDetails')}
function homeAdvisor(r){
 const a=goalSummary();
 return '<section class="card home-review"><div class="goal-card-heading"><h3>Daily review</h3>'+button('View all','insights')+'</div>'+a.priorities.map(x=>'<button type="button" class="review-row" data-go="'+x.target+'"><span><strong>'+esc(x.title)+'</strong><small>'+esc(x.reason)+'</small></span><span class="mini-arrow" aria-hidden="true">›</span></button>').join('')+'</section>';
}

function homeToday(){
 const q=goalSummary(),a=q.a,d=a.today;
 return '<section class="card today-panel"><div class="goal-card-heading"><h3>Today’s training</h3>'+button('Calendar','plan')+'</div>'+(d.entries.length?d.entries.map(planSession).join(''):'<div class="empty compact-empty">'+(d.known?'No session listed in the imported plan':'No plan imported for today')+'</div>'+(!d.known?button('Connect TrainingPeaks','data'):''))+
 d.groups.filter(g=>g.entries.length).map(g=>{const a=Coach.groupStatus(g);return '<div class="v11-match"><span>'+esc(g.type)+'</span>'+badge(a)+'<small>'+esc(a.reason)+'</small></div>'}).join('')+
 (d.completed.length?'<p class="note">'+d.completed.length+' completed activities recorded · '+n(d.completed.reduce((v,w)=>v+w.hours,0)*60,0)+' min</p>':'')+(d.strength.length?'<p class="note">Circuit recorded · '+d.strength.length+' session(s)</p>':'')+'<button type="button" class="v112-guidance-link" data-go="garmin"><span><strong>'+esc(q.guidance.title)+'</strong><small>'+esc(q.guidance.reason)+'</small></span><span aria-hidden="true">›</span></button></section>';
}

function rawRecovery(){if(performanceRendering&&renderRecoveryCache)return renderRecoveryCache;const r=Progress.recovery(garminDays(),summaryWorkoutRows(),today(),state);if(performanceRendering)renderRecoveryCache=r;return r}
function v8Recovery(){return Coach.combinedRecovery(state,today(),rawRecovery())}
function checkInCard(){
 const r=v8Recovery(),c=r.check,select=(key,label,options,optional=false)=>'<label>'+label+'<select name="'+key+'" '+(optional?'':'required')+'><option value="">Choose…</option>'+options.map(x=>'<option value="'+x+'" '+(c?.[key]===x?'selected':'')+'>'+x[0].toUpperCase()+x.slice(1)+'</option>').join('')+'</select></label>';
 return '<section class="card v8-check"><div class="goal-card-heading"><h3>Morning recovery check-in</h3>'+badge(r)+'</div><p class="note">'+esc(r.advice?.meaning||r.reason)+'</p><details '+(!c||r.kind==='caution'?'open':'')+'><summary>'+(c?'Edit today’s check-in':'How are you feeling today?')+'</summary><form id="v8CheckIn"><div class="fields">'+select('sleep','Sleep',['poor','average','good'])+select('fatigue','Fatigue',['low','moderate','high'])+select('soreness','Soreness',['none','mild','high'])+select('stress','Stress',['low','moderate','high'])+select('pain','New / unusual pain',['none','mild','significant'],true)+select('illness','Feeling well?',['well','unwell'],true)+select('energy','Energy',['normal','low'],true)+select('appetite','Appetite',['normal','high','low'],true)+'</div><button type="submit">Save check-in</button></form></details>'+button('Garmin recovery','garmin')+'<p class="note">Subjective and Garmin evidence remain separate; neither provides medical clearance.</p></section>';
}
function dailyBrief(){
 const rows=summaryWorkoutRows(),r=Progress.recovery(garminDays(),rows,today(),state),a=Coach.adaptiveDay(state,rows,today(),r),p=nutritionContext().get(0);
 const target=p.s.adaptive?(p.targets?.kcal>0?n(p.targets.kcal,0)+' kcal agreed target':p.smart?n(p.smart.energy[0],0)+'–'+n(p.smart.energy[1],0)+' kcal estimated guide':'Fuelling guide pending plan/profile'):(state.targets.kcal>0?n(state.targets.kcal,0)+' kcal manual target':'Manual targets not set');
 return '<section class="card v8-brief"><div class="goal-card-heading"><h3>Daily briefing</h3><span class="goal-badge '+a.recovery.kind+'">'+esc(a.action)+'</span></div><ul class="coach-list">'+a.reasons.map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul><div class="v8-fuel-summary"><span class="label">Today’s nutrition</span><strong>'+esc(target)+'</strong><small>Fuel training and recovery; not a calorie limit.</small>'+button('Open nutrition coach','nutrition')+button('Review training availability','schedule')+'</div></section>';
}
function v8DisciplineCard(r){
 const a=goalSummary().details;
 return '<section class="card"><h3>Discipline readiness · evidence</h3><p class="note">Last 28 completed plan days; '+a.legs[0].known+'/28 days covered. No composite readiness score or prescribed distance.</p>'+a.legs.map(l=>'<div class="insight-row"><div><strong>'+esc(l.sport)+'</strong><small>'+l.sessions+' recorded sessions · longest '+(l.longest==null?'—':n(l.longest,1)+' km')+' / '+n(l.raceKm,1)+' km race distance</small><small>'+ (l.planned==null?'No duration plan available':n(l.credited,1)+' / '+n(l.planned,1)+' h credited')+'</small></div><div class="insight-measure"><strong>'+ (l.ratio==null?'—':n(l.ratio*100,0)+'%')+'</strong><small>Plan credit</small></div></div>').join('')+
 '<div class="insight-row"><div><strong>Strength</strong><small>'+a.strength+' Circuit sessions in 28 days (separate log)</small></div>'+button('Circuit','strength')+'</div><div class="insight-row"><div><strong>Race fuel & heat practice</strong><small>'+a.practices+' completed practice logs · '+a.tolerated+' comfortable · '+a.heat+' warm/humid conditions in 56 days</small></div>'+button('Fuel planner','fuel')+'</div><p class="note">Practice counts are evidence, not proof of heat adaptation or race fitness.</p></section>';
}
function v8Weekly(link=true){
 const end=C.week(today()),a=Coach.weeklyPerformance(state,summaryWorkoutRows(),end),c=a.current,p=a.prior,r=state.checkIns||[],f=state.fuelPractices||[];
 const within=x=>x.date>=c.start&&x.date<=c.end,checks=r.filter(within),fuel=f.filter(x=>within(x)&&x.tolerance!=='planned');
 const advice=[];
 if(c.adherence!=null)advice.push('Recorded plan duration: '+n(c.adherence*100,0)+'% credited; '+c.unmatched+' daily discipline group(s) without a matching record. Check sync before treating these as missed.');
 else advice.push(c.coverageLabel+'. '+(c.recordedRatio==null?'No comparable duration.':n(c.recordedRatio*100,0)+'% credited for recorded plan entries only; not a full-week adherence assessment.'));
 if(c.completeDays<5)advice.push('Confirm completed nutrition diary days before reviewing intake trends.');
 if(checks.some(x=>x.sleep==='poor'||x.fatigue!=='low'||x.soreness==='high'||x.stress==='high'))advice.push('Recovery concerns were logged. Review training load and maintain recovery fuel.');
 if(fuel.some(x=>x.tolerance!=='comfortable'))advice.push('Review race-fuelling tolerance before altering the strategy.');
 if(!fuel.length)advice.push('Log a practised race-fuel session when appropriate to your existing plan.');
 return '<section class="card v8-week"><div class="goal-card-heading"><h3>Last completed week</h3><span class="goal-badge neutral">Auto report</span></div><p class="note">'+date(c.start)+' – '+date(c.end)+' · refreshes on app open/sync</p><p class="note">'+esc(c.coverageLabel)+'</p><div class="goal-pairs">'+[['Training',c.hours==null?'—':n(c.hours)+' h'],['Plan duration credit',c.adherence==null?'—':n(c.adherence*100,0)+'%'],['Weight trend',signed(a.change.weight,1,' kg')],['Complete food days',c.completeDays+'/7'],['Recovery check-ins',checks.length+'/7'],['Strength sessions',c.circuits+' recorded'],['Fuel practice',fuel.length+' recorded']].map(([l,v])=>'<div><span>'+esc(l)+'</span><strong>'+esc(v)+'</strong></div>').join('')+'</div><h3>Next week’s focus</h3><p><strong>'+esc(goalSummary().weekly.title)+'</strong> · '+esc(goalSummary().weekly.reason)+'</p><ul class="coach-list">'+advice.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>'+ (link?button('Full performance review','insights'):'')+'</section>';
}
function v8ZoneCard(){
 return '<section class="card"><h3>Smart zone review & performance testing</h3><p class="note">Uses your confirmed benchmarks and flags newer test-labelled sessions or old benchmarks for review. Ordinary session averages cannot establish thresholds.</p>'+Coach.zoneReview(state,summaryWorkoutRows(),today()).map(z=>'<div class="insight-row"><div><strong>'+z.type+' · '+z.label+'</strong><small>'+ (z.benchmark?(z.key==='ftp'?n(z.benchmark[z.key],0)+' W':C.formatPace(z.benchmark[z.key])+(z.key==='css'?' /100m':' /km'))+' · '+date(z.benchmark.date):'Not set')+'</small><small>'+esc(z.action)+(z.test?' '+date(z.test.date)+': '+esc(z.test.title):'')+'</small></div><span class="goal-badge '+(z.stale||z.test?'caution':'neutral')+'">'+(z.test?'New test':z.stale?'Review':z.benchmark?'Confirmed':'Missing')+'</span></div>').join('')+'<p class="note">Update only after checking test results. No changes are sent to TrainingPeaks.</p></section>';
}
const fuelDefaults=()=>({date:today(),sport:'Bike',hours:3,gels:0,mix:0,water:0,carbGel:25,carbMix:60,sodiumGel:0,sodiumMix:1000,capacity:3000,tolerance:'planned',heat:false});
let fuelDraft=null;
function fuelPage(){
 const f=fuelDraft||[...(state.fuelPractices||[])].sort((a,b)=>b.date.localeCompare(a.date))[0]||fuelDefaults(),t=Coach.fuelTotals(f);
 const input=(k,l,min,max,step=1)=>'<label>'+esc(l)+'<input type="number" name="'+k+'" required min="'+min+'" max="'+max+'" step="'+step+'" value="'+esc(f[k])+'"></label>';
 const select=(k,l,opts)=>'<label>'+l+'<select name="'+k+'">'+opts.map(x=>'<option '+(f[k]===x?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select></label>';
 return v15Heading('Race fuel & hydration','Plan or record familiar race fuel')+'<section class="card v153-card"><h3>Practice session</h3><p class="note">Enter quantities you intend to carry or actually used. Product values are editable examples; verify the Maurten and Precision Fuel labels. This calculator totals your inputs, not personalised intake advice.</p><form id="v8Fuel"><div class="fields"><label>Date<input type="date" name="date" value="'+esc(f.date)+'" required></label>'+select('sport','Discipline',['Swim','Bike','Run','Brick'])+input('hours','Session hours',.1,24,.1)+input('gels','Number of gels',0,100)+input('mix','Drink-mix servings',0,100,.25)+input('water','Total fluid (ml)',0,24000,50)+input('capacity','Bottle capacity (ml)',0,10000,50)+'</div><details><summary>Edit nutrition per serving</summary><div class="fields">'+input('carbGel','Carbs / gel (g)',0,150)+input('carbMix','Carbs / mix serving (g)',0,200)+input('sodiumGel','Sodium / gel (mg)',0,2000)+input('sodiumMix','Sodium / mix serving (mg)',0,3000)+'</div></details>'+select('tolerance','Status / tolerance',['planned','comfortable','some symptoms','significant symptoms'])+'<details class="v153-disclosure"><summary><span>Conditions &amp; notes</span><i aria-hidden="true"></i></summary><label class="preference-row"><span>Practised in warm / humid conditions</span><input type="checkbox" name="heat" '+(f.heat?'checked':'')+'></label><div class="fields"><label>Temperature °C (optional)<input type="number" name="temperature" min="-10" max="60" step=".1" value="'+esc(f.temperature)+'"></label><label>Humidity % (optional)<input type="number" name="humidity" min="0" max="100" step="1" value="'+esc(f.humidity)+'"></label></div><label class="preference-row"><span>Race simulation / brick rehearsal</span><input type="checkbox" name="simulation" '+(f.simulation?'checked':'')+'></label><label>Symptoms, pacing &amp; observations<textarea name="notes" maxlength="500">'+esc(f.notes)+'</textarea></label></details><details'+(pulseSweatOpen?' open':'')+'><summary>Optional sweat estimate</summary><p class="note">For a completed session only. Use dry pre/post weights, total fluid consumed above and urine passed during the session (enter zero if none). Food, clothing and measurement changes can affect the estimate.</p><div class="fields">'+[['preKg','Before (kg)',500,.01],['postKg','After (kg)',500,.01],['urineMl','Urine during (ml)',24000,1]].map(([k,l,max,step])=>'<label>'+l+'<input type="number" name="'+k+'" min="'+(k==='urineMl'?0:.01)+'" max="'+max+'" step="'+step+'" value="'+esc(f[k])+'"></label>').join('')+'</div></details><button type="submit" name="action" value="calculate">Calculate</button> <button type="submit" name="action" value="save">Save practice</button></form></section><section class="card"><h3>Fuel totals</h3><div class="goal-pairs">'+[['Carbohydrate',n(t.carbs,0)+' g · '+n(t.carbsPerHour,0)+' g/h'],['Fluid',n(t.water/1000,2)+' L · '+n(t.waterPerHour,0)+' ml/h'],['Sodium',n(t.sodium,0)+' mg · '+n(t.sodiumPerHour,0)+' mg/h'],['Fluid over carrying capacity',n(t.refill,0)+' ml'],['Estimated sweat rate',Coach.sweatRate(f)==null?'Not available':n(Coach.sweatRate(f),2)+' L/h']].map(([l,v])=>'<div><span>'+esc(l)+'</span><strong>'+esc(v)+'</strong></div>').join('')+'</div><p class="note">Sweat rate is a rough observation, not a fluid target. Fluid and sodium needs depend on individual sweat losses, weather and tolerance. Practise a familiar plan, avoid forcing fluid, and seek sports-dietitian guidance for personal targets. Significant symptoms warrant reassessment rather than increasing intake automatically.</p></section><section class="card"><h3>Practice history</h3>'+table(['Date','Sport','Carbs/h','Fluid/h','Tolerance','Conditions / notes'],[...(state.fuelPractices||[])].sort((a,b)=>b.date.localeCompare(a.date)).map(x=>[date(x.date),x.sport,n(Coach.fuelTotals(x).carbsPerHour,0)+' g',n(Coach.fuelTotals(x).waterPerHour,0)+' ml',x.tolerance,[x.heat?'Warm/humid':'',x.temperature!=null?x.temperature+'°C':'',x.humidity!=null?x.humidity+'% RH':'',x.simulation?'Simulation':'',Coach.sweatRate(x)!=null?'Sweat est. '+n(Coach.sweatRate(x),2)+' L/h':'',x.notes].filter(Boolean).join(' · ')]))+'</section>';
}
function v8ReminderSettings(){return '<section class="card"><h3>Notifications</h3><p class="note">Morning check-ins and Monday weekly reviews. Android widget shows the last dashboard refresh.</p>'+ (window.AndroidSync?.setCoachNotifications?'<form id="v8Notif"><label class="preference-row"><span>Enable morning reminders</span><input type="checkbox" name="enabled" '+(state.coachNotifications?'checked':'')+'></label><button type="submit">Save reminder preference</button></form>':'<p class="note">Available in the Android app.</p>')+'</section>'}
function saveV8Form(f,v,next,submitter){
 try{
  if(f.id==='v8CheckIn'){
   const r={date:today(),sleep:v.sleep,fatigue:v.fatigue,soreness:v.soreness,stress:v.stress};
   for(const k of ['pain','illness','energy','appetite']){if(v[k])r[k]=v[k];else if(v[k]===undefined){const old=(next.checkIns||[]).find(x=>x.date===r.date);if(old?.[k]!==undefined)r[k]=old[k];}}
   next.checkIns=[...(next.checkIns||[]).filter(x=>x.date!==r.date),r].sort((a,b)=>a.date.localeCompare(b.date));
   if(save(next))toast('Check-in saved','success');
  }else if(f.id==='v8Fuel'){
   const keys=['hours','gels','mix','water','carbGel','carbMix','sodiumGel','sodiumMix','capacity'];
   if(keys.some(k=>v[k]==null||v[k]===''))throw Error('Enter all quantities; use zero if none.');
   const r={date:v.date,sport:v.sport,...Object.fromEntries(keys.map(k=>[k,Number(v[k])])),tolerance:v.tolerance,heat:v.heat==='on',temperature:v.temperature==null||v.temperature===''?null:Number(v.temperature),humidity:v.humidity==null||v.humidity===''?null:Number(v.humidity),simulation:v.simulation==='on',notes:String(v.notes||'').slice(0,500)};
   for(const k of ['preKg','postKg','urineMl'])r[k]=v[k]==null||v[k]===''?null:Number(v[k]);
   if(r.tolerance!=='planned'&&r.date>today())throw Error('Completed practice cannot be in the future');
   next.fuelPractices=[...(next.fuelPractices||[]).filter(x=>x.date!==r.date||x.sport!==r.sport),r];
   C.validBackup(next);fuelDraft=r;
   if(submitter?.value==='save'){if(save(next))toast('Fuel practice saved','success');}else render();
  }else if(f.id==='v8Notif'){next.coachNotifications=v.enabled==='on';if(save(next)){window.AndroidSync?.setCoachNotifications?.(next.coachNotifications);toast('Reminder preference saved','success');}}
 }catch(e){toast(e.message)}
}
let lastWidgetPayload=null;
function publishWidget(){
 if(!window.AndroidSync?.coachWidget||loadError)return;
 try{const d=Coach.planFor(state,today());let summary=d.known?(d.entries.length?d.entries.map(e=>Coach.sport(e.type)).join(' + ').slice(0,110):'No session listed'):'Plan not imported';
 const args=[today(),summary,(goalSummary().priorities[0]?.title||'Open for daily briefing').slice(0,110),!!state.coachNotifications],payload=JSON.stringify(args);if(payload!==lastWidgetPayload){window.AndroidSync.coachWidget(...args);lastWidgetPayload=payload;}
 }catch{}
}
// V9 surfaces extend existing coaching, race and nutrition pages.
const v9Checks=[['kit','Prepare race kit and transition bags'],['nutrition','Confirm familiar race fuel and refill plan'],['travel','Confirm event logistics and check-in'],['bike','Check bike and equipment'],['plan','Review taper, pacing and contingency plan'],['sleep','Protect sleep and recovery routine']];
let v9Question='',v9Answer='';
function v9Adaptive(){return goalSummary().a}
function v9ActionCard(){
 const a=v9Adaptive();
 return '<section class="card v9-action"><div class="goal-card-heading"><h3>Today’s training decision</h3><span class="goal-badge '+(a.recovery.kind==='caution'||a.conflict?'caution':'neutral')+'">'+esc(a.action)+'</span></div><ul class="coach-list">'+a.reasons.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul>'+button('Review week & availability','schedule')+'<p class="note">Advice only. Your TrainingPeaks plan stays unchanged.</p></section>';
}
function v9Fatigue(){
 const a=v9Adaptive(),r=a.recovery;
 return '<section class="card"><h3>Fatigue monitoring</h3><p>'+esc(r.reason)+'</p>'+r.signals.map(s=>'<div class="insight-row"><div><strong>'+esc(s.label)+'</strong><small>'+ (s.usable?'Recent '+n(s.current,s.digits)+' '+esc(s.unit)+' · baseline '+n(s.baseline,s.digits)+' '+esc(s.unit):'Insufficient baseline data')+'</small></div><span class="goal-badge '+(s.flag?'caution':'neutral')+'">'+(s.flag?'Review':s.supporting&&s.changed?'Lower · context only':s.usable?'No large change':'Unknown')+'</span></div>').join('')+'<p class="note">'+a.difficult+' difficult check-ins in the past 7 days. Trends are review prompts, not injury predictions or a diagnosis.</p>'+button('Garmin recovery data','garmin')+'</section>';
}
function v9Forecast(r){
 const f=Coach.forecast(r,summaryWorkoutRows(),today());
 return '<section class="card"><div class="goal-card-heading"><h3>Projected finish range</h3><span class="goal-badge neutral">'+esc(f.confidence)+'</span></div><div class="value">'+(f.range?raceTime(f.range[0],true)+' – '+raceTime(f.range[1],true):'—')+'</div><p class="note">Range uses the observed pace spread of qualifying recent long sessions, plus saved transition allowance. Central estimate remains the longest qualifying session in each discipline, not your goal. This is not a probability interval; heat, elevation, course, fatigue and transitions may change the result.</p>'+f.legs.map(l=>'<div class="insight-row"><div><strong>'+esc(l.sport)+'</strong><small>'+l.range.count+' qualifying sessions · longest source '+esc(l.sessionDate||'not available')+'</small></div><strong>'+ (l.range.min!=null?raceTime(l.range.min,true)+' – '+raceTime(l.range.max,true):'—')+'</strong></div>').join('')+'</section>';
}
function v9Practices(){
 const p=Coach.practiceReview(state,today()),summ=l=>l?date(l.date)+' · '+n(Coach.fuelTotals(l).carbsPerHour,0)+' g/h · '+n(Coach.fuelTotals(l).waterPerHour,0)+' ml/h':'No comfortable practice logged. Record the next planned session and your tolerance.';
 return '<section class="card"><h3>Heat & fuel tolerance · last 56 days</h3><div class="goal-pairs">'+[['Warm/humid practices',p.heat.length],['Comfortable practices',p.comfortable.length],['Symptomatic practices',p.symptoms.length],['Race simulations',p.simulations.length]].map(([k,v])=>'<div><span>'+k+'</span><strong>'+v+'</strong></div>').join('')+'</div>'+p.comfortableBySport.map(x=>'<div class="insight-row"><div><strong>'+x.sport+'</strong><small>'+esc(summ(x.latest))+'</small></div></div>').join('')+ (p.symptoms.length?'<p class="status">You recorded symptoms during a practice. Review the specific food, drink, intensity and conditions in that log; stick with familiar tolerated strategies and seek professional advice if symptoms recur.</p>':'')+'<p class="note">Exposure counts do not establish acclimatisation. Record actual conditions and your response during planned sessions; do not force heat exposure.</p>'+button('Log practice / simulation','fuel')+'</section>';
}
function v9RaceWeek(){
 const w=Coach.raceWeek(today(),eventDate()),checked=state.raceChecklist||[];
 return '<section class="card"><div class="goal-card-heading"><h3>Race week</h3><span class="goal-badge neutral">'+esc(w.phase)+'</span></div><p class="note">'+(w.active?'Race-week mode is active. Follow your imported taper and familiar nutrition strategy; avoid new equipment or extra sessions.':w.remaining>=0?w.remaining+' days to race. Checklist available now; race-week mode activates seven days out.':'Race date has passed; review recovery and your next plan.')+'</p><form id="v9Checklist">'+v9Checks.map(([k,l])=>'<label class="preference-row"><span>'+esc(l)+'</span><input type="checkbox" name="'+k+'" '+(checked.includes(k)?'checked':'')+'></label>').join('')+'<button type="submit">Save checklist</button></form></section>';
}
function v9Schedule(){
 const rows=Coach.scheduling(state,summaryWorkoutRows(),today());
 return '<h2>Training availability</h2>'+activityStatusCard()+'<section class="card"><p class="note">Enter available training time around family and work. The imported TrainingPeaks calendar is read-only; conflicts are prompts, not automatic rescheduling.</p><form id="v9Availability"><div class="fields"><label>Date<input type="date" required name="date" value="'+today()+'"></label><label>Available minutes<input type="number" required name="minutes" min="0" max="1440" step="1"></label></div><button type="submit">Save availability</button> <button type="submit" name="action" value="clear" formnovalidate>Clear date</button></form></section><section class="card"><h3>Next seven days</h3>'+rows.map(r=>'<div class="insight-row"><div><strong>'+esc(date(r.date))+'</strong><small>'+esc(r.entries.map(x=>x.type+' · '+x.title).join(' / ')||'No session listed')+'</small><small>Plan: '+(r.minutes??'—')+' min · Available: '+(r.available??'Not set')+'</small></div><span class="goal-badge '+(r.conflict?'caution':'neutral')+'">'+(r.conflict?'Review timing':r.minutes==null?'Unknown':r.available==null?'Not set':'Fits')+'</span></div>').join('')+'</section>'+button('Open training calendar','plan');
}
function v9Reply(q){
 const shared=goalSummary();
 if(/sleep|bedtime|wake time/i.test(q)){const x=currentSleep();return (x.mean===null?'Not enough recorded sleep nights.':'Average '+n(x.mean,1)+' h across '+x.count+'/7 nights; your chosen goal is '+n(x.goal,1)+' h. Recorded shortfall below goal '+n(x.shortfall,1)+' h (not clinical sleep debt).')+' '+x.action+(x.bedtime?' Your lights-out guide is '+x.bedtime+', allowing time to wind down.':' Set your preferred wake time in Sleep coaching.');}
 if(/personal (?:record|best)|\bpb\b|longest/i.test(q)){return Progress.performanceRecords(summaryWorkoutRows(),today()).map(x=>x.label+': '+recordValue(x)+(x.best?' on '+date(x.best.date):'')).join('; ')+'. Whole-session records only.';}
 if(/fitness improv|improv.*fitness|stronger|faster|cycling fitness|running fitness|swim fitness|bike fitness/i.test(q)){const items=Progress.disciplineTrend(summaryWorkoutRows(),today()),specific=/cycl|bike/i.test(q)?'Bike':/run/i.test(q)?'Run':/swim/i.test(q)?'Swim':null;return items.filter(x=>!specific||x.sport===specific).map(trendText).join(' ')+' Compare similar planned sessions and confirm benchmarks before updating zones.';}
 if(/load|strain|overtrain/i.test(q)){const x=Progress.cardioTrend(summaryWorkoutRows(),today(),state);return 'Last 7 completed days: '+n(x.recent.hours,1)+' h endurance; earlier recorded mean '+n(x.baseline,1)+' h ('+x.baselineWeeks+'/4 earlier weeks). '+shared.trainingLoad.advice.why+' '+shared.trainingLoad.advice.actions.join(' ');}
 if(/fatigu|tired|why.*recovery|why.*feel/i.test(q)){const x=currentSleep(),load=shared.trainingLoad;return shared.recovery.advice.why+' '+(x.mean!=null?'Recorded sleep averaged '+n(x.mean,1)+' h across '+x.count+'/7 nights. ':'Sleep comparison incomplete. ')+(load.volumeUsable?'Recorded training: '+n(load.current.hours,1)+' h vs '+n(load.volumeBaseline,1)+' h earlier. ':'Training load comparison incomplete. ')+shared.integrated.reason+' '+shared.recovery.advice.actions[0]+' These are possible contributing factors, not proof of a cause.';}
 if(/which discipline|weakest|discipline.*focus/i.test(q)){const x=shared.evidence.next;return shared.weekly.title+': '+shared.weekly.reason+(x?' Next evidence gap: '+x.title+'. '+x.action:'')+' Missing evidence is not proof of poor fitness.';}
 if(/nutrition.*support|fuel.*training|nutrient|nutrition quality/i.test(q)){const x=Progress.nutrientReview(state,today());return shared.integrated.title+': '+shared.integrated.reason+' '+shared.fuel.advice.meaning+' '+(x.items.some(y=>y.below)?'Some well-enough-recorded nutrient averages are below the general reference; review Nutrition quality. Not evidence of a deficiency.': 'Check nutrient record coverage before interpreting food quality.');}
 if(/\bon track\b|what.*focus|what.*priority/i.test(q))return shared.o.label+'. '+shared.o.reason+' '+shared.weekly.title+': '+shared.weekly.reason+' Today: '+shared.priorities.map(x=>x.title).join('; ')+'.';
 if(/weight.*goal|goal.*weight|weight.*track/i.test(q))return shared.w.label+'. '+shared.w.advice.why+' '+shared.w.advice.actions.join(' ')+' '+shared.w.advice.recheck;
 const intent=Coach.coachIntent(q),a=v9Adaptive(),r=goalSummary().r,f=Coach.forecast(r,summaryWorkoutRows(),today()),p=Coach.practiceReview(state,today());
 if(intent==='training')return a.action+'. '+a.reasons.join(' ');
 if(intent==='recovery')return shared.recovery.advice.why+' '+shared.recovery.advice.meaning+' '+shared.recovery.advice.actions.join(' ')+' '+shared.recovery.advice.recheck;
 if(intent==='race')return f.finish==null?'Not enough recorded sessions to estimate all three race legs. Review the source sessions in Race.':'Longest-session extrapolation: '+raceTime(f.finish,true)+'. '+f.confidence+'. '+(f.range?'Observed long-session range: '+raceTime(f.range[0],true)+' – '+raceTime(f.range[1],true)+'. ':'Range unavailable. ')+'This is not a finish guarantee.';
 if(intent==='fuel')return p.rows.length?p.comfortable.length+' comfortable and '+p.symptoms.length+' symptomatic practice logs in 56 days, '+p.heat.length+' in warm/humid conditions. Review the Fuel ledger and use familiar strategies.':'No completed fuel practices in the last 56 days. Record a planned practice before drawing conclusions.';
 if(intent==='test')return Coach.zoneReview(state,summaryWorkoutRows(),today()).map(z=>z.label+': '+z.action).join(' ');
 if(intent==='strength')return Coach.circuitAdvice(state,summaryWorkoutRows(),today(),a.recovery);
 if(intent==='schedule')return Coach.scheduling(state,summaryWorkoutRows(),today()).filter(d=>d.conflict).length+' identified conflicts in the next week. Check availability and calendar coverage; no sessions have been moved.';
 if(intent==='nutrition')return shared.fuel.advice.why+' '+shared.fuel.advice.meaning+' '+shared.fuel.advice.actions.join(' ')+' '+shared.fuel.advice.recheck;
 return 'I can review training, recovery, race estimates, nutrition, fuel tolerance, thresholds, strength or scheduling using your saved records. Choose one of these topics.';
}
function v9Coach(){
 return '<h2>Personal coach</h2><section class="card"><h3>Ask about your data</h3><p class="note">Private offline, rule-based coach. It answers supported topics using current records; no cloud chatbot or new external integration.</p><form id="v9Question"><label>Question<input name="question" required maxlength="250" value="'+esc(v9Question)+'" placeholder="Am I on track for Ironman?"></label><button type="submit">Ask coach</button></form>'+ (v9Answer?'<div class="v9-answer"><strong>Coach response</strong><p>'+esc(v9Answer)+'</p></div>':'')+'<div class="v9-prompts">'+['Am I on track?','Why am I tired?','Sleep coaching','Is my cycling fitness improving?','Which discipline needs focus?','Nutrition supporting training?','Training load','Personal records','Ironman race forecast','FTP and zones','Circuit strength','Family schedule'].map(x=>'<button type="button" class="subtle" data-v9-ask="'+esc(x)+'">'+esc(x)+'</button>').join('')+'</div></section>'+v9Fatigue()+v8Weekly()+sectionLinks([['Review training availability','Balance family, work and your plan','schedule'],['Performance review','Trends and benchmarks','insights'],['Settings & data','Sync, imports and backups','data']]);
}
function v9Periodisation(c){
 return '<section class="card"><h3>Nutrition periodisation · next seven days</h3>'+Array.from({length:7},(_,i)=>{const p=c.get(i);return '<div class="insight-row"><div><strong>'+esc(i===0?'Today':date(p.date))+'</strong><small>'+esc(p.known&&p.tier!=null?NutritionCoach.LABELS[p.tier]:'Plan needs review')+'</small></div><span>'+esc(p.smart?p.smart.energy.map(x=>n(x,0)).join('–')+' kcal guide':'—')+'</span></div>'}).join('')+'<p class="note">Estimated fuel guides, not limits. Existing approved targets stay intact; do not reduce intake to compensate for missed training. '+button('Review nutrition week','nutrition')+'</p></section>';
}
function v9Save(f,v,next,submitter){
 try{
 if(f.id==='v9Question'){v9Question=String(v.question||'').slice(0,250);v9Answer=v9Reply(v9Question);render();return}
 if(f.id==='v9Availability'){if(!C.iso(v.date))throw Error('Choose a date');next.availability=(next.availability||[]).filter(x=>x.date!==v.date);if(submitter?.value!=='clear'){if(v.minutes===''||v.minutes==null)throw Error('Enter available minutes');next.availability.push({date:v.date,minutes:Number(v.minutes)})}if(save(next))toast('Availability updated','success');}
 if(f.id==='v9Checklist'){next.raceChecklist=v9Checks.filter(([k])=>v[k]==='on').map(([k])=>k);if(save(next))toast('Checklist saved','success');}
 }catch(err){toast(err.message)}
}

// V10 — principal pages answer one question at a time. All existing data and detailed routes remain intact.
const MILESTONES=[['review','Review training plan',84],['fuel','Practise race nutrition',56],['equipment','Confirm race equipment',28],['logistics','Confirm travel & race logistics',14]];
function eventDate(){return C.iso(state.eventDate)?state.eventDate:'2027-06-13'}
function eventLabel(){return new Date(eventDate()+'T00:00:00Z').toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).toUpperCase()}
function eventSettingsCard(){return '<section class="card"><h3>Race event</h3><form id="eventSettings"><label>Ironman Cairns date<input name="eventDate" type="date" required value="'+eventDate()+'"></label><button type="submit">Save event date</button></form></section>'}
function eventMilestoneCard(){const checked=state.eventMilestones||[];return '<section class="card simple-card"><div class="goal-card-heading"><h3>Race milestones</h3>'+button('Event date','data')+'</div><p class="note">'+checked.length+'/'+MILESTONES.length+' completed · suggested checkpoints relative to race day</p><form id="eventMilestones">'+MILESTONES.map(([k,l,offset])=>'<label class="milestone-row"><input type="checkbox" name="'+k+'" '+(checked.includes(k)?'checked':'')+'><span><strong>'+esc(l)+'</strong><small>'+date(C.fromDay(C.day(eventDate())-offset))+' · '+(checked.includes(k)?'Recorded':C.day(eventDate())-offset<C.day(today())?'Review checkpoint':C.day(eventDate())-offset<=C.day(today())+7?'Due soon':'Upcoming')+'</small></span></label>').join('')+'<button type="submit">Save milestones</button></form></section>'}
function weekStrip(days,end){return '<div class="premium-week" aria-label="Weekly training calendar">'+days.map(d=>{const groups=d.groups.filter(g=>g.goal>0),matches=groups.map(Coach.groupStatus),mark=d.date>end||!groups.length?'':matches.every(x=>x.kind==='good')?' · matched':matches.some(x=>x.kind==='caution'||x.kind==='good')?' · partial':' · unrecorded';const label=d.rest?'Rest':!d.known?'Unknown':d.entries.length?d.entries.map(e=>e.type==='Strength'?'Str':e.type).filter((x,i,a)=>a.indexOf(x)===i).join(' · '):'No session';return '<button type="button" data-plan-day="'+d.date+'" class="week-cell '+(d.date===end?'week-current':'')+'" aria-label="'+esc(d.date+' '+label+mark)+'"><small>'+new Date(d.date+'T00:00:00Z').toLocaleDateString('en-AU',{weekday:'short',timeZone:'UTC'})+'</small><strong>'+Number(d.date.slice(-2))+'</strong><span>'+esc(label)+'</span>'+(mark?'<small class="v11-week-mark">'+esc(mark.replace(' · ',''))+'</small>':'')+'</button>'}).join('')+'</div>'}
function simpleFold(label,content){return '<details class="card simple-fold"><summary>'+esc(label)+'</summary><div class="simple-fold-content">'+content+'</div></details>'}
function simpleHeading(title,subtitle=''){return '<div class="simple-heading"><h2>'+esc(title)+'</h2>'+(subtitle?'<p>'+esc(subtitle)+'</p>':'')+'</div>'}
function simpleTarget(p,key){
 const manual=!p.s.adaptive,t=manual?state.targets:p.targets;
 if(t?.[key]>0)return {text:n(t[key],0),kind:'Saved target'};
 const ref={kcal:p.smart?.energy,protein:p.ref?.protein,carbs:p.ref?.carbs,fat:p.smart?.fat}[key];
 return ref?{text:ref.map(v=>n(v,0)).join('–'),kind:'Estimated guide'}:{text:'—',kind:'Not set'};
}
function simpleNutritionSummary(p){
 const t=simpleTarget(p,'kcal'),d=p.diary;
 return '<section class="card simple-card"><div class="goal-card-heading"><h3>Today’s nutrition</h3>'+button('Nutrition','nutrition')+'</div><div class="simple-intake"><div><span class="label">Logged today</span><strong>'+n(d?.kcal,0)+' <small>kcal</small></strong></div><div><span class="label">'+esc(t.kind)+'</span><strong>'+esc(t.text)+' <small>kcal</small></strong></div></div><div class="simple-macros">'+[['protein','Protein'],['carbs','Carbs'],['fat','Fat']].map(([k,l])=>{const g=simpleTarget(p,k);return '<div><span>'+l+'</span><strong>'+n(d?.[k],0)+' g</strong><small>'+esc(g.text)+(g.text==='—'?'':' g')+' · '+esc(g.kind)+'</small></div>'}).join('')+'</div><p class="note">'+(d?d.complete?'Diary complete':'Diary in progress — totals may be incomplete':'No diary for today. Log in MyNetDiary, then sync.')+' · Fuelling guidance, not limits.</p></section>';
}
function simpleReadiness(){return goalSummary().o}

function compactAdvice(x){
 const a=x.advice;
 return '<p class="v12-next">'+esc(a?.actions?.[0]||x.reason)+'</p><details class="v12-reasons"><summary>Why &amp; next steps</summary>'+coachingDetails(x)+'</details>';
}
function raceEvidenceCard(){
 const {evidence,phase}=goalSummary();
 return '<section class="card v12-panel"><div class="goal-card-heading"><h3>Race preparation evidence</h3><span class="label">'+esc(phase.phase)+'</span></div><p class="note">'+(evidence.early?'Build consistent training and current benchmark references first. Race-specific practice becomes more relevant closer to the event.':'Review documented race-specific skills and practice; missing evidence is not a failed workout.')+'</p>'+evidence.areas.map(x=>'<details class="v12-area"><summary><span><strong>'+esc(x.title)+'</strong><small>'+esc(x.reason)+'</small></span>'+badge(x)+'</summary><p>'+esc(x.action)+'</p>'+(x.pace?'<p class="note">Observed race-practice pace ('+x.count+' sessions): '+C.formatPace(x.pace[0])+'–'+C.formatPace(x.pace[1])+' '+(x.title==='Swim'?'/100 m':'/km')+(x.power?' · avg power '+n(x.power[0],0)+'–'+n(x.power[1],0)+' W':'')+'. Not a prescribed race pace.</p>':'')+button('Review',x.target)+'</details>').join('')+'</section>';
}
function dataCoverageCard(){
 const x=goalSummary().dataCoverage;
 const items=[['Past plan days',x.past+'/28','plan'],['Upcoming plan days',x.upcoming+'/7','plan'],['Primary wellness baselines',x.wellness+'/3','garmin'],['Complete food days',x.diaries+'/7','nutrition'],['Weight days',x.weights+'/7','body']];
 return simpleFold('Coaching data coverage', '<div class="v12-coverage">'+items.map(([l,v,p])=>'<button type="button" class="v12-coverage-row" data-go="'+p+'"><span>'+l+'</span><strong>'+v+' ›</strong></button>').join('')+'</div><p class="note">Missing data limits assessment confidence. Sync and review existing records; never change training or food solely to fill this card.</p>');
}
function integratedNutritionCard(){
 const x=goalSummary().integrated;
 return '<section class="card v12-panel"><div class="goal-card-heading"><h3>Weekly nutrition focus</h3>'+(page==='nutrition'?nutViewButton('Review week','progress'):button('Nutrition','nutrition'))+'</div><strong>'+esc(x.title)+'</strong><p>'+esc(x.reason)+'</p><details class="v12-reasons"><summary>Evidence · last 7 completed days</summary><p class="note">'+x.diaries+'/7 complete food days · '+x.weights+'/7 weight days · '+x.checkIns+' check-ins (including today) · '+x.energy+' low-energy / high-appetite check-ins. No automatic calorie cuts.</p></details></section>';
}
function currentHealth(){return Progress.healthMonitor(garminDays(),today())}
function currentSleep(){return Progress.sleepReview(garminDays(),today(),state.sleepSettings)}
function smallBars(history){
 const values=history.filter(x=>x.value!==null).map(x=>x.value);if(!values.length)return '<span class="v13-mini-empty">No readings</span>';
 const max=Math.max(...values,1);
 return '<div class="v13-mini-bars" aria-hidden="true">'+history.map(x=>'<i class="'+(x.value===null?'missing':'')+'" style="--bar:'+ (x.value===null?0:Math.max(0,Math.min(100,100*x.value/max)))+'%"></i>').join('')+'</div>';
}
function dailyVitals(q){
 const h=currentHealth(),sleep=h.find(x=>x.key==='sleepHours'),r=q.recovery,load=q.trainingLoad.today;
 const items=[{key:'recovery',title:'Recovery',value:r.kind==='good'?'Near baseline':r.kind==='caution'?'Review today':'Data needed',unit:'',detail:r.check?'Check-in recorded':'Check how you feel',route:'health',tone:r.kind},{key:'sleep',title:'Sleep',value:sleep.last?.date===today()?n(sleep.value,1):'—',unit:'h',detail:sleep.last?.date===today()?'Last night':'Today not received',route:'sleep',history:sleep.history,fill:sleep.last?.date===today()?Math.min(100,100*sleep.value/currentSleep().goal):null,tone:'sleep'},{key:'load',title:'Training today',value:load.hours==null?'—':n(load.hours,1),unit:'h',detail:load.hours==null?'No recorded activity':'Recorded duration',route:'training',tone:'load'}];
 return '<section class="v13-vitals" aria-label="Daily overview">'+items.map(x=>'<button type="button" class="v13-vital v13-'+x.tone+'" data-go="'+x.route+'"><span class="v13-vital-title">'+x.title+' <span aria-hidden="true">↗</span></span><strong>'+esc(x.value)+(x.unit&&x.value!=='—'?'<small> '+x.unit+'</small>':'')+'</strong><small>'+esc(x.detail)+'</small>'+(x.fill!=null?'<div class="v13-liquid-track" role="meter" aria-label="Recorded sleep versus chosen goal" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round(x.fill)+'"><i style="width:'+x.fill+'%"></i></div>':x.history?smallBars(x.history):'')+'</button>').join('')+'</section>';
}
function healthPage(){
 const rows=currentHealth(),q=goalSummary(),unavailable=rows.filter(x=>['readiness','load','recovery'].includes(x.key)&&x.value==null);
 const descriptors={restingHr:'Compare your recent resting pulse with earlier readings; a sustained change can be worth a recovery review.',hrv:'Overnight HRV varies; use trends together with sleep and how you feel.',sleepHours:'Review your recent sleep pattern and chosen goal.',sleepScore:'This is the Garmin-reported score, not a dashboard calculation.',battery:'The latest Garmin value may change during the day; it is not compared to a nighttime or end-of-day value.',stress:'Recorded Garmin daily average, not a measure of emotional stress. Timing can differ.',runVo2:'Device-estimated running fitness; review the longer trend rather than a single change.',bikeVo2:'Device-estimated cycling fitness; review the longer trend rather than a single change.',readiness:'Garmin-reported value only. Manual entries are allowed in Garmin data.',load:'Garmin-reported load only, not the dashboard training-load estimate.',recovery:'Garmin-reported hours only, not a prescription.'};
 return simpleHeading('Health monitor','Your personal recorded trends')+'<section class="card v13-panel"><div class="goal-card-heading"><h3>Recovery today</h3>'+badge(q.recovery)+'</div>'+compactAdvice(q.recovery)+button('Garmin details & sync','garmin')+'</section>'+goalLink('Sleep coaching','Sleep pattern and bedtime guide','sleep')+rows.filter(x=>!unavailable.includes(x)).map(x=>'<details class="card v13-health-row"><summary><div><span class="label">'+esc(x.label)+'</span><strong>'+n(x.value,x.digits)+(x.value!=null&&x.unit?' <small>'+esc(x.unit)+'</small>':'')+'</strong><small>'+esc(x.status)+(x.last?' · '+date(x.last.date):'')+'</small></div><div class="v13-health-trend">'+smallBars(x.history)+'<small>14 days</small></div></summary><div class="v13-health-body">'+(x.range?'<div class="goal-pairs"><div><span>Recent 3-day mean</span><strong>'+n(x.current,x.digits)+'</strong></div><div><span>Personal range</span><strong>'+n(x.range[0],x.digits)+'–'+n(x.range[1],x.digits)+'</strong></div></div>':'')+'<p class="note">'+(x.range?x.baselineCount+' earlier samples · '+x.recentCount+'/3 recent readings. ':['restingHr','hrv','sleepHours','sleepScore'].includes(x.key)?x.baselineCount+'/14 earlier readings for a personal range. ':'')+esc(descriptors[x.key])+'</p>'+button('Recorded data','garmin')+'</div></details>').join('')+(unavailable.length?simpleFold('Other Garmin measurements · unavailable',unavailable.map(x=>'<p class="note">'+esc(x.label)+' · No stored value</p>').join('')+goalLink('Garmin sync diagnostics','Check connection and manual entries','garmin')):'')+'<section class="card"><p class="note">Personal ranges are the central 80% of up to 60 earlier days, excluding the recent 3 days. Two recent readings and at least 14 earlier samples are needed for a comparison. Above/below usual is descriptive, not a diagnosis; missing values are never estimated. Daytime and device estimates display as recorded.</p></section>';
}
function sleepPage(){
 const x=currentSleep();
 return simpleHeading('Sleep coach','Your recorded sleep pattern')+'<section class="card v13-panel"><div class="goal-card-heading"><h3>Last night</h3><span class="label">Garmin</span></div><div class="v13-large-readout">'+n(x.latest,1)+' <small>h</small></div><p class="note">'+(x.latest==null?'No overnight record for today.':'Personal sleep goal: '+n(x.goal,1)+' h')+'</p><div class="v13-sleep-graph" aria-label="Last seven recorded nights">'+x.history.map(d=>'<div class="v13-sleep-day"><span class="v13-sleep-bar '+(d.value===null?'missing':'')+'" title="'+esc(date(d.date)+' · '+(d.value===null?'Not received':n(d.value,1)+' h'))+'" style="--bar:'+ (d.value===null?0:Math.min(100,d.value/Math.max(10,...x.history.map(y=>y.value||0))*100))+'%"></span><strong>'+ (d.value===null?'—':n(d.value,1))+'</strong><small>'+d.date.slice(-2)+'</small></div>').join('')+'</div><div class="goal-pairs"><div><span>Average · '+x.count+'/7 nights</span><strong>'+n(x.mean,1)+' h</strong></div><div><span>Recorded shortfall vs goal</span><strong>'+n(x.shortfall,1)+' h</strong></div></div><p>'+esc(x.action)+'</p><p class="note">Shortfall sums only the recorded nights below your chosen goal. It is not a measure of clinical sleep debt. Missing nights are not assumed to be zero sleep.</p></section><section class="card v13-panel"><h3>Tonight’s sleep window</h3>'+(x.bedtime?'<div class="goal-pairs"><div><span>Lights-out guide</span><strong>'+esc(x.bedtime)+'</strong></div><div><span>Preferred wake time</span><strong>'+esc(x.wake)+'</strong></div></div><p class="note">Allow time to wind down and fall asleep; adjust the window to suit you.</p>':'<p class="note">Set a preferred wake time to calculate a bedtime guide.</p>')+'<form id="sleepSettings"><div class="fields"><label>Sleep goal (hours)<input name="hours" type="number" min="7" max="10" step=".25" required value="'+esc(x.goal)+'"></label><label>Preferred wake time<input name="wake" type="time" value="'+esc(x.wake||'')+'"></label></div><button type="submit">Save sleep preferences</button></form><p class="note">Default example is 8 h. Adults generally need 7–9 hours; individual needs can vary. <a href="https://www.health.gov.au/topics/physical-activity/24-hour-movement-guidelines-for-all-australians/recommendations-for-adults-18-to-64-years" target="_blank" rel="noopener">Australian sleep guidance</a>.</p></section>'+goalLink('Garmin recovery','Review sleep and related recorded measurements','garmin');
}
function activityStatusCard(){
 const x=Coach.activeStatus(state,today());
 return '<section class="card v13-panel"><div class="goal-card-heading"><h3>Activity status</h3>'+ (x?badge({kind:x.health?'caution':'neutral',label:x.label}):'<span class="label">Normal routine</span>')+'</div><p class="note">'+(x?'Active through '+date(x.until)+'. Coaching takes this into account; your training plan stays unchanged.':'Optional: let the coach know about a temporary interruption. No daily diary needed.')+'</p><details '+(x?'open':'')+'><summary>Set or clear status</summary><form id="activityStatus"><label>Current situation<select name="mode">'+[['travel','Travelling'],['disrupted','Schedule disrupted'],['illness','Illness'],['injury','Injury'],['returning','Returning after a break']].map(([k,l])=>'<option value="'+k+'" '+(x?.mode===k?'selected':'')+'>'+l+'</option>').join('')+'</select></label><label>Review date<input type="date" name="until" required min="'+today()+'" max="'+C.fromDay(C.day(today())+30)+'" value="'+esc(x?.until||today())+'"></label><button type="submit">Set status</button> <button type="submit" class="subtle" name="action" value="clear" formnovalidate>Clear</button></form></details></section>';
}
function cardioCard(){
 const x=Progress.cardioTrend(summaryWorkoutRows(),today(),state);
 const peak=Math.max(1,...x.weeks.map(w=>w.hours||0));
 const delta=x.ratio==null?'Not enough comparable weeks':signed((x.ratio-1)*100,0,'%')+' vs earlier recorded weeks';
 return '<section class="card v13-panel"><div class="goal-card-heading"><h3>Cardio load trends</h3>'+button('Details','cardio')+'</div><div class="goal-pairs"><div><span>Last 7 completed days</span><strong>'+n(x.recent.hours,1)+' h</strong></div><div><span>Earlier weekly mean</span><strong>'+n(x.baseline,1)+' h</strong></div></div><div class="v13-load-bars" aria-label="Eight recorded week totals">'+x.weeks.slice().reverse().map(w=>'<div><span title="'+esc(date(w.to)+' · '+(w.hours==null?'No recordings':n(w.hours,1)+' h'))+'" class="'+(w.hours==null?'missing':'')+'" style="--bar:'+(w.hours==null?0:100*w.hours/peak)+'%"></span><small>'+w.to.slice(5).replace('-','/')+'</small></div>').join('')+'</div><p class="note">'+esc(delta)+' · '+x.baselineWeeks+'/4 earlier weeks recorded. Recorded sport duration only; no live strain score.</p></section>';
}
function cardioPage(){
 const x=Progress.cardioTrend(summaryWorkoutRows(),today(),state);
 return simpleHeading('Cardio load','Recorded endurance work')+cardioCard()+loadCard()+'<section class="card v13-panel"><h3>Eight-week record coverage</h3>'+table(['Week end','Hours','TSS','TSS coverage','Activity days'],x.weeks.map(w=>[date(w.to),n(w.hours,1),n(w.tss,0),w.tssCount+'/'+w.sessions,w.days+'/7']))+'<p class="note">Reported TSS comparison: '+(x.tssRatio==null?'Insufficient comparable TSS in recorded workouts.':signed((x.tssRatio-1)*100,0,'%')+' vs '+x.tssBaselineWeeks+' comparable earlier weeks.')+' Missing values remain unknown. Not an ATL/CTL model, Garmin acute load or injury risk score.</p></section><section class="card v13-panel"><h3>Cardio focus · last 28 days</h3>'+x.focus.map(y=>'<details class="v12-area"><summary><strong>'+y.sport+'</strong><small>'+y.covered+'/'+y.sessions+' HR-zone records</small></summary><div class="goal-pairs">'+y.zone.filter(z=>z.minutes!==null).map(z=>'<div><span>Reported zone '+z.zone+'</span><strong>'+n(z.minutes,0)+' min</strong></div>').join('')+'</div><p class="note">Self-reported session effort: '+y.effort.map(([k,v])=>k+' '+v).join(' · ')+'. Zone references can differ between devices and sports. No invented zone minutes.</p></details>').join('')+'</section>';
}
function recordValue(r){return r.best?(r.kind==='pace'?C.formatPace(r.best.value):n(r.best.value,r.kind==='distance'?1:0))+' '+r.unit:'—'}
function recordsCard(){
 const rs=Progress.performanceRecords(summaryWorkoutRows(),today()),newCount=rs.filter(r=>r.newBest).length;
 return '<section class="card v13-panel"><div class="goal-card-heading"><h3>Personal records</h3>'+button('View all','records')+'</div><p class="note">'+(newCount?newCount+' recent improvements over an earlier recorded best.':'Best whole sessions in your imported history.')+'</p>'+rs.filter(r=>r.kind==='distance').map(r=>'<div class="v13-record-line"><span>'+r.sport+' · longest</span><strong>'+esc(recordValue(r))+'</strong></div>').join('')+'</section>';
}
function trendText(x){
 if(!x.usable)return x.sport+': not enough sessions with comparable '+(x.key==='pace'?'pace':'power')+' values (need 3 each period).';
 const fmt=v=>x.key==='pace'?C.formatPace(v)+(x.sport==='Swim'?' /100 m':' /km'):n(v,0)+' W';
 return x.sport+': '+fmt(x.current[x.key])+' vs '+fmt(x.prior[x.key])+' in the previous 28 days ('+x.current[x.key+'Count']+' vs '+x.prior[x.key+'Count']+' recorded sessions). Session mix and conditions may differ.';
}
function recordsPage(){
 const rows=Progress.performanceRecords(summaryWorkoutRows(),today()),tr=Progress.disciplineTrend(summaryWorkoutRows(),today());
 return simpleHeading('Personal records','Whole-session achievements')+rows.map(x=>'<section class="card v13-panel"><div class="goal-card-heading"><h3>'+esc(x.label)+'</h3>'+(x.newBest?badge({kind:'good',label:'Recent improvement'}):'')+'</div><div class="v13-large-readout">'+esc(recordValue(x))+'</div><p class="note">'+(x.best?date(x.best.date)+' · '+esc(x.best.title):'No qualifying recorded session')+' · '+esc(x.qualifier)+' · '+x.count+' qualifying session(s)</p></section>').join('')+'<section class="card"><h3>Recent performance comparisons</h3>'+tr.map(x=>'<p>'+esc(trendText(x))+'</p>').join('')+'<p class="note">Recorded whole-session averages and longest distance, not best intervals, official race PBs or a validated fitness test.</p>'+button('Benchmarks & zones','performance')+'</section>';
}
function nutrientQualityCard(){
 const x=Progress.nutrientReview(state,today());
 return '<section class="card v13-panel"><div class="goal-card-heading"><h3>Nutrition quality</h3><span class="label">'+x.days+'/14 complete days</span></div><p class="note">'+(x.eligible?'Logged nutrient averages compared with general Australian adult male 31–50 references, where adequate data exist.':'Confirm your adult age/sex profile in Nutrition Settings before reference comparisons.')+'</p>'+x.items.map(y=>'<details class="v12-area"><summary><span><strong>'+y.label+'</strong><small>'+y.count+'/14 days with a reported amount</small></span><strong>'+n(y.mean,1)+' '+y.unit+'</strong></summary><p class="note">'+(y.mean==null?'At least 10 completed days with a reported value are needed.':y.reference==null?'No applicable reference set.':(y.below?'Logged average below reference. Review the completeness of your food entries and consider food sources such as '+y.foods+'.':'Logged average at or above reference; this does not establish adequate intake.'))+(y.reference!=null?' General reference: '+y.reference+' '+y.unit+'/day ('+y.type+').':'')+' <a href="https://www.eatforhealth.gov.au/nutrient-reference-values/nutrients/'+y.source+'" target="_blank" rel="noopener">Source</a></p></details>').join('')+'<p class="note">Missing or zero nutrient entries can reflect incomplete food data. Not a deficiency test, athlete-specific prescription or supplement recommendation.</p></section>';
}
// Studio: presentation only. Uses existing coaching evidence, never invented readiness.
function studioBrief(q){
 const title=q.priorities[0]?.title||'Review your recorded data',reason=q.priorities[0]?.reason||'No confirmed coaching focus yet.';
 const hour=Number(new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Brisbane',hour:'numeric',hourCycle:'h23'}).format(new Date()));
 const greeting=hour<12?'Good morning':hour<18?'Good afternoon':'Good evening';
 const h=currentHealth().find(x=>x.key==='readiness'),value=h?.last?.date===today()&&Number.isFinite(h.value)&&h.value>=0&&h.value<=100?h.value:null;
 const r=q.recovery;
 return '<section class="card studio-brief"><div class="studio-brief-top"><div><span class="label">'+greeting+' · Daily briefing</span><h3>'+esc(title)+'</h3><p>'+esc(reason)+'</p></div><button type="button" class="studio-readiness" data-go="health" aria-label="'+esc(value===null?'Recovery status: '+r.label:'Garmin readiness '+value+' out of 100')+'"><span class="studio-ring" style="--ring:'+ (value??0)+'%"><strong>'+(value===null?'—':n(value,0))+'</strong></span><small>'+(value===null?'No score today':'Garmin readiness')+'</small></button></div><div class="studio-brief-footer">'+badge(r)+'<button type="button" class="subtle" data-go="'+esc(q.priorities[0]?.target||'data')+'">Review focus ›</button></div><p class="note">Garmin score only when recorded today; recovery guidance is based on available evidence and check-in.</p></section>';
}
function studioRaceEvidence(q){
 const legs=q.details.legs;
 const checked=(state.eventMilestones||[]).filter(k=>MILESTONES.some(m=>m[0]===k)).length;
 return '<section class="card studio-race-detail"><div class="goal-card-heading"><h3>Race preparation</h3>'+button('Milestones','progress')+'</div><div class="studio-milestone"><span>Milestones completed</span><strong>'+checked+' / '+MILESTONES.length+'</strong></div><div class="macro-track" role="meter" aria-label="Milestones completed" aria-valuemin="0" aria-valuemax="'+MILESTONES.length+'" aria-valuenow="'+checked+'"><i style="width:'+100*checked/MILESTONES.length+'%"></i></div><div class="studio-legs">'+legs.map(l=>'<button type="button" data-go="race"><span class="label">'+esc(l.sport)+'</span><strong>'+ (l.longest==null?'—':n(l.longest,1)+' km')+'</strong><small>'+esc(l.label)+'</small></button>').join('')+'</div><p class="note">Longest recorded sessions · last 28 days. Plan evidence, not a physiological readiness percentage.</p></section>';
}
function overview(){
 const q=goalSummary(),{t,w,o,recovery:r,fuel}=q,days=Math.max(0,C.day(eventDate())-C.day(today())),p=nutritionContext().get(0);
 const dateLabel=new Date(today()+'T00:00:00Z').toLocaleDateString('en-AU',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
 return simpleHeading('Today',dateLabel)+'<section class="card simple-race"><div class="race-summary"><span class="label">IRONMAN CAIRNS · '+esc(eventLabel())+'</span><h3>Road to Cairns</h3><div class="simple-count"><strong>'+days+'</strong><span>'+ (C.day(eventDate())<C.day(today())?'Event passed':days===0?'Race day':'days to go')+'</span></div></div><div class="race-aside">'+badge(o)+'<p class="note">Plan adherence, not a readiness score. '+esc(q.phase.phase)+'.</p><button type="button" class="race-open" data-go="race" aria-label="Open race analysis"><span>Race analysis</span><span aria-hidden="true">↗</span></button></div></section>'+
 studioBrief(q)+dailyVitals(q)+'<section class="card simple-advice v11-focus"><h3>Today’s focus</h3>'+q.priorities.map(x=>'<button type="button" class="v11-priority" data-go="'+x.target+'"><span><strong>'+esc(x.title)+'</strong><small>'+esc(x.reason)+'</small></span><span aria-hidden="true">›</span></button>').join('')+'</section>'+
 '<section class="card v11-status"><div class="goal-card-heading"><h3>Am I on track?</h3>'+button('Progress','progress')+'</div><p class="note">'+esc(o.advice?.meaning||o.reason)+'</p>'+[
 ['Plan duration',t,'training'],['Weight trajectory',w,'progress'],['Daily readiness',r,'garmin'],['Nutrition',fuel,'nutrition']].map(([title,x,target])=>'<button type="button" class="v11-status-row" data-go="'+target+'" aria-label="'+esc(title+' · '+x.label+' · '+x.reason)+'"><span><strong>'+esc(title)+'</strong>'+(x.kind==='good'?'':coachingDetails(x,true))+'</span>'+badge(x)+'</button>').join('')+'<details><summary>Why these assessments?</summary>'+[['Training plan',t],['Weight trajectory',w],['Daily readiness',r],['Nutrition',fuel]].map(([title,x])=>'<h4>'+esc(title)+'</h4>'+coachingDetails(x)).join('')+'</details></section>'+
 (q.recovery.activityStatus?goalLink(q.recovery.activityStatus.label,'Activity status · review date '+date(q.recovery.activityStatus.until),'schedule'):'')+simpleFold('Recovery check-in'+(r.check?' · recorded':' · not completed'),checkInCard())+'<section class="card v11-week-focus"><span class="label">This week’s focus</span><h3>'+esc(q.weekly.title)+'</h3><p>'+esc(q.weekly.reason)+'</p>'+button('Review focus',q.weekly.target)+button('Weekly report','report')+'</section>'+
 simpleFold('Today’s training',homeToday())+simpleFold('Today’s nutrition',simpleNutritionSummary(p))+studioRaceEvidence(q)+goalLink('Health monitor','Personal measurements and sleep','health')+goalLink('Ask your coach','Questions about your data','coach')+simpleFold('More coaching tools',goalLink('Activity status','Temporary interruption or return after a break','schedule')+goalLink('Full dashboard','Optional analytics and custom cards','dashboardDetails'))+
 (state.circuitDraft?goalLink('Continue Circuit','Workout in progress','strength'):'');
}

function simpleTraining(){
 const {t,details,weekly}=goalSummary(),end=today(),start=C.week(end),p=Coach.compliance(state,summaryWorkoutRows(),start,C.fromDay(C.day(start)+6),end);
 const types=['Swim','Bike','Run','Strength'];
 const rows=types.map(type=>{const g=p.days.filter(d=>d.date<end).flatMap(d=>d.groups).filter(g=>g.type===type);const target=sum(g,'goal'),logged=sum(g,'creditHours'),credit=sum(g,'credit');const pct=target>0?Math.round(100*credit/target):null;return '<div class="simple-sport"><div class="row"><strong>'+type+'</strong><span>'+ (target>0?n(credit,1)+' / '+n(target,1)+' h':logged>0?n(logged,1)+' h logged':'No elapsed plan data')+'</span></div>'+(pct==null?'':'<div class="macro-track" role="meter" aria-label="'+type+' plan credit" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+pct+'"><i style="width:'+pct+'%"></i></div>')+'</div>'}).join('');
 return simpleHeading('Training','Your TrainingPeaks plan')+'<section class="card v11-week-focus"><h3>'+esc(weekly.title)+'</h3><p>'+esc(weekly.reason)+'</p><div class="goal-card-heading"><strong>Plan progress</strong>'+badge(t)+'</div>'+compactAdvice(t)+button('Open calendar','plan')+'</section>'+homeToday()+cardioCard()+'<section class="card simple-card"><div class="goal-card-heading"><h3>This week</h3>'+button('Calendar','plan')+'</div>'+weekStrip(p.days,end)+'<div class="week-credit"><div class="credit-dial" style="--credit:'+ (p.ratio==null?0:Math.min(100,Math.max(0,Math.round(p.ratio*100))))+'%" '+(p.ratio==null?'aria-label="Plan duration credit unavailable"':'role="meter" aria-label="Plan duration credited" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.min(100,Math.max(0,Math.round(p.ratio*100)))+'"')+'><strong>'+(p.ratio==null?'—':n(p.ratio*100,0)+'%')+'</strong></div><div><span class="label">Plan duration credited</span><strong class="week-known">'+p.days.filter(d=>d.known).length+' <small>/ 7</small></strong><span class="label">Plan days known</span></div></div>'+rows+'<p class="note">Through yesterday · '+p.known+'/'+p.elapsed+' elapsed plan days known. Strength credits the larger of local Circuit or imported duration, never both. Missing records may reflect incomplete imports.</p></section>'+goalLink('Circuit',state.circuitDraft?'Continue workout':'20-minute full-body circuit','strength')+
 simpleFold('Training load & discipline preparation',loadCard()+disciplinePanel(details))+simpleFold('Training analysis',trainingGoalCard(t)+sectionLinks([['Session history','Workouts, duration and zones','trainingHistory'],['Performance','FTP, pace and benchmarks','performance'],['Daily readiness & recovery','Personal baselines and recovery guidance','garmin'],['Availability','Review your schedule','schedule'],['Detailed training dashboard','Charts and training history','trainingDetails']]));
}
function nutritionToday(c){
 const p=c.get(0),a=goalSummary();
 return '<div class="nut-stack"><section class="card v11-status"><div class="goal-card-heading"><h3>Fuelling assessment</h3>'+badge(a.fuel)+'</div>'+compactAdvice(a.fuel)+'</section>'+coachHero(p,c,0)+coachIntake(p,c)+integratedNutritionCard()+simpleFold('Nutrition quality',nutrientQualityCard())+nutViewButton('Daily target profiles','settings')+goalLink('Race fuel & hydration planner','Bottle capacity and practice log','fuel')+simpleFold('Workout fuelling & race practice',coachFuel(p,c))+simpleFold('Nutrition planning & weekly review',v9Periodisation(c)+coachTomorrow(c)+nutViewButton('Weekly nutrition review','progress'))+'</div>';
}

function trajectoryPanel(w){
 const val=w.projected==null?'—':n(w.projected,1)+' kg',when=w.projectionDays?date(C.fromDay(C.day(today())+w.projectionDays)):'Not available';
 return '<section class="card v11-trajectory"><div class="goal-card-heading"><h3>Weight trajectory</h3>'+badge(w)+'</div><div class="goal-pairs"><div><span>Goal date</span><strong>'+esc(date(w.event))+'</strong></div><div><span>Observed trend</span><strong>'+signed(w.change,2,' kg/wk')+'</strong></div><div><span>Goal</span><strong>'+n(w.goal,0)+' kg</strong></div><div><span>Trend estimate · '+esc(when)+'</span><strong>'+esc(val)+'</strong></div></div>'+compactAdvice(w)+'<p class="note">Short-range extrapolation only, at most 8 weeks; not a prescribed rate or calorie target. Endurance fuelling and recovery take priority.</p></section>';
}
function disciplinePanel(a){
 return '<section class="card simple-card"><h3>Discipline preparation</h3>'+a.legs.map(l=>'<div class="v11-discipline"><div class="goal-card-heading"><strong>'+esc(l.sport)+'</strong>'+badge(l)+'</div><p class="note">'+l.sessions+' recorded sessions · '+(l.longest==null?'Distance unavailable':n(l.longest,1)+' km longest')+' · '+(l.planRatio==null?'No comparable duration':n(l.planRatio*100,0)+'% of known duration')+'</p><p class="note">'+esc(l.advice?.actions[0]||l.reason)+'</p><details><summary>Why &amp; next steps</summary>'+coachingDetails(l)+'</details></div>').join('')+'<p class="note">Last 28 days; duration credit is not physiological readiness or a prescribed training distance.</p>'+goalLink('Circuit strength',a.strength+' sessions recorded in the last 28 days','strength')+goalLink('Race analysis','Estimated splits and qualifying source sessions','race')+'</section>';
}
function simpleProgress(){
 const {t,w,o,details,practice,phase}=goalSummary(),s=NutritionCoach.settings(state),comp=Progress.composition(state,today()),fat=comp.latestFat,target=s.bodyFatGoal??12;
 return simpleHeading('Progress','Your goals and Ironman preparation')+
 '<section class="card v11-status"><div class="goal-card-heading"><h3>Race preparation</h3>'+badge(o)+'</div>'+compactAdvice(o)+'<p class="note">'+esc(phase.phase)+' · '+t.known+'/28 plan days known</p></section>'+raceEvidenceCard()+recordsCard()+trajectoryPanel(w)+simpleFold('Weight progress details',weightGoalCard(w,false))+
 '<section class="card simple-card"><div class="goal-card-heading"><h3>Body composition</h3>'+button('Details','body')+'</div><div class="simple-intake"><div><span class="label">Latest RENPHO estimate</span><strong>'+n(fat?.fat)+' <small>%</small></strong></div><div><span class="label">Aspirational goal</span><strong>'+n(target,0)+' <small>%</small></strong></div></div><p class="note">'+(fat?date(fat.date)+' · ':'No reading · ')+'Scale estimates vary with hydration. '+(fat?'Compare longer trends under similar conditions; keep fuelling training.':'Check RENPHO → Health Connect body-fat write access, then sync from Settings.')+' No deadline or automatic dietary changes.</p></section>'+
 simpleFold('Discipline training history',disciplinePanel(details))+'<section class="card simple-card"><h3>Race fuel & heat practice</h3><div class="goal-pairs"><div><span>Comfortable practices</span><strong>'+practice.comfortable.length+' / '+practice.rows.length+'</strong></div><div><span>Warm / humid logs</span><strong>'+practice.heat.length+'</strong></div></div><p class="note">'+esc(practice.rows.length?(practice.symptoms.length?'Symptoms were logged: review the food, fluid and conditions before changing your race strategy.':'Keep practising your familiar race fuelling in planned sessions.'):'No completed practice is logged. Record a planned long training session, including what you ate and drank and how it felt.')+'</p><p class="note">Practice logs are not proof of heat adaptation or race readiness.</p>'+goalLink('Review practice','Fuel tolerance and race nutrition records','fuel')+'</section>'+
 dataCoverageCard()+eventMilestoneCard()+goalLink('Weekly coaching report','Last completed week and next focus','report')+simpleFold('More progress insights',sectionLinks([['Performance review','Detailed goal and trend review','insights'],['Training and weight trends','Historical charts','trends'],['Body composition','RENPHO history and charts','body']]));
}

function detailedOverview(){
 const {t,w,o,r}=goalSummary(),days=Math.max(0,C.day(eventDate())-C.day(today())),m=Progress.composition(state,today()),a=state.nutrition.find(x=>x.date===today()),recovery=Progress.recovery(garminDays(),summaryWorkoutRows(),today(),state),strengthWeek=C.circuitSummary(state.circuitSessions||[],today(),7),pct=t.plan.ratio==null?'—':Math.round(t.plan.ratio*100)+'%';
 const when=x=>x?date(x.date):'Not recorded';
 return '<div class="home-date"><span>'+esc(new Date(today()+'T00:00:00Z').toLocaleDateString('en-AU',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'}))+'</span>'+button('Customise','customize')+'</div>'+
 '<section class="card race-hero-v7"><div class="race-hero-head"><div><span class="eyebrow">IRONMAN CAIRNS · '+esc(eventLabel())+'</span><h2>Road to Cairns</h2>'+badge(t)+'</div><div class="race-count"><strong>'+days+'</strong><small>days to go</small></div></div><div class="race-hero-stats"><button type="button" data-go="race"><span>Estimated finish</span><strong>'+(r.finish==null?'—':'~ '+raceTime(r.finish,true))+'</strong><small>'+(r.finish==null?'Awaiting session data':'Recent-session estimate')+'</small></button><button type="button" data-go="training"><span>Plan adherence</span><strong>'+pct+'</strong><small>Last 28 completed days</small></button></div></section>'+
 dailyBrief()+homeToday()+checkInCard()+'<div class="overview-intro"><h2>At a glance</h2><span class="note">Latest records</span></div><div class="mini-grid">'+
 miniMetric('weight','Weight',n(m.latestWeight?.kg),'kg',when(m.latestWeight),'body','accent')+miniMetric('fat','Body fat',n(m.latestFat?.fat),'%',when(m.latestFat),'body','violet')+miniMetric('nutrition','Nutrition coach',n(a?.kcal,0),'kcal',a?'Today · '+(a.complete?'Complete':'Logging in progress'):'No food log today','nutrition','orange')+miniMetric('recovery','Recovery · Body Battery',recovery.battery?n(recovery.battery.value,0):'—','/100',recovery.battery?date(recovery.battery.date)+' · Garmin':'No Body Battery reading','garmin','blue')+'</div>'+
 shown('strength','<button type="button" class="insight-shortcut c17-home-link" data-go="strength"><div><strong>Circuit</strong><small>'+(state.circuitDraft?'Continue workout in progress':strengthWeek.sessions+' session'+(strengthWeek.sessions===1?'':'s')+' · last 7 days')+'</small></div><span class="insight-chevron" aria-hidden="true">›</span></button>')+
 shown('advisor',homeAdvisor(r))+goalLink('Weekly coaching report','Last completed week and focus','report')+'<div id="reminderSummary">'+reminderSummary()+'</div>';
}
function insights(){const {t,w,r}=goalSummary();return '<h2>Performance review</h2>'+activityStrip()+advisorCard(r)+coachHome()+goalLink('Last completed week','Calendar-week coaching report','report')+weeklyReviewCard(t,w,r)+trainingGoalCard(t)+raceGoalCard(r)+overviewRecovery()+nutritionHome()+freshnessPanel()}
function trainingLanding(){
 const {t}=goalSummary(),end=today(),start=C.week(end),days=Coach.calendar(state,summaryWorkoutRows(),start,C.fromDay(C.day(start)+6),end),a=recent(summaryWorkoutRows().filter(actual),prefs.days),p=recent(trainingDisplayRows().filter(planned),prefs.days);
 return '<h2>Training</h2><section class="card week-preview"><div class="goal-card-heading"><h3>This week</h3>'+button('Full calendar','plan')+'</div><div class="week-chips">'+days.map(d=>'<button type="button" data-go="plan" class="week-chip '+(d.date===end?'current':'')+'"><span>'+esc(new Date(d.date+'T00:00:00Z').toLocaleDateString('en-AU',{weekday:'short',timeZone:'UTC'}))+'</span><strong>'+Number(d.date.slice(-2))+'</strong><span class="day-dots">'+d.entries.slice(0,4).map(e=>'<i class="sport-'+(({Swim:'swim',Bike:'bike',Run:'run',Strength:'strength','Day Off':'rest'})[e.type]||'other')+'" title="'+esc(e.type)+'"></i>').join('')+(d.entries.length?'':'<small>—</small>')+'</span></button>').join('')+'</div><p class="note">'+esc(planCoverageText())+'</p></section>'+homeToday()+
 period()+'<div class="grid">'+card('Recorded duration',a.length?n(sum(a,'hours')):'—','h',a.length+' sessions · '+prefs.days+' days')+card('Planned duration',p.length?n(sum(p,'planned')):'—','h','Recorded plan · '+prefs.days+' days')+chart('dailyTraining','Daily recorded & planned duration · hours',legend('#bd450f','Recorded')+legend('#23648b','Planned'))+'</div>'+
 v9ActionCard()+sectionLinks([['Training availability','Review work and family commitments','schedule'],['Session history & analysis','Detailed workout data, zones and weekly volume','trainingHistory'],['Performance','Pace, FTP and thresholds','performance'],['Recovery','Garmin wellness and activity','garmin'],['Race estimate','Estimated splits and source sessions','race'],['Circuit','20-minute modified Cindy AMRAP','strength'],['Trends','Training and weight history','trends']])+trainingGoalCard(t)
}
function race(){const q=goalSummary(),r=q.r;return '<h2>Race estimate</h2><section class="card v11-status"><div class="goal-card-heading"><h3>Race preparation</h3>'+badge(q.o)+'</div>'+coachingDetails(q.o)+'</section>'+raceEvidenceCard()+raceConfidence(r)+v9Forecast(r)+v8DisciplineCard(r)+raceReadiness()+enduranceCard(r)+raceRangeCard(r)+v9Practices()+v9RaceWeek()}
function strength(){return Circuit17.view(state,C,today())}
function trends(){return '<h2>Training &amp; weight trends</h2>'+period()+overviewTrends()}
function trainingDetail(){return simpleTraining()}
let v153WeightLimit=30;
function bodyDetail(){
 const m=Progress.composition(state,today()),w=m.latestWeight,f=m.latestFat,history=new Map();
 const weightTrend=recent(m.weights,prefs.days).length>=2,fatTrend=recent(m.fats,prefs.days).length>=2;
 for(const r of m.weights)history.set(r.date,{kg:r.kg});for(const r of m.fats)history.set(r.date,{...history.get(r.date),fat:r.fat});
 return v15Heading('Weight history','RENPHO · Health Connect')+v153Card('Latest measurements',v153Row('Weight',v153Metric(w?.kg,'kg'),v153Date(w?.date))+v153Row('Body fat',v153Metric(f?.fat,'%'),f?'Scale estimate · '+date(f.date):'No recorded value')+'<p class="note">Compare longer trends under similar conditions; scale estimates vary.</p>')+
 (m.weights.length>=2||m.fats.length>=2?v153Card('Recent measurements',period()+(weightTrend?chart('rollingWeight','RENPHO weight · kg',legend('#bd450f','Measured')+legend('#23648b','7-day average')):'')+(fatTrend?chart('renphoFatChart','RENPHO body fat · %',legend('#bd450f','Measured')+legend('#23648b','7-day average')):'')+(!weightTrend&&!fatTrend?'<p class="note">No trend in this period. Select a longer period.</p>':'')):'')+
 v153Card('Measurement history',history.size?table(['Date','Weight kg','Body fat %'],[...history].sort((a,b)=>b[0].localeCompare(a[0])).slice(0,v153WeightLimit).map(([d,r])=>[date(d),n(r.kg),n(r.fat)]))+(history.size>v153WeightLimit?'<button type="button" class="subtle" id="v153MoreWeights">Show older measurements</button>':''):'<p class="note">No RENPHO measurements recorded yet.</p>',button('Sync settings','data'));
}
function subPageBack(p){
 const to=navPage(p);
 if(to===p)return '';
 return '<button type="button" class="subtle goal-back studio-back" data-back="true" data-go="'+to+'"><span aria-hidden="true">‹</span> Back</button>';
}
function navPage(p){
 if(['body','race','raceDetails','trends','report','reportDetails','insights','records','nutrition','fuel','progressDetails'].includes(p))return 'progress';
 if(['data','customize','dashboardDetails','coach','health','sleep','recoveryCheck','preview','legacyToday'].includes(p))return 'overview';
 return ['performance','garmin','plan','trainingHistory','schedule','trainingDetails','legacyTraining','cardio'].includes(p)?'training':p;
}
function goalChart(){
 if(!$('#goalWeightChart'))return;
 const rows=weightRecords().filter(x=>x.date<=today()&&C.day(x.date)>C.day(today())-prefs.days);
 const dates=new Set(rows.map(r=>r.date)),rolling=C.rollingWeights(weightRecords().filter(x=>x.date<=today())).filter(x=>dates.has(x.date));
 const series=[{color:'#bd450f',points:rows.map(x=>({x:C.day(x.date),y:x.kg}))},{color:'#23648b',points:rolling.map(x=>({x:C.day(x.date),y:x.kg}))}];
 if(page==='progress'){const w=goalSummary().w;if(w.projected!=null&&w.projectionDays)series.push({color:'#756b85',dash:true,points:[{x:C.day(today()),y:w.recent},{x:C.day(today())+w.projectionDays,y:w.projected}]});}
 draw('goalWeightChart',series);
}

function raceTime(minutes,rough=false){
 if(minutes===null||!Number.isFinite(minutes))return '—';
 const m=rough?Math.round(minutes/5)*5:Math.round(minutes);
 return (Math.floor(m/60)?Math.floor(m/60)+'h ':'')+String(m%60).padStart(Math.floor(m/60)?2:1,'0')+'m';
}
function raceGoalInput(v){return v==null?'':Math.floor(v/60)+':'+String(v%60).padStart(2,'0')}
function readRaceGoal(v){
 if(!v?.trim())return null;
 const m=v.trim().match(/^(\d{1,2}):([0-5]\d)$/);
 if(!m)throw Error('Enter targets as hours:minutes (for example 6:00)');
 const mins=Number(m[1])*60+Number(m[2]);
 if(mins<=0||mins>1440)throw Error('Target must be between 1 minute and 24 hours');
 return mins;
}
function raceTargetComparison(est,target,limited){
 if(target==null)return '<span class="race-chip neutral">No goal set</span>';
 if(est==null)return '<span class="race-chip neutral">Goal '+raceTime(target)+'</span>';
 const gap=est-target, near=Math.abs(gap)<5;
 const detail=near?'Within 5 min of goal':raceTime(Math.abs(gap),true)+(gap>0?' slower':' faster')+' than goal';
 return '<span class="race-chip '+(limited?'neutral':near?'good':gap>0?'caution':'good')+'">'+esc(detail)+(limited?' · limited data':'')+'</span>';
}
function raceReadiness(){
 const g=C.raceGoals(state.raceGoals),result=G.race(state.workouts,garminActivities(),today(),g,state.raceSource||'auto'),plan=C.racePlan(coachPlanRows(),today());
 const shared=goalSummary().t,planPct=plan.ratio==null?null:Math.round(plan.ratio*100),planStatus=shared.label,planClass=shared.kind;
 const planDetail=plan.hours? n(plan.recorded)+' of '+n(plan.hours)+' planned hours credited · '+plan.matched+' of '+plan.sessions+' daily discipline groups with recorded time':'Import planned and completed workouts to compare.';
 const overall=result.finish===null?'Waiting for all 3 disciplines':result.target==null?'Set your finish goal to compare':result.limited?'Limited data for goal comparison':Math.abs(result.finish-result.target)<5?'Near finish goal pace':result.finish<result.target?'Within finish goal at recorded pace':'Slower than finish goal at recorded pace';
 const overallClass=result.finish===null||result.target===null||result.limited?'neutral':result.finish<=result.target+5?'good':'caution';
 const colors={Swim:'#23648b',Bike:'#bd450f',Run:'#bd450f'};
 const cards=result.legs.map(l=>{
  const paceLabel=l.minutes==null?'No usable recent distance & time':l.sport==='Bike'?n(l.speed,1)+' km/h recorded':C.formatPace(l.pace)+(l.sport==='Swim'?' /100m':' /km')+' recorded';
  let coverage=l.samples?n(l.longest,l.sport==='Swim'?2:1)+' km on '+date(l.sessionDate)+' · '+l.source+' · longest recent session':'No qualifying sessions in 56 days';
  if(l.samples&&l.limited)coverage+=' · limited endurance evidence';
  return '<div class="race-split" style="--split:'+colors[l.sport]+'"><div class="race-split-heading"><span>'+l.sport+'</span><span>'+l.km+' km</span></div><div class="race-split-time">'+(l.minutes===null?'—':'~ '+raceTime(l.minutes,true))+'</div><div class="race-pace">'+esc(paceLabel)+'</div><p class="note">'+esc(coverage)+'</p>'+raceTargetComparison(l.minutes,l.target,l.limited)+'</div>';
 }).join('');
 const excluded=result.legs.reduce((s,l)=>s+l.excluded,0);
 return '<section class="card race-readiness" aria-labelledby="raceReadinessTitle"><div class="race-head"><div><h2 id="raceReadinessTitle">Road to Cairns</h2><p class="note">Training consistency &amp; current pace scenario</p></div><span class="race-chip neutral">Based on your imported data</span></div><div class="race-summary"><div class="race-plan"><div class="label">Training consistency · last 28 completed days</div><div class="race-plan-status '+planClass+'"><span class="race-status-dot"></span>'+esc(planStatus)+'</div>'+(planPct===null?'':'<div class="race-plan-progress"><div class="meter" role="meter" aria-label="Planned training duration credited" aria-valuenow="'+planPct+'" aria-valuemin="0" aria-valuemax="100"><i style="width:'+planPct+'%"></i></div><strong>'+planPct+'%</strong></div>')+'<p class="note">'+esc(planDetail)+'</p></div><div class="race-finish"><div class="label">Estimated finish · constant recorded pace</div><div class="race-finish-time">'+(result.finish===null?'—':'~ '+raceTime(result.finish,true))+'</div><span class="race-chip '+overallClass+'">'+esc(overall)+'</span><p class="note">'+(result.target!=null?'Finish goal: '+raceTime(result.target)+' · ':'')+'Includes '+g.transition+' min estimated transitions.</p></div></div><div class="race-splits">'+cards+'<div class="race-split" style="--split:#795ab7"><div class="race-split-heading"><span>T1 + T2</span><span>Combined</span></div><div class="race-split-time">'+raceTime(g.transition)+'</div><div class="race-pace">Transition allowance</div><p class="note">Editable assumption, not recorded performance.</p></div></div>'+
 '<div class="race-source"><label>Race estimate data source<select id="raceSource">'+[['auto','Longest qualifying session across both sources'],['trainingpeaks','TrainingPeaks only'],['garmin','Garmin only']].map(([k,label])=>'<option value="'+k+'" '+((state.raceSource||'auto')===k?'selected':'')+'>'+label+'</option>').join('')+'</select></label><p class="note">One session per leg; no combined activity totals. Plan consistency uses TrainingPeaks only.</p></div><details class="race-details"><summary>Edit race time goals</summary><form id="raceGoalForm"><div class="race-goal-fields">'+[['swim','Swim goal'],['bike','Bike goal'],['run','Run goal'],['finish','Total finish goal']].map(([k,label])=>'<label>'+label+' (h:mm)<input name="'+k+'" inputmode="text" placeholder="Optional" pattern="[0-9]{1,2}:[0-5][0-9]" value="'+esc(raceGoalInput(g[k]))+'"></label>').join('')+'<label>T1 + T2 (minutes)<input name="transition" type="number" required min="0" max="180" step="1" value="'+g.transition+'"></label></div><button type="submit">Save race goals</button><p class="note">All race time goals are optional. Only the 15-minute transition allowance is prefilled; you can change it.</p></form></details>'+
 '<details class="race-details"><summary>How these estimates are calculated</summary><p>The swim, bike and run times extrapolate the distance and recorded duration of the single longest qualifying completed session for each sport in the last 56 days. If distances tie, the most recent is used. Times are rounded to the nearest five minutes. Two or more qualifying sessions and a longest session covering a third of race distance are used as a simple evidence check, not a fitness standard; the estimate itself uses only the selected longest session. '+(excluded?excluded+' session'+(excluded===1?' was':'s were')+' excluded because the recorded speed was unusually high or low. ':'')+'Plans without recorded duration and future sessions are never used for pace. No total is estimated until all three legs have usable data.</p><p>Training consistency means at least 85% of logged planned duration credited across at least three planned sessions in the last 28 completed days. Each session is capped at its planned duration; missing recordings receive no credit and may make results look low. This is a dashboard rule, not a coach assessment or a medical readiness score.</p><p>Race day heat, wind, open-water conditions, terrain, fatigue, nutrition and stops can substantially change your actual times. These scenarios do not establish safe pacing or guarantee completion.</p></details><p class="note race-caveat">Pace extrapolations, not race predictions. Incomplete imports may affect plan status.</p></section>';
}
// V4 overview: actual recorded data only, with no synthetic workouts or measurements.
function trendWeeks(){const first=C.fromDay(C.day(today())-prefs.days+1),start=C.day(C.week(first)),end=C.day(C.week(today())),all=recent(summaryWorkoutRows(),prefs.days);return Array.from({length:(end-start)/7+1},(_,i)=>{const x=start+i*7;return {x,rows:all.filter(w=>C.day(C.week(w.date))===x)}})}
function overviewTrends(){
 const weeks=trendWeeks(),todayRows=recent(summaryWorkoutRows().filter(actual),7),weights=weightRecords().filter(r=>r.date<=today()),latest=last(weights);
 const colors=['#23648b','#7355a0','#bd450f','#716d80'];
 const labels=['Swim','Bike','Run','Other'];
 const total=weeks.flatMap(w=>w.rows.filter(actual));
 const bySport=labels.slice(0,3).map((t,i)=>{const a=todayRows.filter(w=>w.type===t);return '<div style="--sport:'+colors[i]+'"><small>'+t+'</small><strong>'+ (a.length?n(sum(a,'hours'),1)+' h':'—')+'</strong></div>'}).join('');
 return '<div class="overview-panels"><section class="card overview-panel"><div class="panel-top"><div><h3>Training volume</h3><div class="panel-value">'+(total.length?n(sum(total,'hours'),1):'—')+' <small>h</small></div></div><div class="note">'+prefs.days+' days<br>Recorded sessions</div></div><canvas id="overviewVolume" class="chart" role="img" aria-label="Weekly actual training duration, stacked by discipline"></canvas><div class="legend">'+labels.map((t,i)=>legend(colors[i],t)).join('')+'</div><div class="discipline-stats" aria-label="Last seven days by discipline">'+bySport+'</div><div class="note">Discipline totals above: last 7 days</div>'+button('Open training','training')+'</section>'+
 '<section class="card overview-panel"><div class="panel-top"><div><h3>Weight trend</h3><div class="panel-value">'+n(latest?.kg)+' <small>kg</small></div></div><div class="note">'+(latest?esc(date(latest.date)):'No weigh-in')+'<br>Recorded measurements</div></div><canvas id="overviewWeight" class="chart" role="img" aria-label="Measured weight history in kilograms"></canvas><div class="legend">'+legend('#bd450f','Measured weight')+legend('#23648b','7-day rolling average')+'</div><p class="note">Rolling average uses recorded measurements in the previous seven calendar days, including the measurement date.</p>'+button('Open body tracking','body')+'</section></div>'
}
function overviewCharts(){
 const canvas=document.getElementById('overviewVolume');
 if(canvas){
  const weeks=trendWeeks(),colors=['#23648b','#7355a0','#bd450f','#716d80'];
  const vals=weeks.map(w=>{const a=w.rows.filter(actual);return {x:w.x,v:['Swim','Bike','Run','Other'].map(t=>sum(a.filter(x=>t==='Other'?!['Swim','Bike','Run'].includes(x.type):x.type===t),'hours')),has:a.length>0}});
  const rect=canvas.getBoundingClientRect(),w=Math.max(220,rect.width),h=Math.max(145,rect.height),dpr=devicePixelRatio||1;
  canvas.width=w*dpr;canvas.height=h*dpr;const ctx=canvas.getContext('2d');ctx.scale(dpr,dpr);
  ctx.font='11px system-ui';ctx.fillStyle=chartColor('#666761');
  if(!vals.some(v=>v.has)){ctx.textAlign='center';ctx.fillText('No recorded data in this period',w/2,h/2)}
  else{
   const l=32,r=w-6,t=12,b=h-24,max=Math.max(1,Math.ceil(Math.max(...vals.map(x=>x.v.reduce((a,v)=>a+v,0)))/4)*4),slot=(r-l)/vals.length;
   const y=v=>b-v/max*(b-t);ctx.textAlign='right';
   for(let i=0;i<=4;i++){let v=max*i/4,py=y(v);ctx.strokeStyle=chartColor('#d9d8d2');ctx.beginPath();ctx.moveTo(l,py);ctx.lineTo(r,py);ctx.stroke();ctx.fillStyle=chartColor('#666761');ctx.fillText(n(v,0),l-5,py+4)}
   vals.forEach((v,i)=>{let total=0,bw=Math.min(44,slot*.65),x=l+slot*(i+.5)-bw/2;
    if(v.has)v.v.forEach((n,j)=>{if(n>0){ctx.fillStyle=chartColor(colors[j]);ctx.fillRect(x,y(total+n),bw,y(total)-y(total+n));total+=n}});
    if(i%2===0||i===vals.length-1){ctx.textAlign='center';ctx.fillStyle=chartColor('#666761');ctx.fillText(C.fromDay(v.x).slice(5).replace('-','/'),x+bw/2,h-6)}
   });
  }
 }
 const weights=weightRecords().filter(r=>r.date<=today()),line=(rows,color)=>({color,points:recent(rows,prefs.days).map(r=>({x:C.day(r.date),y:r.kg}))});
 draw('overviewWeight',[line(weights,'#bd450f'),line(C.rollingWeights(weights),'#23648b')]);
}
function trainingHistory(rows,first){
 const x=rows.map(w=>({date:w.date,cells:[date(w.date),w.type+(w.title&&w.title!==w.type?' · '+w.title:''),n(w.hours,2),n(w.planned,2),w.distance===null?'—':n(w.distance/1000),n(w.tss,0),actual(w)?(w.intensity>1.2?'Actual · IF check':'Actual'):w.type==='Day Off'?'Planned rest':w.planSnapshot?'Plan only · see calendar':'No actual']}));
 for(const h of state.circuitSessions||[]){
  const day=Circuit17.dayKey(h.at);if(day<first||day>today())continue;
  const done=h.entries.filter(e=>e.done).length;
  x.push({date:day,cells:[date(day),'Circuit · Strength',n(h.seconds/3600,2)+' elapsed','—','—','—',done+'/'+(h.planned??h.entries.length)+' movements done · separate log']});
 }
 return x.sort((a,b)=>b.date.localeCompare(a.date)).map(v=>v.cells);
}
let v153HistoryLimit=30;
function training(){
 const first=C.fromDay(C.day(C.week(today()))-(trainingRange-1)*7),rows=summaryWorkoutRows().filter(w=>actual(w)&&w.date>=first&&w.date<=today()).sort((a,b)=>b.date.localeCompare(a.date));
 const circuit=(state.circuitSessions||[]).filter(h=>{const d=localDay(h.at);return d>=first&&d<=today()});
 const list=rows.slice(0,v153HistoryLimit).map(w=>{const t=Coach.sport(w.type),dist=w.distance>0?' · '+n(w.distance/1000,t==='Swim'?2:1)+' km':'',title=w.title||t;return v153Row(title,n(w.hours*60,0)+' min',date(w.date)+dist,null,t)}).join('');
 const volume=rows.length?v153Metric(sum(rows,'hours'),'h'):'Not recorded';
 return v15Heading('Recorded sessions','TrainingPeaks and Garmin · matched activities deduplicated')+
 v153Card('Activity history',v153Row('Recorded duration',volume,rows.length+' completed activities')+(circuit.length?v153Row('Circuit · Strength',circuit.length+' session'+(circuit.length===1?'':'s'),'Separate log; details in Circuit',null,'Strength'):'')+(list||'<p class="note">No completed sessions in this period. Sync Garmin or import TrainingPeaks.</p>')+(rows.length>v153HistoryLimit?'<button type="button" class="subtle" id="v153MoreHistory">Show more ('+Math.min(30,rows.length-v153HistoryLimit)+')</button>':''),'<select id="range" aria-label="Training period"><option value="4">4 weeks</option><option value="12">12 weeks</option><option value="26">26 weeks</option><option value="52">52 weeks</option></select>');
}

function diaryCompletionPanel(){
 const r=sorted(state.nutrition.filter(x=>x.source==='MyNetDiary · Health Connect'&&x.date<=today())).reverse();
 const newest=r[0],stamp=nativeReminderStatus?.healthLast;
 const fmt=stamp&&Number.isFinite(Date.parse(stamp))?new Date(stamp).toLocaleString('en-AU',{timeZone:'Australia/Brisbane',dateStyle:'medium',timeStyle:'short'}):'Not reported';
 return '<section class="card" id="myNetDiaryPanel"><div class="goal-card-heading"><h3>MyNetDiary · Health Connect</h3><span class="goal-badge '+(newest?.date===today()?'good':'neutral')+'">'+(newest?.date===today()?'Today synced':newest?'Previous logs':'No food records')+'</span></div>'+
 '<p class="note">Health Connect last successful pull: '+esc(fmt)+' · Latest MyNetDiary record: '+esc(date(newest?.date))+'</p>'+
 '<p>Log your meals in MyNetDiary; food records refresh on app launch, during scheduled sync and when you tap Sync now. Only the free Android MyNetDiary app is read for new nutrition, not other food trackers.</p>'+
 button('Sync settings','data')+
 (r.length?'<h3 style="margin-top:14px">Confirm finished diary days</h3><p class="note">After logging everything you ate and drank for a day, confirm that day here. Edited nutrition totals will reopen the day so incomplete intake is not mistaken for a complete diary.</p>'+r.slice(0,28).map(x=>'<div class="insight-row"><div><strong>'+esc(date(x.date))+'</strong><small>'+n(x.kcal,0)+' kcal logged · '+(x.complete?'Confirmed complete':'Unconfirmed')+'</small></div><button type="button" class="subtle" data-diary-date="'+x.date+'">'+(x.complete?'Reopen':'Mark complete')+'</button></div>').join(''):'<p class="note">Once a MyNetDiary food record arrives, you can confirm complete diary days here. Existing historical records are not removed.</p>')+
 '<p class="note">Health Connect does not report whether a diary is finished. A successful pull does not prove there is fresh food data. Nutrients absent from the source remain unknown.</p></section>';
}
function toggleDiary(day){
 if(loadError){toast('Restore a valid backup first');return}
 const row=state.nutrition.find(x=>x.date===day&&x.source==='MyNetDiary · Health Connect');
 if(!row||day>today())return;
 if(!row.complete&&!confirm('Confirm that you have finished logging all food and drink for '+date(day)+'?'))return;
 const next=structuredClone(state),target=next.nutrition.find(x=>x.date===day&&x.source==='MyNetDiary · Health Connect');
 target.complete=!target.complete;
 if(save(next))toast(target.complete?'Diary marked complete':'Diary reopened','success');
}
let nutritionOffset=0,nutritionView='today',nutritionSetupOpen=false;
const NUTRITION_TABS=[['today','Today'],['week','Week'],['progress','Progress'],['settings','Settings']];
function nutritionTabs(){
 return '<div class="nut-tabs" role="group" aria-label="Nutrition views">'+NUTRITION_TABS.map(([key,label])=>'<button type="button" class="'+(nutritionView===key?'selected':'')+'" data-nutrition-view="'+key+'" aria-pressed="'+(nutritionView===key)+'">'+label+'</button>').join('')+'</div>';
}
function nutViewButton(label,view,cls='subtle'){
 return '<button type="button" class="'+cls+'" data-nutrition-view="'+view+'">'+esc(label)+'</button>';
}
function nutritionContext(){
 if(performanceRendering&&renderNutritionCache)return renderNutritionCache;
 const end=today(),activity=summaryWorkoutRows(),recovery=v8Recovery(),review=NutritionCoach.weekReview(state,activity,end,recovery),plans=new Map();
 const ctx={end,activity,recovery,review,get:i=>{if(!plans.has(i))plans.set(i,NutritionCoach.dayPlan(state,activity,NutritionCoach.add(end,i),end,recovery,review));return plans.get(i)}};
 if(performanceRendering)renderNutritionCache=ctx;return ctx;
}
function coachSettings(){
 const s=NutritionCoach.settings(state),sp=NutritionCoach.smartProfile(state),fields=[['kcal','Energy (kcal)'],['protein','Protein (g)'],['carbs','Carbs (g)'],['fat','Fat (g)']];
 const input=(k,l,v,min,max,step='1')=>'<label>'+esc(l)+'<input name="'+k+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'" value="'+esc(v??'')+'" placeholder="Not set"></label>';
 const toggle=(k,l)=>'<label class="preference-row"><span>'+esc(l)+'</span><input type="checkbox" name="'+k+'" '+(s[k]?'checked':'')+'></label>';
 const choice=(k,l,v,options)=>'<label>'+esc(l)+'<select name="'+k+'">'+options.map(([key,label])=>'<option value="'+esc(key)+'" '+(v===key?'selected':'')+'>'+esc(label)+'</option>').join('')+'</select></label>';
 const count=s.profiles.filter(p=>NutritionCoach.KEYS.every(k=>p[k]>0)).length;
 const suggested=NutritionCoach.suggestedProfiles(state,today()),draft=!count&&suggested?suggested.profiles:s.profiles;
 return '<section class="card nut-settings" id="coachSettings"><h3>Nutrition coach settings</h3><p class="note">Your goals and preferences stay on this device.</p><form id="nutritionCoachForm">'+
 '<details class="nut-setting-group" '+(nutritionSetupOpen?'open':'')+'><summary>Smart targets '+v153Status(sp.enabled?'good':'neutral',sp.enabled?'Enabled':'Off')+'</summary><p class="note">Automatically estimate daily maintenance and training fuel from your current weight, profile and session durations. Confirm these details.</p><input type="hidden" name="smartForm" value="1"><label class="preference-row"><span>Automatic smart nutrition targets</span><input type="checkbox" name="smartEnabled" '+(sp.enabled?'checked':'')+'></label><div class="fields">'+input('smartAge','Age (years)',sp.age,19,78)+input('smartHeight','Height (cm)',sp.height,120,230)+choice('smartSex','Energy equation',sp.sex||'',[['','Choose'],['male','Male'],['female','Female']])+choice('smartActivity','Activity outside training',sp.activity,[['mostly-sitting','Mostly sitting'],['some-walking','Some walking'],['mostly-standing','Mostly standing']])+input('smartWeight','Current weight if no recent sync (kg)',sp.weight,35,250,'.1')+'</div><p class="note">Recent RENPHO readings override manual weight. Leave fallback weight blank if your scale syncs. These estimates include exercise fuel and are not calorie limits.</p></details>'+
 '<details class="nut-setting-group" open><summary>Goals</summary><div class="fields">'+input('weightGoal','Weight goal (kg)',s.weightGoal,30,300,'.1')+input('bodyFatGoal','Body fat goal (%)',s.bodyFatGoal??12,3,70,'.1')+input('lossRate','Preferred weight trend (kg/week)',s.lossRate,0,1,'.05')+'</div><p class="note">Personal preferences, not a prescribed deficit or deadline. Body fat is aspirational; scale estimates fluctuate with hydration. Fuel training and recovery ahead of weight loss.</p></details>'+
 '<details class="nut-setting-group"><summary>Coach preferences</summary>'+toggle('adaptive','Adaptive daily guidance')+toggle('fuelPriority','Prioritise training and recovery fuel')+toggle('weekly','Automatic weekly review and recovery adjustment')+'</details>'+
 '<details class="nut-setting-group"><summary>Daily target profiles <span class="note">'+count+'/4 saved</span></summary><p class="note">'+(count?'Your saved profiles are preserved; you can edit them here.':suggested?'Suggested starting profiles based on '+n(suggested.kg,1)+' kg ('+esc(suggested.weightSource)+'), your saved age, height and activity. The four estimates are pre-filled below. Save to keep them; only tick the approval box if you want fixed profiles used for daily comparisons.':'To generate suggested profiles, save your smart profile (age, height, energy equation, activity and a current weight or RENPHO sync) first.')+'</p><p class="note">Representative workloads, not daily prescriptions. Smart daily guides remain active unless you explicitly approve these fixed templates; never use them as ceilings or a weight-loss deficit.</p>'+
 draft.map((p,i)=>'<fieldset class="nc-profile"><legend>'+esc(NutritionCoach.LABELS[i])+'</legend><p class="note">'+['Rest / up to 45 min','About one hour','Longer or multiple sessions','Very long endurance day'][i]+'</p><div class="fields">'+fields.map(([k,l],j)=>input('p'+i+k,l,p[k],1,[15000,600,2000,700][j])).join('')+'</div></fieldset>').join('')+
 (!count&&suggested?'<label class="preference-row"><span>Use these reviewed fixed profiles instead of day-specific smart guides</span><input type="checkbox" name="approved"></label>':toggle('approved','These are my agreed full-day fuelling targets'))+'</details><button type="submit" class="nut-wide">Save coach settings</button></form></section>'+nutritionFixedSettings();
}
function nutritionFixedSettings(){
 const fields=[['kcal','Energy','kcal'],['protein','Protein','g'],['carbs','Carbohydrate','g'],['fat','Fat','g']];
 return '<details class="card detail-panel"><summary>Fixed targets (manual mode)</summary><p class="note">Used only when adaptive guidance is off. Your existing fixed values are kept when adaptive guidance is enabled.</p><form id="targets"><div class="fields">'+fields.map(([k,l,u])=>'<label>'+l+' ('+u+')<input type="number" min="1" step="1" name="'+k+'" value="'+esc(state.targets[k])+'" placeholder="Not set"></label>').join('')+'</div><button>Save fixed targets</button></form></details>';
}
function coachFocus(p,c){
 const todayView=p.date===c.end,flags=p.s.weekly&&p.review.protect,rest=p.explicitRest,missing=!p.known;
 if(todayView&&(c.recovery.kind==='caution'||flags))return {title:'Prioritise recovery and fuelling',text:'Keep regular meals and snacks. Have familiar food before training (e.g. toast or banana) and a carb-and-protein meal afterwards (e.g. rice with eggs or chicken). Do not skip food to compensate for lighter training.',tag:'Recovery focus',kind:'caution',action:nutViewButton('Check weekly evidence','progress')};
 if(missing)return {title:'Confirm your training plan',text:p.unknown?'A session duration is missing. Check TrainingPeaks before using daily training-aware targets.':'No confirmed training plan for this day. Keep eating regularly; load and daily targets are not guessed.',tag:'Plan needs review',kind:'neutral',action:button('Review training plan','plan')};
 if(!p.s.adaptive)return {title:'Follow your manual nutrition plan',text:'Adaptive daily targets are paused. Your fixed targets and diary remain available.',tag:'Manual mode',kind:'neutral',action:nutViewButton('Coach settings','settings')};
 if(rest)return {title:'Refuel and recover',text:p.s.fuelPriority&&p.next.tier>=2?'You have a rest day and a demanding session tomorrow. Keep regular meals and prepare tomorrow’s fuel.':'This is a confirmed rest day. Keep regular meals and support recovery.',tag:'Rest day',kind:'good'};
 if(p.s.fuelPriority&&p.tier>=2)return {title:'Fuel for the work ahead',text:'Plan food and fluids for your scheduled sessions. Prioritise sufficient fuel before, during and after training.',tag:'High fuel priority',kind:'good'};
 return {title:'Keep your nutrition consistent',text:'Eat regular meals, plan familiar fuel for training and refuel afterwards.',tag:'Training day',kind:'good'};
}
function coachHero(p,c,i){
 const focus=coachFocus(p,c),dayLabel=i===0?'Today':i===1?'Tomorrow':date(p.date),load=p.known?(p.explicitRest?'Rest day':n(p.hours,1)+' h training load'):'Plan not confirmed';
 const sports=[...new Set(p.sessions.map(s=>s.type))].join(' + ');
 return '<section class="card nut-hero"><div class="nut-hero-top"><span class="label">'+esc(dayLabel)+' · '+esc(date(p.date))+'</span><span class="goal-badge '+focus.kind+'">'+esc(focus.tag)+'</span></div><h3>'+esc(focus.title)+'</h3><p>'+esc(focus.text)+'</p><div class="nut-session-summary"><strong>'+esc(sports|| (p.explicitRest?'Recovery': 'Training'))+'</strong><span>'+esc(load)+'</span></div>'+(focus.action?'<div class="nut-hero-action">'+focus.action+'</div>':'')+'</section>';
}
function coachTargetTile(label,unit,logged,target,reference,hasDiary){
 const v=logged==null?'—':n(logged,0),kind=target!=null?'Target':reference?'Guide':null;
 const goal=target!=null?n(target,0):reference?reference.map(x=>n(x,0)).join('–'):null;
 const progress=target>0&&logged!=null?Math.min(100,logged/target*100):null;
 return '<div class="nut-macro"><span class="label">'+esc(label)+'</span><strong class="nut-macro-value">'+(hasDiary?esc(v):(goal!=null?esc(goal):'—'))+' <small>'+esc(unit)+'</small></strong><span class="note">'+(hasDiary?(goal!=null?kind+': '+esc(goal)+' '+esc(unit):'Logged'):(goal!=null?kind:'Not set'))+'</span>'+(hasDiary&&progress!=null?'<div class="macro-track" aria-hidden="true"><i style="width:'+progress+'%;background:var(--accent)"></i></div>':'')+'</div>';
}
function coachIntake(p,c){
 const diary=p.diary,ref=p.ref,smart=p.smart,t=p.s.adaptive?p.targets:state.targets,manual=!p.s.adaptive,hasDiary=!!diary,future=p.date>c.end;
 const targetAvailable=t&&NutritionCoach.KEYS.some(k=>t[k]>0),hasGuide=!!ref,source=diary?.source==='MyNetDiary · Health Connect'?'MyNetDiary':'Historical log';
 const rows=[['Energy','kcal','kcal',smart?.energy],['Carbs','g','carbs',ref?.carbs],['Protein','g','protein',ref?.protein],['Fat','g','fat',smart?.fat]].map(([l,u,k,r])=>coachTargetTile(l,u,diary?.[k],t?.[k]>0?t[k]:null,r,hasDiary)).join('');
 const status=future?'Planned guidance':!diary?'No food log':diary.complete?'Complete diary':'Logging in progress';
 let note=targetAvailable?(manual?'Your saved fixed targets.':'Agreed daily totals include workout fuel.'):smart?'Smart fuelling ranges use '+p.weightSource+', your profile and training duration. Workout fuel is included. Estimates, not limits; you may need more.':hasGuide?'Carb and protein guides use '+p.weightSource+'. '+(p.smartProfile.enabled?'Confirm your profile and session durations for energy and fat estimates.':'Smart energy targets are switched off.'):'';
 if(!note)note=p.known&&p.s.adaptive?'Sync a recent RENPHO weigh-in or enter your current weight to enable smart guides.':!p.known&&p.s.adaptive?'Confirm the training duration before applying adaptive targets.':'Set fixed targets in Settings if you want to compare totals.';
 if(hasGuide&&!smart&&!targetAvailable)note+=' Guides are general education, not limits.';if(p.tier!=null)note+=' Category: '+NutritionCoach.LABELS[p.tier]+'; '+n(p.hours,1)+' h recorded or planned (larger per discipline). '+p.reason.join(' ');
 const below=diary?.complete&&targetAvailable?NutritionCoach.KEYS.filter(k=>t?.[k]>0&&diary[k]!=null&&diary[k]<t[k]):[];if(below.length)note+=' Confirmed log is below some saved targets; review fuelling and logging. Do not compensate on another day.';
 const setup=p.s.adaptive&&p.known&&!p.targets&&!smart?'<button type="button" class="nut-link" data-nutrition-view="settings" data-nutrition-setup="true">Set up smart targets <span aria-hidden="true">›</span></button>':smart?'<button type="button" class="nut-link" data-nutrition-view="settings" data-nutrition-setup="true">Edit smart targets <span aria-hidden="true">›</span></button>':'';
 const diaryButton=!future&&diary?.source==='MyNetDiary · Health Connect'?'<button type="button" class="subtle" data-diary-date="'+p.date+'">'+(diary.complete?'Reopen':'Mark complete')+'</button>':!future&&!diary?button('Sync settings','data'):'';
 return '<section class="card nut-intake"><div class="goal-card-heading"><h3>'+(future?'Daily nutrition guide':smart?'Today’s smart targets':'Today’s nutrition')+'</h3><span class="goal-badge '+(diary?.complete?'good':'neutral')+'">'+status+'</span></div><div class="nut-macros">'+rows+'</div><p class="note">Fuelling guidance, not limits. Workout fuel comes first.</p><details class="nut-detail"><summary>How guidance is calculated</summary><p class="note">'+esc(note)+'</p></details>'+(below.length?'<p class="note">Review fuelling: confirmed intake is below some saved targets.</p>':'')+setup+(!future?'<div class="nut-diary"><div><strong>'+ (diary?esc(source):'MyNetDiary')+'</strong><small class="note">'+(diary?diary.complete?'Confirmed complete':'Finish logging before confirming.':'Log food there, then sync.')+'</small></div>'+diaryButton+'</div>':'')+'</section>';
}
function coachFuel(p,c){
 if(!p.s.fuelPriority)return '';
 const future=p.date>c.end;
 const sessions=p.sessions.map(x=>'<div class="nut-fuel-session"><div class="row"><strong>'+esc(x.type+' · '+(x.title||'Session'))+'</strong><span class="note">'+esc(x.hours>0?n(x.hours*60,0)+' min':'Time not set')+'</span></div>'+(x.fuel.range?'<div class="nut-fuel-amount"><strong>'+x.fuel.range.join('–')+' <small>g carb/h</small></strong><span>'+x.fuel.total.join('–')+' g/session</span></div>':'')+'<p class="note">'+esc(x.fuel.text)+'</p></div>').join('');
 if(!sessions)return '';
 return '<section class="card nut-fuel"><div class="goal-card-heading"><h3>Workout fuelling</h3><span class="note">'+(future?'Plan ahead':p.plan.source?'TrainingPeaks plan':'Recorded sessions')+'</span></div>'+sessions+'<div class="nut-timeline"><div><i aria-hidden="true"></i><div><strong>Before</strong><p>Have familiar carb-rich food and fluids before key sessions.</p></div></div><div><i aria-hidden="true"></i><div><strong>During</strong><p>Practise your fuel strategy and tailor fluids to conditions and sweat losses.</p></div></div><div><i aria-hidden="true"></i><div><strong>After</strong><p>Refuel with a meal or snack containing carbs, protein and fluids.</p></div></div></div><details class="nut-detail"><summary>About these guides</summary><p class="note">General training references, not calorie limits. Session fuel is already included in smart estimates and agreed full-day targets. TrainingPeaks duration and deduplicated actual sessions are compared rather than summed.</p></details></section>';
}
function coachTomorrow(c){
 const p=c.get(1),sports=[...new Set(p.sessions.map(s=>s.type))].join(' + '),text=p.known?(p.explicitRest?'Rest day':(sports||'Training')+' · '+n(p.hours,1)+' h'):'Plan not confirmed';
 return '<section class="card nut-tomorrow"><div><span class="label">Tomorrow</span><h3>'+esc(text)+'</h3><p class="note">'+(p.s.fuelPriority&&p.tier>=2?'Prepare your food and drinks ahead of time.':p.known?'See the next session’s nutrition guide.':'Check the imported plan when available.')+'</p></div><button type="button" class="subtle" data-nutrition-day="1">Preview <span aria-hidden="true">›</span></button></section>';
}
function detailedNutritionToday(c){
 const p=c.get(0);
 return '<div class="nut-stack">'+coachHero(p,c,0)+coachIntake(p,c)+coachFuel(p,c)+v9Periodisation(c)+goalLink('Race fuel & hydration planner','Totals, bottle capacity and practice log','fuel')+coachTomorrow(c)+'<button class="nut-link card" data-nutrition-view="progress" type="button"><span><strong>Weekly nutrition review</strong><small>Trends, recovery and complete diary days</small></span><span aria-hidden="true">›</span></button></div>';
}
function nutritionWeek(c){
 const days=Array.from({length:7},(_,i)=>{const p=c.get(i),label=i===0?'Today':i===1?'Tomorrow':new Date(p.date+'T00:00:00Z').toLocaleDateString('en-AU',{weekday:'long',timeZone:'UTC'}),sports=[...new Set(p.sessions.map(s=>s.type))].join(' + '),text=p.known?(p.explicitRest?'Rest day':(sports||'Training')+' · '+n(p.hours,1)+' h'):'Plan not confirmed';
 return '<button type="button" class="nut-week-row '+(i===nutritionOffset?'selected':'')+'" data-nutrition-day="'+i+'" aria-pressed="'+(i===nutritionOffset)+'"><span class="nut-week-date"><strong>'+esc(label)+'</strong><small>'+esc(date(p.date))+'</small></span><span class="nut-week-workout"><strong>'+esc(text)+'</strong><small>'+esc(p.known&&p.tier!=null?NutritionCoach.LABELS[p.tier]:'Check plan')+'</small></span><span aria-hidden="true" class="nut-chevron">›</span></button>'}).join('');
 const p=c.get(nutritionOffset);
 return '<div class="nut-stack"><section class="card nut-plan"><div class="goal-card-heading"><h3>Next 7 days</h3><span class="note">TrainingPeaks</span></div>'+days+'</section>'+coachHero(p,c,nutritionOffset)+coachIntake(p,c)+coachFuel(p,c)+'</div>';
}
function weeklyNutritionCard(r,s){
 const a=r.current,b=r.prior,fmt=(x,k,unit,d=1)=>x[k]==null?'—':n(x[k],d)+' '+unit;
 return '<section class="card nut-review"><div class="goal-card-heading"><h3>Weekly nutrition review</h3><span class="goal-badge '+(s.weekly?'good':'neutral')+'">'+(s.weekly?'Auto review':'Paused')+'</span></div><div class="nut-review-summary"><strong>'+ (s.weekly?(r.protect?'Recovery and fuel deserve attention':r.lowCoverage?'Complete more records for a clearer review':'Review your trend, not individual days'):'Weekly adjustments are paused')+'</strong><p class="note">'+(s.weekly?(r.protect?'Prioritise regular meals and recovery fuel; review the specific reasons below.':r.lowCoverage?'Check recent food logs, weigh-ins and training imports.':'Review these trends alongside training quality, appetite and recovery.'):'Your existing targets remain unchanged.')+'</p></div><div class="nc-weekly"><div><span class="label">7-day weight average</span><strong>'+fmt(a,'weight','kg')+'</strong><small>'+a.weightCount+'/7 weigh-ins</small></div><div><span class="label">Change vs prior week</span><strong>'+signed(r.delta,1,' kg')+'</strong><small>'+b.weightCount+'/7 prior weigh-ins</small></div><div><span class="label">Body fat estimate</span><strong>'+fmt(a,'fat','%')+'</strong><small>'+a.fatCount+'/7 readings · '+signed(r.fatDelta,1,' pp')+'</small></div><div><span class="label">Complete food logs</span><strong>'+a.complete+'/7</strong><small>'+b.complete+'/7 prior week</small></div></div><p class="note">Stated goals: '+(s.weightGoal==null?'Weight not set':n(s.weightGoal,1)+' kg')+' · '+(s.bodyFatGoal==null?'Body fat not set':n(s.bodyFatGoal,1)+'% body fat')+' · '+n(s.lossRate,2)+' kg/wk preference. No deadline or calorie reduction is calculated.</p>'+
 table(['Last 7 completed days','Current','Previous'],[['Average logged energy',fmt(a,'energy','kcal',0),fmt(b,'energy','kcal',0)],['Planned training',fmt(a,'planned','h'),fmt(b,'planned','h')],['Recorded training',fmt(a,'actual','h'),fmt(b,'actual','h')],['Plan days available',a.planKnown+'/7',b.planKnown+'/7']])+
 (s.weekly?'<ul class="coach-list">'+r.flags.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul><p class="note">Automatically recalculated on opening and after sync. Fuelling categories follow the actual or planned workload. Recovery concerns prompt practical advice, not an automatic change to a long-session carbohydrate category or a calorie deficit.</p>':'<p class="note">Automatic recovery adjustments are paused.</p>')+'</section>';
}
function saveCoachSettings(v,next){
 const value=k=>v[k]==null||String(v[k]).trim()===''?null:Number(v[k]),checked=k=>v[k]==='on';
 const s={weightGoal:value('weightGoal'),bodyFatGoal:value('bodyFatGoal'),lossRate:value('lossRate'),adaptive:checked('adaptive'),fuelPriority:checked('fuelPriority'),weekly:checked('weekly'),approved:checked('approved'),profiles:Array.from({length:4},(_,i)=>Object.fromEntries(NutritionCoach.KEYS.map(k=>[k,value('p'+i+k)])))};
 s.smartProfile=v.smartForm==='1'?{enabled:checked('smartEnabled'),age:value('smartAge'),height:value('smartHeight'),sex:v.smartSex||null,activity:v.smartActivity,weight:value('smartWeight')}:NutritionCoach.smartProfile(next);
 try{C.validNutritionCoach(s);next.nutritionCoach=s;if(save(next))toast('Nutrition coach settings saved','success')}catch(e){toast(e.message)}
}

function nutritionProgress(c){
 const s=NutritionCoach.settings(state),a=c.review.current;
 return '<div class="nut-stack">'+weeklyNutritionCard(c.review,s)+'<section class="card"><div class="goal-card-heading"><h3>Nutrition history</h3><span class="note">Complete logs only for averages</span></div>'+period()+'<div class="grid">'+card('7-day completed-log average',n(a.energy,0),'kcal',a.complete+' of 7 closed days complete','half')+chart('nutritionChart','Daily energy intake',legend('#bd450f','Complete')+legend('#a66b2b','Incomplete'))+'</div></section>'+'<details class="card detail-panel"><summary>Manage previous diary days &amp; sync</summary>'+diaryCompletionPanel()+'</details><details class="card detail-panel" id="nutDetailed"><summary>Macros, hydration &amp; micronutrients</summary>'+nutritionV3()+'</details><details class="card detail-panel"><summary>Daily log history</summary>'+table(['Date','Source','kcal','Protein g','Carbs g','Fat g','Status'],sorted(state.nutrition).reverse().map(x=>[date(x.date),x.source==='MyNetDiary · Health Connect'?'MyNetDiary':'Historical',n(x.kcal,0),n(x.protein,0),n(x.carbs,0),n(x.fat,0),x.complete?'Complete':'Incomplete']))+'</details></div>';
}
function nutrition(){
 const c=nutritionContext(),p=c.get(0),d=p.diary,focus=coachFocus(p,c);
 if(nutritionView==='settings')return v15Heading('Nutrition settings','Personal goals and optional fuelling guides')+coachSettings()+nutViewButton('Back to food diary','today');
 // Previously visible standalone week/progress nutrition pages are retained as internal compatibility views;
 // the live diary uses only the current day, relevant guidance and an expandable recent log.
 if(nutritionView==='week')return v15Heading('Food diary','Planned training and nutrition')+nutritionWeek(c);
 if(nutritionView==='progress')return v15Heading('Food diary','Recent nutrition history')+nutritionProgress(c);
 const synced=d?.source==='MyNetDiary · Health Connect',action=synced?'<button type="button" class="subtle" data-diary-date="'+d.date+'">'+(d.complete?'Reopen diary':'Mark complete')+'</button>':'';
 const history=sorted(state.nutrition.filter(x=>x.source==='MyNetDiary · Health Connect'&&x.date<today())).reverse().slice(0,14);
 const past=history.map(x=>'<div class="v153-diary-row">'+v153Row(date(x.date),v153Metric(x.kcal,'kcal',0),'',x.complete?{kind:'good',label:'Complete'}:{kind:'neutral',label:'In progress'})+'<button class="subtle" type="button" data-diary-date="'+x.date+'">'+(x.complete?'Reopen':'Mark complete')+'</button></div>').join('');
 return v15Heading('Food diary','MyNetDiary · Fuel training first')+
 v153Card('Today',v153NutritionRows(p)+'<p class="note">'+(d?.complete?'Diary complete':d?'Food log is still in progress. Confirm only after logging all food and drink.':'No food log today. Log meals in MyNetDiary and sync.')+' Guides are not limits.</p>'+action,v153Status(d?.complete?'good':'neutral',d?.complete?'Complete':d?'In progress':'No diary'))+
 v153Card(focus.title,'<p>'+esc(focus.text)+'</p>'+v153Disclosure('Workout fuelling',coachFuel(p,c)||'<p class="note">No planned session fuel guide available.</p>'))+
 (history.length?v153Card('Recent diary',v153Disclosure('Confirm previous days',past)):'')+
 v153Link('Race fuelling','Plan familiar race fuel and hydration','fuel')+
 '<button type="button" class="goal-link" data-nutrition-view="settings"><span><strong>Nutrition settings</strong><small>Goals and optional fuelling guides</small></span><span aria-hidden="true">›</span></button>';
}
function renphoPanel(){
 const m=Progress.composition(state,today()),w=m.latestWeight,f=m.latestFat,p=m.latestPair;
 const metric=(label,v,unit,note)=>card(label,n(v),unit,note);
 const averages=m.averages.map(a=>'<div><span>'+a.days+'-day mean weight · '+a.weight.count+' readings</span><strong>'+n(a.weight.value)+' kg</strong></div><div><span>'+a.days+'-day mean body fat · '+a.fat.count+' readings</span><strong>'+n(a.fat.value)+'%</strong></div>').join('');
 const history=new Map();const weightTrend=recent(m.weights,prefs.days).length>=2,fatTrend=recent(m.fats,prefs.days).length>=2;
 for(const r of m.weights)history.set(r.date,{kg:r.kg});for(const r of m.fats)history.set(r.date,{...history.get(r.date),fat:r.fat});
 return '<h2>RENPHO · home scale</h2><div class="card"><div class="goal-card-heading"><h3>Latest home measurements</h3><span class="tag">'+(w||f?'Health Connect':'Awaiting sync')+'</span></div><div class="goal-pairs" style="margin:12px 0"><div><span>Weight · '+(w?date(w.date):'not recorded')+'</span><strong>'+n(w?.kg)+' kg</strong></div><div><span>Body fat · '+(f?date(f.date):'not recorded')+'</span><strong>'+n(f?.fat)+'%</strong></div></div><div class="goal-pairs">'+averages+'</div><p class="note">RENPHO is the only active body-composition source. Averages use available measurements, not missing days.</p>'+(!w||!f?'<p class="note">Open Sync → Manage permissions, allow Weight and Body fat, then Sync now.</p>':'')+'</div><div class="grid">'+metric('Estimated fat mass',p?.fatMass,'kg',p?'Same-day weight & body fat · '+date(p.date):'Requires both readings on the same date')+metric('Estimated lean mass',p?.leanMass,'kg',p?'Same-day estimate · '+date(p.date):'Requires both readings on the same date')+chart('rollingWeight','RENPHO weight · kg',legend('#bd450f','Measured')+legend('#23648b','7-day average'))+chart('renphoFatChart','RENPHO body fat · %',legend('#bd450f','Measured')+legend('#23648b','7-day average'))+chart('renphoMassChart','Estimated composition · kg',legend('#bd450f','Lean mass')+legend('#a66b2b','Fat mass'))+'</div><p class="note">Lean mass includes water, bone and other fat-free tissue, not just muscle. Scale estimates vary with conditions; look at longer trends rather than individual readings.</p><section class="card"><details><summary>RENPHO measurement history</summary>'+table(['Date','Weight kg','Body fat %'],[...history].sort((a,b)=>b[0].localeCompare(a[0])).map(([d,r])=>[date(d),n(r.kg),n(r.fat)]))+'</details></section>';
}
function settingsImports(){return '<details class="card detail-panel"><summary>Manual imports</summary><h3>TrainingPeaks completed workouts</h3><p class="note">Import workouts.csv to add completed sessions. Upcoming sessions come from your calendar or the plan CSV fallback. Repeated records are deduplicated.</p><label class="filebutton">Import workouts.csv<input type="file" id="workouts" accept=".csv,text/csv" hidden></label>'+planImportPanel()+'<h3>Garmin data</h3><p class="note">Import Garmin activity and recovery exports if automatic sync is unavailable.</p>'+button('Manage Garmin data','garmin')+'<h3>Circuit history</h3><p class="note">Import old Circuit history CSV if it has not been synced. New sessions are saved automatically.</p>'+circuitImportButton()+'</details>'}
function settingsNutritionConnection(){return '<details class="card detail-panel"><summary>MyNetDiary nutrition sync</summary><p>Log food in <a href="https://play.google.com/store/apps/details?id=com.fourtechnologies.mynetdiary.ad" target="_blank" rel="noopener noreferrer">MyNetDiary</a>. Enable Nutrition write access in Health Connect, then use Sync → Manage permissions and allow Nutrition read access here. No weekly nutrition CSV is required. Historical logs are preserved.</p>'+button('View nutrition','nutrition')+'</details>'}
function settingsBackups(){return '<details class="card detail-panel"'+(loadError?' open':'')+'><summary>Backups &amp; restore</summary><h3>Backup file</h3><p class="note">Back up regularly. Restoring replaces the current dataset after confirmation.</p><button id="backup" class="subtle" style="width:100%">Export backup JSON</button><label class="filebutton" style="margin-top:12px">Choose backup JSON<input type="file" id="restore" accept=".json,application/json" hidden></label>'+backupPanel()+'</details>'}
function settingsImportHistory(){return '<details class="card detail-panel"><summary>Import history</summary>'+table(['File','Imported','Result'],state.imports.slice().reverse().map(x=>[x.name,x.at.slice(0,10),x.message]))+'</details>'}
function settingsMaintenance(){return '<details class="card detail-panel"><summary>Device storage &amp; reset</summary><p class="note">Records are stored on this device. Export a backup before clearing app data. Backups do not include your private calendar link or native connection credentials.</p><button id="persist" class="subtle">Request persistent storage</button><p id="storageStatus" class="note"></p><h3>Reset device data</h3><p class="note">This deletes dashboard records and device checkpoints. Export a backup first.</p><button class="danger" id="reset">Clear dashboard data</button></details>'}

const pace=C.formatPace;
function currentBench(k){return C.latestBenchmark(state.benchmarks,k,today())}
function benchmarkCard(k,label,unit,isPace=false){let b=currentBench(k);return card(label,b?(isPace?pace(b[k]):n(b[k],0)):'—',unit,b?'Manual · '+date(b.date):'Not entered')}
function recentPerformance(){let rows=recent(summaryWorkoutRows(),28),run=C.performance(rows,'Run'),bike=C.performance(rows,'Bike'),swim=C.performance(rows,'Swim');return {run,bike,swim}}
function performancePreview(){let {run,bike,swim}=recentPerformance(),ftp=currentBench('ftp');return '<h2>Performance · last 28 days</h2><div class="grid">'+card('Run average pace',pace(run.pace),'/km',run.paceCount+' sessions with distance')+card('Bike average power',n(bike.power,0),'W',bike.powerCount+' sessions with power')+card('Swim average pace',pace(swim.pace),'/100m',swim.paceCount+' sessions with distance')+card('Latest bike FTP',ftp?n(ftp.ftp,0):'—','W',ftp?'Manual · '+date(ftp.date):'Not entered')+'</div><div style="margin-top:12px">'+button('View performance & thresholds','performance')+'</div>'}
function v152MetricRow(type,title,value,unit,detail){
 return '<div class="v152-performance-row">'+v151SportIcon(type)+'<div><strong>'+esc(title)+'</strong><small>'+esc(detail)+'</small></div><span class="v152-perf-value">'+esc(value)+(unit?' <small>'+esc(unit)+'</small>':'')+'</span></div>';
}
function v152BenchmarkPanel(){
 const bench=(state.benchmarks||[]).filter(b=>b.date<=today()),defs=[['ftp','Bike','Cycling FTP','W',false],['runPace','Run','Run threshold pace','/km',true],['css','Swim','Swim CSS','/100m',true],['runHr','Run','Run threshold HR','bpm',false],['easyPace','Run','Easy run reference','/km',true]];
 const known=defs.filter(([key])=>currentBench(key)).length,ftp=currentBench('ftp'),weight=last(weightRecords().filter(x=>x.date<=today())),ratio=ftp&&weight?.kg>0?ftp.ftp/weight.kg:null;
 const row=([key,type,title,unit,isPace])=>{const b=currentBench(key);return v152MetricRow(type,title,b?(isPace?pace(b[key]):n(b[key],0)):'Not set',b?unit:'',b?'Confirmed · '+date(b.date):'Optional confirmed reference')};
 const zoneNotes=Coach.zoneReview(state,summaryWorkoutRows(),today()).filter(z=>z.test||z.stale).map(z=>'<p class="note">'+esc(z.type+' · '+z.action)+(z.test?' '+esc(date(z.test.date)):'')+'</p>').join('');
 const core=defs.slice(0,3).map(row).join(''),other=defs.slice(3).map(row).join('')+(ratio==null?'':'<div class="row v152-benchmark-ratio"><span>FTP / weight</span><strong>'+n(ratio,2)+' W/kg</strong></div>');
 const form='<details class="v152-benchmark-editor"><summary>Enter or update confirmed benchmarks</summary><form id="benchmarkForm"><label>Test / entry date<input name="date" type="date" max="'+today()+'" value="'+today()+'" required></label><div class="fields"><label>Cycling FTP (W)<input name="ftp" type="number" min="1" max="2500" step="1" placeholder="e.g. 240"></label><label>Run threshold pace (min/km)<input name="runPace" placeholder="mm:ss" inputmode="text" pattern="[0-9]{1,2}:[0-5][0-9]"></label><label>Swim CSS (min/100m)<input name="css" placeholder="mm:ss" pattern="[0-9]{1,2}:[0-5][0-9]"></label><label>Run threshold HR (bpm)<input name="runHr" type="number" min="1" max="250" step="1"></label><label>Easy run reference (min/km)<input name="easyPace" placeholder="mm:ss" pattern="[0-9]{1,2}:[0-5][0-9]"></label></div><button>Save benchmark</button></form><p class="note">Use a confirmed test result or current zone setting. Leave unknown fields blank. These references are not imported by the current Garmin/TrainingPeaks sync.</p></details>';
 const historyCharts=[['ftp','ftpHistory','Cycling FTP history · W','#bd450f'],['runPace','runThresholdHistory','Run threshold pace history · min/km','#23648b'],['css','cssHistory','Swim CSS history · min/100m','#a66b2b']].filter(([key])=>new Set(bench.filter(b=>b[key]>0).map(b=>b.date)).size>=2).map(([,id,title,color])=>chart(id,title,legend(color,'Confirmed benchmark'))).join('');
 const history=bench.length?simpleFold('Benchmark history',historyCharts+table(['Date','FTP W','Run /km','Run HR','Easy /km','CSS /100m'],sorted(bench).reverse().map(b=>[date(b.date),n(b.ftp,0),pace(b.runPace),n(b.runHr,0),pace(b.easyPace),pace(b.css)]))+'<p class="note">A trend appears after two dated values for the same metric. History includes older confirmed entries, regardless of the workout chart period.</p>'):'<p class="note">No benchmark entries yet. No history chart is shown until actual records exist.</p>';
 return '<section class="card v152-benchmarks"><div class="goal-card-heading"><h3>Thresholds &amp; benchmarks</h3><span class="label">'+known+'/'+defs.length+' set</span></div><p class="note">Optional references for training zones; recorded workout averages are not FTP, threshold pace or CSS. They do not prevent workout trends or the Ironman estimate.</p><div class="v152-performance-list">'+core+'</div>'+zoneNotes+form+simpleFold('Other benchmark references',other+(ftp&&weight?.kg>0?'':'<p class="note">FTP / weight needs a confirmed FTP and recorded weight.</p>')+'<p class="note">Previously stated Ironman bike target: 150–180 W. '+(ftp?'That is '+n(150/ftp.ftp*100,0)+'–'+n(180/ftp.ftp*100,0)+'% of your confirmed FTP, not a pacing recommendation.':'No percentage can be calculated without a confirmed FTP.')+'</p>')+history+'</section>';
}
function v152TrendCount(weeks,metrics){return Math.max(0,...metrics.map(([sport,key])=>weeks.filter(w=>Number.isFinite(w[sport][key])).length))}
function v152TrendChart(id,title,legendText,weeks,metrics){
 const count=v152TrendCount(weeks,metrics);
 return count>=2?chart(id,title,legendText):'';
}
function performance(){
 const {run,bike,swim}=recentPerformance(),rows=summaryWorkoutRows(),weeks=C.performanceWeeks(rows,today(),performanceRange),latest=last(rows.filter(x=>actual(x)&&x.date<=today()&&['Run','Bike','Swim'].includes(x.type)));
 const metric=(type,title,m,value,unit,count,needed)=>v152MetricRow(type,title,count?value:'Not recorded',count?unit:'',m.sessions?count?count+' of '+m.sessions+' completed sessions':m.sessions+' completed · '+needed+' missing':'No completed '+type.toLowerCase()+' sessions in the last 28 days');
 const summaries=[metric('Swim','Average swim pace',swim,pace(swim.pace),'/100m',swim.paceCount,'distance'),(bike.powerCount?metric('Bike','Average bike power',bike,n(bike.power,0),'W',bike.powerCount,'power'):bike.paceCount?metric('Bike','Average bike speed',bike,n(3600/bike.pace,1),'km/h',bike.paceCount,'distance'):metric('Bike','Average bike power',bike,'','W',0,'power')),metric('Run','Average run pace',run,pace(run.pace),'/km',run.paceCount,'distance')].join('');
 const defs=[['runPaceChart','Running pace · min/km',legend('#bd450f','Recorded pace'),[['Run','pace']]],['bikePowerChart','Cycling average power · W',legend('#bd450f','Recorded power'),[['Bike','power']]],['swimPaceChart','Swimming pace · min/100m',legend('#23648b','Recorded pace'),[['Swim','pace']]],['bikeRatioChart','Bike power / heart rate · W/bpm',legend('#bd450f','Paired sessions'),[['Bike','ratio']]],['perfHrChart','Average heart rate · bpm',legend('#bd450f','Run')+legend('#23648b','Bike')+legend('#a66b2b','Swim'),[['Run','hr'],['Bike','hr'],['Swim','hr']]]];
 const trend=defs.map(([id,title,l,m])=>v152TrendChart(id,title,l,weeks,m)).join('');
 const empty=defs.filter(([, , ,m])=>v152TrendCount(weeks,m)<2).map(([,title,,m])=>{const count=v152TrendCount(weeks,m);return '<div class="row v152-coverage-row"><span>'+esc(title)+'</span><small>'+count+'/2 weeks</small></div>'}).join('');
 const history=weeks.slice().reverse().filter(w=>w.Run.sessions+w.Bike.sessions+w.Swim.sessions);
 return v15Heading('Performance',latest?'Latest recorded activity · '+date(latest.date):'No completed swim, bike or run records')+
 '<section class="card"><div class="goal-card-heading"><h3>Recorded performance</h3><span class="label">Last 28 days</span></div><div class="v152-performance-list">'+summaries+'</div><p class="note">Calculated from completed Garmin and TrainingPeaks activities, not estimated thresholds.</p></section>'+
 '<section class="card v152-workout-trends"><div class="goal-card-heading"><h3>Workout trends</h3><select id="performanceRange" aria-label="Performance trend period" style="width:auto"><option value="4">4 weeks</option><option value="12">12 weeks</option><option value="26">26 weeks</option><option value="52">52 weeks</option></select></div>'+(trend?'<div class="grid">'+trend+'</div>':'<p class="note">Not enough comparable weekly values to draw a trend. Try a longer period or sync missing activity records.</p>')+(empty?'<details><summary>Data coverage</summary>'+empty+'<p class="note">Charts need at least two weeks with the relevant recorded metric. A completed workout can lack distance, power or heart-rate fields.</p></details>':'')+(history.length?'<details><summary>Weekly recorded values</summary>'+table(['Week starting','Run /km','Bike W','Swim /100m','Run/Bike/Swim sessions'],history.map(w=>[date(w.date),pace(w.Run.pace),n(w.Bike.power,0),pace(w.Swim.pace),w.Run.sessions+'/'+w.Bike.sessions+'/'+w.Swim.sessions]))+'</details>':'')+'<p class="note">Workout pace and power are recorded averages. Conditions and session intensity affect comparisons.</p></section>'+
 v152BenchmarkPanel()+v153Link('Recorded sessions','Review actual workouts','trainingHistory');
}
function performanceCharts(){let weeks=C.performanceWeeks(summaryWorkoutRows(),today(),performanceRange),line=(sport,key,color)=>({color,points:weeks.map(w=>({x:w.x,y:w[sport][key]}))});draw('runPaceChart',[line('Run','pace','#bd450f')],{format:pace});draw('bikePowerChart',[line('Bike','power','#bd450f')]);draw('swimPaceChart',[line('Swim','pace','#23648b')],{format:pace});draw('bikeRatioChart',[line('Bike','ratio','#bd450f')]);draw('perfHrChart',[line('Run','hr','#bd450f'),line('Bike','hr','#23648b'),line('Swim','hr','#a66b2b')]);let history=(key,color)=>({color,points:sorted(state.benchmarks).filter(b=>b.date<=today()&&b[key]>0).map(b=>({x:C.day(b.date),y:b[key]}))});draw('ftpHistory',[history('ftp','#bd450f')]);draw('runThresholdHistory',[history('runPace','#23648b')],{format:pace});draw('cssHistory',[history('css','#a66b2b')],{format:pace})}

function draw(id,series,options={}){const canvas=document.getElementById(id);if(!canvas)return;const r=canvas.getBoundingClientRect();if(r.width<1||r.height<1)return;const w=Math.max(1,r.width),h=Math.max(145,r.height),dpr=Math.min(2,devicePixelRatio||1);canvas.width=w*dpr;canvas.height=h*dpr;let ctx=canvas.getContext('2d');ctx.scale(dpr,dpr);let pts=series.flatMap(s=>s.points),valid=pts.filter(p=>p.y!==null&&Number.isFinite(p.y));if(!valid.length){if(canvas.nextElementSibling?.classList.contains('studio-chart-readout'))canvas.nextElementSibling.remove();canvas.onpointerdown=null;canvas.onkeydown=null;canvas.removeAttribute?.('aria-describedby');ctx.fillStyle=chartColor('#666761');ctx.font='13px system-ui';ctx.textAlign='center';ctx.fillText('No recorded data in this period',w/2,h/2);return}let minX=Math.min(...pts.map(p=>p.x)),maxX=Math.max(...pts.map(p=>p.x));if(minX===maxX){minX--;maxX++}let minY=options.zero?0:Math.min(...valid.map(p=>p.y)),maxY=Math.max(...valid.map(p=>p.y));if(minY===maxY){minY=Math.max(0,minY-1);maxY++}else maxY+=(maxY-minY)*.1;let l=43,b=h-29,t=12,rgt=w-12,X=x=>l+(x-minX)/(maxX-minX)*(rgt-l),Y=y=>b-(y-minY)/(maxY-minY)*(b-t);ctx.font='11px system-ui';ctx.textAlign='right';for(let i=0;i<=4;i++){let y=minY+(maxY-minY)*i/4,py=Y(y);ctx.strokeStyle=chartColor('#d9d8d2');ctx.beginPath();ctx.moveTo(l,py);ctx.lineTo(rgt,py);ctx.stroke();ctx.fillStyle=chartColor('#666761');ctx.fillText(options.format?options.format(y):n(y,y<3?2:y<20?1:0),l-5,py+4)}ctx.textAlign='center';for(let i=0;i<4;i++){let x=minX+(maxX-minX)*i/3;ctx.fillStyle=chartColor('#666761');ctx.fillText(C.fromDay(Math.round(x)).slice(5).replace('-','/'),Math.max(18,Math.min(w-18,X(x))),h-8)}for(let s of series){ctx.strokeStyle=chartColor(s.color);ctx.fillStyle=chartColor(s.color);ctx.lineWidth=2.25;ctx.lineJoin='round';ctx.lineCap='round';ctx.setLineDash(s.dash?[5,4]:[]);ctx.beginPath();let line=false;for(let p of s.points){if(!Number.isFinite(p.y)){line=false;continue}let px=X(p.x),py=Y(p.y);if(line&&!s.dots)ctx.lineTo(px,py);else ctx.moveTo(px,py);line=true}ctx.stroke();ctx.setLineDash([]);for(let p of s.points){if(!Number.isFinite(p.y)||s.dash)continue;ctx.beginPath();ctx.arc(X(p.x),Y(p.y),3,0,Math.PI*2);ctx.fill()}}studioChartInspect(canvas,series,valid,minX,maxX,l,rgt,options)}
function studioChartInspect(canvas,series,valid,minX,maxX,left,right,options){
 if(!canvas.parentElement||!canvas.ownerDocument)return;
 let output=canvas.nextElementSibling;
 if(!output?.classList.contains('studio-chart-readout')){output=canvas.ownerDocument.createElement('output');output.className='studio-chart-readout';output.setAttribute('aria-live','polite');canvas.after(output)}
 const days=[...new Set(valid.map(p=>p.x))].sort((a,b)=>a-b);
 let index=days.length-1;
 const labels=[...canvas.parentElement.querySelectorAll('.legend span')].map(x=>x.textContent.trim());
 function select(i){index=Math.max(0,Math.min(days.length-1,i));const x=days[index];output.textContent=C.fromDay(x)+' · '+series.map((s,j)=>{const p=s.points.find(p=>p.x===x&&Number.isFinite(p.y));return (labels[j]||s.label||'Series '+(j+1))+': '+(p?(options.format?options.format(p.y):n(p.y,1)):'Not recorded')}).join(' · ')}
 canvas.tabIndex=0;canvas.setAttribute('aria-describedby',output.id||(output.id=canvas.id+'-readout'));
 canvas.onpointerdown=e=>{const r=canvas.getBoundingClientRect();const x=minX+(e.clientX-r.left-left)/(right-left)*(maxX-minX);select(days.reduce((best,v,i)=>Math.abs(v-x)<Math.abs(days[best]-x)?i:best,0))};
 canvas.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();select(index+(e.key==='ArrowLeft'?-1:1))}};
 select(index);
}
const G=Garmin, garminDays=()=>sorted(state.garminDays||[]).filter(r=>r.date<=today()), garminActivities=()=>sorted(state.garminActivities||[]).filter(r=>r.date<=today());
function garminMetricCard(f){
 const [k,label,unit,,,digits]=f,rows=garminDays().filter(r=>Number.isFinite(r[k])),r=rows.at(-1),a=recent(rows,7),avg=C.average(a,k);
 return card(label,r?n(r[k],digits):'—',unit,r?date(r.date)+(avg.count>1?' · 7-day avg '+n(avg.value,digits)+' ('+avg.count+' days)':''):'No recorded value');
}
function garminOverview(){
 const d=garminDays(),a=garminActivities(),recentA=recent(a,7);
 return '<div class="race-head"><div><h2>Garmin · Recovery</h2><p class="note">'+(d.length||a.length?'Latest imported measurements · not live':'Import Garmin data to unlock recovery tracking')+'</p></div>'+button('Garmin data','garmin')+'</div><div class="grid">'+G.fields.filter(([k])=>['sleepHours','hrv','restingHr','battery'].includes(k)).map(garminMetricCard).join('')+'</div>'+(a.length?'<p class="note">Garmin activities: '+recentA.length+' in the past 7 days · '+n(sum(recentA,'hours'))+' h. Kept separate from TrainingPeaks.</p>':'');
}
function garminImportPanel(){
 return '<div class="card"><h3>Import Garmin Connect data</h3><div class="status">CSV / JSON import</div><p>Garmin Connect requires authorised API access for automatic syncing. Export Activities CSV or individual Reports CSV; for an account archive, extract the ZIP and select supported JSON files. Manual import does not require Garmin credentials. Importing the same records again merges rather than adding them twice.</p><div class="fields"><label>Report metric (for Date / Value CSV)<select id="garminReport"><option value="">Auto-detect named columns</option>'+G.fields.map(([k,l,u])=>'<option value="'+k+'">'+esc(l+' '+u)+'</option>').join('')+'</select></label><label>Date format (non-ISO)<select id="garminOrder"><option value="dmy">Day / month / year (AU)</option><option value="mdy">Month / day / year (US)</option></select></label><label>Activity distance unit<select id="garminDistance"><option value="km">Kilometres</option><option value="mi">Miles</option><option value="m">Metres</option></select></label><label>Swimming distance unit<select id="garminSwimUnit"><option value="m">Metres</option><option value="km">Kilometres</option><option value="yd">Yards</option></select></label></div><p class="note">Confirm the distance units shown in your Garmin export; explicit units in columns or values take precedence. CSV durations use h:mm:ss, or columns explicitly labelled seconds, minutes or hours. Sleep and recovery report values must be hours. Unsupported JSON fields, FIT files and ZIP files are not imported.</p><label class="filebutton">Select Garmin CSV or extracted JSON files<input id="garminImport" type="file" multiple accept=".csv,.json,text/csv,application/json"></label><button id="garminTemplate" class="subtle" type="button">Download daily CSV template</button><p class="note">Garmin Connect: <a href="https://connect.garmin.com/modern/activities" target="_blank" rel="noopener noreferrer">Activities</a> → Export CSV; Reports → select report → Export CSV. Full archive: Garmin Account Data Management → Export Your Data. Formats vary by device and report.</p><div id="garminImportResults" role="status" aria-live="polite"></div></div>';
}
function garminDiagnostics(){
 const d=garminDays(),snapshot=nativeReminderStatus,keys=['restingHr','battery','sleepHours','hrv','readiness','load','recovery','runVo2','bikeVo2','stress'];
 const lines=keys.map(k=>{
  const f=G.fields.find(x=>x[0]===k),x=G.syncMetric(k,d,today(),snapshot),v=x.latest;
  return '<div class="insight-row"><div><strong>'+esc(f[1])+'</strong><small>'+esc(v?n(v[k],f[5])+(f[2]?' '+f[2]:'')+' · '+date(v.date):'No stored value')+'</small></div><div style="text-align:right"><small>'+esc(x.text)+'</small>'+(x.details?'<small>'+esc(x.details)+'</small>':'')+'</div></div>'
 }).join('');
 const endpoints=Object.entries(snapshot?.garminConnected?snapshot?.garmin?.endpointStatus||{}:{});
 return '<section id="garminDiagnostics" class="card"><div class="goal-card-heading"><h3>Recovery sync diagnostics</h3>'+button('Connection','data')+'</div><p class="note">Recorded values are separate from the latest API result. Training readiness, acute load and recovery time have no documented Personal API endpoint; enter Garmin-reported values manually if desired.</p>'+lines+'<p class="note">'+esc(snapshot?.garminMessage||'No automatic sync status available')+'</p>'+(endpoints.length?'<details><summary>API request details</summary>'+endpoints.map(([name,status])=>'<div class="insight-row"><strong>'+esc(name)+'</strong><small>'+esc(status)+'</small></div>').join('')+'</details>':'')+'</section>'
}

function garmin(){
 const q=goalSummary(),r=q.recovery,days=garminDays(),latest=days.at(-1);
 const readings=[['sleepHours','Sleep','h',1],['hrv','Overnight HRV','ms',0],['restingHr','Resting heart rate','bpm',0],['battery','Body Battery','/100',0],['readiness','Garmin readiness','/100',0]];
 const metrics=readings.map(([key,title,unit,digits])=>{const lastDay=days.filter(d=>Number.isFinite(d[key])).at(-1),trend=r.signals.find(t=>t.key===key);if(!lastDay&&!['sleepHours','hrv','restingHr'].includes(key))return '';const val=lastDay?lastDay[key]:null;const context=lastDay?v153Date(lastDay.date)+(trend?.usable?' · Usual '+v153Metric(trend.baseline,unit,digits):''):'No recorded value';return v153Row(title,v153Metric(val,unit,digits),context,trend?.usable?{kind:trend.flag?'caution':'good',label:trend.flag?'Review':'Near baseline'}:null)}).join('');
 const manual='<form id="garminDailyForm"><label>Date<input name="date" type="date" max="'+today()+'" required value="'+today()+'"></label><div class="fields">'+G.fields.map(([k,l,u,lo,hi])=>'<label>'+esc(l+' '+u)+'<input type="number" name="'+k+'" min="'+lo+'" max="'+hi+'" step="any" placeholder="Optional"></label>').join('')+'</div><button>Save metrics</button></form><p class="note">Enter only reported Garmin measurements; leave unknown values blank.</p>';
 const chartDefs=[['sleepHours','Sleep duration · h'],['hrv','Overnight HRV · ms'],['restingHr','Resting heart rate · bpm']];
 const trends=chartDefs.filter(([k])=>new Set(recent(days,prefs.days).filter(d=>Number.isFinite(d[k])).map(d=>d.date)).size>=2).map(([k,l])=>chart('garmin-'+k,l,legend('#bd450f','Recorded Garmin data'))).join('');
 return v15Heading('Recovery',latest?'Latest Garmin daily record · '+date(latest.date):'Awaiting Garmin records')+
 v153Card('Recovery evidence',v153Row('Training readiness',Coach.personalReadiness(q).title,'Advice based on available recovery evidence')+metrics+'<p class="note">'+esc(v151ReadinessSource(r))+'</p>'+v153Disclosure('Why this recommendation?', '<p>'+esc(r.reason)+'</p><p class="note">Advice only; missing information is not confirmation of recovery.</p>'),button('Check in','recoveryCheck'))+
 (trends?v153Card('Recent recovery trends',trends):'')+
 v153Card('Data & sync',v153Disclosure('Sync diagnostics',garminDiagnostics())+v153Disclosure('Enter Garmin values manually',manual)+v153Disclosure('Import Garmin data',garminImportPanel()),button('Settings','data'));
}
function garminCharts(){
 const rows=garminDays(),byDate=new Map(rows.map(r=>[r.date,r])),end=C.day(today());
 for(let k of ['sleepHours','hrv','restingHr','sleepScore','battery','stress','readiness','load'])if($('#garmin-'+k))draw('garmin-'+k,[{color:'#bd450f',points:dayPoints().map(x=>{return {x,y:byDate.get(C.fromDay(x))?.[k]??null}})}])
}
async function importGarmin(input){
 if(loadError){toast('Restore a valid backup first');return}
 const files=[...input.files],opts={report:$('#garminReport')?.value,order:$('#garminOrder')?.value,otherUnit:$('#garminDistance')?.value,swimUnit:$('#garminSwimUnit')?.value};
 if(!files.length)return;
 const output=[],days=[],activities=[],imports=[];let bad=0;
 for(let f of files){
  try{
   if(f.size>30*1024*1024)throw Error('File exceeds 30 MB');
   const txt=await f.text(),p=/\.json$/i.test(f.name)?G.parseJson(txt,f.name):/\.csv$/i.test(f.name)?G.parseCsv(txt,opts):(()=>{throw Error('Select CSV or extracted JSON files')})();
   const dd=p.days.filter(r=>r.date<=today()),aa=p.activities.filter(r=>r.date<=today());let skipped=p.bad+p.days.length-dd.length+p.activities.length-aa.length;
   if(!dd.length&&!aa.length)throw Error('No records on or before today');
   days.push(...dd);activities.push(...aa);bad+=skipped;
   let msg=dd.length+' metric records · '+aa.length+' activities · '+skipped+' skipped rows';output.push(f.name+': '+msg);imports.push({name:f.name,at:new Date().toISOString(),message:'Garmin: '+msg});
  }catch(e){output.push(f.name+': '+e.message)}
 }
 if(days.length||activities.length){
  if(loadError){toast('Restore a valid backup first');return}
  const next=structuredClone(state);
  next.garminDays=G.merge(next.garminDays||[],days,'date');next.garminActivities=G.merge(next.garminActivities||[],activities,'key');next.imports.push(...imports);
  if(save(next))toast('Garmin import saved · '+days.length+' metric records · '+activities.length+' activities'+(bad?' · '+bad+' skipped':''));
 }else toast('No Garmin records imported');
 const el=$('#garminImportResults');if(el)el.innerHTML=output.map(x=>'<p class="note">'+esc(x)+'</p>').join('');
 input.value='';
}
function garminTemplate(){
 const labels=['Date','Sleep hours','Sleep score','HRV (ms)','Resting HR (bpm)','VO2 max','Running VO2 max','Cycling VO2 max','Training readiness','Acute training load','Recovery hours','Steps','Body Battery','Average stress'];
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([labels.join(',')+'\n'],{type:'text/csv'}));a.download='garmin-daily-template.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}

function charts(){goalChart();if($('#dailyTraining')){const a=recent(summaryWorkoutRows().filter(actual),prefs.days),p=recent(trainingDisplayRows().filter(planned),prefs.days);draw('dailyTraining',[[a,'hours','#bd450f'],[p,'planned','#23648b']].map(([rows,key,color])=>({color,points:dayPoints().map(x=>{let d=rows.filter(w=>C.day(w.date)===x);return {x,y:d.length?sum(d,key):null}})})),{zero:true})}if(page==='garmin')garminCharts();if(page==='trends')overviewCharts();additionalCharts();if(page==='performance'&&['runPaceChart','bikePowerChart','swimPaceChart','bikeRatioChart','perfHrChart','ftpHistory','runThresholdHistory','cssHistory'].some(id=>$('#'+id)))performanceCharts();if($('#trainingChart')){let end=C.day(C.week(today())),weeks=Array.from({length:trainingRange},(_,i)=>end-7*(trainingRange-1-i));const line=(field,pred,color)=>({color,points:weeks.map(x=>{let a=trainingDisplayRows().filter(w=>w.date<=today()&&C.day(C.week(w.date))===x&&pred(w));return{x,y:a.length?sum(a,field):null}})});draw('trainingChart',[line('hours',actual,'#bd450f'),line('planned',planned,'#23648b')],{zero:true})}if($('#nutritionChart')){let a=recent(state.nutrition,prefs.days),days=dayPoints();draw('nutritionChart',[true,false].map(complete=>({color:complete?'#bd450f':'#a66b2b',dots:true,points:days.map(x=>({x,y:a.find(w=>C.day(w.date)===x&&w.complete===complete)?.kcal??null}))})),{zero:true})}}
let syncPending=false,formDirty=false;
main.addEventListener('input',()=>{formDirty=true});
function syncRender(){
 const fields=main.querySelectorAll?[...main.querySelectorAll('input,select,textarea')]:[];
 // A provider refresh must never erase a draft or a selected file.
 if(formDirty||fields.some(f=>f===document.activeElement||f.type==='file'&&f.files?.length)){syncPending=true;return;}
 const y=window.scrollY||0,open=main.querySelectorAll?[...main.querySelectorAll('details')].map(d=>d.open):[];
 render();if(main.querySelectorAll)main.querySelectorAll('details').forEach((d,i)=>{if(i<open.length)d.open=open[i]});window.scrollTo(0,y);syncPending=false;
}
let displayedRoute=null;
// V15 · Personal Coach. Same state, native bridge, persisted records and legacy detail routes.
const V15_ARCHIVE='fitness-dashboard-v14-archive-v1';
function v15Heading(title,sub){return '<div class="v15-heading"><h2>'+esc(title)+'</h2>'+(sub?'<p>'+esc(sub)+'</p>':'')+'</div>'}
function v153Status(kind,label){
 const mode=({good:'good',caution:'caution',off:'caution',warn:'caution',busy:'busy',neutral:'neutral'})[kind]||'neutral';
 return '<span class="v15-status '+mode+' v153-status"><i aria-hidden="true"></i>'+esc(label)+'</span>';
}
const v15StateBadge=v153Status;
function v153Row(title,value,detail='',status=null,icon=null){
 return '<div class="v153-row">'+(icon?v151SportIcon(icon):'')+'<div class="v153-row-copy"><strong>'+esc(title)+'</strong>'+(detail?'<small>'+esc(detail)+'</small>':'')+'</div><div class="v153-row-value">'+(value!==null&&value!==''?'<strong>'+esc(value)+'</strong>':'')+(status?v153Status(status.kind,status.label):'')+'</div></div>';
}
function v153Link(title,detail,target){return goalLink(title,detail,target)}
function v153Card(title,body,action=''){return '<section class="card v153-card"><div class="goal-card-heading"><h3>'+esc(title)+'</h3>'+action+'</div>'+body+'</section>'}
function v153Disclosure(title,body){return '<details class="v153-disclosure"><summary><span>'+esc(title)+'</span><i aria-hidden="true"></i></summary><div class="v153-disclosure-body">'+body+'</div></details>'}
function v153Date(d){return C.iso(d)?date(d):'Not recorded'}
function v153Metric(v,unit='',digits=1){return Number.isFinite(v)?n(v,digits)+(unit?' '+unit:''):'Not recorded'}
function v153Target(target){return ({schedule:'plan',health:'garmin',sleep:'garmin',cardio:'training',quality:'trainingHistory',reportDetails:'progress',raceDetails:'race',body:'body',progressDetails:'progress',legacyToday:'overview',legacyTraining:'training',dashboardDetails:'overview',trends:'progress',records:'performance',insights:'progress',coach:'overview'})[target]||target}
function v153Action(target){return ({garmin:'Recovery details',recoveryCheck:'Check in',plan:'Calendar',training:'Training',trainingHistory:'Recorded sessions',nutrition:'Food diary',fuel:'Race fuelling',performance:'Performance',progress:'Progress',race:'Race estimate',strength:'Circuit',data:'Settings'})[v153Target(target)]||'View'}

const v15Time=v=>Number.isFinite(v)?raceTime(v,true):'—';
const v15ExactTime=v=>Number.isFinite(v)?raceTime(v,false):'—';
function v15Spark(items,key='kg',color='var(--accent)',dates=true){
 const values=items.filter(x=>Number.isFinite(x[key]));if(values.length<2)return '<div class="v15-spark-empty">Trend needs more data</div>';
 const lo=Math.min(...values.map(x=>x[key])),hi=Math.max(...values.map(x=>x[key])),span=hi-lo||1;
 const xs=values.map((x,i)=>dates&&C.iso(x.date)?C.day(x.date):i),min=Math.min(...xs),max=Math.max(...xs),w=180,h=44;
 const points=values.map((v,i)=>((xs[i]-min)/(max-min||1)*w).toFixed(2)+','+(h-4-(v[key]-lo)/span*(h-8)).toFixed(2)).join(' ');
 return '<svg class="v15-spark" viewBox="0 0 180 44" aria-hidden="true" preserveAspectRatio="none"><polyline fill="none" stroke="'+color+'" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round" points="'+points+'"/></svg>';
}
function v15WeightModel(q){return Coach.personalWeight(Progress.weight(weightRecords(),today(),q.w.goal,q.w.rate),today())}
function v15RaceModel(q){
 const prev=C.fromDay(C.day(today())-28),prior=G.race(state.workouts,garminActivities(),prev,C.raceGoals(state.raceGoals),state.raceSource||'auto');
 return Coach.personalRace(q.r,summaryWorkoutRows(),today(),prior);
}
// Original, unified sport pictograms; text labels remain for accessibility.
function v151SportIcon(type){
 const sport=Coach.sport(type),key=({Swim:'swim',Bike:'bike',Run:'run',Strength:'strength','Day Off':'rest',Transitions:'transition'})[sport]||'other';
 const art={
  swim:'<circle cx="16.3" cy="6" r="2"/><path d="m3 13 5-4 4 2 4 3m-5-4 2-4 5 2M2 17q2.5-2 5 0t5 0 5 0 5 0M2 21q2.5-2 5 0t5 0 5 0 5 0"/>',
  bike:'<circle cx="5.5" cy="17" r="3.5"/><circle cx="18.5" cy="17" r="3.5"/><circle cx="14.5" cy="4.5" r="1.8"/><path d="m13 8-4 4 4 2.5V20m0-12 4 4h3M5.5 17l3-7"/>',
  run:'<circle cx="15.1" cy="4.5" r="2"/><path d="m12 8-4 3-4-1m8-2 4 4 5-1m-9-3-3 7 5 2 2 5m-7-7-3 5H2"/>',
  strength:'<path d="M5 6v12M2 9v6m17-9v12m3-9v6M5 12h14"/>',
  rest:'<path d="M18.5 16.8A8.5 8.5 0 0 1 7.2 5.5a8.5 8.5 0 1 0 11.3 11.3Z"/>',
  transition:'<path d="M3 8h17l-4-4m5 12H4l4 4"/>',
  other:'<path d="M2 12h5l3-7 4 14 3-7h5"/>'
 };
 return '<span class="v151-sport-icon '+key+'" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+art[key]+'</svg></span>';
}
function v151ReadinessMark(r){
 const metric=r.readiness,score=metric?.date===today()&&Number.isFinite(metric.value)&&metric.value>=0&&metric.value<=100?metric.value:null;
 if(score!==null)return '<span class="studio-ring" role="img" aria-label="Garmin Training Readiness '+n(score,0)+' out of 100" style="--ring:'+score+'%"><strong>'+n(score,0)+'</strong></span><small>Garmin score</small>';
 return '<span class="v151-coach-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-9-5-9-12a4.8 4.8 0 0 1 9-2.1A4.8 4.8 0 0 1 21 9c0 7-9 12-9 12Z"/><path d="M5 12h4l2-4 2.5 7 1.8-3H19"/></svg></span><small>Coach assessment</small>';
}
function v151ReadinessSource(r){
 const m=r.readiness;
 return m?.date===today()&&Number.isFinite(m.value)&&m.value>=0&&m.value<=100?'Garmin Training Readiness is shown separately from your coach’s assessment.':"Garmin’s separate Training Readiness score was not returned for today. Your coach uses available wellness trends and your check-in instead; no Garmin score has been estimated."+(m?.date&&m.date<today()?' Last recorded score: '+date(m.date)+'.':'');
}
// Studio 02: one plan-first surface, with the coach recommendation and its evidence kept together.
function studioTodaySummary(d){
 const workout=d.entries.filter(e=>Coach.sport(e.type)!=='Day Off'),known=workout.filter(e=>Number.isFinite(e.planned)&&e.planned>0);
 if(!d.known)return {title:'Confirm your plan',value:'Plan unavailable',detail:'No plan imported for today.',action:'Open calendar'};
 if(d.rest&&!workout.length)return {title:'Planned recovery',value:'Rest day',detail:'Your imported plan lists a rest day.',action:'View plan'};
 if(!workout.length)return {title:'Check the schedule',value:'No sessions listed',detail:'No sessions listed in the imported range for today.',action:'View plan'};
 const minutes=Math.round(known.reduce((v,e)=>v+e.planned*60,0)),duration=minutes>=60?Math.floor(minutes/60)+'h'+(minutes%60?' '+minutes%60+'m':''):minutes+' min';
 return {title:workout.length===1?workout[0].title||Coach.sport(workout[0].type):workout.map(e=>Coach.sport(e.type)).join(' + '),
 value:known.length===workout.length?duration:known.length?'At least '+duration:'Duration not supplied',
 detail:workout.map(e=>Coach.sport(e.type)+(Number.isFinite(e.planned)&&e.planned>0?' · '+n(e.planned*60,0)+' min':e.plannedDistance>0?' · '+n(e.plannedDistance/1000,1)+' km':' · duration not supplied')).join(' / '),
 action:'View session'+(workout.length>1?'s':'')};
}
// V17.1: choose imagery from the current imported plan only. No inference of rest from missing data.
function pulseHeroTheme(d){
 if(!d?.known)return 'coast';
 const entries=(d.entries||[]).filter(e=>Coach.sport(e.type)!=='Day Off');
 if(!entries.length)return d.rest?'recovery':'coast';
 const candidates=entries.map((e,i)=>({sport:Coach.sport(e.type),hours:Number.isFinite(e.planned)&&e.planned>0?e.planned:0,i})).filter(e=>['Swim','Bike','Run'].includes(e.sport));
 candidates.sort((a,b)=>b.hours-a.hours||a.i-b.i);
 return candidates.length?candidates[0].sport.toLowerCase():'coast';
}
// Use recorded or planned endurance sessions as editable context, never a new stored record.
function pulseFuelContext(d){
 const eligible=e=>['Bike','Run'].includes(Coach.sport(e.type));
 const actuals=(d?.completed||[]).filter(eligible),planned=(d?.entries||[]).filter(eligible);
 const rows=actuals.length?actuals:planned;
 if(!rows.length)return null;
 const sports=[...new Set(rows.map(e=>Coach.sport(e.type)))],sport=sports.length>1?'Brick':sports[0];
 const field=actuals.length?'hours':'planned',values=rows.map(e=>e[field]);
 const duration=values.every(v=>Number.isFinite(v)&&v>0)?values.reduce((a,b)=>a+b,0):null;
 return {sport,hours:duration!=null&&duration<=24?Math.max(.1,Math.round(duration*10)/10):null,recorded:actuals.length>0};
}
let pulseSweatOpen=false;
function openPulseFuel(){
 if(loadError){go('data');return}
 const c=pulseFuelContext(goalSummary().a.today);
 if(!c){go('fuel');return}
 const recent=[...(state.fuelPractices||[])].sort((a,b)=>b.date.localeCompare(a.date)),existing=recent.find(r=>r.date===today()&&r.sport===c.sport),last=recent[0];
 fuelDraft=existing?{...existing}:{...fuelDefaults(),date:today(),sport:c.sport,hours:c.hours??'',...Object.fromEntries(['carbGel','carbMix','sodiumGel','sodiumMix','capacity'].filter(k=>Number.isFinite(last?.[k])).map(k=>[k,last[k]]))};
 pulseSweatOpen=true;if(page==='fuel')render();else go('fuel');
}
function pulseFuelShortcut(d){
 const c=pulseFuelContext(d);if(!c)return '';
 return '<button type="button" class="pulse-fuel-link" data-pulse-fuel="true"><span class="pulse-fuel-icon" aria-hidden="true">◉</span><span><strong>Race fuel &amp; sweat rate</strong><small>'+esc(c.recorded?'Review recorded '+c.sport.toLowerCase()+' effort':'Prepare fuel for '+c.sport.toLowerCase())+' · editable practice</small></span><span aria-hidden="true">›</span></button>';
}
function pulsePriority(q){
 const p=q.priorities?.[0];if(!p)return '';
 return '<button type="button" class="pulse-priority" data-go="'+esc(v153Target(p.target))+'"><span class="pulse-priority-copy"><small>Today’s focus</small><strong>'+esc(p.title)+'</strong><span>'+esc(p.reason)+'</span></span><span class="pulse-priority-action" aria-label="'+esc(v153Action(p.target))+'">›</span></button>';
}
function v15Recovery(q,g,completion){
 const m=Coach.personalReadiness(q),r=q.recovery,h=currentHealth(),sleep=h.find(x=>x.key==='sleepHours'),resting=h.find(x=>x.key==='restingHr'),hrv=r.signals.find(x=>x.key==='hrv'),d=q.a.today,summary=studioTodaySummary(d);
 const sleepText=sleep?.last?.date===today()?n(sleep.value,1)+' h':'—',hrvText=hrv?.usable?(hrv.flag?'Below baseline':'Near baseline'):'—';
 const restingText=resting?.last?.date===today()?n(resting.value,0)+' bpm':'—';
 const fatigue=r.check?r.check.fatigue[0].toUpperCase()+r.check.fatigue.slice(1):'—';
 const workout=d.entries.filter(e=>Coach.sport(e.type)!=='Day Off');
 const chip=(label,value,kind)=>'<div class="pulse-vital '+kind+'"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong></div>';
 return '<section class="card v15-readiness studio-today-hero pulse-hero '+m.kind+'"><div class="pulse-hero-atmosphere pulse-image-'+pulseHeroTheme(d)+'"><div class="pulse-event"><span>'+esc(date(today()))+'</span><span>'+esc(completion)+'</span></div>'+
 '<div class="pulse-overview"><div><h2>'+esc(g)+'.</h2><span class="studio-plan-pill"><i aria-hidden="true"></i>'+esc(m.title)+'</span><p class="studio-plan-recovery">'+esc(m.reason)+'</p></div><button class="v15-ring-button" data-go="garmin" type="button" aria-label="Review recovery evidence">'+v151ReadinessMark(r)+'</button></div>'+
 '<div class="pulse-vitals">'+chip('Sleep',sleepText,'sleep')+chip('Resting HR',restingText,'heart')+chip('Fatigue',fatigue,'fatigue')+'</div></div>'+
 '<div class="pulse-plan-sheet"><div class="pulse-sheet-grip" aria-hidden="true"></div>'+pulsePriority(q)+'<div class="studio-plan-eyebrow"><span>Today’s plan</span><span>TrainingPeaks</span></div>'+
 '<div class="pulse-plan-main">'+(workout.length===1?v151SportIcon(workout[0].type):v151SportIcon('Transitions'))+'<div><h3 class="studio-plan-title">'+esc(summary.title)+'</h3><div class="studio-plan-value">'+esc(summary.value)+'</div></div></div><p class="studio-plan-detail">'+esc(summary.detail)+'</p>'+
 (workout.length>1?'<div class="studio-plan-sessions">'+workout.map(e=>'<span class="studio-plan-session">'+v151SportIcon(e.type)+'<span>'+esc(e.title||Coach.sport(e.type))+'</span></span>').join('')+'</div>':'')+
 (d.completed.length?'<p class="studio-plan-detail">'+d.completed.length+' recorded activit'+(d.completed.length===1?'y':'ies')+'</p>':'')+
 '<button class="studio-hero-cta" type="button" data-plan-day="'+today()+'">'+esc(summary.action)+' <span aria-hidden="true">›</span></button>'+pulseFuelShortcut(d)+
 '<details class="studio-recovery-evidence"><summary>Recovery evidence · '+esc(m.title)+'</summary>'+v153Status(r.available===3?'good':r.available?'caution':'neutral',r.available+'/3 wellness trends')+
 '<div class="v15-vitals"><div><span>Sleep</span><strong>'+sleepText+'</strong></div><div><span>HRV</span><strong>'+hrvText+'</strong></div><div><span>Fatigue</span><strong>'+fatigue+'</strong></div></div><p>'+esc(r.reason)+'</p><p class="note">'+esc(v151ReadinessSource(r))+'</p><p class="note">Advice only; not medical clearance. TrainingPeaks is unchanged.</p><button type="button" data-go="garmin" class="subtle studio-detail-link">Recovery details <span aria-hidden="true">›</span></button></details></div></section>';
}
function studioTodayActions(q){
 const icon=(art)=>'<span class="studio-action-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+art+'</svg></span>';
 return '<div class="studio-today-actions"><button type="button" class="card studio-action" data-go="recoveryCheck">'+icon('<path d="M12 21s-9-5-9-12a4.8 4.8 0 0 1 9-2.1A4.8 4.8 0 0 1 21 9c0 7-9 12-9 12Z"/>')+'<strong>'+(q.recovery.check?'Edit check-in':'Check in')+'</strong><small>Recovery</small></button><button type="button" class="card studio-action" data-go="nutrition">'+icon('<path d="M5 3v6a4 4 0 0 0 8 0V3m-4 0v18M19 3v18m0-18c-5 2-5 9 0 9"/>')+'<strong>Fuelling</strong><small>Daily guidance</small></button></div>';
}
let learnedState=null,learnedDay=null,learnedInsight=null;
function v16Observation(){
 const end=today();if(loadError)return '';
 if(learnedState!==state||learnedDay!==end){learnedInsight=Progress.personalLearning(state,summaryWorkoutRows(),end);learnedState=state;learnedDay=end}
 const i=learnedInsight;
 return i?'<details class="v16-observation"><summary>Personal insight · '+esc(i.title)+'</summary><p class="note">'+esc(i.detail)+'</p><p class="note">'+esc(i.note)+'</p></details>':'';
}
function pulseTrackSummary(q,onProgress=false){
 const w=v15WeightModel(q),r=v15RaceModel(q);
 const statusRow=(title,value,detail,kind,label,target)=>'<button type="button" class="v153-track-row" data-go="'+target+'">'+v153Row(title,value,detail,{kind,label})+'<span class="v153-chevron" aria-hidden="true"></span></button>';
 return statusRow('Training plan',q.t.plan.ratio==null?'No estimate':n(q.t.plan.ratio*100,0)+'%', 'Last 28 days · duration credited',q.t.kind,q.t.label,'training')+
 statusRow('Weight trend',Number.isFinite(w.value)?n(w.value)+' kg':'Not recorded',w.change==null?'Goal '+n(w.goal,0)+' kg':signed(w.change,1,' kg/wk')+' · goal '+n(w.goal,0)+' kg',w.kind,w.label,onProgress?'body':'progress')+
 statusRow('Predicted Ironman',r.finish==null?'Awaiting data':v15Time(r.finish),'Sub-13 goal · current fitness estimate',r.kind,r.label,'race');
}
function v15Today(){
 const q=goalSummary(),days=C.day(eventDate())-C.day(today()),hour=Number(new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Brisbane',hour:'numeric',hourCycle:'h23'}).format(new Date())),g=hour<12?'Good morning':hour<18?'Good afternoon':'Good evening';
 const completion=days<0?'Event passed':days===0?'Race day':days+' days until Ironman Cairns',observation=v16Observation();
 return v15Recovery(q,g,completion+' · '+date(eventDate())+' · Sub-13 goal')+studioTodayActions(q)+
 v153Card('Am I on track?',pulseTrackSummary(q))+
 (observation?v153Card('Personal insight',observation):'')+
 (state.circuitDraft?v153Link('Continue Circuit','Saved workout in progress','strength'):'');
}
function v15Training(){
 const q=goalSummary(),end=today(),start=C.week(end),p=Coach.compliance(state,summaryWorkoutRows(),start,C.fromDay(C.day(start)+6),end),ratio=p.known===p.elapsed&&p.elapsed>0?p.ratio:null;
 const records=recent(summaryWorkoutRows().filter(actual),7);
 const sportSummary=['Swim','Bike','Run'].map(type=>{const a=records.filter(w=>Coach.sport(w.type)===type);return v153Row(type,a.length?v153Metric(a.reduce((v,w)=>v+w.hours,0),'h'):'Not recorded',a.length?a.length+' recorded session'+(a.length===1?'':'s'):'No completed records this week',null,type)}).join('');
 return v15Heading('Training','Your TrainingPeaks plan')+pulseFuelShortcut(q.a.today)+
 v153Card('This week',weekStrip(p.days,end)+v153Row('Plan duration credit',ratio==null?'Not enough data':n(ratio*100,0)+'%',p.known+'/'+p.elapsed+' elapsed plan days known')+
 '<p class="note">Credit is capped by discipline and day. Missing activity may reflect incomplete sync.</p>',button('Calendar','plan'))+
 v153Card('Last 7 days',sportSummary,button('History','trainingHistory'))+
 v153Card('Training focus','<strong>'+esc(q.weekly.title)+'</strong><p>'+esc(q.weekly.reason)+'</p>',button(v153Action(q.weekly.target),v153Target(q.weekly.target)))+
 v153Link('Performance','Recorded swimming pace, cycling power and running pace','performance');
}
function v15RaceCard(q){
 const r=v15RaceModel(q),splits=[...r.legs.map(l=>({name:l.sport,time:l.minutes,source:l.sessionDate?date(l.sessionDate)+' · '+n(l.longest,1)+' km '+l.source:'No qualifying session'})),{name:'Transitions',time:r.transition,source:'Assumed allowance'}];
 return '<section class="card v153-card v15-race-card"><div class="goal-card-heading"><h3>Ironman Cairns</h3>'+v153Status(r.kind,r.label)+'</div><span class="label">Current fitness estimate · sub-13 goal</span><div class="v15-large">'+(r.finish!=null?v15Time(r.finish):'Awaiting data')+'</div>'+
 (r.delta!=null?'<p class="note">'+v15Time(Math.abs(r.delta))+(r.delta>0?' inside':' over')+' the 13-hour goal (estimate)</p>':'')+
 (r.range?'<p class="note">Observed-session range '+esc(r.range.map(v15Time).join(' – '))+'</p>':'')+
 splits.map(l=>v153Row(l.name,l.time!=null?v15Time(l.time):'Not available',l.source,null,l.name)).join('')+
 v153Disclosure('Estimate method','<p>'+esc(r.confidence)+'. Uses the longest qualifying session of each discipline in the last 56 days. It does not model Cairns heat, course, stops or bike-to-run fatigue. This is not a reliable race-day prediction.</p>')+'</section>';
}
function v15WeightCard(q){
 const w=v15WeightModel(q),s=NutritionCoach.settings(state),comp=Progress.composition(state,today()),fat=comp.latestFat,weights=weightRecords().filter(x=>x.date<=today());
 return '<section class="card v153-card v15-weight-card"><div class="goal-card-heading"><h3>Weight progress</h3>'+v153Status(w.kind,w.label)+'</div><div class="v15-large">'+(Number.isFinite(w.value)?n(w.value)+' <small>kg</small>':'Not recorded')+'</div><p class="note">'+(q.w.recent!=null?'Recent 7-day average':q.w.last?'Latest measurement · '+date(q.w.last.date):'Awaiting RENPHO measurement')+'</p>'+
 v153Row('Goal',n(w.goal,0)+' kg')+v153Row('Weekly trend',w.change==null?'Not enough data':signed(w.change,1,' kg'))+
 (recent(weights,prefs.days).length>=2?'<canvas id="goalWeightChart" class="goal-sparkline v15-weight-chart" role="img" aria-label="Recorded weights, rolling average and short-range projection"></canvas>':'')+
 (fat?v153Row('Body fat',n(fat.fat,1)+'%',date(fat.date)+' · Scale estimate; goal '+n(s.bodyFatGoal??12,0)+'%'):'')+
 '<p class="note">'+esc(w.eta?'Short-range goal estimate: '+date(w.eta):q.w.reason)+' Fuel and recovery take priority.</p>'+button('Weight history','body')+'</section>';
}
function v153NutritionRows(p){
 const d=p.diary;
 return [['kcal','Energy','kcal'],['protein','Protein','g'],['carbs','Carbohydrate','g']].map(([k,l,u])=>{const g=simpleTarget(p,k);return v153Row(l,v153Metric(d?.[k],u,0),g.text==='—'?'':g.kind+' · '+g.text+' '+u)}).join('');
}
function v15NutritionCard(q){
 const p=nutritionContext().get(0),d=p.diary,kind=d?.complete?'good':'neutral';
 return v153Card('Nutrition',v153NutritionRows(p)+'<p class="note">'+(d?.complete?'Diary complete':d?'Diary in progress; totals may be incomplete':'No MyNetDiary food log today. Log food and sync.')+' · Fuelling guides are not limits.</p>',button('Food diary','nutrition'));
}
function v15Weekly(){
 const q=goalSummary(),w=Coach.personalWeek(state,summaryWorkoutRows(),today());
 return v153Card('Weekly accountability','<p class="note">'+date(w.from)+' – '+date(w.to)+'</p>'+[
 ['Training completed',w.hours==null?'Not recorded':n(w.hours)+' h'],['Plan duration credit',w.ratio==null?'Not enough data':n(w.ratio*100,0)+'%'],['Recovery check-ins',w.checks+'/7'],['Circuit workouts',String(w.circuits)],['Weight change',w.weight==null?'Not enough data':signed(w.weight,1,' kg')]
 ].map(([l,v])=>v153Row(l,v)).join('')+'<p class="note">'+esc(w.coverage)+'</p><div class="v153-next-focus"><h4>Next week’s focus</h4><p><strong>'+esc(q.weekly.title)+'</strong> · '+esc(q.weekly.reason)+'</p></div>');
}
function pulseReadinessWeek(){
 const end=today(),metric=currentHealth().find(x=>x.key==='readiness'),series=(metric?.history||[]).slice(-7).map(row=>({...row,value:Number.isFinite(row.value)&&row.value>=0&&row.value<=100?row.value:null})),known=series.filter(row=>row.value!==null);
 if(!known.length)return '';
 const avg=known.reduce((sum,r)=>sum+r.value,0)/known.length;
 const bars=series.map(row=>{const day=new Date(row.date+'T00:00:00Z').toLocaleDateString('en-AU',{weekday:'short',timeZone:'UTC'});return '<div class="pulse-bar-col '+(row.date===end?'current':'')+'"><span class="pulse-bar-label">'+(row.value===null?'—':n(row.value,0))+'</span><div class="pulse-bar-track '+(row.value===null?'missing':'')+'" role="img" aria-label="'+esc(row.date+(row.value===null?' not recorded':' readiness '+n(row.value,0)+' out of 100'))+'">'+(row.value!==null?'<i style="--bar:'+row.value+'%"></i>':'')+'</div><small>'+esc(day)+'</small></div>'}).join('');
 return '<section class="card pulse-week"><div class="goal-card-heading"><h3>Readiness · last 7 days</h3>'+button('Recovery details','garmin')+'</div><div class="pulse-week-summary"><div><span class="label">Recorded average</span><strong>'+n(avg,0)+'<small>/100</small></strong></div><span class="pulse-coverage">'+known.length+'/7 days recorded</span></div><div class="pulse-bars">'+bars+'</div><p class="note">Garmin scores only. Missing days are not zero.</p></section>';
}
function v15Progress(){
 const q=goalSummary();return v15Heading('Progress','Weight, fuelling and your sub-13 goal')+v153Card('Am I on track?',pulseTrackSummary(q,true))+pulseReadinessWeek()+
 '<section class="card pulse-progress-details"><h3>Explore your progress</h3>'+v153Disclosure('Weight trend and body composition',v15WeightCard(q))+v153Disclosure('Ironman estimate and splits',v15RaceCard(q))+v153Disclosure('Nutrition and weekly review',v15NutritionCard(q)+v15Weekly())+'</section>';
}
function v15Race(){return v15Heading('Race estimate','Current evidence versus sub-13 hours')+v15RaceCard(goalSummary())+v153Link('Race fuelling','Plan or record your race fuel practice','fuel')}
function v15Check(){
 const q=goalSummary(),r=q.recovery,c=r.check,field=(k,l,options,required=true)=>'<label>'+l+'<select name="'+k+'" '+(required?'required':'')+'><option value="">Choose…</option>'+options.map(x=>'<option value="'+x+'" '+(c?.[k]===x?'selected':'')+'>'+x[0].toUpperCase()+x.slice(1)+'</option>').join('')+'</select></label>';
 return v15Heading('Morning check-in','How are you feeling today?')+'<section class="card"><h3>How do you feel?</h3><form id="v8CheckIn"><div class="fields">'+field('sleep','Sleep',['poor','average','good'])+field('fatigue','Fatigue',['low','moderate','high'])+field('soreness','Soreness',['none','mild','high'])+field('stress','Stress',['low','moderate','high'])+field('illness','Feeling well?',['well','unwell'])+field('pain','New or unusual pain',['none','mild','significant'])+'</div><details><summary>Optional energy and appetite</summary><div class="fields">'+field('energy','Energy',['normal','low'],false)+field('appetite','Appetite',['normal','high','low'],false)+'</div></details><button type="submit">Save check-in</button></form></section>';
}
function v15Preview(){
 return v15Heading('Design preview','Illustrative data only · not your health records')+'<section class="card v15-readiness good"><div class="v15-readiness-main"><div><span class="label">Training readiness</span><h3>Ready to train</h3><p>Your recovery supports today’s planned session.</p>'+v15StateBadge('good','Example')+'</div><div class="v15-ring-button"><span class="studio-ring" style="--ring:82%"><strong>82</strong></span><small>Example score</small></div></div><div class="v15-vitals"><div><span>Sleep</span><strong>7h 48m</strong></div><div><span>HRV</span><strong>Balanced</strong></div><div><span>Fatigue</span><strong>Low</strong></div></div></section><section class="card v15-session-card"><h3>Today’s session</h3><div class="v15-session">'+v151SportIcon('Bike')+'<div><strong>Endurance ride</strong><small>90 min · Zone 2</small></div></div><p class="note">Complete as planned.</p></section><div class="v15-two"><div class="card v15-metric"><span class="label">Weight trend</span><strong>88.4 <small>kg</small></strong><span class="v15-accent">−0.4 kg/wk</span>'+v15Spark([89.2,89,89.1,88.8,88.9,88.6,88.4].map(kg=>({kg})))+'<small>Example · 82 kg goal</small></div><div class="card v15-metric"><span class="label">Predicted Ironman</span><strong>12h 18m</strong><span class="v15-accent">Example only</span>'+v15Spark([765,760,762,750,749,738].map(kg=>({kg})))+'<small>11h 50m – 12h 50m</small></div></div><section class="card v15-focus"><h3>Coach’s advice</h3><p>The preview is never written to your records or used in actual coaching.</p>'+button('Return to actual dashboard','overview')+'</section>';
}
// V15.1 settings: everyday actions at the top, setup and maintenance on demand.
function v151SettingsGroup(key,title,description,content,opened,status=''){
 return '<details class="v151-settings-group v153-settings-group" data-settings-key="'+key+'"'+(opened.has(key)?' open':'')+'><summary><span><strong>'+esc(title)+'</strong><small>'+esc(description)+'</small></span>'+status+'<span class="v151-setting-chevron" aria-hidden="true"></span></summary><div class="v151-settings-content">'+content+'</div></details>';
}
function v15Settings(){
 let archived=false;try{archived=!!localStorage.getItem(V15_ARCHIVE)}catch{}
 const opened=new Set(Array.from(main.querySelectorAll?.('.v151-settings-group[open]')||[]).map(e=>e.dataset.settingsKey));
 if(loadError)opened.add('records');
 const group=(key,title,description,content,status='')=>v151SettingsGroup(key,title,description,content,opened,status);
 const themeLabel={dark:'Dark',light:'Light',system:'System'}[appearance]||'System';
 const system=window.AndroidSync?.openSystemSettings?'<button class="subtle" type="button" onclick="window.AndroidSync.openSystemSettings()">Android app settings</button>':'';
 return v15Heading('Settings & sync','')+'<div class="v151-settings">'+
 '<div id="settingsSyncQuick">'+(!window.AndroidSync?v153Card('Sync','<p class="note">Automatic sync is available on Android. Manual imports are below.</p>'):'')+'</div>'+
 '<div id="settingsUpdateMount"></div><section class="card v153-settings-list">'+
 group('connections','Connections','Garmin, TrainingPeaks, MyNetDiary & RENPHO','<div id="settingsConnectionsMount"></div>'+calendarSubscriptionPanel()+(!window.AndroidSync?settingsNutritionConnection():'')+v153Disclosure('Sync diagnostics',syncMonitorPanel()+'<div id="reminderDetails">'+reminderDetails()+'</div>'))+
 group('goals','Goals & coaching','Ironman Cairns · sub-13 goal',eventSettingsCard()+activityStatusCard()+v153Link('Nutrition & weight goals','Adjust targets and preferences','nutritionSettings'))+
 group('appearance','Appearance',themeLabel+' theme',appearanceCard())+
 group('reminders','Reminders','Morning check-in & weekly review',v8ReminderSettings(),v153Status(state.coachNotifications?'good':'neutral',state.coachNotifications?'Enabled':'Off'))+
 group('records','Data & backups','Imports, backup and restore',settingsImports()+settingsBackups()+settingsImportHistory()+settingsMaintenance()+(archived?'<button type="button" class="subtle" id="v15ArchiveExport">Export original V14 records</button>':'')+system)+
 '</section></div>';
}

function render(){const route=page+(page==='nutrition'?':'+nutritionView:'');const changed=displayedRoute!==route;displayedRoute=route;if(main.classList){main.classList.remove('v13-enter');if(changed&&motionEnabled()){void main.offsetWidth;main.classList.add('v13-enter')}}performanceSnapshot=null;renderActivityCache=null;renderWeightCache=null;performanceRendering=true;renderDay=localDay(Date.now());try{syncPending=false;formDirty=false;document.querySelectorAll('nav button[data-page]').forEach(b=>{b.classList.toggle('active',b.dataset.page===navPage(page));b.setAttribute('aria-current',b.dataset.page===navPage(page)?'page':'false')});main.innerHTML=(loadError?'<div class="status studio-error" role="alert"><strong>Saved data needs attention</strong><p>'+esc(loadError)+'</p><button type="button" data-go="data">Open backup and restore</button></div>':'')+subPageBack(page)+({overview:v15Today,legacyToday:overview,progress:v15Progress,progressDetails:simpleProgress,dashboardDetails:detailedOverview,trainingDetails:trainingLanding,training:v15Training,legacyTraining:trainingDetail,performance,garmin,nutrition,body:bodyDetail,data:v15Settings,race:v15Race,raceDetails:race,strength,recoveryCheck:v15Check,preview:v15Preview,trends,plan:planPage,trainingHistory:training,customize:homeSettings,insights,report:()=>v15Heading('Weekly coaching report','Last completed week')+v15Weekly(),reportDetails:()=>'<h2>Weekly coaching report</h2>'+integratedNutritionCard()+v8Weekly(false)+dataCoverageCard(),fuel:fuelPage,coach:v9Coach,schedule:v9Schedule,health:healthPage,sleep:sleepPage,cardio:cardioPage,records:recordsPage}[page])();if($('#range'))$('#range').value=trainingRange;if($('#performanceRange'))$('#performanceRange').value=performanceRange;updateSyncIndicator();if(main.querySelectorAll)main.querySelectorAll('details').forEach(d=>d.addEventListener('toggle',()=>{if(d.open)scheduleCharts()}));scheduleCharts();publishWidget()}finally{performanceSnapshot=null;renderActivityCache=null;renderWeightCache=null;renderRecoveryCache=null;renderNutritionCache=null;renderDay=null;performanceRendering=false}}
function updateSyncIndicator(){const b=$('#nativeSyncButton'),dot=$('#syncDot');if(!b||!dot)return;const snap=nativeReminderStatus,rows=Progress.syncMonitor(state,today(),snap).filter(r=>r.prefix);let kind='neutral',label='Open sync and data settings';if(snap?.busy||calendarNativeStatus.busy){kind='busy';label='Sync in progress'}else if(snap){kind=rows.some(r=>r.kind==='caution')||!calendarNativeStatus.connected||calendarError||!Coach.planFor(state,today()).known||/unavailable|No values returned/i.test(snap.garminMessage||'')?'check':'good';label=kind==='check'?'Sync or records need review':'Connected sources current'}dot.className='sync-dot '+kind;b.title=label;b.setAttribute('aria-label','Settings and sync · '+label);b.setAttribute('aria-busy',String(kind==='busy'))}
const navHistory=[];
function haptic(){try{window.AndroidSync?.haptic?.()}catch{}}
window.dashboardBack=function(){if(!navHistory.length)return false;go(navHistory.pop(),true);return true};
function go(p,back=false){const nutSettings=p==='nutritionSettings';if(nutSettings){p='nutrition';if(page==='nutrition'){nutritionView='settings';render();window.scrollTo(0,0);return}}if(p==='quality')p='trainingHistory';if(p===page)return;if(!back){if(navPage(p)===p){navHistory.length=0;if(p!=='overview')navHistory.push('overview')}else navHistory.push(page);haptic()}if(p==='nutrition'&&page!=='nutrition'){nutritionOffset=0;nutritionView=nutSettings?'settings':'today';nutritionSetupOpen=false;}if(p==='plan'&&page!=='plan')planOffset=0;if(p==='trainingHistory')v153HistoryLimit=30;if(p==='body')v153WeightLimit=30;page=p;render();window.scrollTo(0,0)}if($('#nativeSyncButton'))$('#nativeSyncButton').onclick=()=>go('data');$('#nav').addEventListener('click',e=>{let b=e.target.closest('button[data-page]');if(b)go(b.dataset.page)});main.addEventListener('click',async e=>{let b=e.target.closest('button');if(!b)return;if(b.dataset.pulseFuel){openPulseFuel();return}if(b.dataset.back){if(!window.dashboardBack())go(b.dataset.go);return}if(b.dataset.appearance){changeAppearance(b.dataset.appearance);return}if(b.dataset.planDay){if(page!=='plan')go('plan');document.getElementById('plan-day-'+b.dataset.planDay)?.scrollIntoView?.({block:'center',behavior:motionEnabled()?'smooth':'auto'});return}if(b.dataset.v9Ask){v9Question=b.dataset.v9Ask;v9Answer=v9Reply(v9Question);render();return}if(b.dataset.days){prefs.days=Number(b.dataset.days);storePrefs();render();return}if(b.dataset.nutritionView!==undefined&&NUTRITION_TABS.some(([v])=>v===b.dataset.nutritionView)){nutritionView=b.dataset.nutritionView;nutritionSetupOpen=b.dataset.nutritionSetup==='true';if(nutritionView==='today')nutritionOffset=0;render();window.scrollTo(0,0);return}if(b.dataset.nutritionDay!==undefined){const d=Number(b.dataset.nutritionDay);if(Number.isInteger(d)&&d>=0&&d<=6){nutritionOffset=d;nutritionView='week';render();if(typeof document.getElementById==='function')document.querySelector('.nut-hero')?.scrollIntoView?.({block:'start',behavior:motionEnabled()?'smooth':'auto'})}return}if(b.dataset.diaryDate){toggleDiary(b.dataset.diaryDate);return}if(b.id==='calendarRefresh'){if(!loadError)AndroidSync.refreshCalendar();return}if(b.id==='calendarDisconnect'){if(confirm('Disconnect the TrainingPeaks calendar? The last imported plan will remain.'))AndroidSync.disconnectCalendar();return}if(b.id==='planPrev'||b.id==='planNext'||b.id==='planToday'){planOffset=b.id==='planToday'?0:Math.max(-52,Math.min(52,planOffset+(b.id==='planNext'?1:-1)));render();return}if(b.id==='planTemplate'){downloadPlanTemplate();return}if(b.id==='garminTemplate'){garminTemplate();return}if(b.dataset.localRestore!==undefined){const row=backupRows()[Number(b.dataset.localRestore)];if(row&&confirm('Restore this local checkpoint? This replaces current dashboard records.')){autoBackup(state,true);if(save(structuredClone(row.data)))toast('Local checkpoint restored')}return}if(b.id==='localBackupNow'){const ok=autoBackup(state,true);render();toast(ok?'Checkpoint created':'No checkpoint created; review backup status');return}if(b.dataset.go)go(b.dataset.go);if(b.id==='v15ArchiveExport'){const raw=localStorage.getItem(V15_ARCHIVE);if(raw){const blob=new Blob([raw],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='fitness-v14-original-archive.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast('Original archive prepared')}return}if(b.id==='backup'){let blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='fitness-backup-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast('Backup prepared')}if(b.id==='reset'&&calendarNativeStatus.busy){toast('Wait for the calendar refresh to finish before resetting');return}if(b.id==='reset'&&confirm('Clear active dashboard records and rolling checkpoints? Your separate original V14 archive will remain if available.')){if(save(C.blank())){localStorage.removeItem(BACKUP_KEY);if(typeof window.AndroidSync!=='undefined'&&window.AndroidSync.resetAll)window.AndroidSync.resetAll();calendarNativeStatus={connected:false,busy:false,message:''};calendarResult='';calendarError=false;render()}};if(b.id==='persist'){try{let ok=await navigator.storage?.persist?.();$('#storageStatus').textContent=ok?'Persistent storage granted. Keep regular backups anyway.':'Not granted or unsupported. Keep regular backups.'}catch{toast('Persistent storage unavailable')}}});
main.addEventListener('submit',e=>{e.preventDefault();let f=e.target,v=Object.fromEntries(new FormData(f)),next=structuredClone(state);if(f.id==='sleepSettings'){const hours=Number(v.hours),wake=String(v.wake||'');next.sleepSettings={hours,wake:wake||null};if(save(next))toast('Sleep preferences saved','success');return}if(f.id==='activityStatus'){if(e.submitter?.value==='clear')next.activityStatus=null;else next.activityStatus={mode:v.mode,from:today(),until:v.until};if(save(next))toast('Activity status updated','success');return}if(f.id==='eventSettings'){if(!C.iso(v.eventDate)){toast('Choose a valid race date');return}next.eventDate=v.eventDate;if(save(next))toast('Race date saved','success');return}if(f.id==='eventMilestones'){next.eventMilestones=MILESTONES.map(x=>x[0]).filter(k=>v[k]==='on');if(save(next))toast('Milestones saved','success');return}if(f.id==='calendarConnect'){connectTrainingCalendar(f);return}if(f.id==='planImport'){importPlan(f);return}if(f.id==='raceCalc'){calculateRace(v);return}if(loadError){toast('Restore a valid backup first');return}if(['v9Question','v9Availability','v9Checklist'].includes(f.id)){v9Save(f,v,next,e.submitter);return}if(f.dataset?.sessionReview==='true'){saveSessionReview(v,next);return}if(['v8CheckIn','v8Fuel','v8Notif'].includes(f.id)){saveV8Form(f,v,next,e.submitter);return}if(f.id==='garminDailyForm'){try{if(!C.iso(v.date)||v.date>today())throw Error('Invalid date');let r={date:v.date};for(let [k] of G.fields){if(!v[k]?.trim())continue;let x=G.metric(k,v[k]);if(x===null)throw Error('Invalid '+k);r[k]=x}if(Object.keys(r).length===1)throw Error('Enter at least one metric');next.garminDays=G.merge(next.garminDays||[],[r],'date');if(save(next))toast('Garmin metrics saved','success')}catch(e){toast(e.message)}return}if(f.id==='raceGoalForm'){try{if(v.transition==null||!String(v.transition).trim())throw Error('Enter transition minutes');next.raceGoals=C.validateRaceGoals({swim:readRaceGoal(v.swim),bike:readRaceGoal(v.bike),run:readRaceGoal(v.run),finish:readRaceGoal(v.finish),transition:Number(v.transition)});if(save(next))toast('Race goals saved','success')}catch(err){toast(err.message)}return}if(f.id==='benchmarkForm'){try{if(!C.iso(v.date)||v.date>today())throw Error('Invalid date');let entry={date:v.date};for(let k of C.BENCH_KEYS){if(!v[k]?.trim())continue;entry[k]=['runPace','easyPace','css'].includes(k)?C.parsePace(v[k]):Number(v[k]);}next.benchmarks=C.saveBenchmark(next.benchmarks,entry);if(save(next))toast('Benchmark saved','success')}catch(err){toast(err.message)}return}if(f.id==='nutritionCoachForm'){saveCoachSettings(v,next);return}if(f.id==='targets'){for(let k of Object.keys(next.targets))next.targets[k]=C.num(v[k]);if(save(next))toast('Targets saved','success')}});
main.addEventListener('click',e=>{if(e.target.closest?.('#v153MoreHistory')){v153HistoryLimit+=30;render()}else if(e.target.closest?.('#v153MoreWeights')){v153WeightLimit+=30;render()}});
main.addEventListener('change',async e=>{formDirty=true;let input=e.target;if(input.dataset?.motion!==undefined){changeMotion(input.value);return}if(input.dataset?.homePref){const k=input.dataset.homePref;prefs.hidden=input.checked?prefs.hidden.filter(x=>x!==k):[...new Set([...prefs.hidden,k])];storePrefs();return}if(input.id==='planFile')return;if(input.id==='garminImport'){await importGarmin(input);return}if(input.id==='raceSource'){if(loadError){toast('Restore a valid backup first');return}let next=structuredClone(state);next.raceSource=input.value;save(next);return}if(input.id==='performanceRange'){performanceRange=Number(input.value);render();return}if(input.id==='range'){v153HistoryLimit=30;trainingRange=Number(input.value);render();return}let f=input.files?.[0];if(!f)return;try{if(f.size>20*1024*1024)throw Error('File exceeds 20 MB');let txt=await f.text();if(input.id==='circuitImport'){saveCircuitCsv(txt,'Circuit 17 CSV');return}if(input.id==='restore'){let b=Garmin.valid(C.validBackup(JSON.parse(txt)));if(confirm('Restore '+b.workouts.length+' workouts, '+b.nutrition.length+' nutrition logs, '+b.weights.length+' archived non-RENPHO weights and '+b.benchmarks.length+' performance benchmark entries and '+(b.circuitSessions||[]).length+' Circuit sessions, '+(b.garminDays||[]).length+' Garmin days and '+(b.garminActivities||[]).length+' Garmin activities, '+(b.renphoWeights||[]).length+' RENPHO weights and '+(b.renphoBodyFat||[]).length+' RENPHO body fat readings and '+(b.planDays||[]).length+' imported plan days? This replaces current data.')){autoBackup(state,true);if(save(b))toast('Backup restored')}return}if(loadError)throw Error('Restore a valid backup first');let next=structuredClone(state),kind=input.id;if(kind!=='workouts')return;let {out,bad}=C.workouts(txt);let res=C.mergeWorkouts(next.workouts,out);next.workouts=res.out;let message=res.added+' added · '+res.updated+' updated · '+res.duplicates+' skipped · '+bad+' invalid'+(res.ambiguous?' · '+res.ambiguous+' ambiguous retained':'');next.imports.push({name:f.name,at:new Date().toISOString(),message});if(save(next))toast(message)}catch(err){toast('Import failed: '+err.message,'error')}finally{input.value=''}});
let chartFramePending=false;function scheduleCharts(){if(chartFramePending)return;chartFramePending=true;requestAnimationFrame(()=>{chartFramePending=false;if(!document.hidden)charts()})}
window.addEventListener('resize',scheduleCharts);document.addEventListener('visibilitychange',()=>{if(!document.hidden)scheduleCharts()});window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;$('#install').hidden=false});$('#install').addEventListener('click',async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null;$('#install').hidden=true}});if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>toast('Offline setup unavailable on this origin'));

// V3 analysis, separated by discipline and reported coverage.
const sports=['Swim','Bike','Run'],sportColors=['#23648b','#bd450f','#a66b2b'];
function selectedWeeks(count){let end=C.day(C.week(today()));return Array.from({length:count},(_,i)=>{let x=end-7*(count-1-i);return {x,rows:summaryWorkoutRows().filter(w=>w.date<=today()&&C.day(C.week(w.date))===x)}})}
function zoneCard(rows,sport,kind){
 const z=C.zones(rows,sport,kind),active=z.values.map((v,i)=>({...v,i})).filter(v=>v.minutes!==null),colors=['#4c739d','#bd450f','#9a671a','#b05c3d','#b13d53','#785ca7','#795ab7','#825ba0','#626d79','#777974'];
 return '<div class="card half"><h3>'+sport+' · '+(kind==='hr'?'heart rate':'power')+' zones</h3><p class="note">'+z.covered+' of '+z.sessions+' actual sessions with zone data · '+n(z.covered?z.total:null,0)+' recorded zone min</p>'+
 (z.total>0?'<div class="zonebar" role="img" aria-label="Recorded zone minutes">'+active.filter(x=>x.minutes>0).map(x=>'<span style="width:'+(x.minutes/z.total*100)+'%;background:'+colors[x.i]+'" title="Zone '+(x.i+1)+': '+n(x.minutes,0)+' min"></span>').join('')+'</div><div class="zonelegend">'+active.map(x=>'<span>'+legend(colors[x.i],'Z'+(x.i+1))+' '+n(x.minutes,0)+' min · '+n(x.minutes/z.total*100,0)+'%</span>').join('')+'</div>':empty('No recorded zone minutes'))+'</div>'
}
function trainingV3(rows){
 let details=sports.map(t=>[t,C.sportDetails(rows,t)]),planGroups=Coach.calendar(state,summaryWorkoutRows(),C.fromDay(C.day(C.week(today()))-(trainingRange-1)*7),today(),today()).flatMap(d=>d.groups),week=rows.filter(w=>C.week(w.date)===C.week(today())),weekMetrics=sports.map(t=>[t,C.sportDetails(week,t)]),actuals=rows.filter(actual),warn=actuals.filter(w=>w.intensity>1.2).length;
 return '<h2>This week · actual</h2><div class="grid">'+weekMetrics.map(([t,d])=>card(t+' distance',n(d.km,t==='Swim'?2:1),'km',d.sessions+' recorded sessions')).join('')+'</div>'+
 '<h2>Training by discipline</h2><div class="card">'+table(['Sport','Distance km','Longest km','Longest h','Plan days with time','Planned km','Planned h','Elapsed credited h'],details.map(([t,d])=>{const p=planGroups.filter(g=>g.type===t&&g.goal>0);return [t,n(d.km,1),n(d.maxKm,1),n(d.maxHours,2),p.filter(g=>g.hours>0).length+' / '+p.length,n(d.plannedKm,1),n(d.planHours,1),n(p.length?p.reduce((a,g)=>a+(g.credit||0),0):null,1)]}))+'<p class="note">Selected period, through today. Plans with recorded duration are not proof that all prescribed intervals were completed. Longest session uses recorded distance or duration.</p></div>'+
 '<div class="grid" style="margin-top:12px">'+chart('distanceWeeks','Weekly distance by sport · km',sports.map((t,i)=>legend(sportColors[i],t)).join(''))+chart('tssWeeks','Reported weekly TSS',sports.map((t,i)=>legend(sportColors[i],t)).join(''))+'</div>'+
 '<div class="status">'+warn+' of '+actuals.length+' recorded sessions have IF above 1.2 in this period. Verify threshold settings; TSS is reported as supplied and is not a validated fatigue or readiness estimate.</div>'+
 '<h2>Intensity distribution</h2><p>Recorded time in TrainingPeaks zones over the selected period. Zone boundaries depend on settings; missing zone data is excluded. Percentages are shares of exported zone minutes, not total workout time.</p><div class="grid" style="margin-top:12px">'+sports.map(t=>zoneCard(rows,t,'hr')).join('')+['Bike','Run'].map(t=>zoneCard(rows,t,'power')).join('')+'</div>'+
 '<h2>Weekly distance & longest session</h2><div class="card">'+table(['Week','Swim km / longest','Bike km / longest','Run km / longest'],selectedWeeks(trainingRange).reverse().filter(w=>w.rows.some(actual)).map(w=>[date(C.fromDay(w.x)),...sports.map(t=>{let d=C.sportDetails(w.rows,t);return n(d.km,1)+' / '+n(d.maxKm,1)})]))+'</div>'
}
function workoutDetails(rows){
 return '<h2>Workout details</h2><div class="card">'+(rows.length?sorted(rows).reverse().map(w=>'<details class="workout"><summary>'+esc(date(w.date)+' · '+w.type+' · '+(w.title||'Workout'))+'</summary><div class="detailgrid">'+[
  ['Actual duration',n(w.hours,2)+' h'],['Planned duration',n(w.planned,2)+' h'],['Actual distance',w.distance==null?'—':n(w.distance/1000,2)+' km'],['Planned distance',w.plannedDistance==null?'—':n(w.plannedDistance/1000,2)+' km'],['Average power',n(w.power,0)+' W'],['Max power',n(w.maxPower,0)+' W'],['Average HR',n(w.hr,0)+' bpm'],['Max HR',n(w.maxHr,0)+' bpm'],['Reported cadence',n(w.cadence,0)],['Average velocity',w.velocity==null?'—':n(w.velocity*3.6,1)+' km/h'],['RPE (reported)',n(w.rpe,0)],['Feeling (reported code)',n(w.feeling,0)],['TSS (reported)',n(w.tss,0)],['IF (reported)',n(w.intensity,2)],['Energy (export value)',n(w.energy,1)]
 ].map(([l,v])=>'<div><span class="label">'+esc(l)+'</span><strong>'+esc(v)+'</strong></div>').join('')+'</div>'+Object.entries(C.WORKOUT_TEXT).filter(([k])=>w[k]).map(([k,l])=>'<p class="workout-note"><strong>'+esc(({description:'Workout description',coachComments:'Coach comments',athleteComments:'Athlete comments'})[k])+'</strong>\n'+esc(w[k])+'</p>').join('')+'<p class="note">Energy is retained exactly as exported; units not verified. Cadence convention may differ by sport/device. Feeling is the original numeric code, not interpreted.</p></details>').join(''):empty('No workouts in this period'))+'</div>'
}
function nutritionV3(){
 let a=last(state.nutrition),a7=recent(state.nutrition.filter(x=>x.complete),7),a30=recent(state.nutrition.filter(x=>x.complete),30),fmt=(rs,k,d=1)=>{let v=C.average(rs,k);return n(v.value,d)+' ('+v.count+' days)'};
 return '<h2>Nutrition & hydration</h2><div class="grid">'+C.NUTRIENTS.slice(0,10).map(([k,l,u])=>{let av=C.average(a7,k);return card(l,n(av.value,k==='omega3'?2:1),u,av.count+' of 7 days complete with value')}).join('')+'</div>'+
 '<div class="grid" style="margin-top:12px">'+chart('macroTrend','Daily macronutrients · g',legend('#bd450f','Protein')+legend('#23648b','Carbs')+legend('#a66b2b','Fat'))+chart('waterTrend','Logged water · g',legend('#23648b','Complete logs'))+chart('sodiumTrend','Sodium · mg',legend('#bd450f','Complete logs'))+'</div>'+
 '<div class="card" style="margin-top:12px"><h3>Completed-day averages</h3><p>'+a7.length+' / 7 days complete · '+a30.length+' / 30 days complete</p>'+table(['Metric','Latest log'+(a?.complete?'':' (incomplete/missing)'),'7-day avg','30-day avg'],[['kcal','Energy','kcal'],['protein','Protein','g'],['carbs','Carbohydrate','g'],['fat','Fat','g'],...C.NUTRIENTS].map(([k,l,u])=>[l+' ('+u+')',n(a?.[k],k==='omega3'?2:1),fmt(a7,k,k==='omega3'?2:1),fmt(a30,k,k==='omega3'?2:1)]))+'<p class="note">Averages use only completed logs with that nutrient present. Historical water readings are retained; MyNetDiary shares food nutrients only where provided. Missing values do not mean zero intake. No nutrient targets are inferred.</p></div>'
}
function performanceV3(){
 const a=recent(summaryWorkoutRows(),28),run=C.sportDetails(a,'Run'),bike=C.sportDetails(a,'Bike'),w=selectedWeeks(performanceRange);
 const metrics=[['Running average power',run.power,'W',1],['Run reported cadence',run.cadence,'',1],['Bike reported cadence',bike.cadence,'',1],['Bike average speed',bike.speed,'km/h',3.6]];
 const tiles=metrics.filter(([,m])=>Number.isFinite(m.value)).map(([l,m,u,scale])=>card(l,n(m.value*scale,scale===1?0:1),u,m.count+' completed sessions with data')).join('');
 const defs=[['runCadence','Running cadence · reported','#bd450f',['Run'],'cadence'],['bikeCadence','Cycling cadence · reported','#23648b',['Bike'],'cadence'],['runPower','Running power · W','#bd450f',['Run'],'power'],['rpeTrend','Weekly reported perceived effort','#bd450f',sports,'rpe'],['feelingTrend','Weekly feeling · reported numeric code','#bd450f',sports,'feeling']];
 const charts=defs.filter(([, , ,ss,k])=>ss.some(t=>w.filter(x=>Number.isFinite(C.sportDetails(x.rows,t)[k].value)).length>=2)).map(([id,l,c,ss])=>chart(id,l,ss.length===1?legend(c,ss[0]):ss.map((t,i)=>legend(sportColors[i],t)).join(''))).join('');
 return '<h3>Additional recorded metrics · last 28 days</h3>'+((tiles||charts)?'<div class="grid">'+tiles+charts+'</div>':'<p class="note">No additional cadence, speed, power or subjective-effort values were recorded in the selected periods.</p>')+'<p class="note">Cadence is recorded as exported, per-sport averages are duration-weighted. Effort and feeling are entered codes, not readiness scores.</p>';
}
let raceValues={},raceResult='';
function raceCalculator(){
 return '<h2>Ironman scenario calculator</h2><div class="card"><p>Hypothetical full-distance finish time. Enter your own assumed paces/speed and total transition time; not a prediction from your training.</p><form id="raceCalc" style="margin-top:12px"><div class="fields"><label>Swim pace (min:sec/100m)<input name="swim" placeholder="mm:ss" required value="'+esc(raceValues.swim||'')+'"></label><label>Bike speed (km/h)<input name="speed" type="number" min="1" max="100" step="any" required value="'+esc(raceValues.speed||'')+'"></label><label>Run pace (min:sec/km)<input name="run" placeholder="mm:ss" required value="'+esc(raceValues.run||'')+'"></label><label>Total transitions (minutes)<input name="transitions" type="number" min="0" max="300" step="any" required value="'+esc(raceValues.transitions??'')+'"></label></div><button>Calculate scenario</button></form><div id="raceResult" aria-live="polite">'+raceResult+'</div></div>'
}
function calculateRace(v){
 let swim=C.parsePace(v.swim),run=C.parsePace(v.run),speed=C.num(v.speed),transitions=C.num(v.transitions);if(!(swim>0&&run>0&&speed>0&&speed<=100&&transitions!=null&&transitions<=300)){toast('Check the scenario inputs');return}
 raceValues=v;let fmt=x=>{let m=Math.round(x/60);return Math.floor(m/60)+'h '+String(m%60).padStart(2,'0')+'m'},a=38*swim,b=180/speed*3600,c=42.2*run,d=transitions*60;raceResult='<div class="status"><div class="label">Hypothetical finish time</div><div class="value">'+fmt(a+b+c+d)+'</div>'+table(['Leg','Scenario time'],[['Swim · 3.8 km',fmt(a)],['Bike · 180 km',fmt(b)],['Run · 42.2 km',fmt(c)],['Transitions',fmt(d)]])+'<p class="note">Simple arithmetic assumes constant pace/speed; does not model heat, hills, fatigue or stops.</p></div>';const el=$('#raceResult');if(el)el.innerHTML=raceResult
}
function additionalCharts(){
 if($('#distanceWeeks')||$('#tssWeeks')){
  let w=selectedWeeks(trainingRange);for(let [id,key] of [['distanceWeeks','km'],['tssWeeks','tss']])draw(id,sports.map((t,i)=>({color:sportColors[i],points:w.map(x=>({x:x.x,y:C.sportDetails(x.rows,t)[key]}))})),{zero:true})
 }
 if(['runCadence','bikeCadence','runPower','rpeTrend','feelingTrend'].some(id=>$('#'+id))){
  let w=selectedWeeks(performanceRange);
  for(let [id,sport,key,color] of [['runCadence','Run','cadence','#bd450f'],['bikeCadence','Bike','cadence','#23648b'],['runPower','Run','power','#bd450f']])draw(id,[{color,points:w.map(x=>({x:x.x,y:C.sportDetails(x.rows,sport)[key].value}))}]);
  for(let [id,key] of [['rpeTrend','rpe'],['feelingTrend','feeling']])draw(id,sports.map((t,i)=>({color:sportColors[i],points:w.map(x=>({x:x.x,y:C.sportDetails(x.rows,t)[key].value}))})))
 }
 if(['macroTrend','waterTrend','sodiumTrend'].some(id=>$('#'+id))){
  let rows=recent(state.nutrition.filter(x=>x.complete),prefs.days),days=dayPoints(),line=(key,color)=>({color,points:days.map(x=>({x,y:rows.find(r=>C.day(r.date)===x)?.[key]??null}))});
  draw('macroTrend',[line('protein','#bd450f'),line('carbs','#23648b'),line('fat','#a66b2b')],{zero:true});draw('waterTrend',[line('water','#23648b')],{zero:true});draw('sodiumTrend',[line('sodium','#bd450f')],{zero:true})
 }
 if(['rollingWeight','renphoFatChart','renphoMassChart'].some(id=>$('#'+id))){
  const m=Progress.composition(state,today()),line=(rows,key,color)=>({color,points:recent(rows,prefs.days).map(x=>({x:C.day(x.date),y:x[key]??null}))});
  draw('rollingWeight',[line(m.weights,'kg','#bd450f'),line(m.weightRoll,'kg','#23648b')]);draw('renphoFatChart',[line(m.fats,'fat','#bd450f'),line(m.fatRoll,'fat','#23648b')]);draw('renphoMassChart',[line(m.paired,'leanMass','#bd450f'),line(m.paired,'fatMass','#a66b2b')]);
 }
}

Circuit17.bind({main:main,Core:C,state:()=>state,active:()=>page==='strength',blocked:()=>!!loadError,save:(next,redraw)=>save(next,redraw),render:()=>render(),toast,haptic});
autoBackup(state);
applyAppearance();applyMotion();
render();
window.refreshTrainingCalendar();

