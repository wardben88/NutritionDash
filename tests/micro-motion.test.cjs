const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8');
const app=read('app.js'),css=read('midnight.css'),circuit=read('circuit.js'),native=read('android/app/src/main/assets-overlay/android-sync.js');
test('toast is specific to confirmed outcomes and does not animate with motion off',()=>{
 const attrs={},calls=[],node={textContent:'',setAttribute(k,v){attrs[k]=v},animate(k,o){calls.push(o);return {cancel(){calls.push('cancel')}}}};
 const ctx=vm.createContext({$:()=>node,document:{documentElement:{dataset:{motion:'off'}}},setTimeout:()=>1,clearTimeout(){}});
 vm.runInContext(app.slice(app.indexOf('function toast('),app.indexOf('function save(')),ctx);
 vm.runInContext("toast('Saved','success')",ctx);assert.equal(attrs['data-feedback'],'success');assert.equal(node.textContent,'Saved');assert.equal(calls.length,0);
 ctx.document.documentElement.dataset.motion='on';
 vm.runInContext("toast('Not saved','error')",ctx);assert.equal(attrs['data-feedback'],'error');assert.equal(calls[0].duration,180);
 vm.runInContext("toast('Status')",ctx);assert.equal(attrs['data-feedback'],'neutral');assert.ok(calls.includes('cancel'));
});
test('busy marker reflects the source flag, never a fake readiness or sync signal',()=>{
 assert.match(app,/if\(snap\?\.busy\|\|calendarNativeStatus\.busy\)\{kind='busy'/);
 assert.match(app,/b\.setAttribute\('aria-busy',String\(kind==='busy'\)\)/);
 assert.match(native,/aria-busy="[^]*?String\(!!s\.busy\)/);
 assert.match(native,/s\.busy\?'disabled'/);
 assert.match(native,/s\.busy\?'<span class="studio-inline-loader" aria-hidden="true"><\/span>Syncing…'/);
});
test('Circuit confirms only after persistence and one haptic per action',()=>{
 assert.match(circuit,/if\(!host\.save\(next,false\)\)return false;\s*if\(\['start','quick-start','done','finish'\]\.includes\(a\)\)host\.haptic/);
 assert.doesNotMatch(app,/\['start','done','quick-start'\]\.includes\(b\.dataset\.c17\)/);
 assert.match(circuit,/if\(commit\(a,arg\)\)\{redraw[^]*?if\(a==='done'\)root\.querySelector\('\.c17-tap'\)/);
 assert.match(circuit,/lastSaved\?'success':'neutral'/);
});
test('new motion is scoped, finite except an active sync or running Circuit, and reduced-motion gated',()=>{
 const added=css.split('/* V14.1')[1];assert.ok(added);
 const live=added.match(/animation:[^;\n}]*/g);
 assert.ok(live.every(a=>!a.includes('infinite')||a.includes('micro-spin')||a.includes('studio-orbit')));
 assert.match(added,/:root\[data-motion="on"\] \.studio-circuit-ring\.running \.studio-timer-orbit\{animation:studio-orbit/);
 assert.match(added,/@media\(prefers-reduced-motion:no-preference\)/);
 assert.match(added,/:root\[data-motion="on"\]/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(app,/if\(motionEnabled\(\)&&icon\.animate\)/);
});
