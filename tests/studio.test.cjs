const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('Studio uses recorded readiness only and separates milestone progress from readiness',()=>{
 const app=read('app.js');
 assert.match(app,/h\?\.last\?\.date===today\(\)&&Number\.isFinite\(h\.value\)/);
 assert.match(app,/No score today/);
 assert.match(app,/Milestones completed/);
 assert.match(app,/Plan evidence, not a physiological readiness percentage/);
 assert.match(app,/studioBrief\(q\)\+dailyVitals\(q\)/);
});
test('Studio respects safe areas, reduced motion, chart inspection and Circuit timer',()=>{
 const css=read('midnight.css'),app=read('app.js'),circuit=read('circuit.js');
 assert.match(css,/bottom:calc\(12px \+ env\(safe-area-inset-bottom\)\)/);
 assert.match(css,/prefers-reduced-motion:no-preference/);
 assert.match(app,/canvas\.onkeydown/);
 assert.match(app,/if\(r\.width<1\|\|r\.height<1\)return/);
 assert.match(circuit,/host\.haptic\?\.\(\)/);
 assert.match(circuit,/studio-circuit-ring/);
});
