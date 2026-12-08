import {api,archiveFloor,cash,feeCategory,homeSnapshot,loadArchiveHistory,loadRoute,session,shiftDay,today,validArchive} from './connected-api.mjs';
import {archive,archiveDates,archiveDetail,archiveList,attrs,button,connection,esc,home,hr,liveChart,profitTrend,reportDetail,rows,scopeRows,shopRows,work} from './connected-view.mjs';
import {chartGeometry,drawLiveLines} from './home-realtime.mjs';
import {mountPhoneProfile} from './connected-profile.js';
import {bindBusinessNavigation,mountBusiness} from './mobile-business.js';

const app=document.querySelector('#app');
const pageNames={'/home':'首页','/data/overview':'数据总览','/data/shops':'店铺数据','/data/goods':'商品数据','/work':'工作中心','/hr':'智能人事','/me':'个人中心'};
const defaultTabs=['home','data','work','hr'];
const lastArchive=()=>shiftDay(today(),-1);
const presets={day:1,week:7,month:30};
const initialArchive=()=>({from:lastArchive(),to:lastArchive()});
const initialMarket=()=>({query:'',limit:8,goodsPage:1,shop:'',shopName:''});
const state={phase:'loading',user:null,modules:[],route:null,businessKey:'',dataTab:null,data:null,error:'',panel:null,preset:'day',archive:initialArchive(),
  market:initialMarket(),
  query:new URLSearchParams(),workDate:today(),workSection:'reports',reportFilter:'',taskFilter:'',workLimit:8,
  tabs:[],live:{scope:'',status:'',query:'',fee:'',metric:'deal',hour:null,columns:new Set(['deal','spend','fee'])}};
const readCache=new Map(), reads=new Map();
let businessScreen;
let activeRead='', navigationVersion=0, chartPointer, accessCheckedAt=0, reviewAccess;
const phaseNames={loading:'正在连接甄选未来…',login:'请使用现有企业账号登录',error:'连接失败'};
const routeParents={
  '/academy/courseware':'/academy/courses',
  '/shen/product/xuanpin':'/shen/product',
  '/shen/product/youhua':'/shen/product',
  '/shen/product/chengzhang':'/shen/product',
  '/han/paid-center':'/han/paid',
  '/stores/reviews':'/stores',
  '/stores/violations':'/stores',
  '/stores/shipping':'/stores',
  '/stores/inventory':'/stores',
};
const moduleFor=route=>{
  const parent=routeParents[route]??route;
  if(route?.startsWith('/stores/')&&state.user?.siteAcl?.configured){
    const grant=state.user.siteAcl.paths?.[route];
    if(!grant?.see||!grant.enter)return undefined;
  }
  return state.modules.find(module=>module.pages.some(page=>page.href===parent));
};
const allowed=route=>Boolean(moduleFor(route));
const titleFor=route=>pageNames[route]??moduleFor(route)?.pages.find(page=>page.href===route)?.label??moduleFor(route)?.name??'';
const dataRoute=route=>route?.startsWith('/data/');
const hrSections=[['attendance','数据看板'],['clock','考勤管理'],['staff','员工管理'],['recruit','招聘管理'],['overtime','奋斗时长'],['org','组织架构']];
const workFeatures=['overview','tasks','acceptance','settings','records','messages','publish'];
const workStarter={overview:'[data-action="tab"][data-id="overview"]',publish:'[data-action="publish"]',
  records:'[data-action="newWork"]',messages:'[data-action="notifications"]'};
function canFeature(module,feature,right='enter'){
  const acl=state.user?.siteAcl;
  if(!acl?.configured)return true;
  const grant=acl.modules?.[module]?.features?.[module+'.'+feature];
  return grant?.see===true&&grant.enter===true&&grant[right]===true;
}
const hrChoices=()=>hrSections.filter(([key])=>canFeature('hr',key));
function hrTab(){
  const preferred=state.query.get('hrTab');
  const choices=hrChoices();
  return choices.some(([key])=>key===preferred)?preferred:choices[0]?.[0];
}
function workDesk(){
  const feature=state.query.get('mobileFeature');
  if(state.query.get('compose')==='1')return canFeature('work','reports','edit');
  if(state.query.has('task')||state.query.has('taskId'))return canFeature('work','tasks')||canFeature('work','acceptance');
  if(['taskMine','taskReview','taskPublish','acceptance','settings'].includes(state.query.get('tab')))return true;
  return workFeatures.includes(feature)&&canFeature('work',feature,['records','publish'].includes(feature)?'edit':'enter');
}
const hrDesk=()=>Boolean(hrTab()&&(hrTab()!=='attendance'||state.query.get('insights')==='1'));
const summaryFeatures={'/home':['home','home.realtime'],'/hr':['hr','hr.attendance']};
function hasSummary(route){
  if(!Object.hasOwn(pageNames,route))return false;
  const acl=state.user?.siteAcl, feature=summaryFeatures[route];
  if(!acl?.configured||!feature)return true;
  const permitted=acl.modules?.[feature[0]]?.features?.[feature[1]];
  return permitted?.see===true&&permitted.enter===true;
}
const hasMobileOverview=route=>{
  if(route==='/work')return !workDesk()&&(canFeature('work','reports')||canFeature('work','tasks'));
  if(route==='/hr')return !hrDesk()&&hrTab()==='attendance';
  return dataRoute(route)||route==='/home'&&hasSummary(route);
};
const businessRoute=()=>state.route&&!dataRoute(state.route)&&(!['/home','/work','/hr'].includes(state.route)||
  (state.route==='/hr'?hrDesk():!hasMobileOverview(state.route)));
