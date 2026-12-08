if('serviceWorker'in navigator&&!window.Capacitor?.isNativePlatform?.()){
  const connected=Boolean(document.querySelector('script[src="./connected.mjs"]'));
  const worker=navigator.serviceWorker;
  let controller=worker.controller;
  if(connected){
    worker.addEventListener('controllerchange',()=>{
      if(controller&&controller!==worker.controller&&!document.querySelector('.mobile-update-ready')){
        const refresh=document.createElement('button');
        refresh.type='button';
        refresh.className='mobile-update-ready';
        refresh.textContent='新版已就绪，刷新页面';
        refresh.addEventListener('click',()=>location.reload(),{once:true});
        document.body.append(refresh);
      }
      controller=worker.controller;
    });
  }
  worker.register('./sw.js',{updateViaCache:connected?'none':'imports'}).then(registration=>{
    if(!connected)return;
    let checkedAt=0;
    const check=()=>{
      if(document.visibilityState!=='visible'||Date.now()-checkedAt<60_000)return;
      checkedAt=Date.now();
      void registration.update().catch(()=>{});
    };
    document.addEventListener('visibilitychange',check);
    check();
  }).catch(error=>console.warn('Mobile app update unavailable',error));
}
