import {api} from './connected-api.mjs';

const tabs={basic:'基本信息',notice:'消息通知',rights:'我的权限',devices:'登录设备',logs:'操作日志'};
const html=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const join=(...parts)=>parts.filter(Boolean).join(' · ');
const labelValue=(value)=>String(value??'').trim()||'未登记';
const status=(message,action='')=>`<div class="card profile-state"><p>${html(message)}</p>${action?'<button class="outline" type="button" data-profile-action="refresh">重试</button>':''}</div>`;
const search=(label,value)=>`<label class="profile-search"><span>${html(label)}</span>
  <input type="search" placeholder="${html(label)}" value="${html(value)}" data-profile-search></label>`;
const includesQuery=(query,...fields)=>fields.some(field=>String(field??'').toLowerCase().includes(query.toLowerCase()));
const chip=(label,tone='muted')=>`<span class="badge ${tone}">${html(label)}</span>`;
const button=(label,action,value='',className='outline',pressed)=>`<button type="button" class="${className}"
  data-profile-action="${action}" data-value="${html(value)}"${typeof pressed==='boolean'? ' aria-pressed="'+pressed+'"':''}>${html(label)}</button>`;
const fields=(rows)=>`<dl class="profile-fields">${rows.map(([label,value])=>`<div><dt>${html(label)}</dt><dd>${html(labelValue(value))}</dd></div>`).join('')}</dl>`;
const cardHeading=(label,end='')=>`<div class="profile-card-head"><h2>${html(label)}</h2>${end}</div>`;

function record({title,body,time,badge,action}){
  return `<li class="profile-record"><div class="profile-record-head"><strong>${html(title)}</strong>${badge||''}</div>
    ${body?`<p>${html(body)}</p>`:''}${time?`<time>${html(time)}</time>`:''}${action??''}</li>`;
}

function recordList(rows,limit,empty,action='more'){
  if(!rows.length)return status(empty);
  return `<ul class="profile-records">${rows.slice(0,limit).map(record).join('')}</ul>
    ${rows.length>limit?button('查看更多',action,'','more'):''}`;
}

function profileFields(data){
  return [['姓名',data.name],['工号',data.employeeNo],['部门',data.department],['岗位',data.role],
    ['入职日期',data.joinedOn],['汇报对象',data.manager],['联系方式',data.phone],['邮箱',data.email]];
}

function basics(data,mode){

  if(mode==='edit'){
    return `<section class="card profile-card">
      ${cardHeading('编辑个人信息',button('返回资料','mode','','profile-link'))}
      <form class="profile-form" data-profile-form="edit">
        <label>姓名<input name="displayName" value="${html(data.name)}" autocomplete="name" required></label>
        <label>联系方式<input name="phone" type="tel" value="${html(data.rawPhone)}" autocomplete="tel"></label>
        <label>邮箱<input name="email" type="email" value="${html(data.email)}" autocomplete="email"></label>
        <button type="submit" class="primary">保存信息</button>
      </form>
    </section>`;
  }
  if(mode==='security'){
    return `<section class="card profile-card">
      ${cardHeading('修改密码',button('返回资料','mode','','profile-link'))}
      <form class="profile-form" data-profile-form="password">
        <label>当前密码<input name="currentPassword" type="password" autocomplete="current-password" required></label>
        <label>新密码（至少 8 位）<input name="newPassword" type="password" autocomplete="new-password" minlength="8" required></label>
        <label>再次输入新密码<input name="confirmPassword" type="password" autocomplete="new-password" minlength="8" required></label>
        <button type="submit" class="primary">更新密码</button>
      </form>
    </section>`;
  }
  return `${data.infoAllowed?`<section class="card profile-card">
    ${cardHeading('个人信息',data.editAllowed?button('编辑信息','mode','edit','profile-link'):'')}
    ${fields(profileFields(data))}
  </section>`:status('当前账号无个人资料查看权限。')}
  <section class="card profile-card">
    ${cardHeading('账号安全')}
    <ul class="profile-actions">
      ${data.passwordAllowed?`<li>${button('修改密码','mode','security','profile-row-button')}</li>`:''}
      ${data.infoAllowed?`<li>${button('查看登录设备','tab','devices','profile-row-button')}</li>
      <li>${button('查看登录提醒','tab','notice','profile-row-button')}</li>`:''}
      <li>${button('退出登录','logout','','profile-row-button profile-logout')}</li>
    </ul>
  </section>`;
}