const firstRoute=()=>state.modules[0]?.pages[0]?.href;
function clearReadCache(){
  activeRead='';
  for(const {controller} of reads.values())controller.abort();
  reads.clear();readCache.clear();
  businessScreen?.stop();
  businessScreen=undefined;
  app.querySelector('.mobile-business')?.replaceChildren();
  window.XmMobileRuntime?.invalidateCenterScope();
}
const signInRequired=()=>{
  navigationVersion++;
  clearReadCache();
  delete window.__xmBootUser;
  Object.assign(state,{phase:'login',user:null,modules:[],route:null,businessKey:'',dataTab:null,data:null,panel:null,tabs:[],error:'',reportFilter:'',
    archive:initialArchive(),market:initialMarket(),preset:'day',workDate:today()});
  Object.assign(state.live,{scope:'',status:'',query:'',fee:'',metric:'deal',hour:null,columns:new Set(['deal','spend','fee'])});
  render();
};
const storageKey=()=>`zhenxuan-mobile-connected:${state.user.username}`;
const cleanTabs=tabs=>[...new Set(tabs)].filter(id=>state.modules.some(module=>module.key===id)).slice(0,4);
const readLocation=()=>{
  const query=new URLSearchParams(location.search);
  const route=query.get('page');
  query.delete('page');
  if(query.get('view')==='full')query.delete('view');
  return {route,query,hash:location.hash};
};

function navigate(route,{replace=false,query=new URLSearchParams(),hash=''}={}){
  const next=allowed(route)?route:firstRoute();
  const previous=state.route;
  state.route=next??null;
  state.live.hour=null;chartPointer=undefined;
  state.panel=null;
  if(dataRoute(next)){
    state.dataTab=next;
    if(next!==previous)Object.assign(state.market,{query:'',limit:8,goodsPage:1});
  }
  const url=new URL('/mobile/index.html',location.origin);
  if(next===route)url.search=query.toString();
  if(next)url.searchParams.set('page',next);else url.searchParams.delete('page');
  if(next==='/work'&&!url.searchParams.has('tab')&&
    (!state.user?.siteAcl?.configured||state.user.siteAcl.modules?.work?.features?.['work.reports']?.enter)){
    url.searchParams.set('tab','reports');
  }
  if(next==='/work'){
    const date=url.searchParams.get('date');
    state.workDate=date&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&shiftDay(date,0)===date&&date<=today()?date:today();
    state.workSection=url.searchParams.get('tab')==='tasks'||!canFeature('work','reports')?'tasks':'reports';
    state.reportFilter='';
    state.taskFilter='';
    state.workLimit=8;
  }
  state.query=url.searchParams;
  url.hash=hash;
  state.businessKey=next+'?'+url.searchParams.toString()+hash;
  if(url.href!==location.href)history[replace?'replaceState':'pushState']({fromMobile:!replace||history.state?.fromMobile===true},'',url);
  void reload();
}
const restoreRoute=()=>{const {route,query,hash}=readLocation();navigate(route,{replace:true,query,hash});};

bindBusinessNavigation((url,replace)=>{
  const route=url.pathname.replace(/\/+$/,'')||'/home';
  if(allowed(route)){
    navigate(route,{replace,query:url.searchParams,hash:url.hash});
    return true;
  }
  return Object.hasOwn(pageNames,route)||Object.hasOwn(routeParents,route)||
    /^\/(?:bound|data|shen|han|stores|academy|agents|work|meeting|feedback|releases|people|hr|notices|me)(?:\/|$)/.test(route);
});

async function connect(){
  state.phase='loading';state.error='';render();
  try {
    const connected=await session();
    clearReadCache();
    state.user=connected.user;state.modules=connected.modules;state.phase='ready';
    window.__xmBootUser=state.user;
    accessCheckedAt=Date.now();
    let stored;
    try{stored=JSON.parse(localStorage.getItem(storageKey()));}catch{}
    state.tabs=cleanTabs(Array.isArray(stored)?stored:defaultTabs);
    restoreRoute();
    if(state.route==='/home')warmArchive();
  }catch(error){
    if(error.status===401){signInRequired();return;}
    state.phase='error';state.error='暂时无法读取账号权限。';render();
  }
}

