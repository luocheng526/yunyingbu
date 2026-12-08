import {api,allowedRoute,archiveFloor,cash,feeCategory,homeSnapshot,loadRoute,session,shiftDay,today,validArchive} from './connected-api.mjs';
import {archive,attrs,button,connection,editingReport,esc,home,hr,liveChart,reportDetail,reportFields,rows,scopeRows,shopRows,work} from './connected-view.mjs';
import {chartGeometry,drawLiveLines} from './home-realtime.mjs';

const app=document.querySelector('#app');
const modules=[
  ['home','首页','首页','⌂',['/home']],
  ['data','数据','星脉数据中心','▥',['/data/overview','/data/shops','/data/goods']],
  ['work','工作','工作中心','☷',['/work']],
  ['hr','人事','智能人事','◉',['/hr']],
  ['me','我的','个人中心','●',['/me']],
];
const pageNames={'/home':'首页','/data/overview':'数据总揽','/data/shops':'店铺数据','/data/goods':'商品数据','/work':'工作中心','/hr':'智能人事','/me':'个人中心'};
const lastArchive=()=>shiftDay(today(),-1);
const presets={day:1,week:7,month:30};
const initialArchive=()=>({from:lastArchive(),to:lastArchive()});
const state={phase:'loading',user:null,grants:{},route:null,dataTab:null,data:null,error:'',panel:null,preset:'day',archive:initialArchive(),goodsPage:1,
  workDate:today(),workTab:'reports',reportFilter:'',tabs:[],live:{scope:'',status:'',query:'',fee:'',metric:'deal',hour:null,columns:new Set(['deal','spend','fee'])}};
let pending;
const phaseNames={loading:'正在连接甄选未来…',login:'请使用现有企业账号登录',error:'连接失败'};
const allowed=route=>allowedRoute(state.grants,route);
const allowedModules=()=>modules.filter(([, , , ,paths])=>paths.some(allowed));
const dataRoute=route=>route?.startsWith('/data/');
const signInRequired=()=>{
  pending?.abort();
  Object.assign(state,{phase:'login',user:null,grants:{},route:null,dataTab:null,data:null,panel:null,tabs:[],error:'',reportFilter:'',
    archive:initialArchive(),preset:'day',goodsPage:1,workDate:today(),workTab:'reports'});
  Object.assign(state.live,{scope:'',status:'',query:'',fee:'',metric:'deal',hour:null,columns:new Set(['deal','spend','fee'])});
  render();
};
const storageKey=()=>`zhenxuan-mobile-connected:${state.user.username}`;
const cleanTabs=tabs=>[...new Set(tabs)].filter(id=>allowedModules().some(module=>module[0]===id)).slice(0,4);
const findRoute=()=>new URLSearchParams(location.search).get('page');

function navigate(route,{replace=false,load=true}={}){
  const next=allowed(route)?route:allowedModules().flatMap(module=>module[4]).find(allowed);
  state.route=next??null;
  state.panel=null;
  if(dataRoute(next))state.dataTab=next;
  const url=new URL(location.href);
  if(next)url.searchParams.set('page',next);else url.searchParams.delete('page');
  if(url.href!==location.href)history[replace?'replaceState':'pushState'](null,'',url);
  if(load)void reload();
}

async function connect(){
  state.phase='loading';state.error='';render();
  try {
    const connected=await session();
    state.user=connected.user;state.grants=connected.grants;state.phase='ready';
    let stored;
    try{stored=JSON.parse(localStorage.getItem(storageKey()));}catch{}
    state.tabs=cleanTabs(Array.isArray(stored)?stored:['home','data','work','hr']);
    navigate(findRoute(),{replace:true});
  }catch(error){
    if(error.status===401){signInRequired();return;}
    state.phase='error';state.error='暂时无法读取账号权限。';render();
  }
}

async function reload(){
  pending?.abort();
  state.data=null;state.error='';state.panel=null;render();
  if(!state.route)return;
  const controller=new AbortController();pending=controller;
  try {
    const data=await loadRoute(state.route,state,controller.signal);
    if(controller.signal.aborted)return;
    state.data=data;
  }catch(error){
    if(controller.signal.aborted)return;
    if(error.status===401){signInRequired();return;}
    state.error=error.status===403?'当前账号无权读取该模块。':'暂时无法读取系统数据。';
  }
  render();
}