function viewBody(state){
  const {tab,data,mode,scope,query}=state;
  switch(tab){
    case 'basic': return basics(data.basic,mode);
    case 'notice': return `<div class="profile-filter">
      ${button('全部','scope','all','outline',scope==='all')}${button('未读','scope','unread','outline',scope==='unread')}
      <span>${html(data.unread??0)} 条未读</span>
      ${data.unread?button('全部已读','read-notices','','profile-link'):''}
    </div><div data-profile-list></div>`;
    case 'rights': return `<section class="card profile-card">
      ${cardHeading('岗位责权')}
      ${fields([['岗位',data.role],['组织范围',data.area],['管辖店铺',data.storeCount+' 家']])}
      ${data.stores.length?`<details class="profile-access-group"><summary>查看店铺名单</summary>
        <ul>${data.stores.map(store=>`<li>${html(store)}</li>`).join('')}</ul></details>`:''}
    </section>${search('搜索模块或权限',query)}<div data-profile-list></div>`;
    case 'devices': return `<div class="profile-filter">
      ${button('我的设备','scope','own','outline',scope==='own')}
      ${data.scope?button(data.scope==='all'?'全员设备':'团队设备','scope','managed','outline',scope==='managed'):''}
    </div>${search(scope==='managed'?'搜索姓名、部门或 IP':'搜索设备或地点',query)}
    <div data-profile-list></div>`;
    case 'logs':
      if(data.unavailable)return status('操作日志暂时无法读取。','refresh');
      return (data.scope==='all'?search('按账号或操作筛选',query):'')+'<div data-profile-list></div>';
  }
}

function viewRows(state){
  const {tab,data,scope,query,limit}=state;
  switch(tab){
    case 'notice': {
      const rows=data.rows.filter(item=>scope!=='unread'||!item.read)
        .map(item=>({title:item.title,body:item.detail,time:item.time,badge:chip(item.read?'已读':'未读',item.read?'muted':'amber')}));
      return recordList(rows,limit,scope==='unread'?'暂无未读通知。':'暂无登录提醒。');
    }
    case 'rights': {
      const results=data.groups.filter(group=>includesQuery(query,group.name,...group.features));
      return results.length?`<div class="profile-rights">${results.map(group=>`<details class="profile-access-group">
        <summary><strong>${html(group.name)}</strong>${group.access?chip(group.access,'blue'):''}<i class="down" aria-hidden="true"></i></summary>
        ${group.features.length?`<ul>${group.features.map(feature=>`<li>${html(feature)}</li>`).join('')}</ul>`:
          '<p class="profile-hint">该模块暂无子项权限。</p>'}
      </details>`).join('')}</div>`:status('暂无匹配的权限记录。');
    }
    case 'devices': {
      const isManaged=scope==='managed';
      const rows=(isManaged?data.managed:data.own).filter(item=>
        includesQuery(query,item.name,item.department,item.device,item.ip,item.location));
      const records=items=>items.map(item=>({
        title:isManaged?item.name||'未匹配成员':item.device||'未知设备',
        body:isManaged?join(item.department,item.device,item.ip):item.location,
        time:item.time,badge:item.current?chip('当前设备','green'):'',
        action:!isManaged&&!item.current&&item.sid?button('退出此设备','revoke',item.sid,'profile-link profile-device-action'):'',
      }));
      if(!rows.length)return status('暂无符合条件的登录设备。');
      const legacy=rows.filter(item=>item.legacy&&!item.current);
      const active=rows.filter(item=>!item.legacy||item.current);
      return `${active.length?recordList(records(active),limit,''):''}
        ${legacy.length?`<details class="profile-access-group profile-legacy"${state.legacyOpen?' open':''}>
          <summary><strong>未识别的旧会话</strong>${chip(legacy.length+' 条')}<i class="down" aria-hidden="true"></i></summary>
          ${recordList(records(legacy),state.legacyLimit,'','more-legacy')}
        </details>`:''}`;
    }
    case 'logs': return recordList(data.rows.filter(item=>includesQuery(query,item.actor,item.action))
      .map(item=>({title:item.action||'操作记录',body:join(item.actor,item.detail),time:item.time})),limit,'暂无操作日志。');
  }
}