function refreshAccess(){
  if(state.phase!=='ready'||reviewAccess||Date.now()-accessCheckedAt<20000)return;
  accessCheckedAt=Date.now();
  const who=state.user.username;
  const policy=(user,modules)=>JSON.stringify([modules,user.siteAcl?.revision,user.siteAcl?.stores,user.siteAcl?.modules]);
  reviewAccess=session().then(({user,modules})=>{
    if(state.phase!=='ready'||state.user.username!==who)return;
    if(user.username!==who){void connect();return;}
    if(policy(state.user,state.modules)===policy(user,modules))return;
    clearReadCache();
    state.user=user;state.modules=modules;state.tabs=cleanTabs(state.tabs);
    window.__xmBootUser=state.user;
    restoreRoute();
  }).catch(error=>{if(error.status===401&&state.user?.username===who)signInRequired();})
    .finally(()=>{reviewAccess=undefined;});
}

function dataKey(route,view){
  if(dataRoute(route)){
    const dates=view.archive.from+':'+view.archive.to;
    return route==='/data/goods'?'archive:goods:'+dates+':'+view.market.shop+':'+view.market.goodsPage:'archive:'+dates;
  }
  return route==='/work'?route+':'+view.workDate:route;
}

function remember(key,data){
  readCache.delete(key);readCache.set(key,{data,at:Date.now()});
  if(readCache.size>24)readCache.delete(readCache.keys().next().value);
}

function load(key,request){
  if(reads.has(key))return reads.get(key).promise;
  const controller=new AbortController();
  const promise=request(controller.signal).then(result=>{
    if(!controller.signal.aborted)remember(key,result);
    return result;
  }).finally(()=>{if(reads.get(key)?.controller===controller)reads.delete(key);});
  reads.set(key,{controller,promise});
  return promise;
}

async function reload(force=false){
  const version=++navigationVersion, route=state.route;
  const view={...state,archive:{...state.archive},market:{...state.market}};
  activeRead=route&&hasMobileOverview(route)?dataKey(route,view):'';
  const key=activeRead, cached=readCache.get(key);
  const historyKey=route==='/data/overview'&&view.archive.from!==view.archive.to?'trend:'+key:'';
  const previousTrend=readCache.get(historyKey);
  const expires=key.startsWith('archive:')?120000:15000;
  const assemble=(data,trend)=>data&&historyKey&&trend?{...data,history:trend}:data??null;
  state.data=assemble(cached?.data,previousTrend?.data);state.error='';state.panel=null;render();
  if(!key)return;
  const current=()=>version===navigationVersion&&key===activeRead&&state.phase==='ready';
  if(historyKey&&(force||!previousTrend||Date.now()-previousTrend.at>=expires)){
    void load(historyKey,signal=>loadArchiveHistory(view.archive,signal)).then(history=>{
      if(current()&&state.data){state.data=assemble(state.data,history);render();}
    }).catch(error=>{if(current()&&error.status===401)signInRequired();});
  }
  if(cached&&!force&&Date.now()-cached.at<expires)return;
  try {
    const data=await load(key,signal=>loadRoute(route,view,signal));
    if(!current())return;
    state.data=assemble(data,readCache.get(historyKey)?.data);
  }catch(error){
    if(!current())return;
    if(error.status===401){signInRequired();return;}
    if(error.status===403){readCache.delete(key);state.data=null;}
    state.error=error.status===403?'当前账号无权读取该模块。':'暂时无法读取系统数据。';
  }
  render();
}

function warmArchive(){
  if(!allowed('/data/overview')||navigator.connection?.saveData)return;
  const account=state.user.username;
  setTimeout(()=>{
    if(document.visibilityState!=='visible'||state.user?.username!==account)return;
    const view={...state,archive:initialArchive()};
    const key=dataKey('/data/overview',view);
    if(readCache.has(key)||reads.has(key))return;
    void load(key,signal=>loadRoute('/data/overview',view,signal)).catch(()=>{});
  },350);
}

function targetOf(module){
  return module.pages.find(page=>page.href===state.dataTab)?.href??module.pages[0].href;
}

function nav(){
  const pinned=state.tabs.map(id=>state.modules.find(module=>module.key===id)).filter(Boolean);
  let current=pinned.indexOf(moduleFor(state.route));
  if(current<0)current=pinned.length;
  return `<nav class="tab-bar" aria-label="应用导航" style="--tab-count:${pinned.length+1}"><i class="nav-indicator" aria-hidden="true" style="--active-tab:${current}"></i>
    ${pinned.map((module,index)=>`<button type="button" ${attrs('open',targetOf(module))}${index===current?' aria-current="page"':''}><span aria-hidden="true">${esc(module.icon)}</span>${esc(module.short)}</button>`).join('')}
    <button type="button" ${attrs('all')}${current===pinned.length?' aria-current="page"':''}><span aria-hidden="true">▦</span>全部</button></nav>`;
}

