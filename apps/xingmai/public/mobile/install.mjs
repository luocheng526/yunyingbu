if('serviceWorker'in navigator&&!window.Capacitor?.isNativePlatform?.()){
  navigator.serviceWorker.register('./sw.js').catch(error=>console.warn('Preview offline cache unavailable',error));
}