const canEnter=grant=>grant?.see===true&&grant.enter===true;
const hasGrant=grant=>Boolean(grant?.see||grant?.enter||grant?.edit);
function features(user){
  const acl=user.siteAcl;
  const grant=acl?.modules?.profile?.features??{};
  return {
    infoAllowed:!acl?.configured||canEnter(grant['profile.info']),
    editAllowed:!acl?.configured||(canEnter(grant['profile.info'])&&grant['profile.info'].edit===true),
    passwordAllowed:!acl?.configured||(canEnter(grant['profile.password'])&&grant['profile.password'].edit===true),
  };
}

async function optional(read,path){
  try{return await read(path);}
  catch(error){if([403,404].includes(error.status))return null;throw error;}
}

function ownPerson(user,rows){
  return rows.find(row=>row.username===user.username)??rows.find(row=>row.name===user.displayName);
}

function basicData(user,person,access){
  const phone=String(user.phone||user.staffPhone||'');
  return {
    ...access,
    name:user.displayName||user.username,
    role:user.title||user.role||person?.role,
    employeeNo:user.employeeNo||person?.employeeNo,
    department:user.department||person?.department||person?.center,
    joinedOn:user.joinedOn||person?.joinedOn,
    manager:user.managerName||person?.managerName,
    phone:phone?phone.replace(/^(\d{3})\d+(\d{4})$/,'$1****$2'):'',
    rawPhone:user.phone??'',
    email:user.email,
  };
}

function mapRights(user,person,payload,board){
  const access=payload?.me??payload??user.siteAcl;
  const grants=access?.modules??{};
  const groups=(payload?.catalog??access?.catalog??user.siteAcl?.catalog??[]).flatMap(module=>{
    const grant=grants[module.id];
    const items=(module.features??[]).filter(feature=>hasGrant(grant?.features?.[feature.id])).map(feature=>feature.name);
    return hasGrant(grant)||items.length?[{
      name:module.name,access:grant?.edit?'可编辑':grant?.enter?'可进入':grant?.see?'可查看':'',features:items,
    }]:[];
  });
  const stores=Array.isArray(person?.visibleShops)?person.visibleShops:[];
  return {role:person?.role||board?.role||user.role,area:person?.center||person?.department||user.department,
    stores,storeCount:stores.length||Number(board?.stores)||0,groups};
}

async function cropAvatar(file){
  if(!/^image\/(?:png|jpe?g|webp|gif|heic|heif|bmp)$/i.test(file.type)||file.size>10*1024*1024)
    throw new Error('请选择小于 10 MB 的图片。');
  const url=URL.createObjectURL(file);
  try{
    const image=new Image();
    image.src=url;
    await image.decode();
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=256;
    const size=Math.min(image.naturalWidth,image.naturalHeight);
    const context=canvas.getContext('2d');
    context.fillStyle='#ffffff';
    context.fillRect(0,0,256,256);
    context.drawImage(image,(image.naturalWidth-size)/2,(image.naturalHeight-size)/2,size,size,0,0,256,256);
    return canvas.toDataURL('image/jpeg',0.85);
  }finally{URL.revokeObjectURL(url);}
}