function shellHeader(){
  if(state.route==='/me'){
    return `<header class="app-header mobile-profile-header">${button('返回','back','','outline','aria-label="返回上一页"')}<h1>个人中心</h1></header>`;
  }
  const initial=[...(state.user?.displayName?.trim()||'甄')][0];
  const avatar=state.user?.avatarUrl;
  const identity=typeof avatar==='string'&&/^\/api\/profile\/avatar(?:\?|$)/.test(avatar)?
    `<img class="mobile-user-avatar" src="${esc(avatar)}" alt="">`:esc(initial);
  return `<header class="app-header"><div class="header-start">${state.route&&state.route!==firstRoute()?
    button('‹','back','','action-icon','aria-label="返回上一页"'):''}<div class="brand"><img src="./brand.png" alt="">甄选未来</div></div>
    ${state.phase==='ready'&&allowed('/me')?`<button type="button" class="action-icon profile-action" ${attrs('open','/me')} aria-label="个人中心">${identity}</button>`:''}</header>`;
}

const message=(text,action,label='重试')=>`<div class="empty-note"><p>${esc(text)}</p>${action?button(label,action):''}</div>`;

function body(){
  if(state.phase==='login')return `<div class="login-brand"><img src="./brand.png" alt=""><h3>进入甄选未来</h3><p>${phaseNames.login}</p></div>
    <form class="form" data-form="login"><label>账号<input name="username" autocomplete="username" required></label><label>密码<input name="password" type="password" autocomplete="current-password" required></label>
    <button class="primary" type="submit">登录</button><p class="connected-error" role="alert" data-form-error hidden></p></form>`;
  if(state.phase==='error')return message(state.error,'reconnect');
  if(state.phase!=='ready')return `<p class="connected-boot" role="status">${phaseNames.loading}</p>`;
  if(!state.route)return message('当前账号暂无可进入的模块。','logout','退出登录');
  if(state.route==='/me')return '';
  const module=moduleFor(state.route);
  const dataPage=dataRoute(state.route);
  const heading=`<div class="page-heading"><h3 tabindex="-1">${esc(titleFor(state.route))}</h3>${dataPage?'<p>星脉数据中心</p>':''}</div>`;
  const submenu=module.pages.length>1?`<nav class="subpages${dataPage?' market-subpages':''}" aria-label="${esc(module.name)}">${module.pages.map(({href,label})=>
    button(pageNames[href]??label,'open',href,'',href===state.route?'aria-current="page"':'')).join('')}</nav>`:'';
  const hrMenu=state.route==='/hr'? `<nav class="mobile-hr-tabs" aria-label="智能人事功能">${hrChoices().map(([id,label])=>
    button(label,'hr-tab',id,'',id===hrTab()?'aria-current="page"':'')).join('')}</nav>`:'';
  if(state.route==='/work'&&workDesk())return heading+button('返回工作总览','work-home','','section-action work-overview-back');
  if(state.route==='/hr'&&!hrTab())return heading+message('当前账号暂无可查看的人事功能。');
  if(state.route==='/hr'&&hrDesk())return heading+hrMenu;
  if(!hasMobileOverview(state.route))return heading+submenu;
  if(!state.data)return heading+hrMenu+submenu+(dataPage?archiveDates(state):'')+(state.error?message(state.error,'reload'):
    businessRoute()?'':'<p class="connected-boot" role="status">正在读取数据…</p>');
  const content=state.route==='/home'?home(state):dataRoute(state.route)?archive(state,allowed):state.route==='/work'?work(state):hr(state.data);
  return (state.route==='/work'&&content?'':heading)+hrMenu+submenu+content+(state.error?message(state.error,'reload'):'');
}

function allModules(){
  return `<label class="module-search">查找模块<input type="search" data-field="modules" placeholder="输入模块名称" value="${esc(state.panel.query||'')}"></label>
    <div class="module-menu" data-module-results>${moduleResults(state.panel.query)}</div>`;
}

function moduleResults(query=''){
  const items=state.modules.filter(module=>[module.short,module.name,...module.pages.map(page=>page.label)].some(name=>name.includes(query.trim())));
  return items.length?items.map(module=>button(module.name,'open',targetOf(module),'')).join(''):message('没有符合条件的模块。');
}

