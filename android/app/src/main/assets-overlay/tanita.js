/* Local Tanita OCR. No image or extracted text is sent to a server. */
(function(root){
'use strict';
const fields=[
 {key:'kg',label:'Weight (kg)',min:1,max:500,required:true},
 {key:'fat',label:'Body fat (%)',min:.1,max:99.9,required:true},
 {key:'fatMass',label:'Fat mass (kg)',min:0,max:500},
 {key:'ffm',label:'Fat-free mass (kg)',min:0,max:500},
 {key:'muscle',label:'Muscle mass (kg)',min:0,max:500},
 {key:'water',label:'Total body water (kg)',min:0,max:500},
 {key:'bmr',label:'BMR (kcal)',min:0,max:10000},
 {key:'visceral',label:'Visceral fat rating',min:0,max:100},
 {key:'height',label:'Scan height (cm)',min:0,max:260},
 {key:'bmi',label:'BMI (reported)',min:0,max:100},
 {key:'metabolicAge',label:'Metabolic age (reported)',min:0,max:120},
 {key:'bone',label:'Bone mass (kg)',min:0,max:50},
 {key:'bodyProtein',label:'Body protein (kg)',min:0,max:150},
 {key:'waterPct',label:'Total body water (%)',min:0,max:100},
 {key:'ecw',label:'Extracellular water (kg)',min:0,max:200},
 {key:'icw',label:'Intracellular water (kg)',min:0,max:200},
 {key:'ecwPct',label:'ECW/TBW (%)',min:0,max:100},
 ...['trunk','leftArm','rightArm','leftLeg','rightLeg'].flatMap((key,i)=>[
  {key:key+'Muscle',label:['Trunk','Left arm','Right arm','Left leg','Right leg'][i]+' muscle (kg)',min:0,max:200,segment:true},
  {key:key+'FatPct',label:['Trunk','Left arm','Right arm','Left leg','Right leg'][i]+' fat (%)',min:0,max:100,segment:true},
  {key:key+'FatKg',label:['Trunk','Left arm','Right arm','Left leg','Right leg'][i]+' fat (kg)',min:0,max:200,segment:true}
 ])
];
const decimal='([0-9]{1,3}[.,][0-9]{1,2})(?![0-9])';
const scanDate=s=>{
 const m=s.match(/\bDate\s*[:|]?\s*(\d{1,2})\s*[\/.\-]\s*(\d{1,2})\s*[\/.\-]\s*(20\d{2})\b/i);
 const iso=m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):s.match(/\bDate\s*[:|]?\s*(20\d{2}-\d{2}-\d{2})\b/i)?.[1];
 if(!iso)return null;let d=new Date(iso+'T00:00:00Z');return !isNaN(d)&&d.toISOString().slice(0,10)===iso?iso:null
};
function candidates(raw){
 let s=String(raw||'').replace(/\r/g,'').replace(/[｜]/g,'|').split(/Segmental\s+Analysis|Result\s+History/i)[0],out={};
 const add=(key,value)=>{let f=fields.find(x=>x.key===key);value=Number(String(value).replace(',','.'));if(f&&Number.isFinite(value)&&value>=f.min&&value<=f.max){(out[key]??=[]).push(value)}};
 const one=(k,regex)=>{for(const m of s.matchAll(regex))add(k,m[1])};
 // A result label must precede its own first decimal. Do not use desirable/target range values.
 const row=(k,label)=>one(k,new RegExp('^\\s*[|\\[!Il]*\\s*(?:'+label+')\\s*[:|]?\\s*'+decimal+'(?=\\s|%|[a-zA-Z]|\\||$)(?!\\s*[-–]\\s*\\d)','gim'));
 row('kg','Weight');row('fat','(?:Body\\s*)?Fat(?:\\s*\\(%\\)|\\s*%)?');row('fatMass','Fat\\s*Mass');row('ffm','FFM|Fat[ -]*Free\\s*Mass');row('muscle','Muscle\\s*Mass');row('water','(?:Total\\s*Body\\s*Water|TBW)(?:\\s*\\(kg\\))?');
 one('height',new RegExp('\\bHeight\\s*[:|]?\\s*'+decimal+'\\s*cm\\b','gi'));
 // Only an explicitly labelled kcal value, not kJ. The MC-980 places kcal on the next line.
 one('bmr',/\b(\d{3,4})\s*kcal\b/gi);
 one('visceral',/\bVisceral\s*Fat\s*Rating\s*[:|]?\s*(\d{1,2})(?![\d.])/gi);
 one('visceral',/^\s*[|!]*\s*Fat\s*Rating\s*[:|]?\s*(\d{1,2})(?![\d.])/gim);
 // The MC-980 summary sometimes appears as a labelled row followed by five kg values.
 const summary=s.match(/\bWeight\s+FFM\s*[|\\{]*\s*Muscle\s*Mass\s*(?:TBW|Taw)\s*(?:ICW|Tw)[ \t]*[^\n]*\n([^\n]+)/i);
 if(summary){let nums=[...summary[1].matchAll(/([0-9]{1,3}[.,][0-9]{1,2})\s*k[gge]?\b/gi)].map(m=>m[1]);if(nums.length===5){['kg','ffm','muscle','water'].forEach((k,i)=>add(k,nums[i]))}}
 row('bmi','BMI');one('metabolicAge',/^\s*Metabolic\s*Age\s*[:|]?\s*(\d{1,2})\b/gim);
 // Numeric values must follow unambiguous labels. The crop-specific segment parser below never uses reference scores.
 one('bone',/\bBone\s*Mass\s*[:|]?\s*(\d{1,2}[.,]\d{1,2})\s*k[gge]\b/gi);
 one('bodyProtein',/\bProtein\s*[:|]?\s*(\d{1,2}[.,]\d{1,2})\s*k[gge]\b/gi);
 one('ecw',/\bECW\s*[:|]?\s*(\d{1,2}[.,]\d{1,2})\s*k[gge]\b/gi);
 one('icw',/\bICW\s*[:|]?\s*(\d{1,2}[.,]\d{1,2})\s*k[gge]\b/gi);
 one('ecwPct',/\bECW\s*[/|]\s*TBW\s*[:|]?\s*(\d{1,2}[.,]\d{1,2})\s*%/gi);
 one('waterPct',/^\s*[|!]*\s*(?:TBW|Total\s*Body\s*Water)\s*[:|]?\s*(?:\d{1,3}[.,]\d{1,2}\s*kg\s*)?(\d{1,2}[.,]\d{1,2})\s*%/gim);
 // In the original Tanita layout the upper-right summary labels share one line.
 const top=s.match(/\bFat\s*Mass\s*[|\[\]]*\s*Bone\s*Mass\s*[|\[\]]*\s*Protein\s*[|\[\]]*\s*ECW[^\n]*\n([^\n]+)/i);
 if(top){let ns=[...top[1].matchAll(/(\d{1,3}[.,]\d{1,2})\s*k[gge]/gi)];if(ns.length===4)['fatMass','bone','bodyProtein','ecw'].forEach((k,i)=>add(k,ns[i][1]))}
 let d=scanDate(s);if(d)out.date=[d];return out
}
function segmentCandidates(text,kind){
 const out={},labels={trunk:'Tr[ua]nk',leftArm:'Left\\s*A(?:rm|rn|n|m)',rightArm:'Right\\s*A(?:rm|rn|n|m)',leftLeg:'Left\\s*Leg',rightLeg:'Right\\s*Leg'};
 const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 for(let [k,label] of Object.entries(labels)){
  let re=new RegExp('\\b(?:'+label+')\\b','i');
  for(let i=0;i<lines.length;i++){
   let m=lines[i].match(re);if(!m)continue;
   // Never search beyond the label's own line and immediate result line:
   // otherwise a missed limb label could attribute another limb's measurement to this one.
   let after=lines[i].slice(m.index+m[0].length),next=lines[i+1]||'',chunk=after+' '+next;
   if(new RegExp(Object.values(labels).join('|'),'i').test(next))chunk=after;
   const decimal='(\\d{1,3}[.,]\\d{1,2})',rx=kind==='muscle'?new RegExp(decimal+'\\s*k[gge]\\b','i'):new RegExp(decimal+'\\s*%\\s*(?:[/|l]|7|1)?\\s*'+decimal+'\\s*k[gge]\\b','i'),hit=chunk.match(rx);
   if(hit){let put=(key,v)=>{let f=fields.find(f=>f.key===key),n=Number(v.replace(',','.'));if(f&&n>=f.min&&n<=f.max)(out[key]??=[]).push(n)};if(kind==='muscle')put(k+'Muscle',hit[1]);else{put(k+'FatPct',hit[1]);put(k+'FatKg',hit[2])}}
  }
 }
 return out
}
function parse(parts){
 const all={};for(let t of parts){let c=t.startsWith('SEGMENT_MUSCLE\n')?segmentCandidates(t.slice(15),'muscle'):t.startsWith('SEGMENT_FAT\n')?segmentCandidates(t.slice(12),'fat'):candidates(t);for(let k of Object.keys(c))(all[k]??=[]).push(...c[k])}
 const values={},conflicts=[];for(let [k,ar] of Object.entries(all)){let u=[...new Set(ar)];if(u.length===1)values[k]=u[0];else conflicts.push(k)}
 if(values.waterPct!=null&&values.water!=null&&values.kg&&Math.abs(values.water/values.kg*100-values.waterPct)>2){delete values.waterPct;conflicts.push('waterPct')}
 return {values,conflicts}
}
function validate(values,today){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(values.date||'')||!scanDate('Date '+values.date)||values.date>today)throw Error('Enter the actual scan date (not a future date).');
 let record={date:values.date,source:'Tanita photo · user reviewed'};
 for(let f of fields){let raw=values[f.key];if(raw===null||raw===undefined||String(raw).trim()===''){if(f.required)throw Error('Enter '+f.label);continue}let v=Number(raw);if(!Number.isFinite(v)||v<f.min||v>f.max)throw Error('Check '+f.label);record[f.key]=v}
 return record
}
function checks(r){let w=[];if(r.kg&&r.fat&&r.fatMass!=null&&Math.abs(r.kg*r.fat/100-r.fatMass)>1)w.push('Fat mass does not closely match weight × body fat percentage.');if(r.kg&&r.fatMass!=null&&r.ffm!=null&&Math.abs(r.fatMass+r.ffm-r.kg)>1)w.push('Fat mass + fat-free mass does not closely match weight.');if(r.kg&&r.muscle!=null&&r.muscle>r.kg)w.push('Muscle mass exceeds weight.');if(r.kg&&r.water!=null&&r.water>r.kg)w.push('Body water exceeds weight.');if(r.ecw!=null&&r.icw!=null&&r.water!=null&&Math.abs(r.ecw+r.icw-r.water)>1)w.push('ECW + ICW differs from total body water.');
 if(r.waterPct!=null&&r.water!=null&&r.kg&&Math.abs(r.water/r.kg*100-r.waterPct)>2)w.push('Body water percentage differs from water mass / weight.');
 for(let suffix of ['Muscle','FatKg']){let keys=['trunk','leftArm','rightArm','leftLeg','rightLeg'].map(k=>k+suffix);let total=suffix==='Muscle'?r.muscle:r.fatMass;if(total!=null&&keys.every(k=>r[k]!=null)&&Math.abs(keys.reduce((a,k)=>a+r[k],0)-total)>2)w.push('Segment totals differ from reported whole-body '+(suffix==='Muscle'?'muscle':'fat')+' mass.')}
 return w}
function mergeScan(scans,r){const old=scans.find(x=>x.date===r.date);let record={...old,...r};return {scans:[...scans.filter(x=>x.date!==r.date),record],existing:!!old,record}}
// Every async stage must settle even if a browser worker never answers.
const TIMEOUT={script:25000,start:45000,read:45000,pdf:30000,image:20000};
function bounded(work,ms,label,signal){
 return new Promise((resolve,reject)=>{
  let timer,done=false;
  const finish=(fn,v)=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',cancel);fn(v)};
  const cancel=()=>finish(reject,Error('Cancelled'));
  if(signal?.aborted){cancel();return}
  signal?.addEventListener('abort',cancel,{once:true});
  timer=setTimeout(()=>finish(reject,Error(label+' timed out')),ms);
  Promise.resolve().then(work).then(v=>finish(resolve,v),e=>finish(reject,e instanceof Error?e:Error(String(e))));
 });
}
let scriptPromise;
function loadEngine(){
 if(root.Tesseract?.createWorker)return Promise.resolve(root.Tesseract);
 if(!scriptPromise){
  let script;
  scriptPromise=bounded(()=>new Promise((resolve,reject)=>{
   script=document.createElement('script');script.src=new URL('./ocr/tesseract.min.js?v=10',document.baseURI).href;
   script.onload=()=>root.Tesseract?.createWorker?resolve(root.Tesseract):reject(Error('OCR engine did not initialise'));
   script.onerror=()=>reject(Error('OCR engine could not load. Connect to the internet and retry'));
   document.head.appendChild(script);
  }),TIMEOUT.script,'OCR engine download').catch(e=>{script?.remove();scriptPromise=null;throw e});
 }
 return scriptPromise
}
function enoughText(parsed){let v=parsed.values;return !!(v.date&&v.kg&&v.fat&&Object.keys(v).length>=8)}
function canvasCrop(img,box){
 const [x,y,w,h]=box,IW=img.naturalWidth,IH=img.naturalHeight,sw=Math.max(1,Math.round(IW*w)),sh=Math.max(1,Math.round(IH*h)),scale=Math.min(3200/Math.max(IW,IH),1.8),c=document.createElement('canvas');c.width=Math.max(1,Math.round(sw*scale));c.height=Math.max(1,Math.round(sh*scale));let ctx=c.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,Math.round(IW*x),Math.round(IH*y),sw,sh,0,0,c.width,c.height);
 // Grayscale with gentle contrast; retain fine decimals.
 let data=ctx.getImageData(0,0,c.width,c.height);for(let i=0;i<data.data.length;i+=4){let v=(.299*data.data[i]+.587*data.data[i+1]+.114*data.data[i+2]);v=Math.min(255,Math.max(0,(v-128)*1.12+128));data.data[i]=data.data[i+1]=data.data[i+2]=v}ctx.putImageData(data,0,0);return c
}
// Render PDF on device (PDF.js) and use embedded text when present. Never send the document.
async function openPDF(file,onProgress,signal,onText=()=>{}){
 onProgress('Opening PDF locally');
 const pdfjs=await bounded(()=>import('./pdf/pdf.min.mjs'),TIMEOUT.pdf,'PDF engine download',signal),base=new URL('./pdf/',document.baseURI).href;
 pdfjs.GlobalWorkerOptions.workerSrc=base+'pdf.worker.min.mjs';
 const data=await bounded(()=>file.arrayBuffer(),TIMEOUT.pdf,'Reading PDF file',signal);
 const task=pdfjs.getDocument({data:new Uint8Array(data),wasmUrl:base+'wasm/',standardFontDataUrl:base+'standard_fonts/',isEvalSupported:false,enableXfa:false});
 const abort=()=>{try{Promise.resolve(task.destroy()).catch(()=>{})}catch{}};
 signal?.addEventListener('abort',abort,{once:true});
 let canvas,text='',pages=0,renderTask;
 try{
  let pdf=await bounded(()=>task.promise,TIMEOUT.pdf,'Opening PDF',signal);pages=pdf.numPages;
  let page=await bounded(()=>pdf.getPage(1),TIMEOUT.pdf,'Reading first PDF page',signal);
  try{
   const plain=await bounded(()=>page.getTextContent(),TIMEOUT.pdf,'Extracting PDF text',signal),rows=[];
   for(let item of plain.items){if(!item.str)continue;let y=item.transform[5],x=item.transform[4],row=rows.find(r=>Math.abs(r.y-y)<2.5);if(!row){row={y,items:[]};rows.push(row)}row.items.push({x,text:item.str})}
   text=rows.sort((a,b)=>b.y-a.y).map(r=>r.items.sort((a,b)=>a.x-b.x).map(x=>x.text).join(' ')).join('\n');
   onText(text,pages);
  }catch(e){if(signal?.aborted)throw e;onProgress('PDF text unavailable; rendering for OCR')}
  const v=page.getViewport({scale:1}),view=page.getViewport({scale:Math.min(4.25,3300/Math.max(v.width,v.height))});
  canvas=document.createElement('canvas');canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height);
  try{
   onProgress('Rendering first PDF page');
   renderTask=page.render({canvasContext:canvas.getContext('2d'),viewport:view,canvas});
   await bounded(()=>renderTask.promise,TIMEOUT.pdf,'PDF rendering',signal);
   let blob=await bounded(()=>new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PDF rendering failed')),'image/png')),TIMEOUT.image,'PDF preview',signal);
   return {blob,text,pages};
  }catch(e){if(signal?.aborted||!text.trim())throw e;return {blob:null,text,pages,warning:e.message}}
 }finally{signal?.removeEventListener('abort',abort);try{renderTask?.cancel()}catch{};if(canvas)canvas.width=canvas.height=1;abort()}
}
// Load the language bytes on the page, not via fetch inside a worker.
 // Android bundles may contain the uncompressed model; the website uses gzip.
