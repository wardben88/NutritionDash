'use strict';
const C=Core, KEY='fitness-dashboard-v1', $=s=>document.querySelector(s), main=$('#main');
const BACKUP_KEY='fitness-dashboard-auto-backups-v1'; let backupIssue='';
let state=C.blank(),page='overview',trainingRange=12,performanceRange=12,installPrompt=null,loadError='';
try{const saved=localStorage.getItem(KEY);if(saved){const raw=JSON.parse(saved);state=Circuit17.validateState(Garmin.valid(C.validBackup(raw)));if(JSON.stringify(state)!==saved)localStorage.setItem(KEY,JSON.stringify(state))}}catch(e){loadError='Stored data could not be read. Restore a valid backup before editing.'}
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{const parts=new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const get=t=>parts.find(x=>x.type===t).value;return get('year')+'-'+get('month')+'-'+get('day')};
const n=(v,d=1)=>v===null||v===undefined?'—':Number(v).toLocaleString('en-AU',{maximumFractionDigits:d,minimumFractionDigits:d});
const date=d=>d?new Date(d+'T00:00:00Z').toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'—';
const sorted=a=>[...a].sort((a,b)=>a.date.localeCompare(b.date));
const last=a=>sorted(a).at(-1);
const actual=w=>w.hours>0, planned=w=>w.planned>0;
const sum=(a,k)=>a.reduce((s,x)=>s+(x[k]??0),0);
const recent=(a,days)=>a.filter(x=>C.day(x.date)>=C.day(today())-days+1&&x.date<=today());
const weightRecords=()=>Progress.weightRecords(state);
const card=(label,val,unit,detail,cls='')=>'<div class="card '+cls+'"><div class="label">'+esc(label)+'</div><div class="value">'+esc(val)+' <small>'+esc(unit)+'</small></div><div class="note">'+esc(detail)+'</div></div>';
const chart=(id,title,legend='')=>'<div class="card wide"><h3>'+esc(title)+'</h3><canvas class="chart" id="'+id+'" role="img" aria-label="'+esc(title)+'"></canvas><div class="legend">'+legend+'</div></div>';
const legend=(color,label)=>'<span><i class="dot" style="background:'+color+'"></i>'+esc(label)+'</span>';
const empty=t=>'<div class="empty">'+esc(t)+'</div>';
const button=(label,target)=>'<button class="subtle" data-go="'+target+'">'+esc(label)+'</button>';
function toast(msg){$('#toast').textContent=msg;clearTimeout(toast.t);toast.t=setTimeout(()=>$('#toast').textContent='',5500)}
function save(next,redraw=true){try{Circuit17.validateState(Garmin.valid(C.validBackup(next)));localStorage.setItem(KEY,JSON.stringify(next));state=next;loadError='';autoBackup(state);if(redraw)render();return true}catch(e){toast('Not saved: '+e.message);return false}}
// V5.8 automatic on-device backups; never keep retired scan records in snapshots.
function backupRows(){
 try{const data=JSON.parse(localStorage.getItem(BACKUP_KEY)||'[]');if(!Array.isArray(data))return [];return data.filter(x=>x&&typeof x.at==='string'&&C.iso(x.day)&&x.data).map(x=>({...x,data:Circuit17.validateState(Garmin.valid(C.validBackup(x.data)))}))}catch{backupIssue='A local checkpoint could not be read; use a backup file if needed.';return []}
}
function hasRecords(b){return ['workouts','planDays','nutrition','weights','renphoWeights','renphoBodyFat','garminDays','garminActivities','benchmarks','circuitSessions','imports'].some(k=>b[k]?.length)||!!b.circuitDraft||!!b.raceGoals||Object.values(b.targets||{}).some(v=>v!=null)}
function autoBackup(b,force=false){
 if(loadError||!hasRecords(b))return false;
 try{
  const all=backupRows(),day=today();
  if(!force&&all.some(x=>x.day===day)){return true}
  const rows=[{day,at:new Date().toISOString(),data:Circuit17.validateState(Garmin.valid(C.validBackup(structuredClone(b))))},...all].slice(0,3);
  // Keep the newest checkpoint if storage quota cannot accommodate three.
  for(let count=rows.length;count>=1;count--){try{localStorage.setItem(BACKUP_KEY,JSON.stringify(rows.slice(0,count)));backupIssue='';return true}catch{}}
  backupIssue='Local storage is full or unavailable. Export a JSON backup to a separate file.';return false;
 }catch{backupIssue='Automatic backup could not be created. Export a JSON backup.';return false}
}
function backupPanel(){
 const rows=backupRows();return '<section class="card"><h3>Automatic local backups</h3><p class="note">Up to three on-device checkpoints: one per day when data is opened or saved, and before a restore. These do not survive clearing app storage. Also export a JSON backup to a separate location.</p>'+(backupIssue?'<p class="status">'+esc(backupIssue)+'</p>':'')+(rows.length?rows.map((r,i)=>'<div class="insight-row"><div><strong>'+esc(date(r.day))+'</strong><small>'+esc(new Date(r.at).toLocaleTimeString('en-AU',{hour:'2-digit',minute:'2-digit'}))+' · '+r.data.workouts.length+' workouts · '+r.data.nutrition.length+' nutrition logs</small></div><button type="button" class="subtle" data-local-restore="'+i+'">Restore</button></div>').join(''):'<p class="note">No automatic checkpoints yet. A checkpoint is created when records are saved.</p>')+'<button type="button" class="subtle" id="localBackupNow">Create checkpoint now</button></section>'
}
function table(headers,rows){return rows.length?'<div class="tablewrap"><table><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':empty('No records yet')}
const CIRCUIT_ORIGIN='https://circuit-17-strength.trustworthyion32.chatgpt.site';
const circuitDate=at=>new Date(at).toLocaleDateString('en-AU',{timeZone:'Australia/Brisbane',day:'numeric',month:'short',year:'numeric'});
function circuitDuration(seconds){if(!Number.isFinite(seconds))return '—';const m=Math.round(seconds/60);return m>=60?Math.floor(m/60)+'h '+String(m%60).padStart(2,'0')+'m':m+' min'}
function circuitImportButton(){return '<label class="filebutton circuit-import">Import Circuit 17 CSV<input type="file" id="circuitImport" accept=".csv,text/csv" hidden></label>'}
function circuitSection(){
 const rows=state.circuitSessions||[],all=[...rows].sort((a,b)=>b.at.localeCompare(a.at)),week=C.circuitSummary(rows,today(),7),month=C.circuitSummary(rows,today(),28);
 const latest=all.find(h=>h.entries.some(e=>e.done)),lastImport=state.imports.slice().reverse().find(x=>x.name==='Circuit 17 sync'||x.name==='Circuit 17 CSV');
 const loads=new Map();
 for(const h of all)for(const e of h.entries.slice().reverse())if(e.done&&e.resistance.trim()&&!loads.has(e.exercise))loads.set(e.exercise,[e.exercise,e.resistance,circuitDate(h.at)]);
 const has=rows.length>0;
 return '<h2>Circuit 17 · Strength training</h2><section class="card circuit-panel"><div class="row circuit-panel-head"><div><h3>Strength training log</h3><p class="note">'+(lastImport?'Last imported '+esc(circuitDate(lastImport.at)):'Workouts saved directly from the built-in Circuit 17 section.')+'</p></div><button class="subtle" type="button" data-go="strength">Open Circuit 17</button></div><div class="circuit-metrics">'+
 [['Sessions · 7 days',has?n(week.sessions,0):'—'],['Elapsed time · 7 days',has?circuitDuration(week.seconds):'—'],['Exercises done · 7 days',has?n(week.done,0):'—'],['Sessions · 28 days',has?n(month.sessions,0):'—']].map(([label,value])=>'<div class="circuit-metric"><div class="label">'+label+'</div><div class="value">'+esc(value)+'</div></div>').join('')+'</div>'+
 (latest?'<div class="circuit-latest"><div><span class="label">Latest session</span><strong>'+esc(circuitDate(latest.at))+'</strong></div><span>'+esc(circuitDuration(latest.seconds))+' · '+latest.entries.filter(e=>e.done).length+(latest.planned!==null?'/'+latest.planned:'')+' completed'+(latest.entries.some(e=>!e.done)?' · '+latest.entries.filter(e=>!e.done).length+' skipped':'')+'</span></div>':'<p class="note">No completed strength sessions recorded yet.</p>')+
 (has?'<details class="circuit-details"><summary>Recent sessions &amp; exercise resistance</summary>'+table(['Date','Elapsed time','Completed','Skipped'],all.slice(0,12).map(h=>[circuitDate(h.at),circuitDuration(h.seconds),h.entries.filter(e=>e.done).length+(h.planned!==null?'/'+h.planned:''),h.entries.filter(e=>!e.done).length]))+'<h3 style="margin-top:14px">Latest resistance by movement</h3>'+table(['Movement','Resistance','Logged'],[...loads.values()])+'</details>':'')+
 '<div class="row circuit-foot">'+circuitImportButton()+'<p class="note">Saved in the same dashboard database. Circuit elapsed time includes rest and is kept separate from imported training totals and race estimates to avoid double counting.</p></div></section>';
}
function saveCircuitCsv(txt,source){
 if(loadError)throw Error('Restore a valid backup first');
 if(typeof txt!=='string'||txt.length>20*1024*1024)throw Error('Invalid or oversized Circuit 17 history');
 const incoming=C.circuitCsv(txt),next=structuredClone(state),merged=C.mergeCircuits(next.circuitSessions||[],incoming);
 next.circuitSessions=merged.out;
 const message=merged.added+' sessions added · '+merged.updated+' updated · '+merged.duplicates+' already imported';
 if(!merged.added&&!merged.updated){toast('Circuit 17 already up to date');return {ok:true,message}}
 next.imports.push({name:source,at:new Date().toISOString(),message});
 if(!save(next))throw Error('Could not save Circuit 17 history');
 toast('Circuit 17: '+message);return {ok:true,message};
}
function listenCircuitSync(){
 // The companion opens this route on a user click. No history is sent in a URL.
 if(location.hash!=='#circuit-sync'||!window.opener)return;
 let finished=false;
 const opener=window.opener;
 const ready=()=>{try{opener.postMessage({type:'circuit17-ready',version:1},CIRCUIT_ORIGIN)}catch{}};
 const timer=setInterval(ready,800);
 const timeout=setTimeout(()=>{clearInterval(timer);window.removeEventListener('message',receive);},15000);
 function receive(e){
  if(finished||e.origin!==CIRCUIT_ORIGIN||e.source!==opener||e.data?.type!=='circuit17-history'||e.data.version!==1)return;
  finished=true;clearInterval(timer);clearTimeout(timeout);
  let reply;
  try{reply=saveCircuitCsv(e.data.csv,'Circuit 17 sync');go('overview')}catch(err){reply={ok:false,message:err.message};toast('Circuit 17 sync failed: '+err.message)}
  try{opener.postMessage({type:'circuit17-result',version:1,...reply},CIRCUIT_ORIGIN)}catch{}
  window.removeEventListener('message',receive);
  // Remove only our own empty sync fragment.
  try{history.replaceState(null,'',location.pathname+location.search)}catch{}
 }
 window.addEventListener('message',receive);ready();
}