function editTabs(){
  const draft=state.panel.draft, items=state.modules;
  return `<div class="nav-edit-summary"><p>最多 4 个快捷入口，「全部」固定在右侧。</p>${button('恢复默认','tab-reset','','text-button')}</div>
    <div class="nav-edit-heading"><h5>已选模块</h5><span>${draft.length} / 4</span></div><ol class="nav-edit-order">${draft.map((id,i)=>{
      const {name,icon}=items.find(module=>module.key===id);
      return `<li><span class="s-icon" aria-hidden="true">${esc(icon)}</span><b>${esc(name)}</b><div>
        ${button('↑','tab-up',id,'',`aria-label="上移 ${esc(name)}" ${i===0?'disabled':''}`)}
        ${button('↓','tab-down',id,'',`aria-label="下移 ${esc(name)}" ${i===draft.length-1?'disabled':''}`)}
        ${button('×','tab-remove',id,'',`aria-label="移除 ${esc(name)}"`)}</div></li>`;
    }).join('')}</ol><div class="nav-edit-heading"><h5>可添加模块</h5></div>
    <div class="module-menu nav-edit-options">${items.filter(module=>!draft.includes(module.key)).map(module=>button(module.name,'tab-add',module.key,'',draft.length>=4?'disabled':'')).join('')}</div>
    <div class="nav-edit-footer">${button('保存底栏','tab-save','','primary')}</div>`;
}

function archiveForm(){
  const {from,to}=state.archive;
  const single=from===to;
  return `<form class="form market-date-form" data-form="range"><label>选择方式<select name="mode" data-field="archive-mode">
    <option value="single"${single?' selected':''}>单日</option><option value="range"${single?'':' selected'}>日期范围</option></select></label>
    <label><span data-archive-from>${single?'日期':'开始日期'}</span><input name="from" type="date" value="${from}" min="${archiveFloor}" max="${lastArchive()}" required></label>
    <label data-archive-end${single?' hidden':''}>结束日期<input name="to" type="date" value="${to}" min="${archiveFloor}" max="${lastArchive()}" required${single?' disabled':''}></label>
    <p class="sheet-copy market-date-hint">可查询 ${archiveFloor} 至 ${lastArchive()} 的归档数据</p><button class="primary" type="submit">应用日期</button><p class="connected-error" role="alert" data-form-error hidden></p></form>`;
}

function setArchive(archive,preset){
  state.archive=archive;
  state.preset=preset;
  Object.assign(state.market,{limit:8,goodsPage:1});
  return reload();
}

function renderArchiveList(){
  const list=app.querySelector('[data-archive-list]');
  if(list)list.innerHTML=archiveList(state,allowed);
}

function showPanel(type,title,content){
  state.panel={type,title,content};
  render();app.querySelector('.sheet-head [data-action="close"]')?.focus();
}

function openMountedControl(root,selector){
  const observe=new MutationObserver(click);
  function click(){
    const control=root.querySelector(selector);
    if(!control||control.hidden||control.disabled)return;
    observe.disconnect();
    control.click();
  }
  observe.observe(root,{childList:true,subtree:true});
  click();
  return ()=>observe.disconnect();
}

function showBusiness(host){
  const route=state.phase==='ready'&&businessRoute()?state.route:null;
  host.hidden=!route;
  if(route&&businessScreen?.key===state.businessKey)return;
  businessScreen?.stop();
  businessScreen=undefined;
  host.replaceChildren();
  if(!route)return;
  const root=document.createElement('section');
  if(route==='/me'){
    root.className='mobile-profile';
    host.dataset.route=route;
    host.append(root);
    businessScreen={key:state.businessKey,stop:mountPhoneProfile(root,state.user,{
      onSignOut:signInRequired,
      onProfileChange:profile=>{
        Object.assign(state.user,profile);
        render();
      },
    })};
    return;
  }
  root.id='xm-content';
  root.className='mobile-module xm-content xm-ui-scope';
  root.dataset.xmHref=route;
  root.setAttribute('aria-label',titleFor(route));
  host.dataset.route=route;
  host.append(root);
  host.dataset.mobileDetail=route==='/hr'||(route==='/work'&&workDesk())?'true':'false';
  const selector=route==='/hr'&&hrTab()!=='attendance'?'.hr-tab[data-tab="'+hrTab()+'"]':
    route==='/work'?workStarter[state.query.get('mobileFeature')]:'';
  const onMount=selector?()=>openMountedControl(root,selector):undefined;
  businessScreen={key:state.businessKey,stop:mountBusiness(root,route,route==='/data/overview',onMount)};
}

function render(){
  if(!app.querySelector('.connected-page')){
    app.innerHTML='<div data-connected-header></div><div class="app-scroll"><div class="connected-page"></div><div class="mobile-business" hidden></div></div><div class="connected-nav" hidden></div><div data-connected-panel></div>';
  }
  const prior=app.querySelector('.app-scroll'), oldRoute=prior?.dataset.route;
  const scroll=oldRoute===state.route?prior.scrollTop:0, panel=state.panel;
  const header=app.querySelector('[data-connected-header]'), tabs=app.querySelector('.connected-nav');
  header.innerHTML=shellHeader();
  prior.querySelector('.connected-page').innerHTML=body();
  prior.dataset.route=state.route??'';
  showBusiness(prior.querySelector('.mobile-business'));
  tabs.hidden=state.phase!=='ready'||state.route==='/me';tabs.innerHTML=tabs.hidden?'':nav();
  for(const element of [header,prior,tabs])element.inert=Boolean(panel);
  app.querySelector('[data-connected-panel]').innerHTML=panel?`<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(panel.title)}"><button class="scrim" type="button" tabindex="-1" aria-label="关闭面板" ${attrs('close')}></button>
    <section class="bottom-sheet"><div class="sheet-head"><h4>${esc(panel.title)}</h4><div class="sheet-head-actions">${panel.type==='all'?button('编辑底栏','edit-tabs'):''}${button('关闭','close','','action-icon')}</div></div>
    ${panel.type==='all'?allModules():panel.type==='tabs'?editTabs():panel.content}</section></div>`:'';
  prior.scrollTop=scroll;
  paintChart();
}

