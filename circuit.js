(function(root){
"use strict";
const legacyExercises=[
{n:"Kettlebell bicep curls",target:"10 reps",gear:"Kettlebell",type:["Kettlebell"],area:"Arms",steps:["Stand tall and hold the kettlebell by its horns in both hands, arms down in front of you.","Keep your elbows close to your ribs and curl the bell toward your chest.","Lower slowly to the starting position."],tip:"Keep wrists neutral and avoid swinging your torso. Use a manageable weight."},
{n:"Prone T raises",target:"10 reps",gear:"Bodyweight",type:["Bodyweight"],area:"Upper back",steps:["Lie face-down with arms extended out to the sides in a T, thumbs pointing up.","Gently draw your shoulder blades together and lift both arms a short distance off the floor.","Pause briefly, then lower slowly."],tip:"Keep your neck neutral and avoid lifting or arching your lower back. This is a lighter alternative to banded reverse flyes."},
{n:"Kettlebell side bends",target:"10 reps per side",gear:"Kettlebell",type:["Kettlebell"],area:"Core",side:true,steps:["Stand with feet hip-width apart and hold a kettlebell in one hand at your side.","Bend gently toward the weighted side without rotating or leaning forward.","Return to upright under control, then repeat on the other side."],tip:"Stay within a comfortable range; don't force the stretch."},
{n:"Single-arm farmer’s walk",target:"30–40 m per side",gear:"Kettlebell",type:["Kettlebell"],area:"Core · Grip",side:true,distance:true,steps:["Hold a kettlebell at one side, with your other arm relaxed.","Walk 30–40 metres with tall posture and level shoulders.","Set the kettlebell down safely, swap hands and repeat."],tip:"Use a clear, level walking area. Avoid leaning toward or away from the weight."},
{n:"Quadruped glute kickbacks",target:"12 reps per side",gear:"Bodyweight",type:["Bodyweight"],area:"Glutes",side:true,steps:["Start on your hands and knees with hands below shoulders and knees below hips.","Keeping one knee bent, lift that thigh backward until it is roughly in line with your torso.","Lower slowly and repeat on the other leg."],tip:"Keep the pelvis level and ribs down. Move at the hip, not the lower back."},
{n:"Side-lying hip abductions",target:"12 reps per side",gear:"Bodyweight",type:["Bodyweight"],area:"Glutes · Hips",side:true,steps:["Lie on your side with hips stacked, bottom knee bent for support and top leg straight.","Raise the top leg slowly, keeping your toes pointing forward and pelvis still.","Lower under control and repeat on your other side."],tip:"Raise only as far as you can without rolling your hips backward."},
{n:"Single-arm kettlebell floor press",target:"10 reps per side",gear:"Kettlebell",type:["Kettlebell"],area:"Chest",side:true,steps:["Lie on your back with knees bent and feet flat. Hold the bell securely above your chest with one hand.","Lower until your upper arm gently touches the floor, elbow angled slightly away from your torso.","Press back up without twisting your trunk. Switch arms after your reps."],tip:"Use a weight you can control and keep your wrist straight. The press targets the chest with help from the triceps and shoulders."},
{n:"Plank shoulder taps",target:"6 reps per side",gear:"Bodyweight",type:["Bodyweight"],area:"Core",side:true,steps:["Start in a high plank with hands beneath shoulders and feet slightly wider than hip-width.","Lift one hand and gently tap the opposite shoulder without allowing your hips to rotate.","Return your hand to the floor and alternate sides."],tip:"Widen your feet or use a stable elevated surface to make it easier. Resist twisting, as in a Pallof press."},
{n:"Single-arm kettlebell row",target:"10 reps per side",gear:"Kettlebell",type:["Kettlebell"],area:"Back",side:true,steps:["Stand in a staggered stance, hinge at your hips and brace your free hand on your front thigh.","Let the kettlebell hang from your other arm, then pull your elbow back toward your ribs.","Lower under control and repeat on the opposite side."],tip:"Keep your spine neutral and hips square. Avoid shrugging or twisting to lift the bell."},
{n:"Controlled rotational punches",target:"10 reps per side",gear:"Bodyweight",type:["Bodyweight"],area:"Core · Shoulders",side:true,steps:["Stand in a stable staggered stance, hands near your chest.","Gently pivot through the hips and rear foot while reaching one fist forward at chest height.","Return under control, then repeat on the opposite side."],tip:"Keep the punches smooth and unweighted, without locking your elbow. This retains the movement pattern but is lighter than the band version."},
{n:"Half-kneeling kettlebell press",target:"8–10 reps per side",gear:"Kettlebell",type:["Kettlebell"],area:"Shoulders · Core",side:true,steps:["Kneel on one knee with the other foot planted. Hold a kettlebell near your shoulder.","Brace gently and press upward while keeping your ribs over your pelvis.","Lower the bell under control and repeat on the other side."],tip:"Use padding under your knee. Select a weight you can press without arching your back."},
{n:"Kettlebell woodchoppers",target:"8–10 reps per side",gear:"Kettlebell",type:["Kettlebell"],area:"Core",side:true,steps:["Hold a light kettlebell with both hands and stand with feet apart.","Move the kettlebell diagonally from one hip toward the opposite shoulder, rotating gently through your hips.","Reverse the motion slowly and repeat on each side."],tip:"Use a comfortable range and avoid twisting a fixed lower back."},
{n:"Push-ups with mountain climbers",target:"20 reps",gear:"Bodyweight",type:["Bodyweight"],area:"Chest · Core",steps:["Start in a high plank with hands beneath your shoulders.","Lower and press back up in a controlled push-up.","Return to plank, then drive your knees toward your chest one at a time. Repeat."],tip:"The source lists 20 reps without defining the combination count. Use a consistent count and scale as needed. An incline push-up is a useful modification."},
{n:"Kettlebell V-ups (jackknives)",target:"10 reps",gear:"Kettlebell",type:["Kettlebell"],area:"Core",steps:["Lie on your back with a light kettlebell held securely in both hands or begin without weight.","Exhale as you lift your torso and legs toward each other, keeping the movement controlled.","Lower slowly and stop before your lower back arches."],tip:"Try bent-knee tuck-ups or unweighted V-ups first. Keep the weight away from your face."},
{n:"Back hyperextensions",target:"12 reps",gear:"Bodyweight",type:["Bodyweight"],area:"Lower back · Glutes",steps:["For the equipment-free version, lie face-down with hands beside your body or near your temples.","Gently lift your chest a short distance from the floor, keeping your neck in line with your spine.","Lower under control without forcing your back into a deep arch."],tip:"Use a small comfortable range. The floor variation differs from a bench hyperextension."},
{n:"Back extension with rotation",target:"8 reps per side",gear:"Bodyweight",type:["Bodyweight"],area:"Back · Core",side:true,steps:["Lie face-down with your hands near your temples and feet on the floor.","Lift your upper chest slightly and gently turn toward one side, moving within a comfortable range.","Return to centre, lower and repeat on the other side."],tip:"Keep the movement small and controlled; skip rotation if it's uncomfortable."},
{n:"Cross-body dead bug with punch",target:"10 reps per side",gear:"Bodyweight",type:["Bodyweight"],area:"Core",side:true,steps:["Lie on your back with knees above hips and arms reaching upward.","Slowly extend one leg while reaching or punching the opposite arm forward across your body.","Return to centre and alternate, keeping your trunk steady."],tip:"Keep your lower back gently against the floor. Bend the working knee or shorten the reach if needed."}
];
// Plan 3 is exclusively single-kettlebell. Keep plan 2 available for saved drafts.
const kb=(n,target,area,img,steps,tip,side=false)=>({n,target,gear:"Kettlebell",type:["Kettlebell"],area,img:"./circuit/fullbody/"+img+".webp",steps,tip,side});
const reuse=i=>({...legacyExercises[i],img:"./circuit/exercises/"+String(i+1).padStart(2,"0")+".webp"});
const exercises=[
kb("Kettlebell goblet squat","8–10 reps","Quads · Glutes","squat",["Hold the bell by its horns close to your chest, feet comfortably apart.","Sit down between your hips, keeping your whole feet grounded.","Stand tall without leaning back."],"Keep knees tracking over toes; squat only to a comfortable depth."),
reuse(8),
reuse(6),
kb("Kettlebell deadlift","8–10 reps","Hamstrings · Glutes · Back","deadlift",["Place the bell between your feet and hinge back at the hips with soft knees.","Grip the handle with both hands, brace and stand tall.","Hinge back, lowering the bell under control to the floor."],"Keep your back neutral and the bell close to your legs."),
reuse(10),
kb("Kettlebell goblet reverse lunge","6–8 reps per side","Quads · Glutes","lunge",["Hold the bell close to your chest and stand tall.","Step one foot back, bending both knees within a comfortable range.","Drive through the front foot to stand; repeat before switching sides."],"Use a short step and controlled depth; keep your front knee aligned with your foot.",true),
reuse(0),
reuse(3),
kb("Kickstand kettlebell Romanian deadlift","6–8 reps per side","Hamstrings · Glutes","kickstand",["Hold the bell in front with both hands; step one foot slightly behind with its heel raised.","Keep most weight on the front leg, hinge at the hips and lower the bell close to the front shin.","Return to standing, then switch stance."],"Keep hips square, back neutral and stop at a comfortable stretch.",true),
kb("Close-grip kettlebell floor press","8–10 reps","Triceps · Chest","closepress",["Lie on your back with knees bent; hold the bell securely by its horns above your chest.","Lower toward the chest with elbows close to your sides.","Press straight up without flaring the ribs."],"Use a light, controllable weight and a secure two-handed grip."),
kb("Kettlebell standing calf raise","10–12 reps","Calves","calf",["Hold the bell close to your chest, standing on a flat, stable floor.","Rise slowly onto the balls of both feet.","Pause briefly and lower your heels under control."],"Keep your balance; use a lighter bell if you cannot remain steady."),
reuse(11),
kb("Kettlebell goblet lateral lunge","6–8 reps per side","Hips · Adductors · Glutes","lateral",["Hold the bell close to your chest with both hands.","Step sideways and sit into the stepping hip while keeping the other leg comfortably straight.","Push through the bent leg to return to centre; repeat on the other side."],"Keep the stepping foot flat and knee tracking over toes.",true),
kb("Kettlebell glute bridge","8–10 reps","Glutes · Hamstrings","bridge",["Lie on your back with knees bent and both feet flat. Place a padded bell securely across the front of your hips and hold it with both hands.","Squeeze your glutes and raise your hips until shoulders, hips and knees form a comfortable line.","Lower slowly, keeping the bell steady."],"Start light; avoid pressure on bony areas and do not arch your lower back."),
kb("Kettlebell halo","4–6 reps per direction","Shoulders · Core","halo",["Stand tall and hold a light bell securely by its horns in front of your chest.","Slowly circle the bell around your head, keeping it close but clear of your head.","Return to the front and repeat in the opposite direction."],"Only use a very light bell you can control; skip if the movement is uncomfortable.",true),
kb("Kettlebell dead bug","6–8 reps per side","Core","deadbug",["Lie on your back with knees above hips; hold a light bell securely with both hands above your chest, away from your face.","Keeping the bell still, slowly extend one leg without arching your lower back.","Return that leg and repeat on the other side."],"Keep the reach short and bend your knees if needed; skip if you cannot hold the bell securely.",true),
kb("Kettlebell front rack march","8 lifts per rack side","Core · Hips · Shoulders","march",["Stand tall with the bell supported in one front rack position near your shoulder.","March in place with small alternating knee lifts, keeping the torso steady.","Put the bell down safely, change rack sides and repeat."],"Avoid leaning back or sideways; use a lighter bell if balance is difficult.",true)
];
const pushPressCindyExercises=[
 {n:"Kettlebell push press",target:"5 reps",count:5,gear:"Kettlebell",type:["Kettlebell"],area:"Shoulders · Triceps · Legs",steps:["Hold a manageable kettlebell securely by its horns at chest height.","Dip slightly at the knees, then drive through your legs and press the bell overhead.","Lower under control to chest height and reset."],tip:"Five total reps using both hands. Keep ribs down and stop if you cannot control the bell overhead."},
 {n:"Push-ups",target:"10 reps",count:10,gear:"Bodyweight",type:["Bodyweight"],area:"Chest · Triceps · Core",steps:["Start in a straight high plank.","Lower your chest under control with elbows angled back.","Press back up while maintaining a straight torso."],tip:"Use a stable elevated surface if floor push-ups compromise your form."},
 {n:"Air squats",target:"15 reps",count:15,gear:"Bodyweight",type:["Bodyweight"],area:"Quads · Glutes",steps:["Stand with feet comfortably apart.","Sit down between your hips with heels grounded.","Stand tall to complete each rep."],tip:"Keep knees tracking over toes and use a comfortable depth."}
];
const cindyExercises=[
 {n:"Inverted rows",target:"5 reps",count:5,gear:"Bodyweight · secure low bar or rings",type:["Bodyweight"],area:"Upper back · Biceps · Core",steps:["Use a stable, load-rated low bar or securely anchored rings. Grasp with both hands and set your feet firmly on the ground.","Brace your torso in a straight line and pull your chest toward the bar or handles.","Lower slowly until your arms are comfortably extended, then repeat."],tip:"Adjust the body angle to a manageable difficulty; use a more upright position if needed. Do not use loose furniture or an unsecured bar."},
 ...pushPressCindyExercises.slice(1)
];
const CINDY_SECONDS=1200,CINDY_MAX_ROUNDS=400;
const cindyMoves=d=>d?.variant==='inverted-row'?cindyExercises:pushPressCindyExercises;
const workoutExercises=d=>d.plan===4?cindyMoves(d):d.plan===3?exercises:legacyExercises;
const cindyRemaining=(d,ms=Date.now())=>Math.max(0,Math.ceil((d.start+CINDY_SECONDS*1000-ms)/1000));
const cindyScore=entries=>{let rounds=0,reps=0;for(const e of entries){if(e.done&&e.exercise==="Air squats"){rounds++;reps=0}else reps+=e.reps||0}return {rounds,reps}};
const scoreText=h=>{const a=cindyScore(h.entries);return a.rounds+" rounds + "+a.reps+" reps"};
function validCindy(d){
 const moves=cindyMoves(d);
 return d&&d.plan===4&&(d.variant===undefined||d.variant==='inverted-row')&&(d.simple===undefined||d.simple===true)&&(!d.simple||(d.reps===0&&d.load===''&&d.effort==null))&&int(d.start,0,8640000000000000)&&d.phase==='exercise'&&int(d.round,1,CINDY_MAX_ROUNDS)&&int(d.index,0,2)&&Array.isArray(d.logs)&&d.logs.length===(d.round-1)*3+d.index&&int(d.reps,0,moves[d.index].count)&&d.repsOther===0&&d.side==='left'&&typeof d.load==='string'&&d.load.length<=120&&(d.effort==null||['easy','moderate','hard'].includes(d.effort))&&d.logs.every((l,i)=>{const e=moves[i%3];return l&&l.round===Math.floor(i/3)+1&&l.exercise===e.n&&l.target===e.target&&l.done===true&&l.reps===e.count&&l.repsOther===null&&typeof l.resistance==='string'&&l.resistance.length<=120&&(l.effort===undefined||['easy','moderate','hard'].includes(l.effort))});
}
const legacyNames={"0": "Bicep curls", "1": "Resistance band reverse flyes", "4": "Banded glute kickbacks", "5": "Banded hip abductions", "6": "Single-arm banded chest flyes", "7": "Pallof press with circular motions", "8": "Single-arm banded row", "9": "Rotational banded punches"};
const MAX_SECS=604800, defaults={rounds:1,rest:30,roundRest:60};
const int=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi;
const esc=x=>String(x??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const validConfig=c=>c&&int(c.rounds,1,3)&&int(c.rest,0,180)&&int(c.roundRest,0,300);
const config=s=>validConfig(s.circuitConfig)?{...s.circuitConfig}:{...defaults};
const total=d=>d.settings.rounds*exercises.length;
const cursor=d=>(d.round-1)*exercises.length+d.index;
const nowIso=ms=>new Date(ms).toISOString();
const entryFor=(d,done)=>{const e=workoutExercises(d)[d.index];return {round:d.round,exercise:e.n,target:e.target,resistance:d.load,done,reps:d.reps,repsOther:e.side?d.repsOther:null,...(d.effort?{effort:d.effort}:{})}};
function validDraft(d){
 if(d?.plan===4)return validCindy(d);
 if(!d||(d.effort!==undefined&&d.effort!==null&&!['easy','moderate','hard'].includes(d.effort))||(d.quick!==undefined&&typeof d.quick!=='boolean')||!validConfig(d.settings)||!int(d.start,0,8640000000000000)||!int(d.round,1,d.settings.rounds)||!int(d.index,0,16)||
 !['exercise','rest'].includes(d.phase)||!Array.isArray(d.logs)||d.logs.length!==cursor(d)+(d.phase==='rest'?1:0)||
 !int(d.reps,0,999)||!int(d.repsOther,0,999)||!['left','right'].includes(d.side)||typeof d.load!=='string'||d.load.length>120)return false;
 if(d.phase==='rest'&&(!int(d.deadline,0,8640000000000000)||!int(d.restDuration,1,MAX_SECS)||!(d.paused===null||int(d.paused,0,MAX_SECS))||cursor(d)>=total(d)-1))return false;
 const moves=workoutExercises(d);
 return d.logs.every((l,i)=>l&&l.round===Math.floor(i/17)+1&&(l.exercise===moves[i%17].n||(d.plan!==3&&legacyNames[i%17]!==undefined&&l.exercise===legacyNames[i%17]))&&l.target===moves[i%17].target&&typeof l.done==='boolean'&&typeof l.resistance==='string'&&l.resistance.length<=120&&(l.effort===undefined||['easy','moderate','hard'].includes(l.effort))&&int(l.reps,0,999)&&(l.repsOther===null||int(l.repsOther,0,999)));
}
function validateState(s){
 if(s.circuitConfig!==undefined&&!validConfig(s.circuitConfig))throw Error('Invalid Circuit settings');
 if(s.circuitDraft!=null){
  if(!validDraft(s.circuitDraft))throw Error('Invalid Circuit workout draft');
  const d=s.circuitDraft;
  if(d.plan!==2&&d.plan!==3&&d.plan!==4){
   // Preserve recorded movements. Unrecorded counters for a changed movement
   // cannot safely carry over to its replacement.
   const changed=d.phase==='exercise'&&legacyNames[d.index]!==undefined;
   s.circuitDraft={...d,plan:2,...(changed?{reps:0,repsOther:0,side:'left',load:'',updatedMovement:true}:{})};
  }
 }
 return s;
}
function startLegacy(s,ms=Date.now(),quick=false){
 if(s.circuitDraft)throw Error('Resume or finish the existing workout first');
 const d={plan:3,start:ms,settings:quick?{...config(s),rounds:1}:config(s),quick,effort:null,round:1,index:0,phase:'exercise',logs:[],reps:0,repsOther:0,side:'left',load:''};
 return {...s,circuitDraft:d};
}
function start(s,ms=Date.now()){
 if(s.circuitDraft)throw Error('Resume or finish the existing workout first');
 return {...s,circuitDraft:{plan:4,simple:true,variant:'inverted-row',start:ms,round:1,index:0,phase:'exercise',logs:[],reps:0,repsOther:0,side:'left',load:'',effort:null}};
}
function finishCindy(s,d,ms,Core){
 const logs=[...d.logs], e=cindyMoves(d)[d.index];
 if(!d.simple&&d.reps>0)logs.push({...entryFor(d,d.reps===e.count),repsOther:null});
 if(!logs.length)return {...s,circuitDraft:null};
 const h={at:nowIso(d.start),seconds:Math.min(CINDY_SECONDS,elapsed(d,ms)),mode:'cindy',planned:null,rounds:logs.at(-1).round,entries:logs};
 return {...s,circuitSessions:Core.mergeCircuits(s.circuitSessions||[],[h]).out,circuitDraft:null};
}
function cindyAction(s,d,a,arg,ms,Core){
 if(a==='discard')return {...s,circuitDraft:null};
 if(a==='finish'||cindyRemaining(d,ms)===0)return finishCindy(s,d,ms,Core);
 const e=cindyMoves(d)[d.index];
 if(a==='done'){
  d.logs.push({...entryFor(d,true),reps:e.count,repsOther:null});
  if(d.round===CINDY_MAX_ROUNDS&&d.index===2){
   const h={at:nowIso(d.start),seconds:elapsed(d,ms),mode:'cindy',planned:null,rounds:d.round,entries:d.logs};
   return {...s,circuitSessions:Core.mergeCircuits(s.circuitSessions||[],[h]).out,circuitDraft:null};
  }
  const index=(d.index+1)%3;
  d={...d,index,round:d.round+(index===0?1:0),reps:0,load:'',effort:null};
 }else if(d.simple)throw Error('Tap the workout to complete the prescribed exercise');
 else if(a==='rep')d.reps=Math.max(0,Math.min(e.count,d.reps+(arg===-1?-1:1)));
 else if(a==='load')d.load=String(arg??'').slice(0,120);
 else if(a==='effort'&&['easy','moderate','hard'].includes(arg))d.effort=arg;
 else throw Error('Unknown Cindy workout action');
 return {...s,circuitDraft:d};
}
const elapsed=(d,ms=Date.now())=>Math.min(MAX_SECS,Math.max(0,Math.floor((ms-d.start)/1000)));
const remaining=(d,ms=Date.now())=>d.paused??Math.min(MAX_SECS,Math.max(0,Math.ceil((d.deadline-ms)/1000)));
function advance(d){
 const pos=cursor(d)+1;
 if(pos>=total(d))throw Error('Workout already complete');
 return {...d,round:Math.floor(pos/17)+1,index:pos%17,updatedMovement:false,effort:null,phase:'exercise',reps:0,repsOther:0,side:'left',load:'',deadline:null,paused:null,restDuration:null};
}
function finish(s,d,ms,Core){
 if(!d.logs.length)throw Error('Record at least one movement before saving');
 // Preserve a stable start timestamp as the record key, including across retries.
 const h={at:nowIso(d.start),seconds:elapsed(d,ms),planned:total(d),rounds:d.settings.rounds,entries:d.logs};
 const merged=Core.mergeCircuits(s.circuitSessions||[],[h]);
 return {...s,circuitSessions:merged.out,circuitDraft:null};
}
function action(s,a,arg,ms,Core){
 if(a==='start'||a==='quick-start')return start(s,ms);
 if(a==='config'){if(s.circuitDraft)throw Error('Finish your current workout before adjusting setup');if(!validConfig(arg))throw Error('Invalid settings');return {...s,circuitConfig:arg}}
 const old=validateState({...s}).circuitDraft;if(!validDraft(old))throw Error('No active workout');
 let d={...old,logs:[...old.logs]};
 if(d.plan===4)return cindyAction(s,d,a,arg,ms,Core);
 if(a==='discard')return {...s,circuitDraft:null};
 if(a==='finish')return finish(s,d,ms,Core);
 if(a==='done'||a==='skip'){
  if(d.phase!=='exercise')throw Error('Finish the rest timer first');
  d.logs.push(entryFor(d,a==='done'));
  if(d.logs.length===total(d))return finish(s,d,ms,Core);
  const roundEnd=d.index===16,secs=roundEnd?d.settings.roundRest:d.settings.rest;
  if(secs>0&&(a==='done'||roundEnd)){d.phase='rest';d.restDuration=secs;d.deadline=ms+secs*1000;d.paused=null}
  else d=advance(d);
 }else if(a==='next'){if(d.phase!=='rest')throw Error('No rest timer');d=advance(d)}
 else if(a==='pause'||a==='add-rest'){
  if(d.phase!=='rest')throw Error('No rest timer');
  if(a==='pause'){if(d.paused!==null){d.deadline=ms+d.paused*1000;d.paused=null}else d.paused=remaining(d,ms)}
  else if(d.restDuration<=MAX_SECS-15){d.restDuration+=15;if(d.paused!==null)d.paused+=15;else d.deadline+=15000}
 }else if(a==='effort'){if(d.phase!=='exercise'||!['easy','moderate','hard'].includes(arg))throw Error('Invalid exercise difficulty');d.effort=arg}
 else if(a==='load'){if(d.phase!=='exercise')throw Error('No active movement');d.load=String(arg??'').slice(0,120)}
 else if(a==='rep'){if(d.phase!=='exercise')throw Error('No active movement');const k=d.side==='right'?'repsOther':'reps';d[k]=Math.max(0,Math.min(999,d[k]+(arg===-1?-1:1)))}
 else if(a==='side'){if(d.phase!=='exercise'||!workoutExercises(d)[d.index].side)throw Error('No second side');d.side=d.side==='left'?'right':'left'}
 else throw Error('Unknown workout action');
 return {...s,circuitDraft:d};
}
function cDate(at){return new Date(at).toLocaleDateString('en-AU',{timeZone:'Australia/Brisbane',day:'numeric',month:'short',year:'numeric'})}
function dayKey(at){const p=new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(at)),g=t=>p.find(x=>x.type===t).value;return g('year')+'-'+g('month')+'-'+g('day')}
const timer=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
const duration=s=>Math.floor(s/60)+'m '+String(s%60).padStart(2,'0')+'s';
const media=(e,i,small=false)=>(cindyExercises.includes(e)||pushPressCindyExercises.includes(e))?'':'<img class="'+(small?'c17-thumb':'c17-demo')+'" src="'+esc(e.img||'./circuit/exercises/'+String(i+1).padStart(2,'0')+'.webp')+'" alt="'+esc(e.n)+' illustrated start and movement poses" '+(small?'loading="lazy"':'')+' decoding="async">';
const btn=(label,a,cls='subtle',arg='')=>'<button type="button" class="'+cls+'" data-c17="'+a+'"'+(arg!==''?' data-arg="'+esc(arg)+'"':'')+'>'+esc(label)+'</button>';
const guide=e=>'<ol class="c17-steps">'+e.steps.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ol><div class="c17-tip"><strong>Technique tip</strong><p>'+esc(e.tip)+'</p></div>';
let voice=false,screen='home',query='',selected=null,lastSaved=null;
function list(s){
 return '<label>Search exercises<input id="c17Search" type="search" placeholder="Exercise, equipment, muscle group" value="'+esc(query)+'"></label><div id="c17Results">'+libraryResults()+'</div>';
}
function libraryResults(){
 const q=query.trim().toLowerCase();const rows=cindyExercises.map((e,i)=>({e,i})).filter(({e})=>(!q||(e.n+' '+e.gear+' '+e.area).toLowerCase().includes(q)));
 return rows.length?rows.map(({e,i})=>'<button type="button" data-c17="detail" data-arg="'+i+'" class="c17-exercise-row">'+media(e,i,true)+'<span><strong>'+esc(e.n)+'</strong><small>'+esc(e.gear)+' · '+esc(e.area)+'</small></span><span>'+esc(e.target)+'</span></button>').join(''):'<p class="note">No matching exercises.</p>';
}
let historyLimit=15;
function history(s){
 const rows=[...(s.circuitSessions||[])].sort((a,b)=>b.at.localeCompare(a.at));
 return '<h3>Workout history</h3>'+(rows.length?rows.slice(0,historyLimit).map(h=>'<details class="card c17-history"><summary><strong>'+esc(cDate(h.at))+'</strong><span>'+(h.mode==='cindy'?scoreText(h):h.entries.filter(e=>e.done).length+'/'+(h.planned??h.entries.length)+' done')+' · '+duration(h.seconds)+'</span></summary>'+h.entries.map(e=>'<div class="listline"><strong>'+esc(e.exercise)+'</strong><p class="note">Round '+e.round+' · '+(e.done?'Done':h.mode==='cindy'?'Partial':'Skipped')+(e.resistance?' · '+esc(e.resistance):'')+(e.reps!=null?' · '+e.reps+(e.repsOther!=null?' / '+e.repsOther:'')+' counter reps':'')+(e.effort?' · '+esc(e.effort):'')+'</p></div>').join('')+'</details>').join('')+(rows.length>historyLimit?btn('Show older workouts','history-more','subtle'):''):'<div class="card"><p>No Circuit sessions yet.</p></div>');
}
function lastLoad(s,name){const h=[...(s.circuitSessions||[])].sort((a,b)=>b.at.localeCompare(a.at));for(const x of h)for(const e of [...x.entries].reverse())if(e.done&&e.exercise===name&&e.resistance)return e.resistance;return ''}
function movementHistory(s,name){
 return [...(s.circuitSessions||[])].sort((a,b)=>b.at.localeCompare(a.at)).flatMap(h=>h.entries.filter(e=>e.exercise===name&&e.done).map(e=>({...e,at:h.at})));
}
const kgLoad=v=>{const m=/^(\d+(?:\.\d+)?)\s*kg$/i.exec(String(v||'').trim());return m&&+m[1]>0?+m[1]:null};
function progression(s,e){
 const all=movementHistory(s,e.n),groups=[...new Set(all.map(x=>x.at))].slice(0,2).map(at=>all.filter(x=>x.at===at)),recent=groups.map(g=>g.find(x=>x.effort==='hard')||g[0]),last=recent[0],target=e.distance?null:Number((e.target.match(/^(\d+)(?:[–-](\d+))?/)||[]).slice(1).filter(Boolean).at(-1));
 if(!last)return {kind:'neutral',message:'Log your resistance, reps and difficulty to build a progression history.',recent:all.slice(0,6)};
 if(last.effort==='hard')return {kind:'caution',message:'Last session felt hard. Keep or reduce resistance and focus on control; do not force progression.',recent:all.slice(0,6)};
 const same=recent.length===2&&kgLoad(last.resistance)!==null&&kgLoad(last.resistance)===kgLoad(recent[1].resistance);
 if(same&&target>0&&groups.every(g=>g.every(x=>x.target===e.target&&x.effort==='easy'&&kgLoad(x.resistance)===kgLoad(last.resistance)&&x.reps>=target&&(!e.side||x.repsOther>=target)))){
  const sensitive=/halo|dead bug|press|woodchopper/i.test(e.n);
  return {kind:'good',message:sensitive?'Two sessions reached the upper rep target comfortably. Keep technique and control the priority; increasing weight is optional.':'Two sessions reached the upper rep target comfortably. If your form and recovery are good, consider the smallest available kettlebell increase; reset to the lower rep target.',recent:all.slice(0,6)};
 }
 if(target>0&&last.effort==='easy'&&last.reps>0&&last.reps<target&&(!e.side||last.repsOther>0))return {kind:'neutral',message:'If form remains controlled, aim for the next rep within the existing range at the same resistance.',recent:all.slice(0,6)};
 return {kind:'neutral',message:'Retain a manageable resistance until you have consistent recorded reps and difficulty across sessions.',recent:all.slice(0,6)};
}
function posePreview(e){
 if(!e.img||(!e.img.includes('/fullbody/')&&!/\/(01|07|09)\.webp$/.test(e.img)))return '';
 return '<details class="c17-motion"><summary>Two-pose movement preview</summary><div class="c17-pose-preview" role="img" aria-label="'+esc(e.n)+' alternating start and movement illustrations" style="background-image:url(\''+esc(e.img)+'\')"></div><p class="note">Alternating illustrated positions, not a continuous technique video. Use the written cues.</p></details>'
}
function muscleBalance(s,today){
 const areas=new Map(),first=new Date(today+'T00:00:00Z').getTime()-6*86400000;
 const sessions=(s.circuitSessions||[]).filter(h=>dayKey(h.at)<=today&&new Date(dayKey(h.at)+'T00:00:00Z').getTime()>=first);
 for(const h of sessions)for(const x of h.entries){if(!x.done)continue;const e=[...cindyExercises,...pushPressCindyExercises,...exercises].find(e=>e.n===x.exercise);if(!e)continue;for(const area of e.area.split(' · '))areas.set(area,(areas.get(area)||0)+1)}
 return '<section class="card"><h3>Muscle group coverage · 7 days</h3>'+(areas.size?'<div class="c17-area-grid">'+[...areas].sort((a,b)=>b[1]-a[1]).map(([k,v])=>'<div><span>'+esc(k)+'</span><strong>'+v+'</strong></div>').join('')+'</div>':'<p class="note">No current-plan movements recorded in this window.</p>')+'<p class="note">Counts completed stations matching the current plan. Compound exercises count toward multiple areas; this is not a measure of training load.</p></section>';
}
function progressPanel(s,e){
 const p=progression(s,e),r=p.recent.filter(x=>x.reps>0),peak=Math.max(1,...r.flatMap(x=>[x.reps,x.repsOther||0]));
 return '<section class="c17-progression"><strong>Progression · '+esc(e.n)+'</strong><p class="note">'+esc(p.message)+'</p>'+(p.recent.length?'<details><summary>Recent exercise history</summary>'+(r.length?'<div class="c17-rep-chart" aria-label="Recorded reps by set">'+r.slice().reverse().map(x=>'<div class="c17-rep-chart-row"><small>'+esc(cDate(x.at))+'</small><div><i style="width:'+100*x.reps/peak+'%"></i>'+(x.repsOther>0?'<i class="other" style="width:'+100*x.repsOther/peak+'%"></i>':'')+'</div><span>'+x.reps+(x.repsOther!=null?' / '+x.repsOther:'')+'</span></div>').join('')+'</div><p class="note">Counter reps by recorded set; second-side bars shown where available.</p>':'')+p.recent.map(x=>'<div class="listline"><strong>'+esc(cDate(x.at))+'</strong><p class="note">'+esc(x.resistance||'No load recorded')+' · '+(x.reps>0?x.reps+(x.repsOther!=null?' / '+x.repsOther:'')+' reps':'No counter reps')+(x.effort?' · '+esc(x.effort):'')+'</p></div>').join('')+'</details>':'')+'</section>';
}
function prepPanel(kind){
 const warm=kind==='warmup',seconds=warm?180:120;
 return '<details class="card c17-prep"><summary>'+(warm?'Warm-up · 3 minutes':'Cool-down · 2 minutes')+'</summary><p class="note">'+(warm?'Easy marching, controlled hip hinges and shoulder movements. Rehearse the first exercises with no weight or a very light bell.':'Walk gently and move through a comfortable range. Let breathing settle; stop if dizzy or uncomfortable.')+'</p><div class="c17-actions">'+btn('Start '+(warm?'warm-up':'cool-down'),'prep-start','subtle',seconds)+btn('Stop timer','prep-stop')+'</div><p class="note" id="c17PrepTimer" role="timer">Ready</p></details>';
}
// Vector dot numerals are scoped to the Circuit timer; spoken text is kept accurate.
const dotGlyphs={'0':['01110','11011','11011','11011','11011','11011','01110'],'1':['00100','01100','00100','00100','00100','00100','01110'],'2':['01110','10001','00001','00110','01000','10000','11111'],'3':['11110','00001','00001','01110','00001','00001','11110'],'4':['10010','10010','10010','11111','00010','00010','00010'],'5':['11111','10000','10000','11110','00001','00001','11110'],'6':['01111','10000','10000','11110','10001','10001','01110'],'7':['11111','00001','00010','00100','01000','01000','01000'],'8':['01110','10001','10001','01110','10001','10001','01110'],'9':['01110','10001','10001','01111','00001','00001','11110'],':':['0','0','1','0','1','0','0']};
function studioTimerDigits(seconds){
 const t=timer(seconds).padStart(5,'0');let x=4,shapes='';
 for(const ch of t){const pattern=dotGlyphs[ch];if(!pattern)continue;for(let r=0;r<pattern.length;r++)for(let k=0;k<pattern[r].length;k++)if(pattern[r][k]==='1')shapes+='<circle cx="'+(x+k*8)+'" cy="'+(4+r*8)+'" r="3.1"/>';x+=pattern[0].length*8+7}
 return '<svg class="studio-timer-digits" viewBox="0 0 '+x+' 57" role="img" aria-label="'+esc(t)+'" fill="currentColor">'+shapes+'</svg><span class="studio-timer-unit" aria-hidden="true">MIN : SEC</span>';
}
// Decorative particles are intentionally separate from the real-time progress track.
function studioTimerOrbit(){
 let dots='';for(let i=0;i<142;i++){const a=i*Math.PI*2/142,r=107+4*Math.sin(i*1.35)+3*Math.sin(i*.47);dots+='<circle cx="'+(123+r*Math.cos(a)).toFixed(1)+'" cy="'+(123+r*Math.sin(a)).toFixed(1)+'" r="'+(i%5===0?1.6:.85)+'" opacity="'+(.25+.65*(i%9)/8).toFixed(2)+'"/>';}
 return '<svg class="studio-timer-orbit" aria-hidden="true" viewBox="0 0 246 246" fill="currentColor">'+dots+'</svg>';
}
function cindyTap(d){
 const active=!!d,e=active?cindyMoves(d)[d.index]:cindyExercises[0];
 return '<button type="button" class="c17-tap" data-c17="'+(active?'done':'start')+'">'+
 '<span class="c17-tap-kicker">'+(active?'Round '+d.round+' · Exercise '+(d.index+1)+' of 3':'20-minute AMRAP')+'</span>'+
 '<span class="studio-circuit-ring '+(active?'running':'')+'" style="--ring:'+ (100*(active?cindyRemaining(d):CINDY_SECONDS)/CINDY_SECONDS)+'%">'+studioTimerOrbit()+'<span class="c17-tap-time" '+(active?'id="c17CindyTimer" role="timer"':'')+'>'+studioTimerDigits(active?cindyRemaining(d):CINDY_SECONDS)+'</span></span>'+
 '<span class="c17-tap-exercise">'+esc(e.n)+'</span><span class="c17-tap-target">'+esc(e.target)+'</span>'+
 '<span class="c17-tap-action">'+(active?'Complete &amp; next':'Start workout')+'</span>'+
 '<span class="c17-tap-hint">'+(active?'Tap once after all prescribed reps':'Tap to start workout')+'</span></button>';
}
function cindyHome(s,Core,today){
 const d=s.circuitDraft,a=Core.circuitSummary(s.circuitSessions||[],today,7),history=(s.circuitSessions||[]).filter(h=>h.mode==='cindy'&&h.entries[0]?.exercise==='Inverted rows').sort((a,b)=>b.at.localeCompare(a.at));
 return (d?'<section class="card"><p>Finish your previous saved circuit before starting the new one.</p>'+btn('Resume workout','resume','c17-start')+'</section>':cindyTap(null))+'<section class="card c17-round-preview"><h3>Each round</h3>'+
 cindyExercises.map(e=>'<div class="c17-round-row"><strong>'+esc(e.n)+'</strong><span>'+esc(e.target)+'</span></div>').join('')+
 '<p class="note">Keep a controlled pace and rest whenever needed. The timer keeps running.</p></section>'+
 '<div class="c17-mini-grid"><section class="card"><span class="label">Last 7 days</span><div class="value">'+a.sessions+' <small>sessions</small></div></section>'+(history.length?'<section class="card"><span class="label">Last workout</span><div class="value">'+esc(scoreText(history[0]))+'</div></section>':'')+'</div>';
}
function cindyWorkout(s){
 const d=s.circuitDraft,next=cindyMoves(d)[(d.index+1)%3],score=cindyScore(d.logs);
 return cindyTap(d)+'<section class="card c17-simple-stats"><div><span class="label">Rounds complete</span><strong>'+score.rounds+'</strong></div><div><span class="label">Exercises complete</span><strong>'+d.logs.length+'</strong></div></section>'+
 '<section class="card c17-simple-next"><span class="label">Up next</span><strong>'+esc(next.n)+' · '+esc(next.target)+'</strong></section>'+
 '<div class="c17-early-end">'+btn('End early','end','subtle')+'</div>';
}
function home(s,Core,today){
 return cindyHome(s,Core,today);
}
function workout(s){
 const d=s.circuitDraft;if(!d)return '';
 if(d.plan===4)return cindyWorkout(s);
 const moves=workoutExercises(d),e=moves[d.index],pos=cursor(d),next=moves[(d.index+1)%17];
 const top='<div class="card c17-progress"><div class="row"><strong>Round '+d.round+' / '+d.settings.rounds+' · Exercise '+(d.index+1)+' / 17</strong><span id="c17Elapsed">'+timer(elapsed(d))+'</span></div><div class="meter" role="progressbar" aria-label="Recorded circuit movements" aria-valuemin="0" aria-valuemax="'+total(d)+'" aria-valuenow="'+d.logs.length+'"><i style="width:'+100*d.logs.length/total(d)+'%"></i></div><p class="note">'+d.logs.length+' of '+total(d)+' movements recorded</p>'+(d.quick?'<p class="note">15-minute session · <span id="c17QuickTimer">'+timer(Math.max(0,900-elapsed(d)))+'</span> remaining · End &amp; save at the time limit.</p>':'')+'</div>';
 const bottom='<div class="c17-actions">'+btn('Return to Circuit home','screen','subtle','home')+btn('End & save workout','end','subtle')+btn('Discard workout','discard-confirm','subtle')+'</div>';
 if(d.phase==='rest')return top+'<section class="card c17-rest"><h2>'+(d.index===16?'Round recovery':'Take a breather')+'</h2><div id="c17Timer" class="c17-timer" role="timer">'+timer(remaining(d))+'</div><p class="note">'+(d.paused!==null?'Timer paused':'Recovery time')+'</p><div class="c17-actions">'+btn(d.paused!==null?'Resume timer':'Pause timer','pause')+btn('+15 seconds','add-rest')+btn('Continue workout','next','c17-start')+'</div><p>Up next: <strong>'+esc(next.n)+'</strong></p></section>'+bottom;
 const prev=e.gear==='Kettlebell'?lastLoad(s,e.n):'',rep=d.side==='right'?d.repsOther:d.reps;
 return top+'<section class="card c17-current"><span class="eyebrow">Now training</span><h2>'+esc(e.n)+'</h2><p class="note">'+esc(e.gear)+' · '+esc(e.area)+'</p>'+(d.updatedMovement?'<p class="note">This movement was updated to a band-free alternative. Previous recorded movements remain in your workout; the current movement counters have been reset.</p>':'')+media(e,d.index)+'<p class="note">Exercise illustration. Follow the technique cues.</p>'+posePreview(e)+'<div class="c17-rep"><div><span class="label">Target</span><strong>'+esc(e.target)+'</strong></div>'+(!e.distance?'<div><span class="label">'+(e.side?(e.n==='Kettlebell halo'?(d.side==='left'?'Clockwise':'Anticlockwise'):(d.side==='left'?'Left':'Right')+' side'):'Rep counter')+'</span><div class="c17-counter">'+btn('−','rep','subtle',-1)+'<strong>'+rep+'</strong>'+btn('+','rep','subtle',1)+'</div>'+(e.side?btn('Switch side','side','subtle'):'')+'</div>':'')+'</div>'+
 '<label>Resistance used (optional)<input id="c17Load" maxlength="120" value="'+esc(d.load)+'" placeholder="'+esc(prev?'Last used: '+prev:(e.gear==='Bodyweight'?'Bodyweight':'e.g. 8 kg'))+'"></label>'+(prev&&!d.load?btn('Use last resistance','use-load','subtle',prev):'')+
 '<div class="c17-effort"><span class="label">How did this set feel? (optional)</span><div class="c17-actions">'+['easy','moderate','hard'].map(v=>btn(v[0].toUpperCase()+v.slice(1),'effort',d.effort===v?'c17-active':'subtle',v)).join('')+'</div></div>'+progressPanel(s,e)+'<div class="c17-actions">'+btn('Skip exercise','skip')+btn('Exercise complete','done','c17-start')+'</div><details><summary>Technique cues</summary>'+guide(e)+'</details></section>'+(pos<total(d)-1?'<section class="card"><span class="label">Up next</span><strong> '+esc(next.n)+'</strong></section>':'')+bottom;
}
function view(s,Core,today){
 if(s.circuitDraft?.plan===4)screen='workout';
 if(screen==='workout'&&!s.circuitDraft)screen='home';
 let content;
 if(screen==='library')content='<section class="card">'+list(s)+'</section>';
 else if(screen==='detail'&&int(selected,0,2)){const e=cindyExercises[selected];content='<section class="card">'+btn('Exercise library','screen','subtle','library')+'<h2>'+esc(e.n)+'</h2><p class="note">'+esc(e.target)+' · '+esc(e.gear)+'</p>'+guide(e)+progressPanel(s,e)+'</section>'}
 else if(screen==='history')content=history(s);
 else if(screen==='workout')content=workout(s);
 else if(screen==='complete'&&lastSaved){content='<section class="card c17-complete"><span class="studio-completion-mark" aria-hidden="true"></span><h2>Workout saved</h2><div class="goal-primary">'+(lastSaved.mode==='cindy'?esc(scoreText(lastSaved)):lastSaved.entries.filter(e=>e.done).length+' movements done')+'</div><p>'+duration(lastSaved.seconds)+' · saved directly to Fitness Dashboard.</p><div class="c17-actions">'+btn('Workout overview','screen','c17-start','home')+btn('View history','screen','subtle','history')+'</div></section>'+prepPanel('cooldown')}
 else content=home(s,Core,today);
 const running=s.circuitDraft?.plan===4;
 const tabs='<div class="c17-tabs">'+[['Workout','home'],['Exercises','library'],['History','history']].map(([l,p])=>btn(l,'screen',p===screen||(p==='home'&&['workout','complete'].includes(screen))||(p==='library'&&screen==='detail')?'c17-active':'subtle',p)).join('')+'</div>'+(typeof speechSynthesis!=='undefined'&&typeof SpeechSynthesisUtterance!=='undefined'?btn(voice?'Voice cues: on':'Voice cues: off','voice','subtle'):'');
 return '<div id="c17Root" class="c17-root"><h2>Circuit</h2>'+(running?content:screen==='home'?content+tabs:tabs+content)+'</div>';
}
function bind(host){
 const root=host.main;let wake=null,prepDeadline=0,lastSpoken='';
 const canSpeak=()=>typeof speechSynthesis!=='undefined'&&typeof SpeechSynthesisUtterance!=='undefined';
 function announce(text){if(!voice||!canSpeak()||!host.active())return;try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='en-AU';speechSynthesis.speak(u)}catch{}}
 function cue(){const d=host.state().circuitDraft;if(!d)return;const key=[d.start,d.round,d.index,d.phase].join(':');if(lastSpoken===key)return;lastSpoken=key;const e=workoutExercises(d)[d.index];announce(d.phase==='rest'?'Rest time. Next: '+workoutExercises(d)[(d.index+1)%workoutExercises(d).length].n:e.n+'. '+e.target)}
 function release(){if(wake){wake.release().catch(()=>{});wake=null}}
 async function lock(){try{if(!wake&&navigator.wakeLock&&document.visibilityState==='visible'&&host.active()&&screen==='workout'){wake=await navigator.wakeLock.request('screen');wake.addEventListener('release',()=>{wake=null})}}catch{}}
 function redraw(scroll=false){host.render();if(scroll)window.scrollTo(0,0);if(screen==='workout'){lock();cue()}else release()}
 function commit(a,arg){
  const s=host.state();if(host.blocked()){host.toast('Restore a valid backup first');return false}
  try{const next=action(s,a,arg,Date.now(),host.Core);validateState(next);
   if(!host.save(next,false))return false;
   if(['start','quick-start','done','finish'].includes(a))host.haptic?.();
   if(s.circuitDraft&&!next.circuitDraft&&a!=='discard'){lastSaved=(next.circuitSessions||[]).find(h=>h.at===nowIso(s.circuitDraft.start));screen=lastSaved?'complete':'home';host.toast(lastSaved?'Circuit saved to Fitness Dashboard':'No exercises completed',lastSaved?'success':'neutral')}
   return true;
  }catch(e){host.toast(e.message);return false}
 }
 root.addEventListener('click',e=>{
  const b=e.target.closest('[data-c17]');if(!b||!host.active())return;
  const a=b.dataset.c17,arg=b.dataset.arg;
  if(a==='voice'){voice=!voice;if(voice){lastSpoken='';announce('Voice cues enabled')}else if(canSpeak())speechSynthesis.cancel();redraw();return}
  if(a==='prep-start'){prepDeadline=Date.now()+Number(arg)*1000;tick();return}
  if(a==='prep-stop'){prepDeadline=0;const el=root.querySelector('#c17PrepTimer');if(el)el.textContent='Stopped';return}
  if(a==='history-more'){historyLimit+=15;redraw();return}
  if(a==='screen'){screen=arg;if(arg==='history')historyLimit=15;redraw(true);return}
  if(a==='detail'){selected=Number(arg);screen='detail';redraw(true);return}
   if(a==='resume'){screen='workout';redraw(true);return}
  if(a==='discard-confirm'){if(confirm('Discard this in-progress workout? Recorded movements in this draft will be lost.')){if(commit('discard')){screen='home';redraw(true)}}return}
  if(a==='end'){
   const d=host.state().circuitDraft;if(!d)return;
   if(d.logs.length||(d.plan===4&&d.reps>0)){if(confirm('Save the recorded movements and finish this workout?')){if(commit('finish'))redraw(true)}}
   else if(confirm('No movements recorded. Discard this workout?')){if(commit('discard')){screen='home';redraw(true)}}return
  }
  if(a==='start'||a==='quick-start'){if(commit(a)){screen='workout';redraw(true)}return}
  if(a==='rep'){if(commit(a,Number(arg)))redraw();return}
  if(a==='use-load'){if(commit('load',arg))redraw();return}
  if(['done','skip','next','pause','add-rest','side','effort'].includes(a)){if(commit(a,arg)){redraw(['done','skip','next'].includes(a));if(a==='done')root.querySelector('.c17-tap')?.classList?.add('studio-circuit-confirmed')}return}
 });
 root.addEventListener('input',e=>{
  if(!host.active())return;
  if(e.target.id==='c17Search'){query=e.target.value;const el=root.querySelector('#c17Results');if(el)el.innerHTML=libraryResults()}
  if(e.target.id==='c17Load')commit('load',e.target.value)
 });
 root.addEventListener('change',e=>{if(!host.active()||!['c17Rounds','c17Rest','c17RoundRest'].includes(e.target.id))return;const c={rounds:Number(root.querySelector('#c17Rounds').value),rest:Number(root.querySelector('#c17Rest').value),roundRest:Number(root.querySelector('#c17RoundRest').value)};commit('config',c);redraw()});
 function tick(){
  if(host.active()&&prepDeadline){const el=root.querySelector('#c17PrepTimer'),sec=Math.max(0,Math.ceil((prepDeadline-Date.now())/1000));if(el)el.textContent=sec?timer(sec):'Complete';if(!sec){prepDeadline=0;announce('Preparation timer complete')}}
  const d=host.state().circuitDraft;
  if(d?.plan===4&&cindyRemaining(d)===0){if(commit('finish')&&host.active()){announce('Time is up');redraw(true)}return}
  if(!host.active()||screen!=='workout'){release();return}
  if(!d)return;
  if(d.plan===4){const el=root.querySelector('#c17CindyTimer');if(el){const left=cindyRemaining(d);if(el.dataset?.seconds!==String(left)){el.innerHTML=studioTimerDigits(left);if(el.dataset)el.dataset.seconds=String(left)};el.parentElement?.style.setProperty('--ring',100*left/CINDY_SECONDS+'%')}}
  const elapsedEl=root.querySelector('#c17Elapsed');if(elapsedEl)elapsedEl.textContent=timer(elapsed(d));const quickEl=root.querySelector('#c17QuickTimer');if(quickEl)quickEl.textContent=timer(Math.max(0,900-elapsed(d)));
  if(d.phase==='rest'){const r=remaining(d),el=root.querySelector('#c17Timer');if(el)el.textContent=timer(r);if(r===0&&d.paused===null&&commit('next'))redraw(true)}
 }
 setInterval(tick,250);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){lock();tick()}else release()});
}
const api={studioTimerDigits,movementHistory,progression,exercises:cindyExercises,legacyPlanExercises:exercises,defaults,config,validDraft,validateState,start,startLegacy,action,elapsed,remaining,cindyRemaining,cindyScore,view,bind,dayKey};
if(typeof module!=='undefined')module.exports=api;else root.Circuit17=api;
})(globalThis);
