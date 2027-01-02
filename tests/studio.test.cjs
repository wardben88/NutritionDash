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

test('Pulse hero photos are local, bundled in native and offline web, and each route is styled',()=>{
 const css=read('midnight.css'),sw=read('sw.js'),gradle=read('android/app/build.gradle.kts');
 for(const filename of ['pulse-hero.webp','pulse-swim.webp','pulse-bike.webp','pulse-recovery.webp']){
  assert.ok(fs.statSync(filename).size>0);assert.ok(fs.statSync(filename).size<150000);assert.ok(css.includes(filename));assert.ok(sw.includes(filename));assert.ok(gradle.includes(filename));
 }
 assert.match(sw,/shell-v171/);
});