function paintChart(){
  const canvases=app.querySelectorAll('[data-live-chart]');
  if(!canvases.length||state.route!=='/home'||!state.data)return;
  const series=homeSnapshot(scopeRows(state.data.records??[],state.live.scope));
  for(const canvas of canvases){
    const hour=state.live.hour;
    drawLiveLines(canvas,series,'deal',hour);
    const tip=canvas.nextElementSibling;
    tip.hidden=hour===null;
    if(hour!==null){
      tip.style.setProperty('--live-tooltip-left',`calc(${hour/23*100}% ${hour<12?'+ 10px':'- 140px'})`);
      tip.innerHTML=`<b>${String(hour).padStart(2,'0')}:00–${String(hour).padStart(2,'0')}:59</b><span class="live-today">今天 ${esc(cash(series.today[hour]?.deal))}</span><span class="live-yesterday">昨天 ${esc(cash(series.yesterday[hour]?.deal))}</span>`;
    }
  }
}

function saveTabs(){
  state.tabs=cleanTabs(state.panel.draft);
  try{localStorage.setItem(storageKey(),JSON.stringify(state.tabs));}catch{}
  state.panel=null;render();app.querySelector('[data-action="all"]')?.focus();
}

function updateTabs(command,id){
  if(state.panel?.type!=='tabs')return;
  if(command==='tab-save'){saveTabs();return;}
  const draft=state.panel.draft, index=draft.indexOf(id);
  if(command==='tab-reset')state.panel.draft=cleanTabs(defaultTabs);
  else if(command==='tab-add')state.panel.draft=cleanTabs([...draft,id]);
  else if(command==='tab-remove'&&index>=0)draft.splice(index,1);
  else{
    const next=index+(command==='tab-up'?-1:1);
    if(index>=0&&next>=0&&next<draft.length)[draft[index],draft[next]]=[draft[next],draft[index]];
  }
  render();
}

function closePanel(){
  if(state.panel?.type==='tabs'){showPanel('all','全部模块');return;}
  state.panel=null;render();
}