function targetOf(module){
  const paths=module[4];
  return paths.includes(state.dataTab)&&allowed(state.dataTab)?state.dataTab:paths.find(allowed);
}

function nav(){
  const items=allowedModules();
  const pinned=state.tabs.map(id=>items.find(module=>module[0]===id)).filter(Boolean);
  let current=pinned.findIndex(module=>module[4].includes(state.route));
  if(current<0)current=pinned.length;
  return `<nav class="tab-bar" aria-label="应用导航" style="--tab-count:${pinned.length+1}"><i class="nav-indicator" aria-hidden="true" style="--active-tab:${current}"></i>
    ${pinned.map((module,index)=>`<button type="button" ${attrs('open',targetOf(module))}${index===current?' aria-current="page"':''}><span aria-hidden="true">${module[3]}</span>${module[1]}</button>`).join('')}
    <button type="button" ${attrs('all')}${current===pinned.length?' aria-current="page"':''}><span aria-hidden="true">▦</span>全部</button></nav>`;
}

function shellHeader(){
  return `<header class="app-header"><div class="header-start">${state.route&&state.route!==allowedModules().flatMap(module=>module[4]).find(allowed)?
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
  if(!state.route)return message('当前账号暂无已接入的手机模块。','logout','退出登录');
  const heading=`<div class="page-heading"><h3 tabindex="-1">${pageNames[state.route]}</h3></div>`;
  const submenu=dataRoute(state.route)?`<nav class="subpages" aria-label="星脉子页">${modules[1][4].filter(allowed).map(route=>
    button(pageNames[route],'open',route,'',route===state.route?'aria-current="page"':'')).join('')}</nav>`:'';
  if(state.error)return heading+submenu+message(state.error,'reload');
  if(!state.data)return heading+submenu+'<p class="connected-boot" role="status">正在读取数据…</p>';
  const content=state.route==='/home'?home(state):dataRoute(state.route)?archive(state,allowed):state.route==='/work'?work(state):state.route==='/hr'?hr(state.data):
    `<section class="hero"><span>企业账号</span><strong>${esc(state.user.displayName||state.user.username)}</strong></section>${button('退出登录','logout')}`;
  return heading+submenu+content;
}

function allModules(){
  return `<label class="module-search">查找模块<input type="search" data-field="modules" placeholder="输入模块名称" value="${esc(state.panel.query||'')}"></label>
    <div class="module-menu" data-module-results>${moduleResults(state.panel.query)}</div>`;
}

function moduleResults(query=''){
  const items=allowedModules().filter(module=>[module[1],module[2]].some(name=>name.includes(query.trim())));
  return items.length?items.map(module=>button(module[2],'open',targetOf(module),'')).join(''):message('没有符合条件的模块。');
}

function editTabs(){
  const draft=state.panel.draft, items=allowedModules();
  return `<div class="nav-edit-summary"><p>最多 4 个快捷入口，「全部」固定在右侧。</p>${button('恢复默认','tab-reset','','text-button')}</div>
    <div class="nav-edit-heading"><h5>已选模块</h5><span>${draft.length} / 4</span></div><ol class="nav-edit-order">${draft.map((id,i)=>{
      const [, ,name,icon]=items.find(module=>module[0]===id);
      return `<li><span class="s-icon" aria-hidden="true">${icon}</span><b>${name}</b><div>
        ${button('↑','tab-up',id,'',`aria-label="上移 ${name}" ${i===0?'disabled':''}`)}
        ${button('↓','tab-down',id,'',`aria-label="下移 ${name}" ${i===draft.length-1?'disabled':''}`)}
        ${button('×','tab-remove',id,'',`aria-label="移除 ${name}"`)}</div></li>`;
    }).join('')}</ol><div class="nav-edit-heading"><h5>可添加模块</h5></div>
    <div class="module-menu nav-edit-options">${items.filter(module=>!draft.includes(module[0])).map(module=>button(module[2],'tab-add',module[0],'',draft.length>=4?'disabled':'')).join('')}</div>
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

function render(){
  const prior=app.querySelector('.app-scroll'), oldRoute=prior?.dataset.route;
  const scroll=oldRoute===state.route?prior.scrollTop:0;
  const panel=state.panel, inactive=panel?' inert':'';
  app.innerHTML=`<div${inactive}>${shellHeader()}</div><div class="app-scroll" data-route="${esc(state.route)}"${inactive}>${body()}</div>`+
    (state.phase==='ready'?`<div class="connected-nav"${inactive}>${nav()}</div>`:'')+
    (panel?`<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(panel.title)}"><button class="scrim" type="button" tabindex="-1" aria-label="关闭面板" ${attrs('close')}></button>
    <section class="bottom-sheet"><div class="sheet-head"><h4>${esc(panel.title)}</h4><div class="sheet-head-actions">${panel.type==='all'?button('编辑底栏','edit-tabs'):''}${button('关闭','close','','action-icon')}</div></div>
    ${panel.type==='all'?allModules():panel.type==='tabs'?editTabs():panel.content}</section></div>`:'');
  app.querySelector('.app-scroll').scrollTop=scroll;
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
  if(command==='tab-reset')state.panel.draft=cleanTabs(['home','data','work','hr']);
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
  if(action==='back'){history.back();return;}
  if(action==='reconnect'){void connect();return;}
  if(action==='reload'){void reload();return;}
  if(action==='logout'){
    target.disabled=true;
    try{await api('/api/auth/logout',{body:{}});signInRequired();}catch{state.error='退出失败，请重试。';render();}
    return;
  }
  if(action==='all'){showPanel('all','全部模块');return;}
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
  if(action==='work-tab')state.workTab=value;
  if(action==='report-filter')state.reportFilter=state.reportFilter===value?'':value;
  if(action==='task'){
    const task=(state.data.tasks??[]).find(task=>String(task.id)===value);
    if(task)showPanel('task',task.title,`<p class="sheet-copy">${esc(task.description||task.content||task.due_at||'')}</p>`);
    return;
  }
  if(action==='edit-report'&&state.data.permissions?.['work.reports']?.edit===true){showPanel('edit-report','工作汇报',editingReport(state.data));return;}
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
    }else if(type==='report'&&state.route==='/work'&&state.data.permissions?.['work.reports']?.edit===true){
      const notes=Object.fromEntries(reportFields(state.data).map((label,index)=>[label,values.get('field-'+index)]));
      await api('/api/work/center/daily',{body:{date:state.workDate,revision:state.data.currentDaily?.revision??0,notes,submit:submit?.value==='submit'}});
      await reload();
    }
  }catch(error){
    if(error.status===401&&type!=='login'){signInRequired();return;}
    feedback.textContent=error.status>=500?'系统暂时无法完成操作，请重试。':error.message;
    feedback.hidden=false;
  }finally{delete form.dataset.pending;if(submit)submit.disabled=false;}
});

app.addEventListener('pointerdown',event=>{
  const canvas=event.target.closest('[data-live-chart]');
  if(!canvas)return;
  const rect=canvas.getBoundingClientRect(), {left,right}=chartGeometry(canvas);
  const x=(event.clientX-rect.left)*(canvas.width/2)/rect.width;
  state.live.hour=Math.max(0,Math.min(23,Math.round((x-left)/(right-left)*23)));paintChart();
});
app.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&state.panel){event.preventDefault();closePanel();return;}
  if(!event.target.matches('[data-live-chart]'))return;
  const hour=state.live.hour??0;
  const keys={ArrowLeft:Math.max(0,hour-1),ArrowRight:Math.min(23,hour+1),Home:0,End:23};
  if(!Object.hasOwn(keys,event.key))return;
  event.preventDefault();state.live.hour=keys[event.key];paintChart();
});
addEventListener('popstate',()=>{if(state.phase==='ready')navigate(findRoute(),{replace:true});});
void connect();
