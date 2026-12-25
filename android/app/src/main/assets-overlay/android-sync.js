(function(){
'use strict';
if(!window.AndroidSync)return;
let syncStatus={},lastStatus='';
const fmt=t=>t?new Date(t).toLocaleString('en-AU',{timeZone:'Australia/Brisbane',dateStyle:'medium',timeStyle:'short'}):'Not yet synced';
function syncPanel(){
  const container=document.createElement('section');
  container.id='androidSyncPanel';container.className='card';
  const s=syncStatus;
  container.innerHTML='<div class="row"><h3>Automatic sync</h3><span class="tag '+(s.busy?'warn':'')+'">'+(s.busy?'Syncing…':s.auto?'Enabled':'Paused')+'</span></div>'+
    '<p>Private to this phone · sync approximately every 4 hours, subject to Android battery settings.</p>'+
    '<div class="listline"><strong>Garmin Connect</strong><span>'+ (s.garminConnected?'Key saved':'Not connected')+'</span></div><p class="note">'+esc(s.garminMessage||'Connect your personal API key')+'<br>Last successful pull: '+esc(fmt(s.garminLast))+'</p>'+
    '<div class="row"><button id="androidGarminConnect" class="subtle">'+(s.garminConnected?'Replace key':'Connect Garmin')+'</button>'+(s.garminConnected?'<button id="androidGarminDisconnect" class="subtle">Disconnect</button>':'')+'</div>'+
    '<div class="listline" style="margin-top:12px"><strong>Cronometer / RENPHO</strong><span>'+(s.healthConnected?'Permission enabled':'Not connected')+'</span></div><p class="note">'+esc(s.healthMessage||'Connect Health Connect')+'<br>Last successful pull: '+esc(fmt(s.healthLast))+'</p>'+
    '<div class="row"><button id="androidHealthConnect" class="subtle">'+(s.healthConnected?'Manage permissions':'Connect Health Connect')+'</button>'+(s.healthConnected?'<button id="androidHealthDisconnect" class="subtle">Pause</button>':'')+'</div>'+
    '<p class="note">Enable Cronometer food sharing and RENPHO weight/body fat sharing in Health Connect. Tap Manage permissions after updating to allow Body fat. Food logs are marked unconfirmed because diary completeness is not shared.</p>'+
    '<div class="row" style="margin-top:12px"><label><input id="androidAuto" type="checkbox" '+(s.auto?'checked':'')+'> Background sync</label><button id="androidSyncNow" '+(s.busy?'disabled':'')+'>Sync now</button></div>'+
    '<p class="note">TrainingPeaks plans and Circuit 17 detailed sessions still use the existing imports. Tanita scans are optional and separate from RENPHO. New Garmin activities feed the training views and race estimates without duplicating matching TrainingPeaks workouts.</p>';
  container.querySelector('#androidGarminConnect').onclick=()=>AndroidSync.connectGarmin();
  container.querySelector('#androidGarminDisconnect')?.addEventListener('click',()=>AndroidSync.disconnectGarmin());
  container.querySelector('#androidHealthConnect').onclick=()=>AndroidSync.connectHealth();
  container.querySelector('#androidHealthDisconnect')?.addEventListener('click',()=>AndroidSync.disconnectHealth());
  container.querySelector('#androidAuto').onchange=e=>AndroidSync.setAuto(e.target.checked);
  container.querySelector('#androidSyncNow').onclick=()=>AndroidSync.syncNow();
  return container;
}
function place(){
  document.querySelector('#androidSyncPanel')?.remove();
  if(page==='data') {
    main.querySelector('.stack')?.prepend(syncPanel());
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
  if(badge){badge.classList.toggle('syncing',!!syncStatus.busy);badge.setAttribute('aria-label',syncStatus.busy?'Sync in progress · open sync settings':'Open sync settings');badge.title=syncStatus.busy?'Syncing…':'Sync settings';}
}
const formerRender=render;
render=function(){formerRender();place()};
const btn=document.querySelector('#nativeSyncButton');
if(btn){btn.hidden=false;btn.onclick=()=>{go('data');document.querySelector('#androidSyncPanel')?.scrollIntoView({block:'start'});};}
document.addEventListener('click',e=>{
  if(e.target.closest('#backup')){e.preventDefault();e.stopImmediatePropagation();AndroidSync.backup(JSON.stringify(state,null,2));}
  if(e.target.closest('.circuit-link')){e.preventDefault();e.stopImmediatePropagation();AndroidSync.circuit();}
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
    if(save(next))toast('TrainingPeaks: '+message);
  }catch(e){toast('TrainingPeaks import failed: '+e.message)}
  finally { AndroidSync.clearTrainingPeaksCsv(); }
};
window.refreshAndroidSync=function(){
  try{
    const s=JSON.parse(AndroidSync.getSnapshot()), status=JSON.stringify([s.busy,s.garminLast,s.healthLast,s.garminConnected,s.healthConnected,s.auto,s.garminMessage,s.healthMessage]);
    syncStatus=s;
    if(!loadError){
      const result=AndroidSyncCore.mergeNative(state,s,today(),C,G);
      if(result.changed){if(!save(result.next))return;toast('Automatic sync: dashboard updated');}
    }
    if(status!==lastStatus){lastStatus=status;place();}
  }catch(e){console.warn('Local sync could not be merged');toast('Automatic sync data could not be validated; existing data kept');}
};
window.refreshAndroidSync();
document.addEventListener('visibilitychange',()=>{if(!document.hidden)window.refreshAndroidSync()});
setInterval(()=>{if(!document.hidden)window.refreshAndroidSync()},15000);
})();
