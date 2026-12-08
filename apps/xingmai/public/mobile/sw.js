const prefix='zhenxuan-mobile-connected:';
const version=prefix+'d95decb1ee4f9de8';
const connected=prefix.endsWith('-connected:');
const files=["index.html","manifest.webmanifest","brand.png","preview.css","layout-b.css","home-realtime.mjs","mobile.css","install.mjs","icon-192.png","icon-512.png","icon-maskable.png","apple-touch-icon.png","connected.css","connected.mjs","connected-api.mjs","connected-view.mjs","mobile-business.js","mobile-business.css","connected-profile.js","connected-profile.css"];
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

async function shellResponse(request,key){
  const cache=await caches.open(version);
  if(connected){
    try {
      const response=request.mode==='navigate'?await fetch(request):await fetch(request,{cache:'no-cache'});
      if(response.ok&&!response.redirected){
        await cache.put(key,response.clone()).catch(()=>{});
        return response;
      }
      return await cache.match(key)??response;
    }catch{
      return await cache.match(key)??Response.error();
    }
  }
  return await cache.match(key)??fetch(request);
}

self.addEventListener('fetch',event=>{
  const {request}=event;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  const start=new URL(self.registration.scope);
  if(request.mode==='navigate'&&url.origin===start.origin&&(url.pathname===start.pathname||url.pathname===new URL(index).pathname)){
    event.respondWith(shellResponse(request,index));
  }else if(paths.has(url.href)){
    event.respondWith(shellResponse(request,request));
  }
});
