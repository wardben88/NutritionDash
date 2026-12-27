const CACHE='fitness-dashboard-shell-v17',FILES=['./','./index.html','./style.css','./coast.webp','./core.js','./progress.js','./garmin.js','./app.js','./circuit.js',...Array.from({length:17},(_,i)=>'./circuit/exercises/'+String(i+1).padStart(2,'0')+'.webp'),'./tanita.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('fitness-dashboard-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;if(e.request.mode==='navigate'){e.respondWith(caches.match('./index.html').then(c=>c||fetch(e.request)));return}e.respondWith(caches.match(e.request).then(c=>c||fetch(e.request).then(async r=>{if(r.ok&&(new URL(e.request.url).pathname.includes('/ocr/')||new URL(e.request.url).pathname.includes('/pdf/'))){try{const copy=r.clone();await (await caches.open(CACHE)).put(e.request,copy)}catch{}}return r})))});




