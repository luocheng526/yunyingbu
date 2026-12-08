import {api,archiveFloor,cash,feeCategory,homeSnapshot,loadArchiveHistory,loadRoute,session,shiftDay,today,validArchive} from './connected-api.mjs';
import {archive,attrs,button,connection,esc,home,hr,liveChart,reportDetail,rows,scopeRows,shopRows,work} from './connected-view.mjs';
import {chartGeometry,drawLiveLines} from './home-realtime.mjs';

const app=document.querySelector('#app');
const pageNames={'/home':'首页','/data/overview':'数据总揽','/data/shops':'店铺数据','/data/goods':'商品数据','/work':'工作中心','/hr':'智能人事','/me':'个人中心'};
const defaultTabs=['home','data','work','hr'];
const lastArchive=()=>shiftDay(today(),-1);
const presets={day:1,week:7,month:30};
const initialArchive=()=>({from:lastArchive(),to:lastArchive()});
const state={phase:'loading',user:null,modules:[],route:null,full:false,dataTab:null,data:null,error:'',panel:null,preset:'day',archive:initialArchive(),goodsPage:1,
  workDate:today(),workTab:'reports',reportFilter:'',tabs:[],live:{scope:'',status:'',query:'',fee:'',metric:'deal',hour:null,columns:new Set(['deal','spend','fee'])}};
const readCache=new Map(), reads=new Map(), frames=new Map();
let activeRead='', navigationVersion=0, chartPointer, accessCheckedAt=0, reviewAccess;
const phaseNames={loading:'正在连接甄选未来…',login:'请使用现有企业账号登录',error:'连接失败'};
const moduleFor=route=>state.modules.find(module=>module.pages.some(page=>page.href===route));
const allowed=route=>Boolean(moduleFor(route));
const titleFor=route=>pageNames[route]??moduleFor(route)?.pages.find(page=>page.href===route)?.label??'';
const dataRoute=route=>route?.startsWith('/data/');
const summaryFeatures={'/home':['home','home.realtime'],'/hr':['hr','hr.attendance']};
function hasSummary(route){
  if(!Object.hasOwn(pageNames,route))return false;
  const acl=state.user?.siteAcl, feature=summaryFeatures[route];
  if(!acl?.configured||!feature)return true;
  const permitted=acl.modules?.[feature[0]]?.features?.[feature[1]];
  return permitted?.see===true&&permitted.enter===true;
}
const businessRoute=()=>state.route&&(state.full||!hasSummary(state.route));
const firstRoute=()=>state.modules[0]?.pages[0]?.href;
function clearReadCache(){
  activeRead='';
  for(const {controller} of reads.values())controller.abort();
  reads.clear();readCache.clear();
  for(const frame of frames.values())frame.remove();
  frames.clear();
}
const signInRequired=()=>{
  navigationVersion++;
  clearReadCache();
  Object.assign(state,{phase:'login',user:null,modules:[],route:null,full:false,dataTab:null,data:null,panel:null,tabs:[],error:'',reportFilter:'',
    archive:initialArchive(),preset:'day',goodsPage:1,workDate:today(),workTab:'reports'});
  Object.assign(state.live,{scope:'',status:'',query:'',fee:'',metric:'deal',hour:null,columns:new Set(['deal','spend','fee'])});
  render();
};
const storageKey=()=>`zhenxuan-mobile-connected:${state.user.username}`;
const cleanTabs=tabs=>[...new Set(tabs)].filter(id=>state.modules.some(module=>module.key===id)).slice(0,4);
const readLocation=()=>{
  const query=new URLSearchParams(location.search);
  return {route:query.get('page'),full:query.get('view')==='full',compose:query.get('compose')==='1'};
};

function navigate(route,{replace=false,full=false,compose=false}={}){
  const next=allowed(route)?route:firstRoute();
  if(state.full&&state.route==='/work'&&!full){
    for(const key of readCache.keys())if(key.startsWith('/work:'))readCache.delete(key);
  }
  state.route=next??null;
  state.full=full&&next===route&&next!=='/home';
  state.compose=state.full&&next==='/work'&&compose;
  state.live.hour=null;chartPointer=undefined;
  state.panel=null;
  if(dataRoute(next))state.dataTab=next;
  const url=new URL(location.href);
  if(next)url.searchParams.set('page',next);else url.searchParams.delete('page');
  if(state.full)url.searchParams.set('view','full');else url.searchParams.delete('view');
  if(state.compose)url.searchParams.set('compose','1');else url.searchParams.delete('compose');
  if(url.href!==location.href)history[replace?'replaceState':'pushState'](null,'',url);
  void reload();
}
const restoreRoute=()=>{const {route,full,compose}=readLocation();navigate(route,{replace:true,full,compose});};

