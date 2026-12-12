(function () {
  if (!window.EventSource || !window.__xmBootUser?.username) return;
  const account = window.__xmBootUser.username;
  const pending = [];
  let stream, reading = false, activeDialog;
  function connect() {
    if (stream) return;
    stream = new EventSource("/api/notices/events");
    stream.addEventListener("published", event => {
      const id = JSON.parse(event.data);
      if (typeof id !== "string" || pending.includes(id)) return;
      pending.push(id);
      showNext();
    });
  }
  async function showNext() {
    if (reading) return;
    reading = true;
    while (pending.length && stream) {
      const id = pending[0];
      try {
        const response = await fetch("/api/notices/" + encodeURIComponent(id), {cache:"no-store", credentials:"same-origin"});
        if (!response.ok) continue;
        const { item } = await response.json();
        if (!stream || account !== window.__xmBootUser?.username || !item?.publishPopup || item.status !== "active") continue;
        await show(item);
        window.dispatchEvent(new Event("xm:notice-published"));
      } catch { /* A deleted notice or an expired session needs no popup. */ }
      finally { pending.shift(); }
    }
    reading = false;
  }
  function show(item) {
    const shown=window.XmNoticeTemplates.show(item);
    activeDialog=shown.dialog;
    window.XmDesktop?.showPublishedNotice?.();
    return shown.closed.finally(()=>{activeDialog=null;});
  }
  let loadingHome=false;
  const homeSeen=new Set();
  async function showHome(){
    if(loadingHome || location.pathname!=="/home")return;
    loadingHome=true;
    try{
      const response=await fetch("/api/notices/home-popup",{credentials:"same-origin",cache:"no-store"});
      if(!response.ok)return;
      const {item}=await response.json();
      if(!item?.id || location.pathname!=="/home" || window.__xmBootUser?.username!==account)return;
      const key="xm:home-notice:"+account+":"+item.id;
      if(homeSeen.has(key))return;
      try{if(sessionStorage.getItem(key))return;}catch{}
      window.XmNoticeTemplates.show(item);
      homeSeen.add(key);
      try{sessionStorage.setItem(key,"1");}catch{}
    } finally {loadingHome=false;}
  }
  window.addEventListener("xm:home-open",()=>showHome().catch(()=>{}));
  window.addEventListener("pageshow",()=>showHome().catch(()=>{}));
  window.addEventListener("pagehide", () => {
    stream?.close(); stream = null; pending.length = 0;
    if (activeDialog?.open) activeDialog.close();
  });
  window.addEventListener("pageshow", connect);
  connect();
})();
