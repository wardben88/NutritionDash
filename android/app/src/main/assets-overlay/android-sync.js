(function(){
'use strict';
if(!window.AndroidSync)return;
let syncStatus={},lastStatus='',lastRevision=null,lastCursor=null,pollTimer=null,lastError=null;
const fmt=t=>t?new Date(t).toLocaleString('en-AU',{timeZone:'Australia/Brisbane',dateStyle:'medium',timeStyle:'short'}):'Not yet synced';
function syncQuickPanel(){
  const container=document.createElement('section');container.id='androidSyncQuickPanel';container.className='card v151-quick-settings';
  const s=syncStatus;
  const status=v153Status(s.busy?'busy':s.auto?'good':'neutral',s.busy?'Syncing':s.auto?'Enabled':'Paused');
  const sources=(s.garminConnected?'Garmin key saved':'Garmin not connected')+' · '+(s.healthConnected?'Health Connect enabled':'Health Connect not connected');
  container.innerHTML='<div class="v151-quick-row"><div><h3>Background sync</h3>'+status+'</div><button id="androidSyncNow" aria-busy="'+String(!!s.busy)+'" '+(s.busy?'disabled':'')+'>'+(s.busy?'<span class="studio-inline-loader" aria-hidden="true"></span>Syncing…':'Sync now')+'</button></div><p class="note">'+esc(sources)+'</p>';
  container.querySelector('#androidSyncNow').onclick=()=>{AndroidSync.syncNow();if(window.AndroidSync.refreshCalendar)AndroidSync.refreshCalendar();};
  return container;
}
function syncPanel(){
  const container=document.createElement('section');
  container.id='androidSyncPanel';container.className='card';
  const s=syncStatus;
  const garminError=s.garminConnected&&/error|failed|unavailable|no values returned/i.test(s.garminMessage||'');
  const healthError=s.healthConnected&&/error|failed|unavailable/i.test(s.healthMessage||'');
  container.innerHTML='<div class="goal-card-heading"><h3>Garmin Connect</h3>'+v153Status(garminError?'caution':s.garminConnected&&s.garminLast?'good':'neutral',garminError?'Needs attention':s.garminConnected?s.garminLast?'Connected':'Key saved':'Not connected')+'</div>'+
    '<p class="note">'+esc(s.garminMessage||'Connect your personal API key')+'<br>Last successful pull: '+esc(fmt(s.garminLast))+'</p>'+
    '<div class="c17-actions"><button id="androidGarminConnect" class="subtle">'+(s.garminConnected?'Replace key':'Connect Garmin')+'</button>'+(s.garminConnected?'<button id="androidGarminDisconnect" class="subtle">Disconnect</button>':'')+'</div>'+
    '<div class="goal-card-heading v153-provider"><h3>Health Connect</h3>'+v153Status(healthError?'caution':s.healthConnected?'good':'neutral',healthError?'Needs attention':s.healthConnected?'Enabled':'Not connected')+'</div><p class="note">MyNetDiary &amp; RENPHO · '+esc(s.healthMessage||'Connect Health Connect')+'<br>Last successful pull: '+esc(fmt(s.healthLast))+'</p>'+
    '<div class="c17-actions"><button id="androidHealthConnect" class="subtle">'+(s.healthConnected?'Manage permissions':'Connect Health Connect')+'</button>'+(s.healthConnected?'<button id="androidHealthDisconnect" class="subtle">Pause</button>':'')+'</div>'+
    '<p class="note">Allow MyNetDiary to write nutrition and RENPHO to write weight/body fat in Health Connect; grant this app read access.</p>'+
    '<label class="preference-row"><span>Background sync</span><input id="androidAuto" type="checkbox" '+(s.auto?'checked':'')+'></label>';
  container.querySelector('#androidGarminConnect').onclick=()=>AndroidSync.connectGarmin();
  container.querySelector('#androidGarminDisconnect')?.addEventListener('click',()=>AndroidSync.disconnectGarmin());
  container.querySelector('#androidHealthConnect').onclick=()=>AndroidSync.connectHealth();
  container.querySelector('#androidHealthDisconnect')?.addEventListener('click',()=>AndroidSync.disconnectHealth());
  container.querySelector('#androidAuto').onchange=e=>AndroidSync.setAuto(e.target.checked);
  return container;
}
function updatePanel(){
  if(typeof AndroidSync.checkAppUpdates!=='function')return null;
  const section=document.createElement('section');section.id='appUpdatesPanel';section.className='card v151-quick-settings';
  let version='Unknown';try{version=AndroidSync.installedAppVersion()}catch{}
  section.innerHTML='<div class="v151-quick-row"><div><h3>App updates</h3><small>Version '+esc(version)+'</small></div><button id="checkAppUpdates">Check for updates</button></div><details class="v151-local-update"><summary>Install from file</summary><p class="note">Only a newer APK signed with the existing app certificate can be installed.</p><button class="subtle" id="installLocalUpdate">Choose APK</button></details>';
  section.querySelector('#checkAppUpdates').onclick=()=>AndroidSync.checkAppUpdates();
  section.querySelector('#installLocalUpdate').onclick=()=>AndroidSync.chooseUpdateApk();
  return section;
}
function place(){
  const localUpdateOpen=!!document.querySelector('#appUpdatesPanel details')?.open;
  document.querySelector('#androidSyncQuickPanel')?.remove();
  document.querySelector('#androidSyncPanel')?.remove();
  document.querySelector('#appUpdatesPanel')?.remove();
  if(page==='data') {
    main.querySelector('#settingsSyncQuick')?.append(syncQuickPanel());
    main.querySelector('#settingsConnectionsMount')?.append(syncPanel());
    const updates=updatePanel();if(updates){updates.querySelector('details').open=localUpdateOpen;main.querySelector('#settingsUpdateMount')?.append(updates);}
    const label=main.querySelector('#workouts')?.closest('label');
    if(label){
      const native=document.createElement('button');
      native.type='button';native.className='filebutton';native.style.marginTop='12px';
      native.textContent='Choose TrainingPeaks CSV';
      native.onclick=()=>AndroidSync.chooseTrainingPeaksCsv();
      label.replaceWith(native);
    }
  }
  if(typeof refreshNativeReminders==='function')refreshNativeReminders(syncStatus);
  const badge=document.querySelector('#nativeSyncButton');
  if(badge){badge.classList.toggle('syncing',!!syncStatus.busy);updateSyncIndicator();}
}
const formerRender=render;
render=function(){formerRender();place()};
const btn=document.querySelector('#nativeSyncButton');
if(btn){btn.hidden=false;btn.onclick=()=>{go('data');window.scrollTo(0,0);};}
document.addEventListener('click',e=>{
  if(e.target.closest('#backup')){e.preventDefault();e.stopImmediatePropagation();AndroidSync.backup(JSON.stringify(state,null,2));}
},true);
window.finishNativeTrainingPeaksImport=function(){
  try {
    if(loadError)throw Error('Restore a valid backup first');
    const length=AndroidSync.trainingPeaksCsvLength(),name=AndroidSync.trainingPeaksCsvName();
    if(!length)throw Error('No CSV received');
    const chunks=[];
    for(let offset=0;offset<length;offset+=32768){
      const chunk=AndroidSync.trainingPeaksCsvChunk(offset);
      if(!chunk)throw Error('CSV read interrupted');
      chunks.push(chunk);
    }
    const text=chunks.join('');
    if(text.length!==length)throw Error('CSV read interrupted');
    const parsed=C.workouts(text),next=structuredClone(state);
    if(!parsed.out.length)throw Error('No valid workout summary rows found');
    const result=C.mergeWorkouts(next.workouts,parsed.out);
    next.workouts=result.out;
    const message=result.added+' added · '+result.updated+' updated · '+result.duplicates+' skipped · '+parsed.bad+' invalid'+(result.ambiguous?' · '+result.ambiguous+' ambiguous retained':'');
    next.imports.push({name,at:new Date().toISOString(),message});
    if(save(next))toast('TrainingPeaks: '+message,'success');
  }catch(e){toast('TrainingPeaks import failed: '+e.message,'error')}
  finally { AndroidSync.clearTrainingPeaksCsv(); }
};
window.refreshAndroidSync=function(force=true){
  try{
    const revision=typeof AndroidSync.getSnapshotRevision==='function'?AndroidSync.getSnapshotRevision():null;
    const cursor=JSON.stringify(state.androidSyncCursor||{});
    if(!force&&revision!==null&&revision===lastRevision&&cursor===lastCursor&&!loadError)return;
    const s=JSON.parse(AndroidSync.getSnapshot()), status=JSON.stringify([s.busy,s.garminLast,s.healthLast,s.garminConnected,s.healthConnected,s.auto,s.garminMessage,s.healthMessage,s.garmin?.fetchedAt,s.health?.fetchedAt]);
    syncStatus=s;
    if(!loadError){
      const result=AndroidSyncCore.mergeNative(state,s,today(),C,G);
      if(result.changed){if(!save(result.next,false))return;syncRender();toast('Automatic sync: dashboard updated','success');}
    }
    if(status!==lastStatus){lastStatus=status;place();}
    lastRevision=revision;lastCursor=JSON.stringify(state.androidSyncCursor||{});lastError=null;
  }catch(e){lastRevision=null;const msg='Automatic sync data could not be validated; existing data kept';if(lastError!==msg){lastError=msg;console.warn('Local sync could not be merged');toast(msg,'error');}}
};
function stopPoll(){if(pollTimer!==null){clearInterval(pollTimer);pollTimer=null}}
function startPoll(){stopPoll();if(!document.hidden)pollTimer=setInterval(()=>window.refreshAndroidSync(false),30000)}
window.refreshAndroidSync();
startPoll();
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopPoll();else{window.refreshAndroidSync();startPoll()}});
})();