export function mountPhoneProfile(root,initialUser,{onSignOut,onProfileChange}){
  let user={...initialUser};
  const access=features(user), cache=new Map(), requests=new Map(), controller=new AbortController();
  const state={tab:'basic',data:null,query:'',mode:'',scope:'all',limit:10,legacyOpen:false,legacyLimit:10};
  let organization, pending=false;
  const request=(path,options={})=>api(path,{...options,signal:controller.signal});
  const roster=()=>organization??=(canEnter(user.siteAcl?.paths?.['/people'])?
    optional(request,'/api/people').then(payload=>ownPerson(user,payload?.people??[])).catch(()=>null):
    Promise.resolve(null));

  root.innerHTML=
    `
    <section class="profile-identity"><div class="profile-avatar-slot"></div>
      <div class="profile-name"><h2></h2><p></p></div>
      <input type="file" accept="image/*" data-profile-avatar hidden>
    </section>
    <nav class="profile-tabs" aria-label="个人中心栏目"></nav>
    <p class="profile-feedback" role="status" hidden></p>
    <div class="profile-content"></div>
    `;
  const identity=root.querySelector('.profile-identity');
  const nav=root.querySelector('nav');
  const feedback=root.querySelector('.profile-feedback');
  const content=root.querySelector('.profile-content');
  const scroll=root.closest('.app-scroll');
  const avatarInput=identity.querySelector('[data-profile-avatar]');

  function renderIdentity(){
    const name=user.displayName||user.username||'企业账号';
    const avatar=typeof user.avatarUrl==='string'&&/^\/api\/profile\/avatar(?:\?|$)/.test(user.avatarUrl)?
      '<img src="'+html(user.avatarUrl)+'" alt="">':html([...name][0]);
    identity.querySelector('.profile-avatar-slot').innerHTML=access.editAllowed?
      '<button type="button" class="profile-avatar" data-profile-action="avatar" aria-label="更换头像">'+avatar+'</button>':
      '<span class="profile-avatar" aria-hidden="true">'+avatar+'</span>';
    identity.querySelector('h2').textContent=name;
    const data=cache.get('basic')?.basic;
    identity.querySelector('p').textContent=join(data?.role||user.role,data?.department||user.department)||'企业账号';
  }

  function message(text,isError=false){
    feedback.hidden=!text;
    feedback.classList.toggle('profile-feedback-error',isError);
    feedback.textContent=text??'';
  }

  async function readView(tab){
    switch(tab){
      case 'basic': {
        const [profile,person]=access.infoAllowed?await Promise.all([request('/api/profile'),roster()]):[user,null];
        return {basic:basicData(profile,person,access)};
      }
      case 'notice': {
        const notices=await request('/api/profile/notices');
        return {unread:notices.unread,rows:notices.items??[]};
      }
      case 'rights': {
        const [person,payload,board]=await Promise.all([
          roster(),optional(request,'/api/people/org/site-acl/me'),
          canEnter(user.siteAcl?.paths?.['/people'])?optional(request,'/api/people/org/rights-board').catch(()=>null):null,
        ]);
        return mapRights(user,person,payload,ownPerson(user,(board?.columns??[]).flatMap(column=>column.people??[])));
      }
      case 'devices': {
        const [own,managed]=await Promise.all([request('/api/profile/sessions'),optional(request,'/api/profile/sessions/managed')]);
        const scope=['all','team'].includes(managed?.scope)?managed.scope:'';
        return {own:(own.items??[]).map(item=>({...item,location:join(item.city,item.ip)}))
          .sort((a,b)=>Number(b.current)-Number(a.current)),scope,managed:scope?managed.items??[]:[]};
      }
      case 'logs': {
        const logs=await optional(request,'/api/profile/logs');
        return logs?{scope:logs.scope,rows:logs.items??[]}:{unavailable:true};
      }
    }
  }

  function renderRows(){
    const list=content.querySelector('[data-profile-list]');
    if(list)list.innerHTML=viewRows(state);
  }

  function renderBody(data){
    state.data=data;
    content.innerHTML=viewBody(state);
    renderIdentity();
    renderRows();
  }

  async function refresh(tab=state.tab,force=false){
    const cached=cache.get(tab);
    if(cached&&!force){renderBody(cached);return;}
    state.data=null;
    content.innerHTML=status('正在读取…');
    let read=requests.get(tab);
    if(!read){
      read=readView(tab).finally(()=>requests.delete(tab));
      requests.set(tab,read);
    }
    try{
      const data=await read;
      if(controller.signal.aborted)return;
      cache.set(tab,data);
      if(state.tab===tab)renderBody(data);
    }catch(error){
      if(controller.signal.aborted)return;
      if(error.status===401){onSignOut();return;}
      if(state.tab===tab)content.innerHTML=error.status===403?status('当前账号无此权限。'):status('暂时无法读取，请重试。','refresh');
    }
  }

  function select(tab){
    if(!Object.hasOwn(tabs,tab)||tab!=='basic'&&!access.infoAllowed)return;
    Object.assign(state,{tab,data:null,mode:'',scope:tab==='devices'?'own':'all',query:'',limit:10,legacyLimit:10,legacyOpen:false});
    nav.hidden=!access.infoAllowed;
    nav.innerHTML=Object.entries(tabs).map(([id,label])=>button(label,'tab',id,'',tab===id)).join('');
    message('');
    if(scroll)scroll.scrollTop=0;
    void refresh(tab);
  }

  async function write(control,operation){
    if(pending)return;
    pending=true;
    if(control)control.disabled=true;
    message('');
    try{await operation();}
    catch(error){
      if(controller.signal.aborted)return;
      if(error.status===401){onSignOut();return;}
      message(error.message||'操作未完成，请重试。',true);
    }finally{
      pending=false;
      if(control)control.disabled=false;
    }
  }

  root.addEventListener('click',event=>{
    const control=event.target.closest('button[data-profile-action]');
    if(!control||pending)return;
    const {profileAction:action,value}=control.dataset;
    if(action==='tab'){select(value);return;}
    if(action==='refresh'){void refresh(state.tab,true);return;}
    if(action==='avatar'&&access.editAllowed){avatarInput.click();return;}
    if(action==='logout'){
      if(window.confirm('退出当前账号？'))void write(control,async ()=>{
        await request('/api/auth/logout',{body:{}});
        if(!controller.signal.aborted)onSignOut();
      });
      return;
    }
    if(!state.data)return;
    if(action==='mode'&&(!value||value==='edit'&&access.editAllowed||value==='security'&&access.passwordAllowed)){
      state.mode=value;
      message('');
      renderBody(state.data);
      if(scroll)scroll.scrollTop=0;
    }
    if(action==='scope'){
      Object.assign(state,{scope:value,query:'',limit:10,legacyLimit:10,legacyOpen:false});
      renderBody(state.data);
    }
    if(action==='more'||action==='more-legacy'){
      const legacy=content.querySelector('.profile-legacy');
      state.legacyOpen=Boolean(legacy?.open);
      state[action==='more'?'limit':'legacyLimit']+=10;
      renderRows();
    }
    if(action==='read-notices'&&state.tab==='notice'&&access.infoAllowed){
      void write(control,async ()=>{
        await request('/api/profile/notices/read',{body:{}});
        if(!controller.signal.aborted)await refresh('notice',true);
      });
    }
    if(action==='revoke'&&state.tab==='devices'&&state.scope==='own'&&access.infoAllowed&&
      state.data.own.some(item=>item.sid===value&&!item.current)&&window.confirm('退出这台设备？')){
      void write(control,async ()=>{
        await request('/api/profile/sessions/'+encodeURIComponent(value),{method:'DELETE'});
        if(!controller.signal.aborted)await refresh('devices',true);
      });
    }
  });

  root.addEventListener('input',event=>{
    if(!event.target.matches('[data-profile-search]')||!state.data)return;
    Object.assign(state,{query:event.target.value.trim(),limit:10,legacyLimit:10,legacyOpen:false});
    renderRows();
  });

  root.addEventListener('submit',event=>{
    const form=event.target;
    if(!form.matches('[data-profile-form]'))return;
    event.preventDefault();
    const type=form.dataset.profileForm;
    const body=Object.fromEntries(new FormData(form));
    if(type==='edit'&&access.editAllowed){
      void write(event.submitter,async ()=>{
        const saved=await request('/api/profile',{method:'PUT',body});
        if(controller.signal.aborted)return;
        user={...user,...saved};
        onProfileChange({displayName:user.displayName,avatarUrl:user.avatarUrl});
        state.mode='';
        await refresh('basic',true);
        message('个人信息已保存。');
      });
    }
    if(type==='password'&&access.passwordAllowed){
      if(body.newPassword!==body.confirmPassword){message('两次输入的新密码不一致。',true);return;}
      void write(event.submitter,async ()=>{
        try{await request('/api/profile/password',{body});}
        finally{form.reset();}
        if(controller.signal.aborted)return;
        state.mode='';
        renderBody(state.data);
        message('密码已更新。');
      });
    }
  });

  avatarInput.addEventListener('change',()=>{
    const [file]=avatarInput.files;
    avatarInput.value='';
    if(!file||!access.editAllowed)return;
    void write(null,async ()=>{
      const image=await cropAvatar(file);
      const saved=await request('/api/profile/avatar',{body:{image}});
      if(controller.signal.aborted)return;
      user.avatarUrl=saved.avatarUrl;
      renderIdentity();
      onProfileChange({avatarUrl:user.avatarUrl});
      message('头像已更新。');
    });
  });

  renderIdentity();
  select('basic');
  return ()=>controller.abort();
}
