const prefix='zhenxuan-mobile-connected:';
const version=prefix+'ef1a31e402afe6f4';
const files=["index.html","manifest.webmanifest","brand.png","preview.css","layout-b.css","home-realtime.mjs","mobile.css","install.mjs","icon-192.png","icon-512.png","icon-maskable.png","apple-touch-icon.png","connected.css","connected.mjs","connected-api.mjs","connected-view.mjs","mobile-business.js","mobile-business.css"];
const index=new URL('index.html',self.registration.scope).href;
const paths=new Set(files.map(file=>new URL(file,self.registration.scope).href));

self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(version);
  await cache.addAll([...paths]);
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const stale=(await caches.keys()).filter(key=>key.startsWith(prefix)&&key!==version);
  await Promise.all(stale.map(key=>caches.delete(key)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const {request}=event;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  const start=new URL(self.registration.scope);
  if(request.mode==='navigate'&&url.origin===start.origin&&(url.pathname===start.pathname||url.pathname===new URL(index).pathname)){
    event.respondWith(caches.match(index,{cacheName:version}).then(saved=>saved??fetch(request)));
  }else if(paths.has(url.href)){
    event.respondWith(caches.match(request,{cacheName:version}).then(saved=>saved??fetch(request)));
  }
});
