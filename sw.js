// Only cache the app shell. Photos live exclusively in IndexedDB.
const prefix='yantu-pages:'+self.registration.scope+':'
const version=prefix+'1.4.0-76837227d27e9f13'
const digests={"index.html":"4tx4+HAMTViAyZFNKQQhogNxxDZm+8shWMl765mEj9o=","app.js":"fTFFgSEtpXWl3m5TBoC6FvvwXSQVZfVcEfwujMwVB88=","gate.js":"yV1uQDrGPL27CEDfdYxveqi1WP+Tb0OSmEqz6M/tICM=","vault.js":"2JyuYXrq553FbVWwmxYiXQVAgslvQnTw6tK4TRGxoFg=","privacy.css":"cRRzSh/uO5vcl9TRTNXba/e242aay6dfuPyogHE1h9s=","style.css":"AM+G7cjdON2RCki9TfIKPav+8kOenRva5bG4wTgl1w4=","mobile.css":"KhJdc/QtH0sH5M8evutVUoi14FRnh0Ckb1rKMKvd1dE=","store.js":"wu4tsS1GqN/L1Hwe3oaRIEGlGOuoFtC5uAjR1cjHCaU=","places.js":"blUf65OkMgT+lqCgFf0c5bjxQpAJRQfi7fhAKBjPRoE=","map-links.js":"H7N1aEQDO1rZRqCfg8Jg2CikNOWPlYJadrZYDlgp2nU=","manifest.webmanifest":"Qns0TdBOYKaH0YKMPAXF11XwtQcKtiIoGiXcCAJ0nY8=","icon-180.png":"FnkN16fXeaWmNzOY6JBjXV5DBC32MfNELXb5sno2mhc=","icon-192.png":"GUh3L03DIc0nEt/qFSrJQ120wOJ+7zurGrLGHxeGOx0=","icon-512.png":"WNdSD1Wt++MvhduPonz32Gfb7QDCmdolvSjYN1n/NNM=","mark.svg":"YA/B6Wn9nNAWRhNDnwdpxnsl1/an80MUCP0JTjlwYY0=","coast.webp":"+CL39P7HAWY7ZL72ZJ1cW3ABdFLky1bYImdsF8MzASg=","earth.webp":"LjsJx2p3RqZZAtsAGCGpLa2Y8F6CCBaniE+gnxnjiUA=","map.webp":"cadsrLaRd+DNHtT6ORCDc73xMo9NJuNvTKRRbVvfrz8=","vendor/leaflet.css":"p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=","vendor/leaflet.js":"20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=","vendor/jszip.min.js":"rMfkFFWoB2W1/Zx+4bgHim0WC7vKRVrq6FTeZclH1Z4=","vendor/jszip-license.txt":"VmyVPGCQsSGMpiF91zWdRd3kZYGWhYbcYH1Zp4r2qcQ=","vendor/leaflet-license.txt":"U+jcJYYgFOQyR0HKGPvjYR4R1C72n1n4bqjFOJZH1Ms=",".nojekyll":"47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU="}
const files=['index.html','style.css','mobile.css','app.js','store.js','places.js','map-links.js',
 'privacy.css','gate.js','vault.js','manifest.webmanifest','coast.webp','map.webp','earth.webp','icon-180.png?v=2','icon-192.png?v=2','icon-512.png?v=2',
 'vendor/leaflet.css','vendor/leaflet.js','vendor/jszip.min.js']
const urls=new Map(files.map(name=>[new URL(name,self.registration.scope).href,digests[name.split('?')[0]]]))
async function checked(url){
 const r=await fetch(url,{cache:'reload',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'})
 if(!r.ok||r.redirected)throw Error('Asset unavailable')
 const hash=await crypto.subtle.digest('SHA-256',await r.clone().arrayBuffer())
 if(btoa(String.fromCharCode(...new Uint8Array(hash)))!==urls.get(url))throw Error('Unexpected app file')
 return r
}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(version)
 await Promise.all([...urls.keys()].map(async url=>cache.put(url,await checked(url))))
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==version)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return
 const key=e.request.url===self.registration.scope?new URL('index.html',self.registration.scope).href:e.request.url
 if(urls.has(key))e.respondWith(caches.open(version).then(async c=>(await c.match(key))||checked(key)))
})
