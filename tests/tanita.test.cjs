const test=require('node:test');
const assert=require('node:assert/strict');
const Tanita=require('../tanita.js');
const text='Date 23/12/2026\nWeight 91.0 kg\nFat 20.0 %\nFat Mass 18.2 kg\nFFM 72.8 kg\nMuscle Mass 65.0 kg\nTBW 45.0 kg\nVisceral Fat Rating 8';
test('text PDF can be parsed without creating an OCR worker or decoding image',async()=>{
 const r=await Tanita.recognize(null,()=>{},undefined,text);
 assert.equal(r.values.kg,91);assert.equal(r.values.fat,20);assert.equal(r.values.date,'2026-12-23');assert.equal(r.values.muscle,65);
});
test('a stalled stage times out; abort releases a stalled stage immediately',async()=>{
 await assert.rejects(Tanita.bounded(()=>new Promise(()=>{}),10,'OCR startup'),/OCR startup timed out/);
 let a=new AbortController(),p=Tanita.bounded(()=>new Promise(()=>{}),1000,'OCR',a.signal);a.abort();
 await assert.rejects(p,/Cancelled/);
});
test('conflicts and same-date merging preserve previously recorded optional values',()=>{
 let r=Tanita.parse([text,'Weight 92.0 kg']);assert.equal(r.values.kg,undefined);assert.ok(r.conflicts.includes('kg'));
 let record=Tanita.validate({date:'2026-12-23',kg:91,fat:20},'2026-12-25');
 let merged=Tanita.mergeScan([{date:'2026-12-23',muscle:65,kg:92},{date:'2026-11-23',kg:93}],record);
 assert.equal(merged.scans.length,2);assert.equal(merged.record.muscle,65);assert.equal(merged.record.kg,91);
});
test('OCR init failure retries with a new worker, terminates each and exposes a clear error',async()=>{
 global.document={baseURI:'https://example.test/NutritionDash/'};
 global.Image=class{constructor(){this.naturalWidth=1000;this.naturalHeight=700} async decode(){}};
 let attempts=0,stops=0;
 global.Tesseract={createWorker:async(_lang,_mode,opts)=>{
  attempts++;opts.onWorker({terminate(){stops++},addEventListener(){}});
  opts.errorHandler('simulated core failure');return new Promise(()=>{});
 }};
 try{await assert.rejects(Tanita.recognize('blob:fake',()=>{}),/after two attempts.*simulated core failure/);
 assert.equal(attempts,2);assert.equal(stops,2)}
 finally{delete global.document;delete global.Image;delete global.Tesseract}
});
test('OCR can succeed on retry and reports partial results before finishing',async()=>{
 global.document={baseURI:'https://example.test/NutritionDash/',createElement:()=>({getContext:()=>({fillRect(){},drawImage(){},getImageData(){return {data:new Uint8ClampedArray(4)}},putImageData(){}})})};
 global.Image=class{constructor(){this.naturalWidth=1000;this.naturalHeight=700}async decode(){}};
 let attempts=0,stops=0,partial;
 global.Tesseract={createWorker:async(_lang,_mode,opts)=>{
  attempts++;opts.onWorker({terminate(){stops++},addEventListener(){}});
  if(attempts===1)throw Error('first startup failed');
  return {setParameters:async()=>{},recognize:async()=>({data:{text}})};
 }};
 try{const r=await Tanita.recognize('blob:fake',()=>{},undefined,'',p=>partial=p);assert.equal(r.values.kg,91);assert.equal(partial.values.fat,20);assert.equal(attempts,2);assert.equal(stops,2)}
 finally{delete global.document;delete global.Image;delete global.Tesseract}
});
test('cancelling startup kills the not-yet-initialised worker without retrying',async()=>{
 global.document={baseURI:'https://example.test/NutritionDash/'};
 global.Image=class{constructor(){this.naturalWidth=1000;this.naturalHeight=700}async decode(){}};
 let started,stops=0,attempts=0;
 const ready=new Promise(r=>started=r),a=new AbortController();
 global.Tesseract={createWorker:async(_lang,_mode,opts)=>{
  attempts++;opts.onWorker({terminate(){stops++},addEventListener(){}});started();
  return new Promise(()=>{});
 }};
 try{let p=Tanita.recognize('blob:fake',()=>{},a.signal);await ready;a.abort();await assert.rejects(p,/Cancelled/);assert.equal(attempts,1);assert.equal(stops,1)}
 finally{delete global.document;delete global.Image;delete global.Tesseract}
});
