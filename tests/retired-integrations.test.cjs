const fs=require('node:fs'),assert=require('node:assert/strict'),test=require('node:test');
test('retired companion sync no longer opens or accepts messages; Circuit CSV import remains available',()=>{
 const app=fs.readFileSync('app.js','utf8'),html=fs.readFileSync('index.html','utf8'),sw=fs.readFileSync('sw.js','utf8');
 assert.doesNotMatch(app,/circuit17-ready|circuit17-result|circuit17-history|listenCircuitSync|circuit-17-strength\.trustworthyion32/);
 assert.match(app,/function saveCircuitCsv/);assert.match(app,/id="circuitImport"/);assert.match(app,/C\.mergeCircuits/);
 for(const source of [html,sw])assert.doesNotMatch(source,/tanita\.js|\.\/ocr\/|\.\/pdf\//);
 assert.match(html,/V15\.2/);
});