app.addEventListener('click',async event=>{
  if(event.target.closest('.mobile-business'))return;
  const target=event.target.closest('button[data-action]');
  if(!target)return;
  const {action,value}=target.dataset;
  if(action==='open'){navigate(value);return;}
  if(action==='back'){
    if(state.route==='/me'&&!history.state?.fromMobile){
      const fallback=state.modules.flatMap(module=>module.pages).find(page=>page.href!=='/me');
      if(fallback)navigate(fallback.href,{replace:true});
      else history.back();
    }else history.back();
    return;
  }
  if(action==='hr-tab'&&hrChoices().some(([key])=>key===value)){
    navigate('/hr',{query:new URLSearchParams({hrTab:value})});return;
  }
  if(action==='hr-insights'&&canFeature('hr','attendance')){
    navigate('/hr',{query:new URLSearchParams({hrTab:'attendance',insights:'1'})});return;
  }
  if(action==='work-home'){
    navigate('/work',{query:new URLSearchParams({date:state.workDate})});return;
  }
  if(action==='work-feature'&&workFeatures.includes(value)&&canFeature('work',value,['records','publish'].includes(value)?'edit':'enter')){
    const tab=['tasks','acceptance','overview','settings'].includes(value)?value:value==='publish'?'tasks':'overview';
    navigate('/work',{query:new URLSearchParams({tab,date:state.workDate,mobileFeature:value})});return;
  }
  if(action==='reconnect'){void connect();return;}
  if(action==='reload'){void reload(true);return;}
  if(action==='logout'){
    target.disabled=true;
    try{await api('/api/auth/logout',{body:{}});signInRequired();}catch{state.error='退出失败，请重试。';render();}
    return;
  }
  if(action==='all'){showPanel('all','全部模块');refreshAccess();return;}
  if(action==='edit-tabs'){state.panel={type:'tabs',title:'编辑底栏',draft:[...state.tabs]};render();return;}
  if(action.startsWith('tab-')){updateTabs(action,value);return;}
  if(action==='close'){closePanel();return;}
  if(action==='preset'){
    if(value==='custom'){showPanel('range','日期筛选',archiveForm());return;}
    if(!Object.hasOwn(presets,value))return;
    const to=lastArchive(), lower=shiftDay(to,1-presets[value]);
    void setArchive({from:lower<archiveFloor?archiveFloor:lower,to},value);return;
  }
  if(!state.data)return;
  if(action==='archive-more'){state.market.limit+=8;renderArchiveList();return;}
  if(action==='archive-page'&&state.route==='/data/goods'){
    const page=Number(value);
    if(!Number.isInteger(page)||page<1||page>state.data.pagination?.pages)return;
    Object.assign(state.market,{goodsPage:page,query:'',limit:8});
    app.querySelector('.app-scroll').scrollTop=0;
    void reload();return;
  }
  if(action==='archive-trend'&&state.route==='/data/overview'){
    showPanel('archive-trend','预估利润趋势',profitTrend(state.data.history??[],true));return;
  }
  if(action==='archive-detail'||action==='archive-store'){
    const record=state.data.records?.[Number(value)];
    if(!record||!dataRoute(state.route))return;
    if(action==='archive-store'&&allowed('/data/shops')){
      const title=record.shopName;
      navigate('/data/shops');
      if(state.route!=='/data/shops')return;
      Object.assign(state.market,{query:title,limit:8});
      const search=app.querySelector('[data-field="archive-search"]');
      if(search)search.value=title;
      renderArchiveList();
      return;
    }
    const product=state.route==='/data/goods';
    showPanel('archive-detail',product?record.productName||'商品详情':record.shopName,archiveDetail(record,product,allowed));return;
  }
  if(action==='archive-shop-goods'&&allowed('/data/goods')){
    const record=state.data.records?.find(item=>String(item.erpShopId)===value);
    if(!record)return;
    Object.assign(state.market,{shop:value,shopName:record.shopName,goodsPage:1});
    navigate('/data/goods');return;
  }
  if(action==='archive-all-goods'&&state.route==='/data/goods'){
    state.market=initialMarket();void reload();return;
  }
  if(action==='profit-point'){
    const chart=target.closest('.connected-profit-chart');
    for(const point of chart.querySelectorAll('[data-action="profit-point"]'))point.setAttribute('aria-pressed',String(point===target));
    chart.querySelector('output').textContent=value;
    return;
  }
  if(action==='metric'){state.live.metric=value;state.live.hour=null;}
  if(action==='fee')state.live.fee=state.live.fee===value?'':value;
  if(action==='live-status')state.live.status=value;
  if(action==='shop')state.live.scope=value;
  if(action==='expand'){showPanel('chart','实时成交额对比',`<div class="live-hero">${liveChart(homeSnapshot(scopeRows(state.data.records??[],state.live.scope)),true)}</div>`);return;}
  if(action==='work-section'){
    state.workSection=value;state.workLimit=8;
  }
  if(action==='work-more')state.workLimit+=8;
  if(action==='report-filter'){
    state.workSection='reports';state.reportFilter=value;state.workLimit=8;
    render();
    if(target.classList.contains('mobile-work-count'))app.querySelector('#mobile-work-details')?.scrollIntoView({block:'start'});
    return;
  }
  if(action==='edit-report'&&state.data.permissions?.['work.reports']?.edit===true){
    navigate('/work',{query:new URLSearchParams({tab:'reports',date:state.workDate,compose:'1'}),replace:true});return;
  }
  if(action==='own-report'||action==='report'){
    const report=action==='own-report'?state.data.currentDaily:(state.data.dailies??[]).find(item=>String(item.id)===value&&item.submittedAt);
    if(report)showPanel('report','日报详情',reportDetail(report));
    return;
  }
  if(action==='work-task-summary'){
    state.workSection='tasks';state.taskFilter=value;state.workLimit=8;
    render();
    if(target.classList.contains('mobile-work-count'))app.querySelector('#mobile-work-details')?.scrollIntoView({block:'start'});
    return;
  }
  if(action==='open-work-task'&&state.data.taskCenter?.tasks?.some(task=>String(task.id)===value)){
    const tab=state.workDate===today()?'tasks':'reports';
    navigate('/work',{query:new URLSearchParams({tab,date:state.workDate,task:value})});
    return;
  }
  if(action==='attendance'){
    const item=(state.data.todos??[]).find(item=>item.kind===value);
    if(item)showPanel('attendance',item.title,rows((item.names??[]).map(name=>({title:name}))));
    return;
  }
  if(action==='hr-birthday'){
    showPanel('birthday','本月生日明细',rows((state.data.kpis?.birthday?.rows??[]).map(person=>
      ({title:person.name,note:person.department,value:person.date}))));
    return;
  }
  render();
  if(action==='fee')app.querySelector('.live-store-section h4')?.scrollIntoView({block:'start'});
});

