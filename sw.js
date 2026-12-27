// Only cache the app shell. Photos live exclusively in IndexedDB.
const prefix='yantu-pages:'+self.registration.scope+':'
const version=prefix+'1.3.1'
const files=['index.html','style.css','mobile.css','app.js','store.js','places.js','map-links.js',
 'manifest.webmanifest','coast.webp','map.webp','earth.webp','icon-180.png?v=2','icon-192.png?v=2','icon-512.png?v=2',
 'vendor/leaflet.css','vendor/leaflet.js','vendor/jszip.min.js']
const urls=new Set(files.map(name=>new URL(name,self.registration.scope).href))
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(version)
 await Promise.all([...urls].map(async url=>{
  const r=await fetch(url,{cache:'reload',credentials:'same-origin',redirect:'error'})
  if(!r.ok||r.redirected||(!url.endsWith('index.html')&&r.headers.get('content-type')?.includes('text/html')))throw Error('Asset unavailable')
  if(url.endsWith("index.html")&&!(await r.clone().text()).includes('<meta name="yantu-version" content="1.3.1">'))throw Error("Unexpected start page")
  await cache.put(url,r)
 }))
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==version)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return
 const key=e.request.url===self.registration.scope?new URL('index.html',self.registration.scope).href:e.request.url
 if(urls.has(key))e.respondWith(caches.open(version).then(async c=>(await c.match(key))||fetch(e.request)))
})