async function loadLanguageData(base,onProgress,signal,attempt=1){
 const localAndroid=new URL(base).hostname==='appassets.androidplatform.net';
 const names=localAndroid?['eng.traineddata','eng.traineddata.gz']:['eng.traineddata.gz','eng.traineddata'];
 let errors=[];
 for(const name of names){
  const controller=new AbortController(),cancel=()=>controller.abort();
  signal?.addEventListener('abort',cancel,{once:true});
  try{
   onProgress('Loading English OCR language file ('+(name.endsWith('.gz')?'compressed':'uncompressed')+')');
   const data=await bounded(async()=>{
    const response=await fetch(base+name+'?v=10'+(attempt>1?'&retry=1':''),{signal:controller.signal});
    if(!response.ok)throw Error('HTTP '+response.status);
    const bytes=new Uint8Array(await response.arrayBuffer());
    // Reject a missing/HTML/truncated asset before the worker tries to use it.
    const compressed=bytes[0]===31&&bytes[1]===139;
    if(compressed?bytes.length!==1984257:bytes.length!==4113088)throw Error('Incomplete or invalid English language file');
    return bytes;
   },20000,'English language file',signal);
   onProgress('English language file loaded');
   return {code:'eng',data};
  }catch(e){if(signal?.aborted)throw e;errors.push(name+': '+e.message)}
  finally{signal?.removeEventListener('abort',cancel);controller.abort()}
 }
 throw Error('English OCR language file unavailable ('+errors.join('; ')+')');
}
// Start a fresh worker once more if startup fails. The bundled client exposes
// the native worker before initialisation so timeouts/abort can terminate it.
async function startWorker(onProgress,signal){
 const base=new URL('./ocr/',document.baseURI).href;
 let last;
 for(let attempt=1;attempt<=2;attempt++){
  let raw,worker,closed=false,fail;
  const stop=()=>{if(closed)return;closed=true;try{raw?.terminate()}catch{}};
  let failure=new Promise((_,reject)=>{fail=reject});failure.catch(()=>{});
  signal?.addEventListener('abort',stop,{once:true});
  try{
   onProgress(attempt===1?'Preparing OCR engine':'Retrying OCR engine (2 of 2)');
   const T=await bounded(loadEngine,TIMEOUT.script,'OCR engine download',signal);
   const language=await loadLanguageData(base,onProgress,signal,attempt);
   worker=await bounded(()=>Promise.race([failure,T.createWorker([language],1,{
    workerPath:base+'worker.min.js?v=10',workerBlobURL:false,corePath:base+'tesseract-core-lstm.js',
    gzip:true,cacheMethod:'none',
    onWorker:w=>{raw=w;if(closed)w.terminate();else{w.addEventListener('error',e=>fail(Error(e.message||'OCR worker failed to start')));w.addEventListener('messageerror',()=>fail(Error('OCR worker communication failed')))}},
    errorHandler:e=>fail(Error(String(e))),
    logger:m=>{if(!closed&&!signal?.aborted)onProgress((m.status||'Preparing OCR')+(Number.isFinite(m.progress)?' · '+Math.round(m.progress*100)+'%':''))}
   })]),TIMEOUT.start,'OCR startup',signal);
   await bounded(()=>Promise.race([failure,worker.setParameters({tessedit_pageseg_mode:'6'})]),TIMEOUT.start,'OCR configuration',signal);
   return {worker,failure,stop:()=>{signal?.removeEventListener('abort',stop);stop();if(!raw)try{Promise.resolve(worker.terminate()).catch(()=>{})}catch{}}};
  }catch(e){last=e;stop();signal?.removeEventListener('abort',stop);if(signal?.aborted)throw e}
 }
 throw Error('OCR could not start after two attempts: '+last.message+'. Check your connection and retry');
}
async function recognize(url,onProgress,signal,embeddedText='',onPartial=()=>{},forceOCR=false){
 if(signal?.aborted)throw Error('Cancelled');
 const texts=embeddedText.trim()?[embeddedText]:[],direct=parse(texts);
 // A sufficiently readable text PDF does not depend on the OCR engine.
 if(enoughText(direct)&&!forceOCR){onProgress('PDF text extracted');return direct}
 if(!url)throw Error('No image preview available for OCR; use the extracted text or enter values manually');
 onProgress('Decoding report image');
 let img=new Image();img.src=url;await bounded(()=>img.decode(),TIMEOUT.image,'Image decoding',signal);
 if(!img.naturalWidth||!img.naturalHeight)throw Error('Image could not be decoded. Try a scanned PDF, JPEG or PNG');
 let session;
 try{
  session=await startWorker(onProgress,signal);
  const portrait=img.naturalHeight>=img.naturalWidth*1.24;
  const read=async(box,label,prefix='')=>{
   if(signal?.aborted)throw Error('Cancelled');
   onProgress(label);const c=canvasCrop(img,box);
   try{let r=await bounded(()=>Promise.race([session.failure,session.worker.recognize(c)]),TIMEOUT.read,label,signal);texts.push(prefix+r.data.text);onPartial(parse(texts));return r.data.text}
   finally{c.width=1;c.height=1}
  };
  let baseText=embeddedText;
  if(forceOCR||!enoughText(direct))baseText+='\n'+await read(portrait?[0,0,1,.59]:[0,0,1,1],'Reading main report');
  if(portrait&&/TANITA|MC[- ]?980|Body Composition Analyzer/i.test(baseText)){
   await read([.09,.17,.46,.22],'Reading weight and composition');
   await read([.405,.115,.142,.03],'Reading scan height');
   await read([.10,.30,.45,.19],'Reading water and metabolism');
   await read([.105,.362,.215,.045],'Reading visceral rating');
   await read([.105,.408,.425,.075],'Reading body water values');
   await read([.115,.408,.18,.047],'Reading total body water');
   await read([.55,.17,.42,.145],'Reading composition summary');
   await read([.115,.515,.175,.128],'Reading trunk and left-side muscle','SEGMENT_MUSCLE\n');
   await read([.375,.551,.16,.093],'Reading right-side muscle','SEGMENT_MUSCLE\n');
   await read([.545,.515,.176,.128],'Reading trunk and left-side fat','SEGMENT_FAT\n');
   await read([.815,.551,.15,.093],'Reading right-side fat','SEGMENT_FAT\n');
  }
  let p=parse(texts);
  if(portrait&&(!p.values.kg||!p.values.fat||!p.values.date)&&!signal?.aborted){await read([0,0,1,1],'Checking full report');p=parse(texts)}
  return p
 }finally{session?.stop()}
}
const api={fields,parse,validate,checks,mergeScan,recognize,openPDF,bounded,enoughText,loadLanguageData};
if(typeof module!=='undefined')module.exports=api;else root.Tanita=api
})(globalThis);
