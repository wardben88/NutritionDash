const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const C=require('../core.js'),Cal=require('../training-calendar.js'),Coach=require('../coach.js');
const today='2026-12-27',at='2026-12-27T12:00:00Z';
function feed(...events){return ['BEGIN:VCALENDAR','VERSION:2.0',...events.flatMap(e=>['BEGIN:VEVENT',...e,'END:VEVENT']),'END:VCALENDAR'].join('\r\n')}
const bike=['UID:bike1','DTSTART;VALUE=DATE:20261227','DTEND;VALUE=DATE:20261228','SUMMARY:Bike: Endurance','DESCRIPTION:Planned Duration: 02:30:00\\nPlanned Distance: 75 km\\nCoach: hold steady\\, eat early.'];
const swim=['UID:swim2','DTSTART:20261228T190000Z','DTEND:20261228T200000Z','SUMMARY:Swim intervals','DESCRIPTION:Main set\\n 10 x 100m'];
const unknown=['UID:other','DTSTART;VALUE=DATE:20261230','DURATION:P1D','SUMMARY:Run tempo','DESCRIPTION:Follow the\r\n  coach notes'];
test('calendar maps rolling dates, workouts, text, explicit distance and duration; never uses all-day span',()=>{
 const r=Cal.parse(feed(bike,swim,unknown,bike,['UID:past','DTSTART;VALUE=DATE:20261226','SUMMARY:Bike'],['UID:cancel','DTSTART;VALUE=DATE:20261231','SUMMARY:Run','STATUS:CANCELLED']),today,at);
 assert.equal(r.count,3);assert.equal(r.unknown,1);assert.equal(r.through,'2026-12-30');assert.equal(r.days.length,4);
 assert.deepEqual(r.days[0].entries[0],{type:'Bike',title:'Bike: Endurance',planned:2.5,plannedDistance:75000,description:'Planned Duration: 02:30:00\nPlanned Distance: 75 km\nCoach: hold steady, eat early.',coachComments:''});
 assert.equal(r.days[1].entries.length,0);
 assert.equal(r.days[2].entries[0].planned,1);assert.equal(r.days[2].entries[0].type,'Swim');assert.equal(r.days[3].entries[0].planned,null);
 assert.match(r.days[3].entries[0].description,/Follow the coach notes/);
});
test('all-day duration and distance not supplied remain unknown; explicit rest is recognised',()=>{
 const result=Cal.parse(feed(unknown,['UID:rest','DTSTART;VALUE=DATE:20261231','SUMMARY:Rest day']),today,at);
 const s=C.blank();s.planDays=result.days;
 assert.equal(Coach.planFor(s,'2026-12-30').entries[0].planned,null);
 assert.equal(Coach.calendar(s,[],'2026-12-31','2026-12-31',today)[0].rest,true);
 assert.deepEqual(C.validBackup(JSON.parse(JSON.stringify(s))).planDays,s.planDays);
});
test('refresh replaces updated calendar plans, clears deleted calendar-only dates, preserves actual and out-of-range manual snapshots',()=>{
 const s=C.blank();s.workouts=[{date:today,type:'Bike',title:'Recorded',hours:2,planned:2,distance:50000,plannedDistance:50000,tss:null,intensity:null,power:null,hr:null}];
 s.planDays=Cal.parse(feed(bike,swim,unknown),today,at).days;
 s.planDays.push({date:'2026-12-25',source:Cal.SOURCE,at,entries:[{...s.planDays[0].entries[0]}]},{date:'2027-01-15',source:'TrainingPeaks plan import',at,entries:[{...s.planDays[0].entries[0]}]});
 const before=structuredClone(s.workouts);
 const newFeed=feed(['UID:bike1','DTSTART;VALUE=DATE:20261227','SUMMARY:Bike: revised','DESCRIPTION:Planned Duration: 1 h 45 min']);
 s.planDays=Cal.merge(s.planDays,Cal.parse(newFeed,today,at),today);
 assert.equal(s.planDays.find(x=>x.date===today).entries[0].planned,1.75);
 assert.equal(s.planDays.find(x=>x.date==='2026-12-29'),undefined);
 assert.ok(s.planDays.some(x=>x.date==='2026-12-25'));assert.ok(s.planDays.some(x=>x.date==='2027-01-15'));
 assert.deepEqual(s.workouts,before);C.validBackup(s);
});
test('invalid feed, recurring events, empty window and conflicting events do not produce a replacement',()=>{
 assert.throws(()=>Cal.parse('<html>login</html>',today),/iCalendar/);
 assert.throws(()=>Cal.parse(feed(),today),/No upcoming/);
 assert.throws(()=>Cal.parse(feed([...bike,'RRULE:FREQ=DAILY']),today),/Recurring/);
 assert.throws(()=>Cal.parse(feed(bike,['UID:bike1','DTSTART;VALUE=DATE:20261228','SUMMARY:Different session']),today),/Conflicting/);
 assert.throws(()=>Cal.parse(feed(['UID:x','DTSTART;VALUE=DATE:20260231','SUMMARY:Bike']),today),/valid date/);
});
test('native integration link does not enter dashboard backup data; calendar and CSV fallbacks present',()=>{
 const app=fs.readFileSync('app.js','utf8'),html=fs.readFileSync('index.html','utf8'),native=fs.readFileSync('android/app/src/main/java/com/averagedadtris/fitness/MainActivity.kt','utf8'),store=fs.readFileSync('android/app/src/main/java/com/averagedadtris/fitness/SyncStore.kt','utf8'),net=fs.readFileSync('android/app/src/main/java/com/averagedadtris/fitness/TrainingCalendar.kt','utf8');
 assert.match(html,/V13\.1/);assert.match(html,/training-calendar\.js/);assert.match(app,/calendarSubscriptionPanel\(\)/);assert.match(app,/window.AndroidSync.connectCalendar\(url\)/);assert.doesNotMatch(app,/localStorage.setItem\([^\n]*url/);assert.match(store,/calendar_ciphertext/);assert.match(net,/endsWith\("\.trainingpeaks\.com"\)/);assert.match(native,/fun calendarChunk/);
});
