const C='estante-2';
self.addEventListener('install',e=>e.waitUntil((self.skipWaiting(),caches.open(C)).then(c=>c.addAll(['./','index.html','manifest.json','icon-192.png','icon-512.png','style.css','app.js','nuvem.js','fontes/literata-latin-wght-normal.woff2']))));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);
 const capa=e.request.destination=='image'&&u.origin!=location.origin;
 if(u.origin!=location.origin&&!capa)return;
 const rede=()=>fetch(e.request).then(r=>{const k=r.clone();caches.open(C).then(c=>c.put(e.request,k));return r});
 e.respondWith(capa?caches.match(e.request).then(h=>h||rede()):rede().catch(()=>caches.match(e.request)))});
