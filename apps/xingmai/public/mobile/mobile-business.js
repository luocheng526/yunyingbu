const sources={
  home:'/api/home/client.js',
  bound:'/api/bound/client.js',
};
const allowedScripts=new Set(['home','bound','data','shen','han','stores','academy','agents','work','meeting','feedback','releases','people','hr','notices','me']);
const assets=new Map();

function asset(url,tag){
  if(assets.has(url))return assets.get(url);
  const pending=new Promise((resolve,reject)=>{
    const node=document.createElement(tag);
    if(tag==='link'){
      node.rel='stylesheet';
      node.href=url;
    }else{
      node.src=url;
      node.async=true;
    }
    node.addEventListener('load',resolve,{once:true});
    node.addEventListener('error',()=>{
      node.remove();
      reject(new Error('页面资源暂时无法加载'));
    },{once:true});
    document.head.append(node);
  }).catch(error=>{assets.delete(url);throw error;});
  assets.set(url,pending);
  return pending;
}

function moduleResources(route){
  const id=route.split('/')[1];
  if(!allowedScripts.has(id))throw new Error('页面不存在');
  const files=[
    asset('/shared/xm-ui.css','link'),
    asset('/shared/xm-ui.js','script'),
    asset('/shared/nav.js','script'),
  ];
  if(id==='releases')files.push(asset('/releases.css','link'));
  return Promise.all(files).then(()=>{
    if(!window.XmMobileRuntime)throw new Error('页面权限服务暂时无法加载');
    return asset(sources[id]??'/shared/modules/'+id+'.js','script');
  });
}

function adaptTables(root){
  for(const table of root.querySelectorAll('table')){
    const existing=table.parentElement.matches('[data-phone-table]')?table.parentElement:null;
    const heading=table.tHead?.rows;
    const labels=heading?.length===1?Array.from(heading[0].cells):[];
    const rows=Array.from(table.tBodies).flatMap(body=>Array.from(body.rows));
    const columns=labels.length;
    const cards=columns>=2&&columns<=7&&rows.length>0&&
      !table.tHead.querySelector('input,select,button, a')&&
      labels.every(cell=>cell.colSpan===1&&cell.rowSpan===1)&&
      rows.every(row=>row.cells.length===columns&&Array.from(row.cells).every(cell=>cell.colSpan===1&&cell.rowSpan===1));
    const frame=existing??document.createElement('div');
    if(!existing){table.before(frame);frame.append(table);}
    frame.dataset.phoneTable=cards?'cards':'scroll';
    if(cards){
      for(const row of rows)Array.from(row.cells).forEach((cell,index)=>{
        const label=labels[index].textContent.trim();
        if(label)cell.dataset.phoneLabel=label;
      });
    }else{
      frame.tabIndex=0;
      frame.setAttribute('role','region');
      frame.setAttribute('aria-label',table.caption?.textContent.trim()||'可横向浏览的数据表');
    }
  }
}

export function mountBusiness(root,route,defer=false,onMount){
  let active=true,stop,tables,visibility,stopMount;
  root.innerHTML='<p class="connected-boot" role="status">正在打开页面…</p>';
  const open=async()=>{
    try{
      await moduleResources(route);
      if(!active)return;
      const module=window.XmModules?.[route];
      if(!module?.mount)throw new Error('页面暂时无法打开');
      root.replaceChildren();
      stop=module.mount(root);
      window.XmMobileRuntime.bindFeatureAccess(root,route);
      tables=new MutationObserver(()=>adaptTables(root));
      tables.observe(root,{childList:true,subtree:true});
      adaptTables(root);
      stopMount=onMount?.();
    }catch(error){
      if(!active)return;
      root.innerHTML='<div class="empty-note" role="alert"><p></p><button class="section-action" type="button">重试</button></div>';
      root.querySelector('p').textContent=error.message||'页面暂时无法打开';
      root.querySelector('button').addEventListener('click',open,{once:true});
    }
  };
  if(defer&&'IntersectionObserver' in window){
    visibility=new IntersectionObserver(entries=>{
      if(!entries.some(entry=>entry.isIntersecting))return;
      visibility.disconnect();
      void open();
    },{rootMargin:'180px 0px'});
    visibility.observe(root);
  }else void open();
  return ()=>{
    active=false;
    visibility?.disconnect();
    tables?.disconnect();
    stopMount?.();
    root.__xmAccessObserver?.disconnect();
    if(typeof stop==='function')stop();
  };
}

export function bindBusinessNavigation(onRoute){
  const pushHistory=history.pushState.bind(history), replaceHistory=history.replaceState.bind(history);
  const routeTo=(href,replace=false,query='')=>{
    if(href==null)return false;
    const url=new URL(href,location.href);
    if(url.origin!==location.origin||url.pathname.startsWith('/mobile/'))return false;
    if(query&&!url.search)url.search=query;
    return onRoute(url,replace);
  };
  window.__xmGo=(href,push=true,query='')=>routeTo(href,push===false,query);
  history.pushState=(state,title,url)=>{if(!routeTo(url))pushHistory(state,title,url);};
  history.replaceState=(state,title,url)=>{if(!routeTo(url,true))replaceHistory(state,title,url);};
  document.addEventListener('click',event=>{
    const anchor=event.target.closest('.mobile-business a[href]');
    if(!anchor||anchor.target||anchor.hasAttribute('download')||event.button!==0||
      event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    if(routeTo(anchor.href)){event.preventDefault();event.stopPropagation();}
  },true);
}