async function connect(){
  state.phase='loading';state.error='';render();
  try {
    const connected=await session();
    clearReadCache();
    state.user=connected.user;state.modules=connected.modules;state.phase='ready';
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
    restoreRoute();
  }).catch(error=>{if(error.status===401&&state.user?.username===who)signInRequired();})
    .finally(()=>{reviewAccess=undefined;});
}

function dataKey(route,view){
  if(route==='/data/overview'||route==='/data/shops')return 'archive:'+view.archive.from+':'+view.archive.to+
    (route==='/data/shops'&&!allowed('/data/overview')?':options':'');
  if(route==='/data/goods')return route+':'+view.archive.from+':'+view.archive.to+':'+view.goodsPage;
  return route==='/work'?route+':'+view.workDate+':'+view.workTab:route;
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
  const view={...state,archive:{...state.archive}};
  activeRead=route&&!businessRoute()?dataKey(route,view):'';
  const key=activeRead, cached=readCache.get(key);
  const historyKey=route==='/data/overview'&&view.archive.from!==view.archive.to?'trend:'+key:'';
  const previousTrend=readCache.get(historyKey);
  const expires=key.startsWith('archive:')||route==='/data/goods'?120000:15000;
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
  return `<header class="app-header"><div class="header-start">${state.route&&state.route!==firstRoute()?
    button('‹','back','','action-icon','aria-label="返回上一页"'):''}<div class="brand"><img src="./brand.png" alt="">甄选未来</div></div>
    ${state.phase==='ready'&&allowed('/me')?button('甄','open','/me','action-icon profile-action','aria-label="个人中心"'):''}</header>`;
}

const message=(text,action,label='重试')=>`<div class="empty-note"><p>${esc(text)}</p>${action?button(label,action):''}</div>`;

function body(){
  if(state.phase==='login')return `<div class="login-brand"><img src="./brand.png" alt=""><h3>进入甄选未来</h3><p>${phaseNames.login}</p></div>
    <form class="form" data-form="login"><label>账号<input name="username" autocomplete="username" required></label><label>密码<input name="password" type="password" autocomplete="current-password" required></label>
    <button class="primary" type="submit">登录</button><p class="connected-error" role="alert" data-form-error hidden></p></form>`;
  if(state.phase==='error')return message(state.error,'reconnect');
  if(state.phase!=='ready')return `<p class="connected-boot" role="status">${phaseNames.loading}</p>`;
  if(!state.route)return message('当前账号暂无可进入的模块。','logout','退出登录');
  const module=moduleFor(state.route);
  const hasAlternate=state.route!=='/home'&&hasSummary(state.route);
  const heading=`<div class="page-heading connected-page-heading"><h3 tabindex="-1">${esc(titleFor(state.route))}</h3>${
    hasAlternate?button(state.full?'返回概览':'完整功能',state.full?'open':'full',state.route):''}</div>`;
  const submenu=module.pages.length>1?`<nav class="subpages" aria-label="${esc(module.name)}">${module.pages.map(({href,label})=>
    button(pageNames[href]??label,state.full?'full':'open',href,'',href===state.route?'aria-current="page"':'')).join('')}</nav>`:'';
  if(businessRoute())return heading+submenu;
  if(state.error&&!state.data)return heading+submenu+message(state.error,'reload');
  if(!state.data)return heading+submenu+'<p class="connected-boot" role="status">正在读取数据…</p>';
  const content=state.route==='/home'?home(state):dataRoute(state.route)?archive(state,allowed):state.route==='/work'?work(state):state.route==='/hr'?hr(state.data):
    `<section class="hero"><span>企业账号</span><strong>${esc(state.user.displayName||state.user.username)}</strong></section>${button('退出登录','logout')}`;
  return heading+submenu+content+(state.error?message(state.error,'reload'):'');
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
  return `<form class="form market-date-form" data-form="range"><label>开始日期<input name="from" type="date" value="${from}" min="${archiveFloor}" max="${lastArchive()}" required></label>
    <label>结束日期<input name="to" type="date" value="${to}" min="${archiveFloor}" max="${lastArchive()}" required></label>
    <p class="sheet-copy market-date-hint">查看单日时，开始与结束日期选同一天。</p><button class="primary" type="submit">应用日期</button><p class="connected-error" role="alert" data-form-error hidden></p></form>`;
}

function showPanel(type,title,content){
  state.panel={type,title,content};
  render();app.querySelector('.sheet-head [data-action="close"]')?.focus();
}