app.addEventListener('input',event=>{
  const input=event.target;
  if(input.closest('.mobile-business'))return;
  if(input.dataset.field==='modules'&&state.panel?.type==='all'){
    state.panel.query=input.value;app.querySelector('[data-module-results]').innerHTML=moduleResults(input.value);
  }
  if(input.dataset.field==='archive-search'){
    Object.assign(state.market,{query:input.value,limit:8});
    renderArchiveList();
  }
  if(input.dataset.field==='shop-search'){
    state.live.query=input.value;
    app.querySelector('[data-live-stores]').innerHTML=shopRows(state);
    const eligible=scopeRows(state.data.records??[],state.live.scope).filter(row=>row.shop?.includes(state.live.query.trim())
      &&(!state.live.status||connection(row)===state.live.status));
    for(const count of app.querySelectorAll('[data-fee-count]'))count.textContent=eligible.filter(row=>feeCategory(row,state.data.goals)===count.dataset.feeCount).length;
  }
});

app.addEventListener('change',event=>{
  const input=event.target;
  if(input.closest('.mobile-business'))return;
  if(input.dataset.field==='archive-mode'){
    const single=input.value==='single';
    input.form.querySelector('[data-archive-from]').textContent=single?'日期':'开始日期';
    input.form.querySelector('[data-archive-end]').hidden=single;
    input.form.elements.to.disabled=single;
  }
  if(input.dataset.field==='scope'){Object.assign(state.live,{scope:input.value,fee:'',hour:null});render();}
  if(input.dataset.column){
    if(input.checked)state.live.columns.add(input.dataset.column);else state.live.columns.delete(input.dataset.column);
    app.querySelector('[data-live-stores]').innerHTML=shopRows(state);
  }
  if(input.dataset.field==='work-date'&&input.value&&input.validity.valid){
    const query=readLocation().query;
    query.set('date',input.value);
    query.delete('compose');
    navigate('/work',{query,replace:true});
  }
});

app.addEventListener('submit',async event=>{
  const form=event.target, type=form.dataset.form;
  if(!type||form.closest('.mobile-business'))return;
  event.preventDefault();
  if(form.dataset.pending)return;
  form.dataset.pending='1';
  const values=new FormData(form), feedback=form.querySelector('[data-form-error]');
  const submit=event.submitter;
  if(submit)submit.disabled=true;
  try{
    if(type==='login'){
      await api('/api/auth/login',{body:{username:values.get('username').trim(),password:values.get('password'),remember:false}});
      form.reset();await connect();
    }else if(type==='range'){
      const from=values.get('from'),to=values.get('mode')==='single'?from:values.get('to');
      if(!validArchive(from,to,lastArchive()))throw new Error('请选择归档范围内的日期，结束日期不能早于开始日期。');
      await setArchive({from,to},'custom');
    }
  }catch(error){
    if(error.status===401&&type!=='login'){signInRequired();return;}
    feedback.textContent=error.status>=500?'系统暂时无法完成操作，请重试。':error.message;
    feedback.hidden=false;
  }finally{delete form.dataset.pending;if(submit)submit.disabled=false;}
});

function selectChartHour(event){
  const canvas=event.target.closest('[data-live-chart]');
  if(!canvas)return;
  const rect=canvas.getBoundingClientRect(), {left,right}=chartGeometry(canvas);
  const x=(event.clientX-rect.left)*(canvas.width/2)/rect.width;
  state.live.hour=Math.max(0,Math.min(23,Math.round((x-left)/(right-left)*23)));paintChart();
}
app.addEventListener('pointerdown',event=>{
  const canvas=event.target.closest('[data-live-chart]');
  if(!canvas||event.button!==0)return;
  chartPointer=event.pointerId;
  canvas.setPointerCapture(event.pointerId);
  selectChartHour(event);
});
app.addEventListener('pointermove',event=>{
  if(chartPointer===event.pointerId)selectChartHour(event);
});
function clearChartHour(event){
  if(event.type!=='focusout'&&chartPointer!==event.pointerId)return;
  chartPointer=undefined;
  if(state.live.hour!==null){state.live.hour=null;paintChart();}
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])app.addEventListener(type,clearChartHour);
app.addEventListener('focusout',event=>{if(event.target.matches('[data-live-chart]'))clearChartHour(event);});
app.addEventListener('keydown',event=>{
  if(event.target.closest('.mobile-business'))return;
  if(event.key==='Escape'&&state.panel){event.preventDefault();closePanel();return;}
  if(!event.target.matches('[data-live-chart]'))return;
  if(event.key==='Escape'){state.live.hour=null;paintChart();return;}
  const hour=state.live.hour??0;
  const keys={ArrowLeft:Math.max(0,hour-1),ArrowRight:Math.min(23,hour+1),Home:0,End:23};
  if(!Object.hasOwn(keys,event.key))return;
  event.preventDefault();state.live.hour=keys[event.key];paintChart();
});
addEventListener('popstate',()=>{if(state.phase==='ready')restoreRoute();});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refreshAccess();});
void connect();