// V5: the home answers "am I on track?" before exposing deeper analytics.
const badge=s=>'<span class="goal-badge '+s.kind+'"><i aria-hidden="true"></i>'+esc(s.label)+'</span>';
const goalSummary=()=>{
 const end=today(),t=Progress.training(coachPlanRows(),summaryWorkoutRows(),end),w=Progress.weight(weightRecords(),end);
 return {t,w,o:Progress.overall(t,w),r:G.race(state.workouts,garminActivities(),end,C.raceGoals(state.raceGoals),state.raceSource||'auto')};
};
// Native APK keeps its deduplicated workout view; web falls back to imported TrainingPeaks workouts.
function coachPlanRows(){return Coach.creditRows(state,summaryWorkoutRows(),today())}
function trainingDisplayRows(){return Coach.historyRows(state,summaryWorkoutRows())}
function summaryWorkoutRows(){return typeof androidWorkoutRows==='function'?androidWorkoutRows():Progress.effectiveWorkouts(state.workouts,garminActivities())}
function goalLink(title,subtitle,target){return '<button type="button" data-go="'+target+'" class="goal-link"><span><strong>'+esc(title)+'</strong><small>'+esc(subtitle)+'</small></span><span aria-hidden="true">›</span></button>'}
function sectionLinks(items){return '<div class="goal-links">'+items.map(([a,b,c])=>goalLink(a,b,c)).join('')+'</div>'}
function syncMonitorPanel(){
 const rows=Progress.syncMonitor(state,today(),nativeReminderStatus),fmt=ts=>ts&&Number.isFinite(Date.parse(ts))?new Date(ts).toLocaleString('en-AU',{timeZone:'Australia/Brisbane',dateStyle:'medium',timeStyle:'short'}):'Not reported';
 return '<section class="card" id="syncMonitor"><h3>Source sync monitor</h3><p class="note">Latest record dates and last successful transfer are separate. Health Connect pull time is shared by RENPHO and Cronometer.</p>'+rows.map(r=>'<div class="insight-row"><div><strong>'+esc(r.name)+'</strong><small>Latest record: '+esc(date(r.date))+(r.name==='RENPHO'?' · Body fat: '+esc(date(r.detailDate)):'')+'</small><small>'+(r.pull?'Successful pull: '+esc(fmt(r.pull)):r.manual?'Last import: '+esc(fmt(r.manual)):'Transfer time: not reported')+'</small>'+(r.message?'<small>'+esc(r.message)+'</small>':'')+'</div><div class="insight-measure"><span class="goal-badge '+r.kind+'">'+esc(r.status)+'</span>'+button('Details',r.target)+'</div></div>').join('')+'<p class="note">Automatic sync requires Android permissions and connections. TrainingPeaks is a manual CSV import; plan coverage is shown in the Training calendar. Circuit 17 is stored locally. A successful pull does not prove a new measurement arrived.</p></section>'
}
function advisorCard(r){
 const tips=Progress.advisor({...state,workouts:coachPlanRows()},summaryWorkoutRows(),today(),r,nativeReminderStatus);
 return '<section class="card goal-card insight-card"><div class="goal-card-heading"><h3>Performance advisor</h3><span class="note">Based on recorded data</span></div>'+tips.map(x=>'<div class="insight-row"><div><strong>'+esc(x.title)+'</strong><small>'+esc(x.reason)+'</small><p class="note">'+esc(x.action)+'</p></div>'+button('Review',x.target)+'</div>').join('')+'<p class="note">Rule-based review prompts, not medical advice, a training plan or a readiness diagnosis.</p></section>';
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
 const points=weightRecords().filter(x=>x.date<=today()&&C.day(x.date)>C.day(today())-28);
 const rf=last((state.renphoBodyFat||[]).filter(x=>x.date<=today()));
 return '<section class="card goal-card weight-goal"><div class="goal-card-heading"><h3>Weight progress</h3>'+badge(w)+'</div><div class="goal-primary">'+n(w.recent??w.last?.kg)+' <small>kg</small></div><p class="note">'+(w.recent!=null?'Recent 7-day average':w.last?'Latest measurement · '+date(w.last.date):'No weight recorded')+' · stated goal '+n(w.goal,0)+' kg</p>'+
 '<div class="goal-pairs"><div><span>Weight trend</span><strong>'+delta+'</strong></div><div><span>Goal gap</span><strong>'+(w.recent!=null?n(Math.abs(w.recent-w.goal))+' kg '+(w.recent>=w.goal?'above':'below'):'—')+'</strong></div></div>'+
 (points.length>=2?'<canvas id="goalWeightChart" class="goal-sparkline" role="img" aria-label="Last 28 days measured weight and rolling average"></canvas><div class="legend"><span><i class="dot" style="background:#6542c8"></i>Measured</span><span><i class="dot" style="background:#426bb6"></i>7-day average</span></div>':'')+
 (showLink&&rf?'<div class="goal-pairs"><div><span>RENPHO body fat</span><strong>'+n(rf.fat)+'%</strong></div><div><span>Recorded</span><strong>'+esc(date(rf.date))+'</strong></div></div><p class="note">RENPHO scale estimate</p>':'')+'<p class="goal-explanation">'+esc(w.reason)+'</p>'+(showLink?goalLink('Body composition','RENPHO weight and composition trends','body'):'')+'</section>';
}
function trainingGoalCard(t){
 const pct=t.plan.ratio==null?null:Math.round(t.plan.ratio*100);
 return '<section class="card goal-card training-home"><div class="goal-card-heading"><h3>Training</h3>'+badge(t)+'</div><div class="goal-primary">'+n(t.hours)+' <small>hrs</small></div><p class="note">Recorded last 7 days · TP / Garmin near-matches deduplicated · '+(t.latestDate?'latest '+date(t.latestDate):'no activities yet')+'</p>'+
 '<div class="goal-plan"><div class="row"><strong>Plan adherence</strong><strong>'+(pct==null?'—':pct+'%')+'</strong></div>'+(pct==null?'':'<div class="meter goal-meter" role="meter" aria-label="Plan duration credited" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+pct+'"><i style="width:'+pct+'%"></i></div>')+'<p class="note">'+(t.plan.hours?n(t.plan.recorded)+' / '+n(t.plan.hours)+' planned hrs credited':'No elapsed plan data')+' · previous 28 completed days (TrainingPeaks · daily discipline credit)</p></div>'+
 '<div class="goal-sports">'+t.disciplines.map(d=>'<div><span>'+d.sport+'</span><strong>'+n(d.hours)+' h</strong><span class="sport-status '+d.kind+'">'+esc(d.label)+'</span></div>').join('')+'</div><p class="goal-explanation">'+esc(t.reason)+'</p>'+goalLink('Training details','Sessions, fitness, recovery and strength','training')+'</section>';
}
// V5.3: compact insights; full evidence lives on the detail pages.
let nativeReminderStatus=null;
const insightBadge=x=>badge({...x,kind:x.kind==='moderate'?'neutral':x.kind});
const signed=(v,d=1,unit='')=>v==null?'—':(Math.abs(v)<.5*10**(-d)?'':v>0?'+':'−')+n(Math.abs(v),d)+unit;
function recoveryCard(brief=false){
 const r=Progress.recovery(garminDays(),summaryWorkoutRows(),today());
 if(brief)return '<button type="button" class="insight-shortcut" data-go="garmin"><div><strong>Recovery</strong><small>'+esc(r.reason)+'</small></div>'+insightBadge(r)+'<span class="insight-chevron" aria-hidden="true">›</span></button>';
 const show=(s,v)=>v==null?'—':n(v,s.digits)+(s.unit?' '+s.unit:'');
 return '<section class="card goal-card insight-card"><div class="goal-card-heading"><h3>Recovery indicator</h3>'+insightBadge(r)+'</div><p>'+esc(r.reason)+'</p>'+
 '<div class="insight-signals">'+r.signals.map(s=>'<div class="insight-row"><div><strong>'+esc(s.label)+'</strong><small>'+esc(s.key==='duration'?'Last 7 completed days vs previous recorded weeks':'Last 3 days vs preceding 28 days')+'</small></div><div class="insight-measure"><strong>'+show(s,s.current)+'</strong><small>'+esc(s.usable?'Baseline '+show(s,s.baseline):'Insufficient baseline')+'</small>'+(s.flag?'<span class="sport-status caution">Review change</span>':'')+'</div></div>').join('')+'</div>'+
 (r.readiness?'<div class="insight-row"><div><strong>Garmin reported readiness</strong><small>'+esc(date(r.readiness.date))+'</small></div><strong>'+n(r.readiness.value,0)+'/100</strong></div>':'')+
 '<details><summary>How to interpret this</summary><p>Sleep and resting pulse compare your recent recorded averages to your own earlier baseline. The dashboard flags sleep at least 1 hour lower and resting pulse at least 5 bpm higher. Acute load (or recorded training hours when load is unavailable) is flagged at 30% above its own baseline. These are transparent review cues, not clinical thresholds, a readiness score, or a recommendation to change your training. Missing records are not treated as zero.</p></details></section>';
}
function weeklyReviewCard(t,w,r){
 const a=Progress.extendedReview({...state,workouts:coachPlanRows()},summaryWorkoutRows(),today()),c=a.current,p=a.prior;
 const metrics=[['Recorded training',c.hours,n(c.hours)+' h',signed(a.change.hours,1,' h')],['Recorded sessions',c.sessions,n(c.sessions,0),signed(a.change.sessions,0)],['Average weight',c.weight,n(c.weight)+' kg',signed(a.change.weight,1,' kg')],['Plan adherence',c.adherence,c.adherence==null?'—':n(c.adherence*100,0)+'%',signed(a.change.adherence==null?null:a.change.adherence*100,0,' pp')]];
 return '<section class="card goal-card insight-card weekly-review"><div class="goal-card-heading"><h3>Weekly review</h3><span class="note">7 completed days</span></div><p class="note">'+esc(date(c.start)+' – '+date(c.end))+'</p><div class="goal-pairs review-metrics">'+metrics.map(([label,value,display,change])=>'<div><span>'+esc(label)+'</span><strong>'+(value==null?'—':esc(display))+'</strong><small>'+esc(change==='—'?'No comparison':change+' vs prior')+'</small></div>').join('')+'</div>'+
 '<details><summary>Weekly breakdown &amp; focus</summary><p class="note">Previous period: '+esc(date(p.start)+' – '+date(p.end))+'</p>'+table(['Discipline','Recent hours','Prior hours'],c.sports.map((s,i)=>[s.sport,n(s.hours),n(p.sports[i].hours)]))+'<p class="note">Weight averages require at least 3 recorded days per period ('+c.weightCount+' and '+p.weightCount+' recorded). Plan adherence requires 3 planned daily discipline groups and caps credit by day and discipline. An absent record is not a zero; partial imports can limit comparisons.</p>'+table(['Recorded metric','Recent','Prior'],[['Planned hours',n(c.plannedHours),n(p.plannedHours)],['Hours credited',n(c.credited),n(p.credited)],['Complete nutrition days',c.completeDays+'/7',p.completeDays+'/7'],['Energy on complete days (kcal)',n(c.energy.value,0),n(p.energy.value,0)],['Protein on complete days (g)',n(c.protein.value,0),n(p.protein.value,0)],['Carbs on complete days (g)',n(c.carbs.value,0),n(p.carbs.value,0)],['Mean sleep (h)',n(c.sleep),n(p.sleep)],['Sleep records',c.sleepDays,p.sleepDays],['RENPHO mean body fat (%)',n(c.fat),n(p.fat)],['RENPHO body-fat readings',c.fatDays,p.fatDays],['Circuit 17 sessions (separate)',c.circuits,p.circuits],['Circuit elapsed minutes',n(c.circuitMinutes,0),n(p.circuitMinutes,0)]])+'<p class="note">Nutrition averages use complete logged days only; sleep and body fat use recorded measurements. Circuit minutes are not added to endurance totals.</p>'+weeklyFocus(t,w,r)+'</details></section>';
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
 return '<section class="card goal-card insight-card"><div class="goal-card-heading"><h3>Race estimate confidence</h3>'+insightBadge(e)+'</div><div class="insight-signals">'+e.legs.map(l=>'<div class="insight-row"><div><strong>'+esc(l.sport)+'</strong><small>'+esc(l.source)+' · '+l.available+' qualifying sessions</small></div><div class="insight-measure"><strong>'+ (l.age==null?'—':Math.round(l.coverage*100)+'% race distance')+'</strong><small>'+esc(l.age==null?'No qualifying session':l.age===0?'Selected today':l.age+' days since selected session')+'</small>'+insightBadge(l)+'</div></div>').join('')+'</div><details><summary>About confidence</summary><p>Evidence is limited if any leg has fewer than two qualifying recent sessions, its selected longest session covers less than a third of race distance, or it is over 28 days old. Stronger evidence requires at least three sessions, at least half the race distance and a selected session within 14 days for every leg. Otherwise coverage is moderate. These are evidence checks on recorded sessions, not probabilities, a prediction interval or a guarantee of your race time.</p></details></section>';
}
function reminderSummary(){
 const a=Progress.reminders(state,today(),nativeReminderStatus);
 return a.length?'<button type="button" class="reminder-shortcut" data-go="data"><span class="reminder-dot" aria-hidden="true"></span><span><strong>'+a.length+' data reminder'+(a.length===1?'':'s')+'</strong><small>'+esc(a[0].name+': '+a[0].message)+'</small></span><span class="insight-chevron" aria-hidden="true">›</span></button>':'';
}
function reminderDetails(){
 const a=Progress.reminders(state,today(),nativeReminderStatus);
 return '<section class="card goal-card insight-card"><div class="goal-card-heading"><h3>Smart reminders</h3><span class="goal-badge '+(a.length?'caution':'good')+'">'+(a.length?a.length+' to review':'No flagged gaps')+'</span></div>'+
 (a.length?a.map(x=>'<div class="insight-row"><div><strong>'+esc(x.name)+'</strong><small>'+esc(x.message)+'</small></div>'+(x.target!=='data'?button('View',x.target):'')+'</div>').join(''):'<p>No missing or stale records flagged by these checks.</p>')+
 '<p class="note">In-app reminders only. Diary completeness is separate from nutrition sync. Imports may be incomplete.</p></section>';
}
function refreshNativeReminders(snapshot){
 nativeReminderStatus=snapshot;
 const home=$('#reminderSummary'),data=$('#reminderDetails');
 if(home)home.innerHTML=reminderSummary();
 if(data)data.innerHTML=reminderDetails();const monitor=$('#syncMonitor');if(monitor)monitor.outerHTML=syncMonitorPanel();
}
function raceGoalCard(r){
 return '<section class="card goal-card race-home"><div class="goal-card-heading"><h3>Estimated race time</h3>'+raceConfidence(r,true)+'</div><div class="goal-primary">'+(r.finish==null?'—':'~ '+raceTime(r.finish,true))+'</div><p class="note">'+(r.finish==null?'Waiting for qualifying swim, bike and run data':'Extrapolated from longest qualifying sessions in 56 days')+'</p><div class="goal-sports race-times">'+r.legs.map(l=>'<div><span>'+l.sport+'</span><strong>'+(l.minutes==null?'—':raceTime(l.minutes,true))+'</strong><span class="note">'+(l.minutes==null?'No data':l.limited?'Limited evidence':esc(l.source))+'</span></div>').join('')+'</div><p class="note">Includes '+r.transition+' min transitions. Not a finish prediction; race-day conditions and fatigue can change the result.</p>'+goalLink('Race estimate details','Source sessions, assumptions and optional goals','race')+'</section>';
}
function weeklyFocus(t,w,r){
 const items=[];
 if(t.kind==='neutral')items.push('Import current TrainingPeaks workouts and planned sessions to assess training.');
 else if(t.kind==='good')items.push('Logged training is aligned with the plan. Continue to follow your schedule and recovery needs.');
 else items.push('Check any missing workout records and discuss plan adjustments rather than making up missed hours.');
 if(w.kind==='neutral')items.push('Log regular comparable weigh-ins to reveal a reliable trend.');
 else if(w.kind==='good')items.push('Weight trend is aligned with your stated goal. Keep fuelling training and recovery.');
 else items.push(w.reason+' Avoid reacting to short-term fluctuations.');
 if(r.finish==null||r.limited)items.push('Race time is based on limited or missing endurance records; interpret with care.');
 return '<section class="card goal-card weekly-focus"><div class="goal-card-heading"><h3>This week’s focus</h3></div><ul>'+items.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul></section>';
}
// V5.4 — visual overview; only read existing records and explicitly configured targets.
function activityStrip(){
 const end=C.day(today()),rows=recent(summaryWorkoutRows().filter(x=>actual(x)&&x.type!=='Day Off'),7);
 const values=Array.from({length:7},(_,i)=>{
  const day=C.fromDay(end-6+i),a=rows.filter(x=>x.date===day);
  const strength=(state.circuitSessions||[]).filter(h=>Circuit17.dayKey(h.at)===day&&h.entries.some(e=>e.done)).length;return {day,h:a.length?sum(a,'hours'):null,strength};
 });
 const peak=Math.max(1,...values.map(v=>v.h??0));
 return '<section class="card activity-strip"><div class="goal-card-heading"><h3>Training week</h3><span class="note">Last 7 days · recorded hours</span></div><div class="activity-days">'+values.map((v,i)=>{
  const d=new Date(v.day+'T00:00:00Z'),lbl=d.toLocaleDateString('en-AU',{weekday:'short',timeZone:'UTC'}),amount=v.h==null?'—':n(v.h,1)+'h';
  return '<div class="activity-day'+(i===6?' current':'')+'" aria-label="'+esc(date(v.day)+': '+(v.h==null?'No recorded activity':n(v.h,1)+' imported hours')+(v.strength?' · '+v.strength+' Circuit 17 sessions':''))+'"><span>'+esc(lbl)+'</span><strong>'+d.getUTCDate()+'</strong><div class="activity-day-track" aria-hidden="true">'+(v.h==null?'':'<i style="height:'+Math.max(8,100*v.h/peak)+'%"></i>')+'</div><small>'+amount+'</small>'+(v.strength?'<span class="c17-day-mark">C17 ×'+v.strength+'</span>':'<span class="c17-day-mark empty-mark">·</span>')+'</div>';
 }).join('')+'</div><p class="note">Dash = no imported activity, not confirmed rest. C17 marks completed strength sessions separately.</p></section>';
}
function nutritionHome(){
 const a=last(state.nutrition.filter(x=>x.date<=today())),t=state.targets,ratio=a?.kcal!=null&&t.kcal>0?Math.min(100,100*a.kcal/t.kcal):null;
 const meter=(key,label,color)=>{
  const v=a?.[key],target=t[key],pct=v!=null&&target>0?Math.min(100,100*v/target):null;
  return '<div class="macro-row"><div class="row"><span>'+label+'</span><strong>'+n(v,0)+' g'+(target>0?' <small>/ '+n(target,0)+' g</small>':'')+'</strong></div><div class="macro-track" aria-hidden="true">'+(pct==null?'':'<i style="width:'+pct+'%;background:'+color+'"></i>')+'</div></div>';
 };
 return '<section class="card goal-card nutrition-home"><div class="goal-card-heading"><h3>Nutrition</h3><span class="goal-badge '+(a?.complete?'good':'neutral')+'">'+(a?a.complete?'Complete log':'Incomplete log':'No log')+'</span></div>'+
 '<div class="nutrition-summary"><div class="progress-disc" style="--progress:'+(ratio??0)+'%;--disc-color:var(--accent)" role="img" aria-label="'+esc(a?.kcal==null?'No energy logged':n(a.kcal,0)+' kcal logged')+'"><div><strong>'+n(a?.kcal,0)+'</strong><small>kcal</small></div></div><div><strong class="summary-label">Energy logged</strong><p class="note">'+(a?esc(date(a.date)):'No Cronometer record')+'</p><p class="note">'+(t.kcal>0?'Your target: '+n(t.kcal,0)+' kcal':'No energy target set')+'</p>'+(a?.water!=null?'<p class="water-value">Logged water <strong>'+n(a.water/1000,2)+' L</strong></p>':'')+'</div></div>'+
 '<div class="macro-list">'+meter('protein','Protein','var(--accent)')+meter('carbs','Carbs','var(--blue)')+meter('fat','Fat','var(--orange)')+'</div><p class="note">Bars compare logged values with your own targets when set. Incomplete diaries may underreport intake.</p>'+goalLink('Nutrition details','Cronometer logs, hydration and targets','nutrition')+'</section>';
}
function overviewRecovery(){
 const rows=garminDays(),r=Progress.recovery(rows,summaryWorkoutRows(),today()),metrics=[['sleepHours','Sleep','h',1,'var(--blue)'],['restingHr','Resting HR','bpm',0,'var(--orange)'],['hrv','Overnight HRV','ms',0,'var(--accent)'],['readiness','Garmin readiness','/100',0,'var(--violet)']];
 return '<section class="card goal-card recovery-home"><div class="goal-card-heading"><h3>Recovery</h3>'+insightBadge(r)+'</div><div class="recovery-metrics">'+metrics.map(([k,l,u,d,c])=>{
  const a=last(rows.filter(x=>Number.isFinite(x[k])));
  return '<div class="recovery-metric" style="--metric:'+c+'"><span>'+l+'</span><strong>'+n(a?.[k],d)+' <small>'+u+'</small></strong><small>'+ (a?esc(date(a.date)):'Not recorded')+'</small></div>';
 }).join('')+'</div><p class="goal-explanation">'+esc(r.reason)+'</p>'+goalLink('Recovery details','Garmin trends and personal baseline','garmin')+'</section>';
}
// V6 plan-first home and calendar. No remote credentials or invented sessions.
let planOffset=0;
function coachEvidence(){const rows=summaryWorkoutRows(),end=today();return Coach.readiness(state,rows,end,Progress.recovery(garminDays(),rows,end))}
function planSession(e){
 return '<div class="plan-session"><div><strong>'+esc(e.title||e.type)+'</strong><small>'+esc(e.type)+(e.planned>0?' · '+n(e.planned*60,0)+' min':'')+(e.plannedDistance>0?' · '+n(e.plannedDistance/1000,1)+' km':'')+'</small></div>'+(e.description||e.coachComments?'<details><summary>Workout instructions</summary>'+(e.description?'<p class="workout-note">'+esc(e.description)+'</p>':'')+(e.coachComments?'<p class="workout-note"><strong>Coach notes</strong> '+esc(e.coachComments)+'</p>':'')+'</details>':'')+'</div>'
}
function planCoverageText(){
 const c=Coach.coverage(state,today());return c.through?'Plan records through '+date(c.through)+(c.latest?' · snapshot imported '+date(c.latest.slice(0,10)):' · from workouts CSV'):'No current or upcoming plan records imported';
}
function coachHome(){
 const rows=summaryWorkoutRows(),r=coachEvidence(),a=Coach.todayAdvice(state,rows,today(),r),d=a.today;
 return '<section class="card coach-today"><div class="goal-card-heading"><h3>Today · TrainingPeaks plan</h3>'+button('Calendar','plan')+'</div><p class="note">'+esc(planCoverageText())+'</p>'+
 (d.entries.length?d.entries.map(planSession).join(''):empty(d.known?'No session listed in imported plan':'Import your upcoming plan to see today’s sessions'))+
 (d.completed.length?'<p class="note">'+d.completed.length+' recorded activities · '+n(d.completed.reduce((v,w)=>v+w.hours,0)*60,0)+' min (not exact session matching)</p>':'')+
 '<div class="coach-readiness"><div><span class="label">Daily recovery</span><h3>'+esc(r.label)+'</h3><p class="note">'+esc(r.reason)+'</p></div>'+(r.score==null?'<span class="goal-badge neutral">No current Garmin score</span>':'<div class="coach-score"><strong>'+n(r.score,0)+'</strong><small>Garmin / 100</small></div>')+'</div>'+
 nutritionPlanContext(a)+'<h3>Daily performance advisor</h3><ul class="coach-list">'+a.items.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>'+button('Recovery details','garmin')+'<p class="note">Your TrainingPeaks plan remains unchanged. Review cues are not a medical assessment or clearance to train.</p></section>';
}
function nutritionPlanContext(a){
 const d=state.nutrition.find(x=>x.date===today()),complete=d?.complete,carb=complete&&d.carbs!=null?n(d.carbs,0)+' g':'—',energy=complete&&d.kcal!=null?n(d.kcal,0)+' kcal':'—';
 return '<details><summary>Fuelling context</summary><div class="coach-metrics"><div><span class="label">Planned endurance</span><strong>'+n(a.hours>0?a.hours*60:null,0)+' min</strong></div><div><span class="label">Complete diary carbs</span><strong>'+carb+'</strong></div><div><span class="label">Complete diary energy</span><strong>'+energy+'</strong></div></div><p class="note">'+(state.targets.carbs>0?'Your configured daily carbohydrate target: '+n(state.targets.carbs,0)+' g. ':'No personal carbohydrate target configured. ')+(complete?'Review fuel needs for the planned sessions; the diary total is not a measure of workout fuelling.':'Incomplete diary is not evidence of insufficient intake.')+'</p>'+button('Nutrition details','nutrition')+'</details>';
}
function planWeekCard(compact=false){
 const end=today(),start=C.fromDay(C.day(C.week(end))+(compact?0:planOffset)*7),last=C.fromDay(C.day(start)+6),p=Coach.compliance(state,summaryWorkoutRows(),start,last,end);
 const progress=p.ratio===null?'—':Math.round(p.ratio*100)+'%';
 return '<section class="card plan-calendar"><div class="goal-card-heading"><h3>TrainingPeaks · '+esc(date(start))+' – '+esc(date(last))+'</h3>'+(compact?button('Full calendar','plan'):'')+'</div>'+
 (compact?'':'<div class="c17-actions"><button class="subtle" id="planPrev">‹ Previous week</button><button class="subtle" id="planToday">This week</button><button class="subtle" id="planNext">Next week ›</button></div>')+
 '<div class="coach-metrics"><div><span class="label">Planned this week</span><strong>'+n(p.days.reduce((s,d)=>s+(d.hours||0),0)||null,1)+' h</strong></div><div><span class="label">Elapsed plan credit</span><strong>'+progress+'</strong></div><div><span class="label">Plan days known</span><strong>'+p.days.filter(d=>d.known).length+'/7</strong></div></div>'+
 '<p class="note">'+(p.goal>0?n(p.credited,1)+' of '+n(p.goal,1)+' planned hours credited through yesterday · ':'No elapsed duration-based plan credit · ')+'Plan credit capped per day and discipline, not exact session matching.</p>'+
 p.days.map(d=>'<div class="plan-day'+(d.date===end?' plan-today':'')+'"><div class="plan-date"><strong>'+esc(new Date(d.date+'T00:00:00Z').toLocaleDateString('en-AU',{weekday:'short',timeZone:'UTC'}))+'</strong><small>'+esc(date(d.date))+'</small></div><div class="plan-day-content">'+
 (d.entries.length?d.entries.map(planSession).join(''):'<p class="note">'+(d.known?'No session listed':'Plan not imported')+'</p>')+
 (d.date<=end?d.groups.filter(g=>g.hours>0||g.goal>0).map(g=>'<div class="plan-actual"><span>'+esc(g.type)+'</span><span>'+ (g.hours>0?n(g.hours*60,0)+' min logged':'No actual recorded')+(g.goal>0?' / '+n(g.goal*60,0)+' min planned':'')+'</span></div>').join(''):'')+
 (d.strength.length?'<p class="note">Circuit 17: '+d.strength.length+' recorded session'+(d.strength.length===1?'':'s')+' (separate strength log)</p>':'')+'</div></div>').join('')+
 '<p class="note">Future entries are planned only. Rest is shown only if explicitly recorded. Missing activities may reflect incomplete imports. '+esc(planCoverageText())+'.</p>'+(compact?'':button('Import or refresh plan','data'))+'</section>';
}
function planPage(){return '<h2>Training calendar</h2>'+planWeekCard()+planImportPanel()}
function planImportPanel(){
 const start=today(),end=C.fromDay(C.day(start)+13);
 return '<section class="card" id="planImportPanel"><h3>Import upcoming TrainingPeaks plan</h3><p class="note">Use a CSV with WorkoutDay, WorkoutType, Title, PlannedDuration (hours), PlannedDistanceInMeters, and optional WorkoutDescription or CoachComments. Use a calendar export containing these fields or copy your plan into the template. No TrainingPeaks login/API access is connected.</p><p>'+esc(planCoverageText())+'</p><button type="button" class="subtle" id="planTemplate">Download blank plan CSV template</button><form id="planImport"><div class="fields"><label>Replace plan from<input type="date" name="start" value="'+start+'" required></label><label>Through<input type="date" name="end" value="'+end+'" required></label></div><label>Plan CSV<input type="file" id="planFile" name="file" accept=".csv,text/csv"></label><label>Or paste CSV text<textarea name="csv" rows="4" placeholder="WorkoutDay,WorkoutType,Title,PlannedDuration,PlannedDistanceInMeters"></textarea></label><p class="note">Import only the full schedule for the chosen date range. Existing planned entries in that range will be replaced, including dates with no sessions. Actual activities, nutrition, body composition and recorded strength history are untouched. Import completed workouts separately.</p><button type="submit">Review and import plan</button></form></section>';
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
  if(save(next)){toast('TrainingPeaks plan refreshed');go('plan')}
 }catch(err){toast('Plan not imported: '+err.message)}
}
function raceRangeCard(r){
 const rows=Coach.raceRange(r,summaryWorkoutRows(),today());
 return '<section class="card"><h3>Recent-session pace scenarios</h3>'+table(['Leg','Illustrative time range','Qualifying sessions'],rows.map(x=>[x.sport,x.min==null?'Insufficient data':raceTime(x.min,true)+' – '+raceTime(x.max,true),x.count]))+'<p class="note">Range is the fastest to slowest full-distance extrapolation of recorded sessions covering at least a third of their race leg over 56 days. This is variation in training pace, not a race prediction or statistical confidence interval. The primary estimate still uses the longest qualifying session.</p></section>';
}
function overview(){
 const {t,w,o,r}=goalSummary(),days=Math.max(0,C.day('2027-06-13')-C.day(today()));
 return '<div class="home-date"><span>'+esc(new Date(today()+'T00:00:00Z').toLocaleDateString('en-AU',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'}))+'</span><button type="button" class="subtle" data-go="data">Manage data</button></div>'+
 '<div class="overview-top"><section class="hero goal-hero"><div><span class="eyebrow">IRONMAN CAIRNS · 13 JUN 2027</span><h2>'+esc(o.label)+'</h2><p>'+esc(o.reason)+'</p><div class="hero-meta"><span>Goal progress, not a race-readiness score</span></div></div><div class="count"><strong>'+days+'</strong><small>days to go</small></div></section>'+
 activityStrip()+'</div>'+coachHome()+'<button type="button" class="insight-shortcut c17-home-link" data-go="strength"><div><strong>Circuit 17</strong><small>'+C.circuitSummary(state.circuitSessions||[],today(),7).sessions+' sessions · '+Math.round(C.circuitSummary(state.circuitSessions||[],today(),7).seconds/60)+' min in the last 7 days'+(state.circuitDraft?' · workout in progress':'')+'</small></div><span class="insight-chevron" aria-hidden="true">›</span></button><div id="reminderSummary">'+reminderSummary()+'</div><div class="overview-intro"><h2>At a glance</h2><span class="note">Your latest records</span></div><div class="goal-grid">'+trainingGoalCard(t)+weightGoalCard(w)+raceGoalCard(r)+overviewRecovery()+nutritionHome()+advisorCard(r)+weeklyReviewCard(t,w,r)+'</div>'+
 '<details class="goal-more"><summary>Data freshness &amp; other details</summary>'+freshnessPanel()+sectionLinks([['Trends','Training volume and rolling weight graph','trends'],['Performance','Pace, FTP, thresholds','performance'],['Garmin','Recovery and wellness','garmin'],['Nutrition','Cronometer and macro trends','nutrition'],['Strength','Circuit 17 sessions','strength']])+'</details>';
}
function race(){const r=goalSummary().r;return '<h2>Race estimate</h2>'+raceConfidence(r)+raceReadiness()+enduranceCard(r)+raceRangeCard(r)}
function strength(){return Circuit17.view(state,C,today())+'<section class="card c17-migration"><h3>Previous Circuit 17 history</h3><p class="note">Workouts already synced to this dashboard appear here automatically. If you still have unsynced workouts in the old app, export its history CSV and import it once.</p>'+circuitImportButton()+'</section>'}
function trends(){return '<h2>Training &amp; weight trends</h2>'+overviewTrends()}
function trainingDetail(){return planWeekCard(true)+sectionLinks([['Performance','Pace, FTP and thresholds','performance'],['Race estimate','Estimated splits and source sessions','race'],['Recovery','Garmin wellness and activity','garmin'],['Strength','Circuit 17 workouts','strength']])+training()}
function bodyDetail(){const w=Progress.weight(weightRecords(),today());return '<h2>Weight &amp; body composition</h2>'+weightGoalCard(w,false)+renphoPanel()+sectionLinks([['Nutrition','Cronometer logs, energy and macros','nutrition']])}
function dataDetail(){return '<div id="reminderDetails">'+reminderDetails()+'</div>'+freshnessPanel(false)+data()}
function subPageBack(p){
 const to=p==='nutrition'?'body':'training';
 return ['performance','garmin','nutrition','race','trends','plan'].includes(p)?'<button type="button" class="subtle goal-back" data-go="'+to+'">‹ '+(to==='body'?'Body':'Training')+'</button>':'';
}
function navPage(p){return ['performance','garmin','race','trends','plan'].includes(p)?'training':p==='nutrition'?'body':p}
function goalChart(){
 if(!$('#goalWeightChart'))return;
 const rows=weightRecords().filter(x=>x.date<=today()&&C.day(x.date)>C.day(today())-28);
 const rolling=C.rollingWeights(weightRecords().filter(x=>x.date<=today())).filter(x=>rows.some(r=>r.date===x.date));
 draw('goalWeightChart',[{color:'#6542c8',points:rows.map(x=>({x:C.day(x.date),y:x.kg}))},{color:'#426bb6',points:rolling.map(x=>({x:C.day(x.date),y:x.kg}))}]);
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
 const planPct=plan.ratio==null?null:Math.round(plan.ratio*100),onPlan=plan.assessable&&plan.ratio>=.85;
 const planStatus=!plan.assessable?'Not enough plan data':onPlan?'On track with logged plan':'Below logged plan';
 const planClass=!plan.assessable?'neutral':onPlan?'good':'caution';
 const planDetail=plan.hours? n(plan.recorded)+' of '+n(plan.hours)+' planned hours credited · '+plan.matched+' of '+plan.sessions+' daily discipline groups with recorded time':'Import planned and completed workouts to compare.';
 const overall=result.finish===null?'Waiting for all 3 disciplines':result.target==null?'Set your finish goal to compare':result.limited?'Limited data for goal comparison':Math.abs(result.finish-result.target)<5?'Near finish goal pace':result.finish<result.target?'Within finish goal at recorded pace':'Slower than finish goal at recorded pace';
 const overallClass=result.finish===null||result.target===null||result.limited?'neutral':result.finish<=result.target+5?'good':'caution';
 const colors={Swim:'#426bb6',Bike:'#6542c8',Run:'#6542c8'};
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
function overviewTrends(){
 const weeks=selectedWeeks(8),todayRows=recent(summaryWorkoutRows().filter(actual),7),weights=weightRecords().filter(r=>r.date<=today()),latest=last(weights);
 const colors=['#426bb6','#9977e4','#6542c8','#aaa4b9'];
 const labels=['Swim','Bike','Run','Other'];
 const total=weeks.flatMap(w=>w.rows.filter(actual));
 const bySport=labels.slice(0,3).map((t,i)=>{const a=todayRows.filter(w=>w.type===t);return '<div style="--sport:'+colors[i]+'"><small>'+t+'</small><strong>'+ (a.length?n(sum(a,'hours'),1)+' h':'—')+'</strong></div>'}).join('');
 return '<div class="overview-panels"><section class="card overview-panel"><div class="panel-top"><div><h3>Training volume</h3><div class="panel-value">'+(total.length?n(sum(total,'hours'),1):'—')+' <small>h</small></div></div><div class="note">8 calendar weeks<br>Recorded sessions</div></div><canvas id="overviewVolume" class="chart" role="img" aria-label="Weekly actual training duration, stacked by discipline"></canvas><div class="legend">'+labels.map((t,i)=>legend(colors[i],t)).join('')+'</div><div class="discipline-stats" aria-label="Last seven days by discipline">'+bySport+'</div><div class="note">Discipline totals above: last 7 days</div>'+button('Open training','training')+'</section>'+
 '<section class="card overview-panel"><div class="panel-top"><div><h3>Weight trend</h3><div class="panel-value">'+n(latest?.kg)+' <small>kg</small></div></div><div class="note">'+(latest?esc(date(latest.date)):'No weigh-in')+'<br>Recorded measurements</div></div><canvas id="overviewWeight" class="chart" role="img" aria-label="Measured weight history in kilograms"></canvas><div class="legend">'+legend('#6542c8','Measured weight')+legend('#426bb6','7-day rolling average')+'</div><p class="note">Rolling average uses recorded measurements in the previous seven calendar days, including the measurement date.</p>'+button('Open body tracking','body')+'</section></div>'
}
function overviewCharts(){
 const canvas=document.getElementById('overviewVolume');
 if(canvas){
  const weeks=selectedWeeks(8),colors=['#426bb6','#9977e4','#6542c8','#aaa4b9'];
  const vals=weeks.map(w=>{const a=w.rows.filter(actual);return {x:w.x,v:['Swim','Bike','Run','Other'].map(t=>sum(a.filter(x=>t==='Other'?!['Swim','Bike','Run'].includes(x.type):x.type===t),'hours')),has:a.length>0}});
  const rect=canvas.getBoundingClientRect(),w=Math.max(220,rect.width),h=Math.max(145,rect.height),dpr=devicePixelRatio||1;
  canvas.width=w*dpr;canvas.height=h*dpr;const ctx=canvas.getContext('2d');ctx.scale(dpr,dpr);
  ctx.font='11px system-ui';ctx.fillStyle='#66637b';
  if(!vals.some(v=>v.has)){ctx.textAlign='center';ctx.fillText('No recorded data in this period',w/2,h/2)}
  else{
   const l=32,r=w-6,t=12,b=h-24,max=Math.max(1,Math.ceil(Math.max(...vals.map(x=>x.v.reduce((a,v)=>a+v,0)))/4)*4),slot=(r-l)/vals.length;
   const y=v=>b-v/max*(b-t);ctx.textAlign='right';
   for(let i=0;i<=4;i++){let v=max*i/4,py=y(v);ctx.strokeStyle='#e3e1ed';ctx.beginPath();ctx.moveTo(l,py);ctx.lineTo(r,py);ctx.stroke();ctx.fillStyle='#66637b';ctx.fillText(n(v,0),l-5,py+4)}
   vals.forEach((v,i)=>{let total=0,bw=Math.min(44,slot*.65),x=l+slot*(i+.5)-bw/2;
    if(v.has)v.v.forEach((n,j)=>{if(n>0){ctx.fillStyle=colors[j];ctx.fillRect(x,y(total+n),bw,y(total)-y(total+n));total+=n}});
    if(i%2===0||i===vals.length-1){ctx.textAlign='center';ctx.fillStyle='#66637b';ctx.fillText(C.fromDay(v.x).slice(5).replace('-','/'),x+bw/2,h-6)}
   });
  }
 }
 const weights=weightRecords().filter(r=>r.date<=today()),line=(rows,color)=>({color,points:rows.map(r=>({x:C.day(r.date),y:r.kg}))});
 draw('overviewWeight',[line(weights,'#6542c8'),line(C.rollingWeights(weights),'#426bb6')]);
}
function trainingHistory(rows,first){
 const x=rows.map(w=>({date:w.date,cells:[date(w.date),w.type+(w.title&&w.title!==w.type?' · '+w.title:''),n(w.hours,2),n(w.planned,2),w.distance===null?'—':n(w.distance/1000),n(w.tss,0),actual(w)?(w.intensity>1.2?'Actual · IF check':'Actual'):w.type==='Day Off'?'Planned rest':w.planSnapshot?'Plan only · see calendar':'No actual']}));
 for(const h of state.circuitSessions||[]){
  const day=Circuit17.dayKey(h.at);if(day<first||day>today())continue;
  const done=h.entries.filter(e=>e.done).length;
  x.push({date:day,cells:[date(day),'Circuit 17 · Strength',n(h.seconds/3600,2)+' elapsed','—','—','—',done+'/'+(h.planned??h.entries.length)+' movements done · separate log']});
 }
 return x.sort((a,b)=>b.date.localeCompare(a.date)).map(v=>v.cells);
}
function training(){let first=C.fromDay(C.day(C.week(today()))-(trainingRange-1)*7),rows=trainingDisplayRows().filter(x=>x.date>=first&&x.date<=today()),a=rows.filter(actual),p=rows.filter(planned),counts=['Swim','Bike','Run'].map(t=>({t,h:sum(a.filter(x=>x.type===t),'hours')}));return '<div class="row"><h2>Training</h2><select id="range" aria-label="Training period" style="width:auto"><option value="4">4 weeks</option><option value="12">12 weeks</option><option value="26">26 weeks</option><option value="52">52 weeks</option></select></div><div class="grid">'+card('Logged duration',a.length?n(sum(a,'hours')):'—','h',a.length+' actual sessions')+card('Planned duration',p.length?n(sum(p,'planned')):'—','h',p.length+' sessions with plan')+counts.map(x=>card(x.t,a.some(w=>w.type===x.t)?n(x.h):'—','h','Recorded duration')).join('')+card('Distance',a.some(w=>w.distance!==null)?n(sum(a,'distance')/1000):'—','km','Combined disciplines')+chart('trainingChart','Weekly training volume',legend('#6542c8','Actual')+legend('#426bb6','Planned'))+'</div><div class="status">Planned workouts are not completed workouts. TSS and IF are imported as reported, not interpreted as validated fitness metrics; values above 1.2 IF warrant checking zones.</div>'+trainingV3(rows)+circuitSection()+'<h2>Session history</h2><div class="card">'+table(['Date','Session','Actual h','Plan h','km','TSS','Status'],trainingHistory(rows,first))+'<p class="note">Circuit 17 records use the same database and appear here alongside imported sessions. Circuit elapsed time is not added to imported duration totals, since the same strength workout may be present in Garmin or TrainingPeaks.</p></div>'+workoutDetails(rows)}
function nutrition(){let a=last(state.nutrition),full=recent(state.nutrition.filter(x=>x.complete),7),fields=[['kcal','Energy','kcal'],['protein','Protein','g'],['carbs','Carbohydrate','g'],['fat','Fat','g']];return '<h2>Nutrition</h2><div class="card"><div class="row"><h3>'+ (a?date(a.date):'No food log')+'</h3><span class="tag '+(a?.complete?'':'warn')+'">'+(a?a.complete?'Complete':'Incomplete log':'Missing')+'</span></div><p>'+ (a?.complete?'Reported intake for this day.':'Partial or absent logs cannot establish your usual intake.')+'</p></div><div class="grid" style="margin-top:12px">'+fields.map(([k,l,u])=>{let t=state.targets[k],v=a?.[k];return '<div class="card"><div class="label">'+l+'</div><div class="value">'+n(v,0)+' <small>'+u+'</small></div><div class="note">'+(t?'Target '+n(t,0)+' '+u:'Target not set')+'</div>'+(t&&v!=null?'<div class="meter"><i style="width:'+Math.min(100,100*v/t)+'%"></i></div>':'')+'</div>'}).join('')+card('7-day complete-log average',full.some(x=>x.kcal!==null)?n(sum(full.filter(x=>x.kcal!==null),'kcal')/full.filter(x=>x.kcal!==null).length,0):'—','kcal',full.length+' of 7 days complete','half')+chart('nutritionChart','Daily energy intake',legend('#6542c8','Complete')+legend('#a95c25','Incomplete'))+'</div><h2>Daily nutrition targets</h2><div class="card"><form id="targets"><div class="fields">'+fields.map(([k,l,u])=>'<label>'+l+' ('+u+')<input type="number" min="1" step="1" name="'+k+'" value="'+esc(state.targets[k])+'" placeholder="Not set"></label>').join('')+'</div><button>Save targets</button></form><p class="note">Enter your own training-aware targets from your nutrition plan or sports dietitian. No calorie deficit is prescribed.</p></div>'+nutritionV3()+'<h2>Daily logs</h2><div class="card">'+table(['Date','kcal','Protein g','Carbs g','Fat g','Status'],sorted(state.nutrition).reverse().map(x=>[date(x.date),n(x.kcal,0),n(x.protein,0),n(x.carbs,0),n(x.fat,0),x.complete?'Complete':'Incomplete']))+'</div>'}
function renphoPanel(){
 const m=Progress.composition(state,today()),w=m.latestWeight,f=m.latestFat,p=m.latestPair;
 const metric=(label,v,unit,note)=>card(label,n(v),unit,note);
 const averages=m.averages.map(a=>'<div><span>'+a.days+'-day mean weight · '+a.weight.count+' readings</span><strong>'+n(a.weight.value)+' kg</strong></div><div><span>'+a.days+'-day mean body fat · '+a.fat.count+' readings</span><strong>'+n(a.fat.value)+'%</strong></div>').join('');
 const history=new Map();for(const r of m.weights)history.set(r.date,{kg:r.kg});for(const r of m.fats)history.set(r.date,{...history.get(r.date),fat:r.fat});
 return '<h2>RENPHO · home scale</h2><div class="card"><div class="goal-card-heading"><h3>Latest home measurements</h3><span class="tag">'+(w||f?'Health Connect':'Awaiting sync')+'</span></div><div class="goal-pairs" style="margin:12px 0"><div><span>Weight · '+(w?date(w.date):'not recorded')+'</span><strong>'+n(w?.kg)+' kg</strong></div><div><span>Body fat · '+(f?date(f.date):'not recorded')+'</span><strong>'+n(f?.fat)+'%</strong></div></div><div class="goal-pairs">'+averages+'</div><p class="note">RENPHO is the only active body-composition source. Averages use available measurements, not missing days.</p>'+(!w||!f?'<p class="note">Open Data → Manage permissions, allow Weight and Body fat, then Sync now.</p>':'')+'</div><div class="grid">'+metric('Estimated fat mass',p?.fatMass,'kg',p?'Same-day weight & body fat · '+date(p.date):'Requires both readings on the same date')+metric('Estimated lean mass',p?.leanMass,'kg',p?'Same-day estimate · '+date(p.date):'Requires both readings on the same date')+chart('rollingWeight','RENPHO weight · kg',legend('#6542c8','Measured')+legend('#426bb6','7-day average'))+chart('renphoFatChart','RENPHO body fat · %',legend('#6542c8','Measured')+legend('#426bb6','7-day average'))+chart('renphoMassChart','Estimated composition · kg',legend('#6542c8','Lean mass')+legend('#a95c25','Fat mass'))+'</div><p class="note">Lean mass includes water, bone and other fat-free tissue, not just muscle. Scale estimates vary with conditions; look at longer trends rather than individual readings.</p><section class="card"><details><summary>RENPHO measurement history</summary>'+table(['Date','Weight kg','Body fat %'],[...history].sort((a,b)=>b[0].localeCompare(a[0])).map(([d,r])=>[date(d),n(r.kg),n(r.fat)]))+'</details></section>';
}
function data(){return '<h2>Import & backup</h2><div class="stack"><div class="card"><h3>Garmin Connect</h3><p>Import Garmin recovery metrics and activity exports from the Garmin tab.</p>'+button('Manage Garmin data','garmin')+'</div>'+syncMonitorPanel()+backupPanel()+'<div class="card"><h3>Circuit 17 strength history</h3><p>In Circuit 17, choose History → Sync to dashboard. If direct sync is unavailable, export the workout history CSV and import it here. Sessions are matched by their recorded timestamp.</p>'+circuitImportButton()+'</div><div class="card"><h3>Restore baseline or backup</h3><p>Select your private baseline JSON on first use, or restore a previously exported backup. Restore replaces the current dataset, after confirmation.</p><label class="filebutton" style="margin-top:12px">Choose backup JSON<input type="file" id="restore" accept=".json,application/json" hidden></label><button id="backup" class="subtle" style="width:100%;margin-top:10px">Export backup JSON</button></div><div class="card"><h3>TrainingPeaks completed workouts &amp; plan</h3><p>Export workouts.csv and select it here. For upcoming schedule refreshes, use the separate TrainingPeaks plan import below. Exact repeats are deduplicated; single matching planned sessions can be updated with actuals. Ambiguous same-day sessions are retained and flagged. Re-import your old CSV once to enrich existing workouts with V3 cadence, zones, effort and comments.</p><label class="filebutton" style="margin-top:12px">Import workouts.csv<input type="file" id="workouts" accept=".csv,text/csv" hidden></label></div>'+planImportPanel()+'<div class="card"><h3>Weekly Cronometer import</h3><p>Export dailysummary.csv. Records merge by date; a complete day is not overwritten by an incomplete day. New complete exports update prior values. Re-import older CSVs to add V3 hydration and micronutrient fields.</p><label class="filebutton" style="margin-top:12px">Import dailysummary.csv<input type="file" id="nutrition" accept=".csv,text/csv" hidden></label></div><div class="card"><h3>Storage & installation</h3><p>Your data lives in this browser on this device. No uploads, accounts or tracking services. Clearing browser data or switching devices/origins can lose access; export backups regularly.</p><p>Android/Chrome: use Install or browser menu → Add to Home screen. iPhone/Safari: Share → Add to Home Screen. Visit once while online over HTTPS before going offline.</p><button id="persist" class="subtle" style="margin-top:12px">Request persistent storage</button><p id="storageStatus" class="note"></p></div><div class="card"><h3>Import history</h3>'+table(['File','Imported','Result'],state.imports.slice().reverse().map(x=>[x.name,x.at.slice(0,10),x.message]))+'</div><div class="card"><h3>Reset device data</h3><p>Export a backup first. This deletes only data on this origin/device.</p><button class="danger" id="reset" style="margin-top:12px">Clear dashboard data</button></div></div>'}
const pace=C.formatPace;
function currentBench(k){return C.latestBenchmark(state.benchmarks,k,today())}
function benchmarkCard(k,label,unit,isPace=false){let b=currentBench(k);return card(label,b?(isPace?pace(b[k]):n(b[k],0)):'—',unit,b?'Manual · '+date(b.date):'Not entered')}
function recentPerformance(){let rows=recent(summaryWorkoutRows(),28),run=C.performance(rows,'Run'),bike=C.performance(rows,'Bike'),swim=C.performance(rows,'Swim');return {run,bike,swim}}
function performancePreview(){let {run,bike,swim}=recentPerformance(),ftp=currentBench('ftp');return '<h2>Performance · last 28 days</h2><div class="grid">'+card('Run average pace',pace(run.pace),'/km',run.paceCount+' sessions with distance')+card('Bike average power',n(bike.power,0),'W',bike.powerCount+' sessions with power')+card('Swim average pace',pace(swim.pace),'/100m',swim.paceCount+' sessions with distance')+card('Latest bike FTP',ftp?n(ftp.ftp,0):'—','W',ftp?'Manual · '+date(ftp.date):'Not entered')+'</div><div style="margin-top:12px">'+button('View performance & thresholds','performance')+'</div>'}
function performance(){
let {run,bike,swim}=recentPerformance(),ftp=currentBench('ftp'),weight=last(weightRecords().filter(x=>x.date<=today())),weeks=C.performanceWeeks(summaryWorkoutRows(),today(),performanceRange),bench=state.benchmarks.filter(x=>x.date<=today()),ratio=ftp&&weight?ftp.ftp/weight.kg:null,latest=last(summaryWorkoutRows().filter(x=>actual(x)&&x.date<=today()&&['Run','Bike','Swim'].includes(x.type)));
const pcard=(title,val,unit,count,total)=>card(title,val,unit,count+' of '+total+' sessions with data');
let history=weeks.slice().reverse().filter(w=>w.Run.sessions+w.Bike.sessions+w.Swim.sessions);
return '<h2>Performance</h2>'+personalBests()+'<p>Calculated from completed TrainingPeaks and Garmin workouts. Latest activity: '+esc(latest?date(latest.date):'No data')+'.</p><h2>Last 28 days</h2><div class="grid">'+pcard('Run average pace',pace(run.pace),'/km',run.paceCount,run.sessions)+pcard('Bike average power',n(bike.power,0),'W',bike.powerCount,bike.sessions)+pcard('Swim average pace',pace(swim.pace),'/100m',swim.paceCount,swim.sessions)+pcard('Bike power / HR',n(bike.ratio,2),'W/bpm',bike.ratioCount,bike.sessions)+'</div>'+
'<div class="card" style="margin-top:12px"><h3>Heart rate · last 28 days</h3>'+table(['Sport','Avg bpm','Max bpm','Avg / max coverage'],[['Run',run],['Bike',bike],['Swim',swim]].map(([sport,m])=>[sport,n(m.hr,0),n(m.maxHr,0),m.hrCount+'/'+m.sessions+' · '+m.maxHrCount+'/'+m.sessions]))+'<p class="note">Re-import your existing workouts.csv once to enrich older records with maximum heart rate (no duplicate workouts).</p></div>'+
'<div class="row"><h2>Workout trends</h2><select id="performanceRange" aria-label="Performance trend period" style="width:auto"><option value="4">4 weeks</option><option value="12">12 weeks</option><option value="26">26 weeks</option><option value="52">52 weeks</option></select></div><div class="grid">'+
chart('runPaceChart','Running pace · min/km',legend('#6542c8','Recorded pace'))+chart('bikePowerChart','Cycling average power · W',legend('#6542c8','Recorded average power'))+chart('swimPaceChart','Swimming pace · min/100m',legend('#426bb6','Recorded pace'))+chart('bikeRatioChart','Cycling power / heart rate · W/bpm',legend('#6542c8','Paired sessions only'))+chart('perfHrChart','Average heart rate · bpm',legend('#6542c8','Run')+legend('#426bb6','Bike')+legend('#a95c25','Swim'))+'</div><p class="note">Pace = recorded duration ÷ distance; stops/rests may be included. Power and heart rate are duration-weighted session averages; missing values are omitted. Power/HR is a descriptive ratio, not a fitness score. Terrain, conditions and session type affect all trends.</p>'+
'<details><summary>Weekly values and data coverage</summary><div class="card">'+table(['Week starting','Run /km','Bike W','Swim /100m','Run/Bike/Swim sessions'],history.map(w=>[date(w.date),pace(w.Run.pace),n(w.Bike.power,0),pace(w.Swim.pace),w.Run.sessions+'/'+w.Bike.sessions+'/'+w.Swim.sessions]))+'</div></details>'+
''+performanceV3()+'<h2>Thresholds & benchmarks</h2><div class="grid">'+benchmarkCard('ftp','Cycling FTP','W')+card('FTP / weight',n(ratio,2),'W/kg',ratio!=null?'Latest FTP & weight '+date(weight.date):'Requires FTP and weight')+benchmarkCard('runPace','Threshold run pace','/km',true)+benchmarkCard('runHr','Run threshold HR','bpm')+benchmarkCard('easyPace','Easy run reference','/km',true)+benchmarkCard('css','Swim CSS','/100m',true)+'</div>'+
'<div class="card" style="margin-top:12px"><h3>Ironman bike target</h3><div class="row"><div class="value">150–180 <small>W</small></div><span class="tag">Previously stated race plan</span></div><p>'+ (ftp?'This target is '+n(150/ftp.ftp*100,0)+'–'+n(180/ftp.ftp*100,0)+'% of your entered FTP. This is a simple ratio, not a pacing recommendation.':'Enter your FTP to compare your race target against it.')+'</p></div>'+
'<h2>Log a test or update</h2><div class="card"><form id="benchmarkForm"><div class="fields"><label>Test / entry date<input name="date" type="date" max="'+today()+'" value="'+today()+'" required></label><label>Cycling FTP (W)<input name="ftp" type="number" min="1" max="2500" step="1" placeholder="e.g. 240"></label><label>Run threshold pace (min/km)<input name="runPace" placeholder="mm:ss" inputmode="text" pattern="[0-9]{1,2}:[0-5][0-9]"></label><label>Run threshold HR (bpm)<input name="runHr" type="number" min="1" max="250" step="1" placeholder="e.g. 170"></label><label>Easy run reference (min/km)<input name="easyPace" placeholder="mm:ss" pattern="[0-9]{1,2}:[0-5][0-9]"></label><label>Swim CSS (min/100m)<input name="css" placeholder="mm:ss" pattern="[0-9]{1,2}:[0-5][0-9]"></label></div><button>Save benchmark</button></form><p class="note">Enter your tested or coach-set values from TrainingPeaks Settings → Zones. Leave fields blank to preserve other entries. Same-date updates merge entered fields; different dates create history. CSV averages do not establish FTP, threshold pace or CSS.</p></div>'+
'<h2>Benchmark history</h2><div class="grid">'+chart('ftpHistory','Entered cycling FTP · W',legend('#6542c8','Manual benchmark'))+chart('runThresholdHistory','Entered running threshold pace · min/km',legend('#426bb6','Manual benchmark'))+chart('cssHistory','Entered swim CSS · min/100m',legend('#a95c25','Manual benchmark'))+'</div><div class="card" style="margin-top:12px">'+table(['Date','FTP W','Run /km','Run HR','Easy /km','CSS /100m'],sorted(bench).reverse().map(b=>[date(b.date),n(b.ftp,0),pace(b.runPace),n(b.runHr,0),pace(b.easyPace),pace(b.css)]))+'<p class="note">Benchmarks are user-entered, not inferred from workout summaries.</p></div>'+raceCalculator()
}
function performanceCharts(){let weeks=C.performanceWeeks(summaryWorkoutRows(),today(),performanceRange),line=(sport,key,color)=>({color,points:weeks.map(w=>({x:w.x,y:w[sport][key]}))});draw('runPaceChart',[line('Run','pace','#6542c8')],{format:pace});draw('bikePowerChart',[line('Bike','power','#6542c8')]);draw('swimPaceChart',[line('Swim','pace','#426bb6')],{format:pace});draw('bikeRatioChart',[line('Bike','ratio','#6542c8')]);draw('perfHrChart',[line('Run','hr','#6542c8'),line('Bike','hr','#426bb6'),line('Swim','hr','#a95c25')]);let history=(key,color)=>({color,points:sorted(state.benchmarks).filter(b=>b.date<=today()&&b[key]>0).map(b=>({x:C.day(b.date),y:b[key]}))});draw('ftpHistory',[history('ftp','#6542c8')]);draw('runThresholdHistory',[history('runPace','#426bb6')],{format:pace});draw('cssHistory',[history('css','#a95c25')],{format:pace})}

function draw(id,series,options={}){const canvas=document.getElementById(id);if(!canvas)return;const r=canvas.getBoundingClientRect(),w=Math.max(220,r.width),h=Math.max(145,r.height),dpr=devicePixelRatio||1;canvas.width=w*dpr;canvas.height=h*dpr;let ctx=canvas.getContext('2d');ctx.scale(dpr,dpr);let pts=series.flatMap(s=>s.points),valid=pts.filter(p=>p.y!==null&&Number.isFinite(p.y));if(!valid.length){ctx.fillStyle='#66637b';ctx.font='13px system-ui';ctx.textAlign='center';ctx.fillText('No recorded data in this period',w/2,h/2);return}let minX=Math.min(...pts.map(p=>p.x)),maxX=Math.max(...pts.map(p=>p.x));if(minX===maxX){minX--;maxX++}let minY=options.zero?0:Math.min(...valid.map(p=>p.y)),maxY=Math.max(...valid.map(p=>p.y));if(minY===maxY){minY=Math.max(0,minY-1);maxY++}else maxY+=(maxY-minY)*.1;let l=43,b=h-29,t=12,rgt=w-12,X=x=>l+(x-minX)/(maxX-minX)*(rgt-l),Y=y=>b-(y-minY)/(maxY-minY)*(b-t);ctx.font='11px system-ui';ctx.textAlign='right';for(let i=0;i<=4;i++){let y=minY+(maxY-minY)*i/4,py=Y(y);ctx.strokeStyle='#e3e1ed';ctx.beginPath();ctx.moveTo(l,py);ctx.lineTo(rgt,py);ctx.stroke();ctx.fillStyle='#66637b';ctx.fillText(options.format?options.format(y):n(y,y<3?2:y<20?1:0),l-5,py+4)}ctx.textAlign='center';for(let i=0;i<4;i++){let x=minX+(maxX-minX)*i/3;ctx.fillStyle='#66637b';ctx.fillText(C.fromDay(Math.round(x)).slice(5).replace('-','/'),Math.max(18,Math.min(w-18,X(x))),h-8)}for(let s of series){ctx.strokeStyle=s.color;ctx.fillStyle=s.color;ctx.lineWidth=2;ctx.setLineDash(s.dash?[5,4]:[]);ctx.beginPath();let line=false;for(let p of s.points){if(p.y===null){line=false;continue}let px=X(p.x),py=Y(p.y);if(line&&!s.dots)ctx.lineTo(px,py);else ctx.moveTo(px,py);line=true}ctx.stroke();ctx.setLineDash([]);for(let p of s.points){if(p.y===null||s.dash)continue;ctx.beginPath();ctx.arc(X(p.x),Y(p.y),3,0,Math.PI*2);ctx.fill()}}}
const G=Garmin, garminDays=()=>sorted(state.garminDays||[]).filter(r=>r.date<=today()), garminActivities=()=>sorted(state.garminActivities||[]).filter(r=>r.date<=today());
function garminMetricCard(f){
 const [k,label,unit,,,digits]=f,rows=garminDays().filter(r=>Number.isFinite(r[k])),r=rows.at(-1),a=recent(rows,7),avg=C.average(a,k);
 return card(label,r?n(r[k],digits):'—',unit,r?date(r.date)+(avg.count>1?' · 7-day avg '+n(avg.value,digits)+' ('+avg.count+' days)':''):'No recorded value');
}
function garminOverview(){
 const d=garminDays(),a=garminActivities(),recentA=recent(a,7);
 return '<div class="race-head"><div><h2>Garmin · Recovery</h2><p class="note">'+(d.length||a.length?'Latest imported measurements · not live':'Import Garmin data to unlock recovery tracking')+'</p></div>'+button('Garmin data','garmin')+'</div><div class="grid">'+G.fields.filter(([k])=>['sleepHours','hrv','restingHr','readiness'].includes(k)).map(garminMetricCard).join('')+'</div>'+(a.length?'<p class="note">Garmin activities: '+recentA.length+' in the past 7 days · '+n(sum(recentA,'hours'))+' h. Kept separate from TrainingPeaks.</p>':'');
}
function garminImportPanel(){
 return '<div class="card"><h3>Import Garmin Connect data</h3><div class="status">Local import · live sync not connected</div><p>Garmin Connect requires authorised API access for automatic syncing. Export Activities CSV or individual Reports CSV; for an account archive, extract the ZIP and select supported JSON files. No Garmin credentials are stored or requested. Importing the same records again merges rather than adding them twice.</p><div class="fields"><label>Report metric (for Date / Value CSV)<select id="garminReport"><option value="">Auto-detect named columns</option>'+G.fields.map(([k,l,u])=>'<option value="'+k+'">'+esc(l+' '+u)+'</option>').join('')+'</select></label><label>Date format (non-ISO)<select id="garminOrder"><option value="dmy">Day / month / year (AU)</option><option value="mdy">Month / day / year (US)</option></select></label><label>Activity distance unit<select id="garminDistance"><option value="km">Kilometres</option><option value="mi">Miles</option><option value="m">Metres</option></select></label><label>Swimming distance unit<select id="garminSwimUnit"><option value="m">Metres</option><option value="km">Kilometres</option><option value="yd">Yards</option></select></label></div><p class="note">Confirm the distance units shown in your Garmin export; explicit units in columns or values take precedence. CSV durations use h:mm:ss, or columns explicitly labelled seconds, minutes or hours. Sleep and recovery report values must be hours. Unsupported JSON fields, FIT files and ZIP files are not imported.</p><label class="filebutton">Select Garmin CSV or extracted JSON files<input id="garminImport" type="file" multiple accept=".csv,.json,text/csv,application/json"></label><button id="garminTemplate" class="subtle" type="button">Download daily CSV template</button><p class="note">Garmin Connect: <a href="https://connect.garmin.com/modern/activities" target="_blank" rel="noopener noreferrer">Activities</a> → Export CSV; Reports → select report → Export CSV. Full archive: Garmin Account Data Management → Export Your Data. Formats vary by device and report.</p><div id="garminImportResults" role="status" aria-live="polite"></div></div>';
}
function garmin(){
 const d=garminDays(),a=garminActivities(),week=recent(a,7),lastD=d.at(-1),lastA=a.at(-1);
 return '<h2>Garmin Connect</h2>'+recoveryCard()+'<p class="note">Recovery and activity records from your watch and bike computer. '+(lastD?'Latest daily record: '+date(lastD.date)+'. ':'')+(lastA?'Latest activity: '+date(lastA.date)+'.':'')+'</p><div class="grid">'+G.fields.map(garminMetricCard).join('')+'</div><h2>Recovery trends · last 28 days</h2><div class="grid">'+[['sleepHours','Sleep duration · hours'],['hrv','Overnight HRV · ms'],['restingHr','Resting heart rate · bpm'],['sleepScore','Sleep score'],['readiness','Training readiness'],['load','Acute training load']].map(([k,label])=>chart('garmin-'+k,label,legend('#6542c8','Recorded Garmin data'))).join('')+'</div><p class="note">Gaps mean missing measurements. Scores and recovery estimates are Garmin-reported or manually entered, not dashboard-derived medical or training advice. VO₂ max depends on the device and activity type.</p><h2>Garmin activity history</h2><div class="grid">'+card('Last 7 days',week.length,'sessions','Garmin only')+card('Last 7 days',n(sum(week,'hours')),'h','Recorded Garmin duration')+['Swim','Bike','Run'].map(s=>{let q=recent(a,56).filter(r=>r.type===s&&r.distance>0).sort((x,y)=>y.distance-x.distance||y.date.localeCompare(x.date))[0];return card('Longest '+s.toLowerCase()+' · 56d',q?n(q.distance/1000,s==='Swim'?2:1):'—','km',q?date(q.date)+' · '+raceTime(q.hours*60):'No recorded distance')}).join('')+'</div><div class="card">'+table(['Date','Activity','Duration','Distance km','Avg HR','Avg power W'],a.slice(-30).reverse().map(r=>[date(r.date),r.title,raceTime(r.hours*60),n(r.distance==null?null:r.distance/1000,2),n(r.hr,0),n(r.power,0)]))+'<p class="note">Latest 30 activities. Garmin and TrainingPeaks are kept separate to avoid duplicate training totals. Race estimates use the selected data source.</p></div><h2>Manage Garmin data</h2><div class="stack">'+garminImportPanel()+'<div class="card"><h3>Enter a daily metric</h3><form id="garminDailyForm"><div class="fields"><label>Date<input name="date" type="date" max="'+today()+'" required value="'+today()+'"></label>'+G.fields.map(([k,l,u,lo,hi])=>'<label>'+esc(l+' '+u)+'<input type="number" name="'+k+'" min="'+lo+'" max="'+hi+'" step="any" placeholder="Optional"></label>').join('')+'</div><button>Save metrics</button></form><p class="note">Blank fields preserve previously imported measurements for this date. Enter only values reported by Garmin.</p></div></div>';
}
function garminCharts(){
 const rows=garminDays(),byDate=new Map(rows.map(r=>[r.date,r])),end=C.day(today());
 for(let k of ['sleepHours','hrv','restingHr','sleepScore','readiness','load'])draw('garmin-'+k,[{color:'#6542c8',points:Array.from({length:28},(_,i)=>{let x=end-27+i;return {x,y:byDate.get(C.fromDay(x))?.[k]??null}})}])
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

function charts(){goalChart();if(page==='garmin')garminCharts();if(page==='trends')overviewCharts();additionalCharts();if(page==='performance')performanceCharts();if(page==='training'){let end=C.day(C.week(today())),weeks=Array.from({length:trainingRange},(_,i)=>end-7*(trainingRange-1-i));const line=(field,pred,color)=>({color,points:weeks.map(x=>{let a=trainingDisplayRows().filter(w=>w.date<=today()&&C.day(C.week(w.date))===x&&pred(w));return{x,y:a.length?sum(a,field):null}})});draw('trainingChart',[line('hours',actual,'#6542c8'),line('planned',planned,'#426bb6')],{zero:true})}if(page==='nutrition'){let a=recent(state.nutrition,30),days=Array.from({length:30},(_,i)=>C.day(today())-29+i);draw('nutritionChart',[true,false].map(complete=>({color:complete?'#6542c8':'#a95c25',dots:true,points:days.map(x=>({x,y:a.find(w=>C.day(w.date)===x&&w.complete===complete)?.kcal??null}))})),{zero:true})}}
function render(){document.querySelectorAll('nav button[data-page]').forEach(b=>{b.classList.toggle('active',b.dataset.page===navPage(page));b.setAttribute('aria-current',b.dataset.page===navPage(page)?'page':'false')});main.innerHTML=(loadError?'<div class="status">'+esc(loadError)+'</div>':'')+subPageBack(page)+({overview,training:trainingDetail,performance,garmin,nutrition,body:bodyDetail,data:dataDetail,race,strength,trends,plan:planPage}[page])();if($('#range'))$('#range').value=trainingRange;if($('#performanceRange'))$('#performanceRange').value=performanceRange;requestAnimationFrame(charts)}
function go(p){page=p;render();window.scrollTo(0,0)}$('#nav').addEventListener('click',e=>{let b=e.target.closest('button[data-page]');if(b)go(b.dataset.page)});main.addEventListener('click',async e=>{let b=e.target.closest('button');if(!b)return;if(b.id==='planPrev'||b.id==='planNext'||b.id==='planToday'){planOffset=b.id==='planToday'?0:Math.max(-52,Math.min(52,planOffset+(b.id==='planNext'?1:-1)));render();return}if(b.id==='planTemplate'){downloadPlanTemplate();return}if(b.id==='garminTemplate'){garminTemplate();return}if(b.dataset.localRestore!==undefined){const row=backupRows()[Number(b.dataset.localRestore)];if(row&&confirm('Restore this local checkpoint? This replaces current dashboard records.')){autoBackup(state,true);if(save(structuredClone(row.data)))toast('Local checkpoint restored')}return}if(b.id==='localBackupNow'){const ok=autoBackup(state,true);render();toast(ok?'Checkpoint created':'No checkpoint created; review backup status');return}if(b.dataset.go)go(b.dataset.go);if(b.id==='backup'){let blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='fitness-backup-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast('Backup prepared')}if(b.id==='reset'&&confirm('Clear all local dashboard records and on-device checkpoints? This cannot be undone without an exported backup.')){if(save(C.blank())){localStorage.removeItem(BACKUP_KEY);if(typeof window.AndroidSync!=='undefined'&&window.AndroidSync.resetAll)window.AndroidSync.resetAll();render()}};if(b.id==='persist'){try{let ok=await navigator.storage?.persist?.();$('#storageStatus').textContent=ok?'Persistent storage granted. Keep regular backups anyway.':'Not granted or unsupported. Keep regular backups.'}catch{toast('Persistent storage unavailable')}}});
main.addEventListener('submit',e=>{e.preventDefault();let f=e.target,v=Object.fromEntries(new FormData(f)),next=structuredClone(state);if(f.id==='planImport'){importPlan(f);return}if(f.id==='raceCalc'){calculateRace(v);return}if(loadError){toast('Restore a valid backup first');return}if(f.id==='garminDailyForm'){try{if(!C.iso(v.date)||v.date>today())throw Error('Invalid date');let r={date:v.date};for(let [k] of G.fields){if(!v[k]?.trim())continue;let x=G.metric(k,v[k]);if(x===null)throw Error('Invalid '+k);r[k]=x}if(Object.keys(r).length===1)throw Error('Enter at least one metric');next.garminDays=G.merge(next.garminDays||[],[r],'date');if(save(next))toast('Garmin metrics saved')}catch(e){toast(e.message)}return}if(f.id==='raceGoalForm'){try{if(v.transition==null||!String(v.transition).trim())throw Error('Enter transition minutes');next.raceGoals=C.validateRaceGoals({swim:readRaceGoal(v.swim),bike:readRaceGoal(v.bike),run:readRaceGoal(v.run),finish:readRaceGoal(v.finish),transition:Number(v.transition)});if(save(next))toast('Race goals saved')}catch(err){toast(err.message)}return}if(f.id==='benchmarkForm'){try{if(!C.iso(v.date)||v.date>today())throw Error('Invalid date');let entry={date:v.date};for(let k of C.BENCH_KEYS){if(!v[k]?.trim())continue;entry[k]=['runPace','easyPace','css'].includes(k)?C.parsePace(v[k]):Number(v[k]);}next.benchmarks=C.saveBenchmark(next.benchmarks,entry);if(save(next))toast('Benchmark saved')}catch(err){toast(err.message)}return}if(f.id==='targets'){for(let k of Object.keys(next.targets))next.targets[k]=C.num(v[k]);if(save(next))toast('Targets saved')}});
main.addEventListener('change',async e=>{let input=e.target;if(input.id==='planFile')return;if(input.id==='garminImport'){await importGarmin(input);return}if(input.id==='raceSource'){if(loadError){toast('Restore a valid backup first');return}let next=structuredClone(state);next.raceSource=input.value;save(next);return}if(input.id==='performanceRange'){performanceRange=Number(input.value);render();return}if(input.id==='range'){trainingRange=Number(input.value);render();return}let f=input.files?.[0];if(!f)return;try{if(f.size>20*1024*1024)throw Error('File exceeds 20 MB');let txt=await f.text();if(input.id==='circuitImport'){saveCircuitCsv(txt,'Circuit 17 CSV');return}if(input.id==='restore'){let b=Garmin.valid(C.validBackup(JSON.parse(txt)));if(confirm('Restore '+b.workouts.length+' workouts, '+b.nutrition.length+' nutrition logs, '+b.weights.length+' archived non-RENPHO weights and '+b.benchmarks.length+' performance benchmark entries and '+(b.circuitSessions||[]).length+' Circuit 17 sessions, '+(b.garminDays||[]).length+' Garmin days and '+(b.garminActivities||[]).length+' Garmin activities, '+(b.renphoWeights||[]).length+' RENPHO weights and '+(b.renphoBodyFat||[]).length+' RENPHO body fat readings and '+(b.planDays||[]).length+' imported plan days? This replaces current data.')){autoBackup(state,true);if(save(b))toast('Backup restored')}return}if(loadError)throw Error('Restore a valid backup first');let next=structuredClone(state),kind=input.id;if(!['workouts','nutrition'].includes(kind))return;let {out,bad}=C[kind](txt);let res=kind==='workouts'?C.mergeWorkouts(next[kind],out):C.mergeDays(next[kind],out);next[kind]=res.out;let message=res.added+' added · '+res.updated+' updated · '+res.duplicates+' skipped · '+bad+' invalid'+(res.ambiguous?' · '+res.ambiguous+' ambiguous retained':'');next.imports.push({name:f.name,at:new Date().toISOString(),message});if(save(next))toast(message)}catch(err){toast('Import failed: '+err.message)}finally{input.value=''}});
window.addEventListener('resize',()=>requestAnimationFrame(charts));window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;$('#install').hidden=false});$('#install').addEventListener('click',async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null;$('#install').hidden=true}});if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>toast('Offline setup unavailable on this origin'));

// V3 analysis, separated by discipline and reported coverage.
const sports=['Swim','Bike','Run'],sportColors=['#426bb6','#6542c8','#a95c25'];
function selectedWeeks(count){let end=C.day(C.week(today()));return Array.from({length:count},(_,i)=>{let x=end-7*(count-1-i);return {x,rows:summaryWorkoutRows().filter(w=>w.date<=today()&&C.day(C.week(w.date))===x)}})}
function zoneCard(rows,sport,kind){
 const z=C.zones(rows,sport,kind),active=z.values.map((v,i)=>({...v,i})).filter(v=>v.minutes!==null),colors=['#8caed3','#6542c8','#f6c778','#ec9475','#ed7481','#ae9de9','#795ab7','#d0aade','#aebdcb','#c9cdd2'];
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
 '<div class="grid" style="margin-top:12px">'+chart('macroTrend','Daily macronutrients · g',legend('#6542c8','Protein')+legend('#426bb6','Carbs')+legend('#a95c25','Fat'))+chart('waterTrend','Logged water · g',legend('#426bb6','Complete logs'))+chart('sodiumTrend','Sodium · mg',legend('#6542c8','Complete logs'))+'</div>'+
 '<div class="card" style="margin-top:12px"><h3>Completed-day averages</h3><p>'+a7.length+' / 7 days complete · '+a30.length+' / 30 days complete</p>'+table(['Metric','Latest log'+(a?.complete?'':' (incomplete/missing)'),'7-day avg','30-day avg'],[['kcal','Energy','kcal'],['protein','Protein','g'],['carbs','Carbohydrate','g'],['fat','Fat','g'],...C.NUTRIENTS].map(([k,l,u])=>[l+' ('+u+')',n(a?.[k],k==='omega3'?2:1),fmt(a7,k,k==='omega3'?2:1),fmt(a30,k,k==='omega3'?2:1)]))+'<p class="note">Averages use only completed logs with that nutrient present. Logged water includes water reported by Cronometer; it is not a sweat-loss or hydration assessment. No nutrient targets are inferred.</p></div>'
}
function performanceV3(){
 let a=recent(summaryWorkoutRows(),28),run=C.sportDetails(a,'Run'),bike=C.sportDetails(a,'Bike');
 return '<h2>Additional performance · last 28 days</h2><div class="grid">'+card('Running average power',n(run.power.value,0),'W',run.power.count+' runs with power')+card('Run reported cadence',n(run.cadence.value,0),'',''+run.cadence.count+' runs with cadence')+card('Bike reported cadence',n(bike.cadence.value,0),'',''+bike.cadence.count+' rides with cadence')+card('Bike average speed',bike.speed.value==null?'—':n(bike.speed.value*3.6,1),'km/h',bike.speed.count+' rides with speed')+
 chart('runCadence','Running cadence · reported',legend('#6542c8','Run'))+chart('bikeCadence','Cycling cadence · reported',legend('#426bb6','Bike'))+chart('runPower','Running power · W',legend('#6542c8','Run'))+chart('rpeTrend','Weekly reported perceived effort',sports.map((t,i)=>legend(sportColors[i],t)).join(''))+chart('feelingTrend','Weekly feeling · reported numeric code',sports.map((t,i)=>legend(sportColors[i],t)).join(''))+'</div><p class="note">Cadence is recorded as exported (device conventions vary); per-sport averages are duration-weighted. Effort and feeling are session averages of entered codes, not recovery scores.</p>'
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
 if(page==='training'){
  let w=selectedWeeks(trainingRange);for(let [id,key] of [['distanceWeeks','km'],['tssWeeks','tss']])draw(id,sports.map((t,i)=>({color:sportColors[i],points:w.map(x=>({x:x.x,y:C.sportDetails(x.rows,t)[key]}))})),{zero:true})
 }
 if(page==='performance'){
  let w=selectedWeeks(performanceRange);
  for(let [id,sport,key,color] of [['runCadence','Run','cadence','#6542c8'],['bikeCadence','Bike','cadence','#426bb6'],['runPower','Run','power','#6542c8']])draw(id,[{color,points:w.map(x=>({x:x.x,y:C.sportDetails(x.rows,sport)[key].value}))}]);
  for(let [id,key] of [['rpeTrend','rpe'],['feelingTrend','feeling']])draw(id,sports.map((t,i)=>({color:sportColors[i],points:w.map(x=>({x:x.x,y:C.sportDetails(x.rows,t)[key].value}))})))
 }
 if(page==='nutrition'){
  let rows=recent(state.nutrition.filter(x=>x.complete),30),days=Array.from({length:30},(_,i)=>C.day(today())-29+i),line=(key,color)=>({color,points:days.map(x=>({x,y:rows.find(r=>C.day(r.date)===x)?.[key]??null}))});
  draw('macroTrend',[line('protein','#6542c8'),line('carbs','#426bb6'),line('fat','#a95c25')],{zero:true});draw('waterTrend',[line('water','#426bb6')],{zero:true});draw('sodiumTrend',[line('sodium','#6542c8')],{zero:true})
 }
 if(page==='body'){
  const m=Progress.composition(state,today()),line=(rows,key,color)=>({color,points:rows.map(x=>({x:C.day(x.date),y:x[key]??null}))});
  draw('rollingWeight',[line(m.weights,'kg','#6542c8'),line(m.weightRoll,'kg','#426bb6')]);draw('renphoFatChart',[line(m.fats,'fat','#6542c8'),line(m.fatRoll,'fat','#426bb6')]);draw('renphoMassChart',[line(m.paired,'leanMass','#6542c8'),line(m.paired,'fatMass','#a95c25')]);
 }
}

Circuit17.bind({main:main,Core:C,state:()=>state,active:()=>page==='strength',blocked:()=>!!loadError,save:(next,redraw)=>save(next,redraw),render:()=>render(),toast});
autoBackup(state);
render();
listenCircuitSync();