function showBusinessFrame(host){
  const route=businessRoute()?state.route:null;
  host.hidden=!route;
  const url=route==='/notices'?'/people?pane=notices':state.compose?'/work?tab=reports&compose=1':route;
  for(const [key,frame] of frames)frame.hidden=key!==url;
  if(!url)return;
  if(frames.has(url)){
    const frame=frames.get(url);
    frames.delete(url);frames.set(url,frame);
    return;
  }
  const frame=document.createElement('iframe');
  frame.title=titleFor(route);
  frame.addEventListener('load',()=>{
    const doc=frame.contentDocument;
    if(!doc)return;
    if(doc.querySelector('.login-page,#login-form')){
      if(!frame.hidden)signInRequired();
      return;
    }
    doc.documentElement.dataset.mobileBusiness='true';
    if(!doc.head.querySelector('[data-mobile-business-css]')){
      const sheet=doc.createElement('link');
      sheet.rel='stylesheet';sheet.href='/mobile/connected.css';sheet.dataset.mobileBusinessCss='';
      doc.head.append(sheet);
    }
  });
  frame.src=url;
  frames.set(url,frame);host.append(frame);
  if(frames.size>4){
    const [old,view]=frames.entries().next().value;
    view.remove();frames.delete(old);
  }
}

function render(){
  if(!app.querySelector('.connected-page')){
    app.innerHTML='<div data-connected-header></div><div class="app-scroll"><div class="connected-page"></div><div class="connected-business" hidden></div></div><div class="connected-nav" hidden></div><div data-connected-panel></div>';
  }
  const prior=app.querySelector('.app-scroll'), oldRoute=prior?.dataset.route;
  const scroll=oldRoute===state.route?prior.scrollTop:0, panel=state.panel;
  const header=app.querySelector('[data-connected-header]'), tabs=app.querySelector('.connected-nav');
  header.innerHTML=shellHeader();
  prior.querySelector('.connected-page').innerHTML=body();
  prior.dataset.route=state.route??'';
  prior.classList.toggle('has-business',Boolean(businessRoute()));
  showBusinessFrame(prior.querySelector('.connected-business'));
  tabs.hidden=state.phase!=='ready';tabs.innerHTML=tabs.hidden?'':nav();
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
  const target=event.target.closest('button[data-action]');
  if(!target)return;
  const {action,value}=target.dataset;
  if(action==='open'){navigate(value);return;}
  if(action==='full'){navigate(value,{full:true});return;}
  if(action==='back'){history.back();return;}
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
  if(!state.data)return;
  if(action==='preset'){
    if(value==='custom'){showPanel('range','日期筛选',archiveForm());return;}
    if(!Object.hasOwn(presets,value))return;
    const to=lastArchive();state.archive={from:shiftDay(to,1-presets[value]),to};state.preset=value;state.goodsPage=1;void reload();return;
  }
  if(action==='product-page'){state.goodsPage=Number(value);void reload();return;}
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
  if(action==='work-tab'){state.workTab=value;state.reportFilter='';void reload();return;}
  if(action==='report-filter')state.reportFilter=state.reportFilter===value?'':value;
  if(action==='task'){
    const task=(state.data.tasks??[]).find(task=>String(task.id)===value);
    if(task)showPanel('task',task.title,`<p class="sheet-copy">${esc(task.description||task.content||task.due_at||'')}</p>`);
    return;
  }
  if(action==='edit-report'&&state.data.permissions?.['work.reports']?.edit===true){navigate('/work',{full:true,compose:true});return;}
  if(action==='own-report'||action==='report'){
    const report=action==='own-report'?state.data.currentDaily:(state.data.dailies??[]).find(item=>String(item.id)===value&&item.submittedAt);
    if(report)showPanel('report','日报详情',reportDetail(report));
    return;
  }
  if(action==='attendance'){
    const item=(state.data.todos??[]).find(item=>item.kind===value);
    if(item)showPanel('attendance',item.title,rows((item.names??[]).map(name=>({title:name}))));
    return;
  }
  render();
  if(action==='fee')app.querySelector('.live-store-section h4')?.scrollIntoView({block:'start'});
});

app.addEventListener('input',event=>{
  const input=event.target;
  if(input.dataset.field==='modules'&&state.panel?.type==='all'){
    state.panel.query=input.value;app.querySelector('[data-module-results]').innerHTML=moduleResults(input.value);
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
  if(input.dataset.field==='scope'){Object.assign(state.live,{scope:input.value,fee:'',hour:null});render();}
  if(input.dataset.column){
    if(input.checked)state.live.columns.add(input.dataset.column);else state.live.columns.delete(input.dataset.column);
    app.querySelector('[data-live-stores]').innerHTML=shopRows(state);
  }
  if(input.dataset.field==='work-date'&&input.value&&input.validity.valid){state.workDate=input.value;state.reportFilter='';void reload();}
});

app.addEventListener('submit',async event=>{
  const form=event.target, type=form.dataset.form;
  if(!type)return;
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
      const from=values.get('from'),to=values.get('to');
      if(!validArchive(from,to,lastArchive()))throw new Error('请选择归档范围内的日期，结束日期不能早于开始日期。');
      state.archive={from,to};state.preset='custom';state.goodsPage=1;await reload();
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
