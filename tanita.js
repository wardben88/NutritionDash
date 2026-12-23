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
 {key:'height',label:'Scan height (cm)',min:0,max:260}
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
 let d=scanDate(s);if(d)out.date=[d];return out
}
function parse(parts){
 const all={};for(let t of parts){let c=candidates(t);for(let k of Object.keys(c))(all[k]??=[]).push(...c[k])}
 const values={},conflicts=[];for(let [k,ar] of Object.entries(all)){let u=[...new Set(ar)];if(u.length===1)values[k]=u[0];else conflicts.push(k)}
 return {values,conflicts}
}
function validate(values,today){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(values.date||'')||!scanDate('Date '+values.date)||values.date>today)throw Error('Enter the actual scan date (not a future date).');
 let record={date:values.date,source:'Tanita photo · user reviewed'};
 for(let f of fields){let raw=values[f.key];if(raw===null||raw===undefined||String(raw).trim()===''){if(f.required)throw Error('Enter '+f.label);continue}let v=Number(raw);if(!Number.isFinite(v)||v<f.min||v>f.max)throw Error('Check '+f.label);record[f.key]=v}
 return record
}
function checks(r){let w=[];if(r.kg&&r.fat&&r.fatMass!=null&&Math.abs(r.kg*r.fat/100-r.fatMass)>1)w.push('Fat mass does not closely match weight × body fat percentage.');if(r.kg&&r.fatMass!=null&&r.ffm!=null&&Math.abs(r.fatMass+r.ffm-r.kg)>1)w.push('Fat mass + fat-free mass does not closely match weight.');if(r.kg&&r.muscle!=null&&r.muscle>r.kg)w.push('Muscle mass exceeds weight.');if(r.kg&&r.water!=null&&r.water>r.kg)w.push('Body water exceeds weight.');return w}
function mergeScan(scans,r){const old=scans.find(x=>x.date===r.date);let record={...old,...r};return {scans:[...scans.filter(x=>x.date!==r.date),record],existing:!!old,record}}
let scriptPromise;
function loadEngine(){
 if(root.Tesseract)return Promise.resolve(root.Tesseract);
 if(!scriptPromise)scriptPromise=new Promise((resolve,reject)=>{let s=document.createElement('script');s.src=new URL('./ocr/tesseract.min.js',document.baseURI).href;s.onload=()=>resolve(root.Tesseract);s.onerror=()=>reject(Error('OCR engine could not load. Connect to the internet and retry, or enter the numbers manually.'));document.head.appendChild(s)}).catch(e=>{scriptPromise=null;throw e});return scriptPromise
}
function canvasCrop(img,box){
 const [x,y,w,h]=box,IW=img.naturalWidth,IH=img.naturalHeight,sw=Math.max(1,Math.round(IW*w)),sh=Math.max(1,Math.round(IH*h)),scale=Math.min(3200/Math.max(IW,IH),1.8),c=document.createElement('canvas');c.width=Math.max(1,Math.round(sw*scale));c.height=Math.max(1,Math.round(sh*scale));let ctx=c.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,Math.round(IW*x),Math.round(IH*y),sw,sh,0,0,c.width,c.height);
 // Grayscale with gentle contrast; retain fine decimals.
 let data=ctx.getImageData(0,0,c.width,c.height);for(let i=0;i<data.data.length;i+=4){let v=(.299*data.data[i]+.587*data.data[i+1]+.114*data.data[i+2]);v=Math.min(255,Math.max(0,(v-128)*1.12+128));data.data[i]=data.data[i+1]=data.data[i+2]=v}ctx.putImageData(data,0,0);return c
}
async function recognize(url,onProgress,signal){
 if(signal?.aborted)throw Error('Cancelled');
 let img=new Image();img.src=url;await img.decode();
 if(!img.naturalWidth||!img.naturalHeight)throw Error('Photo could not be decoded. Try a JPEG or PNG.');
 const T=await loadEngine(),base=new URL('./ocr/',document.baseURI).href;
 let worker;
 const check=()=>{if(signal?.aborted)throw Error('Cancelled')};
 const abort=()=>worker?.terminate().catch(()=>{});signal?.addEventListener('abort',abort,{once:true});
 try{
  let stage='Preparing OCR';worker=await T.createWorker('eng',1,{workerPath:base+'worker.min.js',workerBlobURL:false,corePath:base+'tesseract-core-lstm.js',langPath:base.replace(/\/$/,''),gzip:true,cacheMethod:'none',logger:m=>{if(!signal?.aborted)onProgress(stage+' · '+m.status+(Number.isFinite(m.progress)?' '+Math.round(m.progress*100)+'%':''))}});
  check();await worker.setParameters({tessedit_pageseg_mode:'6'});
  const texts=[],portrait=img.naturalHeight>=img.naturalWidth*1.24;
  const read=async(box,label)=>{check();stage=label;onProgress(label);const c=canvasCrop(img,box);try{let r=await worker.recognize(c);check();texts.push(r.data.text)}finally{c.width=1;c.height=1}};
  await read(portrait?[0,0,1,.59]:[0,0,1,1],'Reading report');
  let p=parse(texts);
  if(portrait&&/TANITA|MC[- ]?980|Body Composition Analyzer/i.test(texts[0])){
   await read([.09,.17,.46,.22],'Reading result table');
   p=parse(texts);
  }
  if(portrait&&(!p.values.kg||!p.values.fat||!p.values.date)&&!signal?.aborted){await read([0,0,1,1],'Checking full photo');p=parse(texts)}
  return p
 }finally{signal?.removeEventListener('abort',abort);if(worker)try{await worker.terminate()}catch{}}
}
const api={fields,parse,validate,checks,mergeScan,recognize};
if(typeof module!=='undefined')module.exports=api;else root.Tanita=api
})(globalThis);
