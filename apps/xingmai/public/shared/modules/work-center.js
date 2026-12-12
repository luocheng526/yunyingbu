/* Work center V2. Embedded in the existing /work shell. */
(function(){
  'use strict';
  const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const btn=(label,action,cls='',extra='')=>`<button type="button" class="wc-btn ${cls}" data-action="${action}" ${extra}>${esc(label)}</button>`;
  const link=(label,action,id)=>`<button type="button" class="wc-link" data-action="${action}" data-id="${esc(id)}">${esc(label)}</button>`;
  const badge=(label,tone='')=>`<span class="wc-badge ${tone}">${esc(label)}</span>`;
  const taskPriorityTones=new Map([['紧急','urgent'],['高','high'],['普通','normal'],['低','low']]);
  const taskPriorityLabel=priority=>taskPriorityTones.has(priority)?priority:'普通';
  function taskPriorityBadge(priority){
    const label=taskPriorityLabel(priority);
    return `<span class="wc-task-priority" data-priority="${taskPriorityTones.get(label)}">${label}</span>`;
  }
  const status=s=>badge(s,['已完成','已提交','已解决'].includes(s)?'green':['未提交','已退回','已取消'].includes(s)?'red':s==='迟交'?'orange':['进行中','待验收'].includes(s)?'blue':'');
  const percent=n=>n==null?'—':n+'%';
  const daysBefore=(date,count)=>new Date(Date.parse(date)-count*86400000).toISOString().slice(0,10);
  const when=v=>v?(/Z$/.test(v)?new Date(v).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):v.replace('T',' ')):'—';
  const taskPublishedAt=task=>task.created_at||task.events?.find(event=>event.action==='发布任务')?.at;
  const taskTimeZone = 'Asia/Shanghai';
  const taskDateFormat = new Intl.DateTimeFormat('sv-SE', {
    timeZone: taskTimeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });
  const taskWeekdayFormat = new Intl.DateTimeFormat('zh-CN', { timeZone: taskTimeZone, weekday: 'short' });
  function taskTimestamp(value) {
    if (!value) return NaN;
    const dateTime = value.trim().replace(' ', 'T');
    return Date.parse(/[zZ]$|[+-]\d{2}:?\d{2}$/.test(dateTime) ? dateTime : dateTime + '+08:00');
  }
  function taskTimeCell(value) {
    const timestamp = taskTimestamp(value);
    if (!Number.isFinite(timestamp)) return '—';
    const date = new Date(timestamp);
    return `<time datetime="${date.toISOString()}">${taskDateFormat.format(date)}<span class="wc-small wc-task-weekday">${taskWeekdayFormat.format(date)}</span></time>`;
  }
  function newestPublishedFirst(rows) {
    return rows.map(task => {
      const timestamp = taskTimestamp(taskPublishedAt(task));
      return { task, timestamp: Number.isFinite(timestamp) ? timestamp : Number.MIN_SAFE_INTEGER };
    }).sort((a, b) => b.timestamp - a.timestamp).map(({ task }) => task);
  }
  const empty=(title,detail='')=>`<div class="wc-empty"><strong>${esc(title)}</strong>${esc(detail)}</div>`;
  const card=(title,body,actions='',heading='h2')=>`<section class="wc-card"><div class="wc-card-head"><${heading}>${esc(title)}</${heading}><div class="wc-actions">${actions}</div></div>${body}</section>`;
  const field=(label,name,type='text',value='',full=false,extra='')=>`<label class="wc-field ${full?'full':''}"><span>${esc(label)}</span>${type==='textarea'?`<textarea name="${esc(name)}" ${extra}>${esc(value)}</textarea>`:`<input name="${esc(name)}" type="${type}" value="${esc(value)}" ${extra}>`}</label>`;
  const opts=(rows,value='',blank='全部')=>`${blank!=null?`<option value="">${esc(blank)}</option>`:''}${rows.map(r=>{const id=typeof r==='string'?r:r.id,label=typeof r==='string'?r:r.name;return `<option value="${esc(id)}" ${String(value)===String(id)?'selected':''}>${esc(label)}</option>`;}).join('')}`;
  const select=(label,name,rows,value='',blank='请选择',full=false)=>`<label class="wc-field ${full?'full':''}"><span>${esc(label)}</span><select name="${name}" aria-label="${esc(label)}">${opts(rows,value,blank)}</select></label>`;
  const owners=t=>t.assigneePeople?.length?t.assigneePeople:[{id:t.assignee,name:t.assigneeName}];
  const ownerNames=t=>owners(t).map(p=>p.name).join('、');
  const taskReceivedBy=(t,id)=>(t.assignees?.length?t.assignees:[t.assignee]).includes(id)||(t.collaborators||[]).includes(id);
  const taskProgress=t=>t.state==='进行中'&&!t.progress?'进行中':(t.progress||0)+'%';
  function assigneePicker(people,selected=[],multiple=true){
    const options=[...new Map([...selected,...people].map(p=>[p.id,p])).values()];
    return `<div class="wc-field wc-assignee-picker">
      <div class="wc-people-label" id="wc-assignee-label">负责人 * ${multiple?'<span>可多选，批量发布</span>':''}</div>
      <details class="wc-people-picker"${multiple?'':' data-single'}>
        <summary aria-labelledby="wc-assignee-label wc-assignee-value"><span id="wc-assignee-value" class="wc-people-value"></span><span aria-hidden="true">⌄</span></summary>
        <div class="wc-people-panel">
          <div class="wc-people-search"><input type="search" aria-label="搜索负责人" placeholder="输入姓名或团队搜索" autocomplete="off"></div>
          <div class="wc-people-options" role="group" aria-label="可选负责人">
            ${options.map(p=>`<label class="wc-people-option" data-search="${esc((p.name+' '+(p.teamName||'')).toLocaleLowerCase())}">
              <span class="wc-person"><span class="wc-avatar" aria-hidden="true">${esc(p.name?.slice(-2))}</span><span class="wc-people-person"><strong>${esc(p.name)}</strong><small>${esc(p.teamName||p.role||'')}</small></span></span>
              <input type="checkbox" value="${esc(p.id)}" data-name="${esc(p.name)}" ${selected.some(person=>person.id===p.id)?'checked':''}>
            </label>`).join('')}
            <div class="wc-people-empty" role="status" hidden>没有找到匹配的人员</div>
          </div>
          <div class="wc-people-footer"><span class="wc-people-count" aria-live="polite"></span><button type="button" class="wc-people-clear">清空</button><button type="button" class="wc-people-done">完成</button></div>
        </div>
      </details>
    </div>`;
  }
  function bindAssigneePicker(form,selected,onChange){
    const picker=form.querySelector('.wc-people-picker');
    const summary=picker.querySelector('summary'),value=picker.querySelector('.wc-people-value'),search=picker.querySelector('input[type=search]');
    const boxes=[...picker.querySelectorAll('input[type=checkbox]')];
    const byId=new Map(boxes.map(box=>[box.value,box]));
    const clear=picker.querySelector('.wc-people-clear'),count=picker.querySelector('.wc-people-count');
    const selectedIds=selected.map(p=>String(p.id));
    form._taskAssignees=()=>[...selectedIds];
    function filter(){
      const query=search.value.trim().toLocaleLowerCase();
      let visible=false;
      for(const box of boxes){
        const row=box.closest('label');
        row.hidden=!row.dataset.search.includes(query);
        visible||=!row.hidden;
      }
      picker.querySelector('.wc-people-empty').hidden=visible;
    }
    function refresh(){
      const names=selectedIds.map(id=>byId.get(id).dataset.name);
      value.textContent=names.join('、')||'请选择负责人';
      value.classList.toggle('is-empty',!names.length);
      value.title=names.join('、');
      count.textContent='已选 '+names.length+' 人';
      clear.disabled=!names.length;
      boxes.forEach(box=>box.closest('label').classList.toggle('selected',box.checked));
      onChange([...selectedIds]);
    }
    picker.addEventListener('change',e=>{
      const box=e.target;
      if(box.type!=='checkbox')return;
      if(box.checked&&picker.hasAttribute('data-single')){
        boxes.forEach(other=>{if(other!==box)other.checked=false;});
        selectedIds.length=0;
      }
      if(box.checked)selectedIds.push(box.value);
      else selectedIds.splice(selectedIds.indexOf(box.value),1);
      refresh();
    });
    search.addEventListener('input',filter);
    search.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing)e.preventDefault();});
    const close=()=>{picker.open=false;summary.focus();};
    clear.addEventListener('click',()=>{boxes.forEach(box=>box.checked=false);selectedIds.length=0;refresh();});
    picker.querySelector('.wc-people-done').addEventListener('click',close);
    picker.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&picker.open){e.preventDefault();e.stopPropagation();close();}
    });
    picker.addEventListener('toggle',()=>{
      if(!picker.open)return;
      search.value='';filter();search.focus();
    });
    form.closest('dialog').addEventListener('click',e=>{if(!picker.contains(e.target))picker.open=false;});
    refresh();
  }
  const table=(headers,rows,centerMetrics=false,className='',{heading=esc,emptyMessage=''}={})=>rows.length||emptyMessage?`<div class="wc-table-wrap"><table class="wc-table${centerMetrics?' wc-table-metrics':''}${className?' '+className:''}"><thead><tr>${headers.map(x=>`<th scope="col" aria-label="${esc(x)}">${heading(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${rows.length?'':emptyMessage}`:empty('暂无记录','调整筛选条件，或开始记录工作。');
  const personCell=p=>`<div class="wc-person"><span class="wc-avatar">${esc(p.name?.slice(-2))}</span><div>${link(p.name,'person',p.id)}<div class="wc-small">${esc(p.role)}${p.orgRole&&p.orgRole!==p.role&&p.role==='员工'?' · '+esc(p.orgRole):''}</div></div></div>`;
  const progress=(n,label='')=>`<span class="wc-small">${esc(label||n+'%')}</span><div class="wc-progress"><span style="width:${Math.max(0,Math.min(100,Number(n)||0))}%"></span></div>`;
  async function api(path,body,method='POST',signal){
    const res=await fetch('/api/work/'+path,{credentials:'same-origin',method:body===undefined?'GET':method,headers:body instanceof FormData?{}:{'Content-Type':'application/vnd.xm-work+json'},body:body===undefined?undefined:body instanceof FormData?body:JSON.stringify(body),signal});
    if(path==='center/daily'&&res.status===413)throw new Error('本次日报内容过大，请精简日报内容后重试');
    let data;try{data=await res.json();}catch(error){if(signal?.aborted)throw signal.reason;throw new Error('服务暂不可用，请稍后重试');}
    if(!res.ok||data.ok===false)throw new Error(data.error||'操作失败');return data;
  }
  window.XmWorkCenter={permissionVersion:'catalog-2',entryVersion:'work-task-pasted-images',mount(root,loadPlanner){
    const abort=new AbortController();let alive=true,data=null,tab='overview',taskView='list',reportView='submission',mode='all',search='',page=1,dialog=null,legacyCleanup=null,request=0;
    let plans,planRequest,planSeed,planError=false,planDestination;
    let planPeriod='week';
    let initial=true;
    const readSignal=()=>AbortSignal.any([abort.signal,AbortSignal.timeout(15000)]);
    let settingsSection='policy';
    const hiddenTabs=new Set(['overview','people','supervisors','statistics']);
    const canOpenManagement=()=>Boolean(data?.canViewManagement)&&can('management');
    const dashboardAvailable=()=>can('overview')||canOpenManagement()||can('statistics');
    const tabBadgeLabels={tasks:'项任务待开始',reports:'份今日日报未提交'};
    let refreshingBadges=false;
    const shownReplies=new Set();
    let filters={from:'',to:'',team:'',person:'',role:'',department:'',shop:'',board:'',sku:''};let chartMode='bar',distributionMode='team',overviewFollow='all',overviewTrend=null;const drafts={},taskCache=new Map(),workCache=new Map(),dailyCache=new Map();
    const reportTemplateDrafts=new Map();
    const can=(feature,right='enter')=>Boolean(data?.permissions?.['work.'+feature]?.[right]);
    const isAssistant=()=>['运营助理','助理'].includes(data?.me?.role);
    const actionFeature={newIssue:'records',writeDaily:'reports',editDaily:'reports',dailyHistory:'reports',dailyHistoryView:'reports',publish:'publish',export:'export',notifications:'messages',readNotice:'messages',reminderStatus:'settings'};
    const readActions=new Set(['export','notifications','reminderStatus','dailyHistory','dailyHistoryView']);
    function actionAllowed(action,id,kind){
      if(action==='tab'&&id==='assistant-efficiency')return Boolean(data.assistantPerformance);
      if(isAssistant()&&(action==='publish'||action==='acceptance'||(['tab','taskView'].includes(action)&&id==='acceptance')))return false;
      if(action==='legacy')return can(id==='diarySettings'?'legacyDiary':'legacySettings');
      if(action==='shopDiarySettings'||(action==='tab'&&id==='settings'))return can('settings')||Boolean(data.canManageProductProofTemplates);
      if(action==='diaryAttendanceSettings')return Boolean(data.legacyAdmin)&&can('legacyDiary');
      if(action==='taskAction'){const execution=['start','progress','submit'].includes(kind);if(isAssistant()&&!execution)return false;const f=execution?'execute':['approve','return','review'].includes(kind)?'acceptance':kind==='confirmTeam'?'settings':'publish';return can(f,'edit');}
      if(action==='assistantTasks')return isAssistant()&&can('tasks');
      if(action==='assistantRecords')return isAssistant()&&can('reports');
      if(action==='tab'&&id==='overview')return dashboardAvailable();
      if(action==='taskView')return can(id==='acceptance'?'acceptance':'tasks');
      if(action==='tasks'||action==='tab'&&id==='tasks')return can('tasks')||can('acceptance');
      if(action==='acceptance'||action==='tab'&&id==='acceptance')return can('acceptance');
      if(action==='export')return can('statistics')&&can('export');
      if(action==='overdue'||action==='completed')return can('tasks');
      if(['overviewSubmitted','overviewMissing','overviewTaskFilter'].includes(action))return dashboardAvailable();
      const target=data?.tabs?.find(t=>t.tab===(action==='tab'?id:action));if(target)return can(target.id.slice(5));
      const feature=actionFeature[action];return !feature||can(feature,readActions.has(action)?'enter':'edit');
    }
    function applyPermissions(){root.querySelectorAll('[data-action]').forEach(el=>{if(!actionAllowed(el.dataset.action,el.dataset.id,el.dataset.kind)){el.hidden=true;el.style.display='none';}});if(tab==='settings'&&!can('settings','edit'))root.querySelectorAll('[data-wc-body] input,[data-wc-body] select:not([name="diarySettingsTeam"]),[data-wc-body] textarea,[data-wc-body] button[type="submit"]').forEach(el=>el.disabled=true);}
    const deep=new URLSearchParams(location.search);if(deep.get('tab')==='taskMine'){tab='tasks';mode='mine';}if(['reports','people'].includes(deep.get('tab'))){tab='reports';const date=deep.get('date');if(/^\d{4}-\d{2}-\d{2}$/.test(date||''))filters.from=filters.to=date;}if(['taskReview','acceptance'].includes(deep.get('tab'))){tab='tasks';taskView='acceptance';}if(deep.get('tab')==='taskPublish'){tab='tasks';mode='published';}if(deep.get('tab')==='tasks'){tab='tasks';if(deep.get('view')==='acceptance')taskView='acceptance';}
    const notify=(message,error=false)=>{document.querySelectorAll('.wc-toast').forEach(n=>n.remove());const node=document.createElement('div');node.className='wc-toast'+(error?' error':'');node.textContent=message;node.setAttribute('role','status');document.body.appendChild(node);setTimeout(()=>node.remove(),5000);};
    if(deep.get('tab')==='settings')tab='settings';
    if(deep.get('tab')==='assistant-efficiency')tab='assistant-efficiency';
    if(loadPlanner&&deep.get('tab')==='plans')tab='plans';
    function loadPlanSeed(){
      if(planRequest)return planRequest;
      planError=false;
      const pending=api('center?view=plans',undefined,'GET',readSignal());
      planRequest=pending;
      pending.then(seed=>{
        if(planRequest===pending)planSeed=seed;
      },()=>{
        if(planRequest!==pending)return;
        planRequest=undefined;
        planError=true;
      });
      return pending;
    }
    function resetPlanData(){
      plans=planRequest=planSeed=undefined;
      planError=false;
    }
    async function refreshPlanItems(){
      const planner=plans;
      if(!planner){resetPlanData();return;}
      planRequest=undefined;
      const pending=loadPlanSeed();
      try{
        const [active,seed]=await Promise.all([planner,pending]);
        if(plans===planner&&planRequest===pending)active.replaceItems(seed.items);
      }catch{
        if(plans===planner&&!planRequest)resetPlanData();
      }
    }
    function mountPlans(target){
      target.innerHTML='<p class="wc-loading" role="status">正在读取工作计划…</p>';
      plans ||= Promise.all([loadPlanner(),loadPlanSeed()]).then(([,seed])=>
        window.XmWorkPlans.create(seed,async (id,fields)=>{
          const result=await api('center',{...fields,resource:'plan',id},'PUT',readSignal());
          const overviewItems=(planSeed||seed).items;
          const index=overviewItems.findIndex(item=>item.id===id);
          if(index<0)overviewItems.push(result.item);
          else overviewItems[index]=result.item;
          updatePlanPanel();
          return result;
        },{
          searchTasks:query=>api('center?'+new URLSearchParams({view:'plan-tasks',q:query}),undefined,'GET',readSignal()),
          openTask:taskDetail
        })
      );
      const pending=plans;
      pending.then(planner=>{
        if(!alive||!target.isConnected||plans!==pending)return;
        planner.mount(target,planDestination);
        planDestination=undefined;
      }).catch(error=>{
        if(plans!==pending)return;
        plans=undefined;
        if(!alive||!target.isConnected)return;
        target.innerHTML=`<p class="wc-error" role="alert">${esc(error.message)}</p>${btn('重新加载','refreshPlans')}`;
      });
    }
    async function reload({focusDate='',diaryTeamId=data?.diarySettingsTeamId||'',keepDialog=false,refreshPlanData=false,performanceHost}={}){
      const id=++request;
      if(initial)root.innerHTML='<main class="wc"><div class="wc-loading" role="status">正在读取团队与工作记录…</div></main>';
      try{
        const query=new URLSearchParams(Object.entries(filters).filter(([key,value])=>key!=='sku'&&value));
        if(tab==='reports')query.set('view','reports');
        if(tab==='settings'&&diaryTeamId)query.set('diaryTeamId',diaryTeamId);
        const next=await api('center?'+query,undefined,'GET',readSignal());
        if(!alive||id!==request)return;
        if(tab==='settings'&&(data?.diarySettingsTeamId||'')!==(next.diarySettingsTeamId||''))stashReportTemplateDraft();
        data=next;filters.from=next.from;filters.to=next.to;
        overviewTrend=null;
        if(refreshPlanData)resetPlanData();
        if(performanceHost?.isConnected&&tab==='assistant-efficiency'&&next.assistantPerformance)paintTabBadges();
        else paint({keepDialog});
        if(initial){
          initial=false;
          const taskId=deep.get('task')||deep.get('taskId');
          if(taskId&&['tasks','acceptance','overview','people','management','reports','statistics'].some(feature=>can(feature)))taskDetail(taskId,deep.get('reply'));
          else if(can('reports','edit')&&deep.get('tab')==='reports'&&deep.get('compose')==='1')writeDaily();
          else if(can('messages'))void refreshTabBadges();
        }
        if(focusDate&&tab==='overview')root.querySelector(focusDate)?.focus({preventScroll:true});
      }catch(error){
        if(!alive||id!==request)return;
        const message=error.name==='TimeoutError'?'工作中心响应较慢，请重新加载。':error.message;
        if(initial)root.innerHTML=`<main class="wc">${card('工作中心',`<div class="wc-error" role="alert">${esc(message)}</div>`,btn('重新加载','refresh'))}</main>`;
        else {
          if(focusDate){
            filters.from=data.from;filters.to=data.to;
            const picker=root.querySelector('[data-overview-date]');
            if(picker)picker.value=data.to;
          }
          const feedback=keepDialog&&dialog?.querySelector('[data-diary-team-error]');
          if(feedback){feedback.textContent=message;feedback.hidden=false;}
          else notify(message,true);
        }
      }
    }
    async function paintTab(){
      if(tab==='plans'){
        await refreshPlanItems();
        if(alive&&tab==='plans')paint();
        return;
      }
      if(tab==='overview'&&filters.from!==filters.to){filters.from=filters.to;return reload();}
      if(tab==='reports'||data?.shopDiarySummary)return reload();
      paint();
    }
    function paintTabBadges(){
      root.querySelectorAll('[data-wc-tab-count]').forEach(el=>{
        const tab=el.dataset.wcTabCount,ownCount=data.badges?.[tab]||0;
        const acceptance=tab==='tasks'&&!isAssistant()?(data.badges?.acceptance||0):0;
        const count=ownCount+acceptance;
        const label=[ownCount&&ownCount+' '+tabBadgeLabels[tab],acceptance&&acceptance+' 项任务待你验收'].filter(Boolean).join('，');
        el.hidden=!count;
        el.textContent=count||'';
        el.title=label;
        el.setAttribute('aria-label',label);
      });
    }
    async function refreshTabBadges(){
      if(!alive||initial||document.hidden||root.closest('[hidden]')||refreshingBadges)return;
      refreshingBadges=true;
      const id=request;
      try{
        const next=await api('center/badges',undefined,'GET',readSignal());
        if(!alive||id!==request)return;
        data.today=next.today;
        data.badges=next.badges;
        paintTabBadges();
        for(const notice of next.replyNotices||[]){
          if(!data.notices.some(item=>item.id===notice.id))data.notices.push({...notice,eventKind:'task_reply'});
        }
        const messages=root.querySelector('[data-action="notifications"]');
        if(messages)messages.textContent='消息 '+(data.notices.filter(n=>!n.readAt).length+data.alerts.length);
        showReplyNotice(next.replyNotices||[]);
      }catch{
        // Keep the last available counts until the next refresh.
      }finally{refreshingBadges=false;}
    }
    function imageUrl(image,parentId,task=false){return '/api/work/center/image/'+encodeURIComponent(image.id)+'?'+new URLSearchParams({[task?'task':'record']:parentId});}
    function imageCards(images,parentId,field,task=false){return (images||[]).filter(i=>!field||i.field===field).map(i=>'<button type="button" class="wc-compose-saved" data-action="previewComposer" data-src="'+esc(imageUrl(i,parentId,task))+'" aria-label="放大图片"><img loading="lazy" src="'+esc(imageUrl(i,parentId,task))+'" alt="'+esc(i.name||'图片')+'"></button>').join('');}
    function hydrateImages(form,item,task=false){if(!form||!item)return;form.querySelectorAll('[data-rich-editor]').forEach(editor=>{
      const key=editor.getAttribute('data-label')||editor.dataset.richEditor,images=(item.composerImages||[]).filter(i=>i.field===key);
      if(task&&['description','criteria'].includes(key))images.push(...(item[key+'_doc']||[]).filter(n=>n.type==='image').map(n=>({fileId:n.fileId})));
      form._wtSetImages(editor.dataset.richEditor,images,async i=>{if(!i.fileId)return imageUrl(i,item.id,task);const f=await api('tasks/file?id='+encodeURIComponent(i.fileId));return 'data:'+f.mime+';base64,'+f.data;});
    });}
    function closeDialog(){if(legacyCleanup){legacyCleanup();legacyCleanup=null;}if(dialog){dialog.close();dialog.remove();dialog=null;}}
    function confirmDailyClose(view,form){
      if(form._dailySaving||view.querySelector('.wc-daily-close[open]'))return true;
      const hasNotes=[...form.querySelectorAll('[data-label]')].some(field=>field.value.trim());
      if(!hasNotes&&!form._wtDailyHasImages?.()&&!form._shopDiary?.hasContent())return false;

      const draft=form.querySelector('button[value="draft"]');
      const submit=form.querySelector('button[value="submit"]');
      const prompt=document.createElement('dialog');
      prompt.className='wc-dialog wc-daily-close';
      prompt.setAttribute('closedby','none');
      prompt.setAttribute('aria-labelledby','wc-daily-close-title');
      prompt.innerHTML=`<div class="wc-dialog-body"><div class="wc">
        <h2 id="wc-daily-close-title">关闭前保存日报</h2>
        <div class="wc-actions">
          <button type="button" class="wc-btn" data-daily-close-choice="continue" autofocus>继续填写</button>
          ${draft?'<button type="button" class="wc-btn" data-daily-close-choice="draft">保存草稿</button>':''}
          <button type="button" class="wc-btn primary" data-daily-close-choice="submit">${esc(submit.textContent)}</button>
        </div>
      </div></div>`;
      prompt.addEventListener('close',()=>prompt.remove(),{once:true});
      prompt.addEventListener('click',event=>{
        const choice=event.target.closest('[data-daily-close-choice]')?.dataset.dailyCloseChoice;
        if(!choice)return;
        prompt.close();
        if(choice!=='continue')form.requestSubmit(choice==='draft'?draft:submit);
      });
      view.appendChild(prompt);
      prompt.showModal();
      return true;
    }
    function dismissDialog(){
      const view=dialog;
      const daily=view?.querySelector('form[data-form="daily"]');
      if(daily&&confirmDailyClose(view,daily))return;
      if(!view?.classList.contains('wc-mgmt-dialog')||legacyCleanup||matchMedia('(prefers-reduced-motion: reduce)').matches){closeDialog();return;}
      dialog=null;
      view.close();
      setTimeout(()=>view.remove(),190);
    }
    function dingSettings(s){
      const attendance=data.legacyAdmin&&can('legacyDiary')?`
        <section class="wc-ding-attendance">
          <div><h3>钉钉考勤与绑定</h3><p class="wc-muted">设置钉钉排班、休假和人员绑定。</p></div>
          ${btn('打开钉钉考勤与绑定','diaryAttendanceSettings')}
        </section>`:'';
      return card('钉钉设置',`<div class="wc-ding-settings">
        <h3>自动钉钉提醒</h3>
        <form data-form="reminders" class="wc-form">
          ${select('任务到期、逾期及验收超时','taskReminders',[{id:'true',name:'开启'},{id:'false',name:'关闭'}],String(s.taskReminders),null)}
          ${select('未提交日报提醒','dailyReminders',[{id:'true',name:'开启'},{id:'false',name:'关闭'}],String(s.dailyReminders),null)}
          ${field('任务截止前提醒（分钟）','dueSoonMinutes','number',s.dueSoonMinutes,false,'min="1" max="1440" required')}
          ${field('持续逾期 / 验收超时每日催办','repeatReminderAt','time',s.repeatReminderAt,false,'required')}
          <p class="wc-muted wc-field full">日报在上方设定的截止时间催交，仅提醒当天应报且未提交的人。任务逾期提醒执行人；待验收任务超过验收时限后提醒验收人。同一事项同一天不重复催办，发送失败自动重试。需先绑定员工钉钉。</p>
          <div class="wc-actions wc-field full"><button class="wc-btn primary" type="submit">保存提醒规则</button>${btn('查看发送与绑定状态','reminderStatus')}</div>
        </form>
        ${attendance}
      </div>`);
    }
    async function showReminderStatus(){try{const r=await api('center/reminders');modal('钉钉提醒状态',`<p>已绑定 ${r.bound} / ${r.active} 人；未绑定 ${r.unbound.length} 人。</p><p class="wc-text">${esc(r.unbound.map(p=>p.name).join('、')||'人员均已绑定')}</p><p class="wc-muted">${esc(r.rule)}</p>${table(['提醒','接收人','状态','最近尝试'],r.recent.map(n=>[esc(n.title),esc(n.personName),esc(n.statusLabel),esc(when(n.lastAttemptAt||n.createdAt))]))}<p class="wc-muted">发送成功表示钉钉接口已受理，不代表对方已读。</p>`);}catch(e){notify(e.message,true);}}
    function modal(title,body){
      closeDialog();
      const view=document.createElement('dialog');
      dialog=view;
      view.className='wc-dialog'+(root.querySelector('.wc-management-overview')?' wc-mgmt-dialog':'');
      view.innerHTML=`<div class="wc-dialog-head"><h2>${esc(title)}</h2>${btn('关闭','close')}</div><div class="wc-dialog-body"><div class="wc">${body}</div></div>`;
      root.appendChild(view);
      applyPermissions();
      view.addEventListener('cancel',event=>{
        if(event.target!==view)return;
        event.preventDefault();
        if(dialog===view)dismissDialog();
      });
      view.addEventListener('click',event=>{if(event.target===view&&dialog===view)dismissDialog();});
      view.showModal();
      view.querySelectorAll('form').forEach(form=>window.XmWorkRich.upgrade(form));
    }
    function workFilterFields(personal=false){
      const options=data.options;
      const reports=tab==='reports';
      const teams=[...new Map(options.people.filter(p=>p.teamId).map(p=>[p.teamId,{id:p.teamId,name:p.teamName}])).values()];
      const shops=reports?[...new Map([...options.shops,...(data.shopDiarySummary?.shops||[])].map(shop=>[String(shop.id),shop])).values()]:options.shops;
      return [
        ['组织板块','board',options.boards,'全部组织板块'],['团队','team',teams,'全部团队'],
        ['岗位','role',options.roles,'全部岗位'],['员工','person',options.people,'全部员工'],
        ['店铺','shop',shops,'全部店铺'],['部门','department',options.departments,'全部部门']
      ].filter(([,key])=>!reports||!personal||key==='shop');
    }
    function toolbar(personal=false){
      const single=tab==='overview';
      const reports=tab==='reports';
      const fields=workFilterFields(personal);
      const choices=fields.map(([label,key,rows,blank])=>select(label,key,rows,filters[key],blank)).join('');
      const dates=single?`<input aria-label="工作日期" name="from" type="date" required max="${esc(data.today)}" value="${esc(filters.to)}" data-overview-date>`:
        `<label><span>工作日期</span><input aria-label="开始日期" name="from" type="date" value="${filters.from}"></label><span class="wc-muted">至</span><input aria-label="结束日期" name="to" type="date" value="${filters.to}">`;
      const extraDates=`<select aria-label="更多日期" data-quick-range><option value="">更多日期</option>${reports?'':'<option value="yesterday">昨日</option>'}<option value="30days">近30天</option><option value="month">本月</option><option value="lastmonth">上月</option></select>`;
      const apply='<button class="wc-btn primary" type="submit">查询</button>';
      const activeFilters=fields.filter(([,key])=>filters[key]).length+(reports&&filters.sku?1:0);
      const sku=reports?`<label class="wc-field"><span>SKU / SPU</span><input name="sku" placeholder="输入完整编号" value="${esc(filters.sku)}"></label>`:'';
      const period=(label,action,selected)=>btn(label,action,selected?'is-selected':'',`aria-pressed="${selected}"`);
      const isToday=filters.to===data.today&&filters.from===data.today;
      const yesterday=daysBefore(data.today,1);
      const isYesterday=filters.from===yesterday&&filters.to===yesterday;
      const isWeek=filters.to===data.today&&filters.from===daysBefore(data.today,6);
      return `<form class="wc-toolbar wc-dash-toolbar" data-form="filter" aria-label="工作筛选">
        <div class="wc-dash-filter-date">${dates}</div>
        ${single?'':`<div class="wc-dash-period" role="group" aria-label="快捷日期">${period('今天','today',isToday)}${reports?period('昨天','yesterday',isYesterday):''}${period('近7天','week',isWeek)}${extraDates}</div>`}
        <div class="wc-dash-filter-actions">
          ${personal&&!reports?'':`<details class="wc-dash-filter">
            <summary>${single?'筛选':'筛选条件'}${activeFilters?` <span class="wc-dash-filter-count">${activeFilters}</span>`:''}</summary>
            <div class="wc-dash-filter-panel">${choices}${sku}<button class="wc-btn" type="submit">应用筛选</button></div>
          </details>`}
          ${single?'':apply}
        </div>
      </form>`;
    }
    function teamTable(){return table(['管理团队 / 部门','成员','任务 / 子任务','到期完成','待验收','逾期','日报提交率'],data.teams.map(t=>[link(t.name,'team',t.id),t.members,`${t.metrics.roots} / ${t.metrics.children}`,`${t.metrics.completed} / ${t.metrics.due} ${progress(t.metrics.completionRate||0,percent(t.metrics.completionRate))}`,status(String(t.metrics.pending)),t.metrics.overdue?badge(t.metrics.overdue,'red'):'0',percent(t.reportRate)]));}
    function peopleTable({showLate=true}={}){
      return table(['员工','所属团队 / 店铺','任务','已完成','待验收','逾期','日报','操作'],data.people.map(p=>{
        const reportStatus=!showLate&&p.reportStatus==='迟交'?'已提交':p.reportStatus;
        return [personCell(p),`<div>${esc(p.teamName)}</div><div class="wc-small">${esc(p.boardName)} · ${esc(p.department)}</div><div class="wc-small" title="${esc(p.visibleShops.join('、'))}">${esc(p.visibleShops.slice(0,2).join('、')||'暂未关联店铺')}${p.visibleShops.length>2?' 等'+p.visibleShops.length+'家':''}</div>`,
          p.received,p.metrics.completedEvents,p.metrics.pending,p.metrics.overdue?badge(p.metrics.overdue,'red'):'0',status(reportStatus),link('查看工作','person',p.id)];
      }));
    }
    function alerts(all=false,limit=3) {
      if(!data.alerts.length)return empty('暂无异常提醒');
      const rows=data.alerts.map(a=>{
        const action=a.type==='task'?'task':a.type==='person'?'person':'issue';
        const urgent=a.reason.includes('逾期')||a.type==='issue';
        return `<li><button type="button" class="wc-dash-alert${urgent?' is-urgent':''}" data-action="${action}" data-id="${esc(a.id)}">
          <i aria-hidden="true"></i><span><strong>${esc(a.title)}</strong><small>${esc(a.reason)}</small></span><span class="wc-dash-alert-arrow" aria-hidden="true">›</span>
        </button></li>`;
      });
      const visible=all?rows.length:limit;
      return `<ul class="wc-dash-alerts">${rows.slice(0,visible).join('')}</ul>`;
    }
    function dashboardMetric(label,value,action,tone='',id='') {
      const contents=`<span>${label}</span><strong>${value}</strong>`;
      return action&&actionAllowed(action,id)
        ? `<button type="button" class="wc-dash-metric ${tone}" data-action="${action}" ${id?`data-id="${id}"`:''}>${contents}</button>`
        : `<div class="wc-dash-metric ${tone}">${contents}</div>`;
    }
    function overviewIcon(kind){
      const paths={
        task:'M3 7h18v13H3zM8 7V4h8v3M3 11a19 19 0 0 0 18 0M10 12h4',
        done:'M21 12a9 9 0 1 1-5.3-8.2M8 11.5l3 3L21 5',
        review:'M9 4H5v17h14V4h-4M9 3h6v4H9zM8.5 13l2 2 4-4',
        late:'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
        received:'M3 13l3-8h12l3 8v6H3zM3 13h5l2 3h4l2-3h5',
        daily:'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6',
        plan:'M4 6h16v15H4zM8 3v6m8-6v6M4 11h16m-12 5h3m3 0h2',
        people:'M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m18 0v-2a4 4 0 0 0-3-3.9M12.5 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm3-3.4a3.5 3.5 0 0 1 0 6.8'
      };
      return `<span class="wc-overview-icon wc-overview-icon-${kind}" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[kind]}"/></svg></span>`;
    }
    function dashboardSummary(c,taskTabs) {
      const notes={published:'由我发布的任务',mine:'我负责或协作的任务',soon:'临近截止，待提交成果',overdue:'已超过任务截止时间'};
      const tones={soon:'orange',overdue:'red'};
      const metrics=[
        ...taskTabs.filter(([id])=>id!=='all').map(([id,label,tasks])=>
          [label,tasks.length,'overviewTaskFilter',notes[id],tasks.length?tones[id]:'',id]),
        ['已完成工作量',c.completedEvents,'completed','当日验收通过'],
        ['日报已交 / 应交',`${c.reported} <small>/ ${c.should} 人</small>`,'overviewSubmitted',`按人数计 · ${esc(data.settings.deadline)} 截止`]
      ];
      return `<div class="wc-mgmt-kpis">${metrics.map(([label,value,action,note,tone,id])=>
        `<section>${dashboardMetric(label,value,action,tone,id)}<p>${note}</p></section>`).join('')}</div>`;
    }
    const dashboardCard=(title,body,actions)=>card(title,body,actions,'h3');
    function compactCard(title,body,actions='',kind=''){
      return `<section class="wc-card wc-compact-card ${kind}">
        <div class="wc-compact-card-head"><h2>${title}</h2>${actions}</div>
        <div class="wc-compact-card-body">${body}</div>
      </section>`;
    }
    function compactLink(label,id){
      return link(label,'dashboardDetail',id);
    }
    function overviewPanel(title,icon,body,actions='',kind=''){
      return `<section class="wc-card wc-compact-card wc-overview-panel ${kind}">
        <header class="wc-compact-card-head"><h2>${overviewIcon(icon)}${title}</h2><div class="wc-mgmt-tools">${actions}</div></header>
        <div class="wc-compact-card-body">${body}</div>
      </section>`;
    }
    function distribution(){
      const total=data.people.length;
      if(!total)return empty('当前范围暂无人员');
      const byTeam=distributionMode==='team';
      const groups=byTeam?data.teams:data.departments;
      const rows=groups.filter(group=>group.members>0);
      const assigned=rows.reduce((sum,group)=>sum+group.members,0);
      const other=total-assigned;
      if(other>0)rows.push({name:byTeam?'未归属团队':'其他',members:other});
      const colors=['#2677ed','#14a787','#e8a335','#8e70e0','#d75582','#8499b4'];
      let filled=0;
      const trends=rows.map((row,i)=>{
        const color=colors[i%colors.length];
        const share=row.members/total*100;
        const arc=`${color} ${filled}% ${filled+share}%`;
        filled+=share;
        return {...row,color,share,arc};
      });
      const legend=trends.map(r=>{
        const content=`<i style="--dot:${r.color}" aria-hidden="true"></i><span>${esc(r.name)}</span><b>${r.members}</b><small>${r.share.toFixed(1)}%</small>`;
        return `<li>${r.id
          ?`<button type="button" class="wc-dist-row" data-action="dashboardScope" data-kind="${byTeam?'team':'board'}" data-id="${esc(r.id)}">${content}</button>`
          :`<span class="wc-dist-row">${content}</span>`}</li>`;
      }).join('');
      const fill=`conic-gradient(${trends.map(row=>row.arc).join(',')})`;
      return `<div class="wc-compact-distribution"><div class="wc-donut" style="background:${fill}"><div><span>在职人员</span><strong>${total}</strong></div></div>
        <ul>${legend}</ul></div>`;
    }
    function compactDaily(mode,people){
      const pending=mode==='missing';
      const ids=new Set(people.filter(p=>p.required).map(p=>p.id));
      const rows=pending?people.filter(p=>p.reportStatus==='未提交'):
        data.dailies.filter(r=>r.submittedAt&&r.date===data.to&&ids.has(r.personId));
      if(!rows.length)return empty(pending?'暂无未交人员':'暂无已交日报');
      return `<ul class="wc-compact-list" aria-label="${pending?'未交人员名单':'已交人员名单'}">${rows.map(row=>{
        const personName=pending?row.name:row.personName;
        return `<li><button type="button" data-action="${pending?'person':'daily'}" data-id="${esc(row.id)}">
          <span class="wc-avatar" aria-hidden="true">${esc(personName.slice(-2))}</span>
          <span><strong>${esc(personName)}</strong><small>${esc(row.teamName||'')}</small></span>
          ${pending?badge(overviewReportOverdue()?'逾期未交':'待提交',overviewReportOverdue()?'red':'orange'):status('已提交')}
        </button></li>`;
      }).join('')}</ul>`;
    }
    function dashboardDetail(id){
      const summary=can('overview'),statistics=can('statistics'),management=canOpenManagement();
      if(id==='alerts'&&summary){modal('全部待办事项',alerts(true));return;}
      if(id==='daily'&&summary){overviewDailyDetail('missing');return;}
      if(id==='follow-up'&&dashboardAvailable()){
        const [,label,tasks]=overviewTaskTabs().find(([key])=>key===overviewFollow);
        const title='任务情况 · '+label;
        modal(title,`<ul class="wc-mgmt-task-list">${overviewTaskRows(tasks).join('')}</ul>`);
        dialog.setAttribute('aria-label',title);
        return;
      }
      if(id==='distribution'&&(summary||statistics||management)){
        modal('人员分布',`${dashboardSwitch('distribution','分布维度',[['team','团队'],['board','部门']],distributionMode)}<div class="wc-distribution-detail">${distribution()}</div>`);
        dialog.setAttribute('aria-label','人员分布');
        return;
      }
      if(id==='teams'&&(summary||statistics||management)){
        const departments=management||(summary&&data.me.role==='总监');
        modal('部门与团队',`${departments?dashboardCard('部门工作情况',departmentTable(true)):''}${dashboardCard('团队执行情况',teamTable())}`);
        return;
      }
      if(id==='management'&&management){modal('管理跟进',managementCards(summary||statistics));return;}
      if(id==='analysis'&&statistics){
        modal('数据分析',`<div class="wc wc-overview-analysis">${chart()}${overviewDue(overviewGroups())}${performanceCards(data.counts,summary,statistics)}</div>${analysisCards()}`);
        void loadOverviewTrend();
      }
    }
    function dashboardSwitch(kind,label,choices,selected){
      return `<div class="wc-compact-switch" role="group" aria-label="${label}">${choices.map(([id,text])=>
        `<button type="button" data-action="dashboardSwitch" data-kind="${kind}" data-id="${id}" aria-pressed="${id===selected}">${text}</button>`).join('')}</div>`;
    }
    function overviewDailyDetail(mode,groupId=''){
      const group=groupId?overviewReportGroups(overviewGroups()).find(entry=>entry.id===groupId):null;
      if(groupId&&!group)return;
      const title=group?group.name+' · 日报提交':'日报提交明细';
      modal(title,`<section data-overview-daily><div class="wc-card-head"><span class="wc-muted">${esc(data.to)}</span>${dashboardSwitch('daily-detail','日报状态',[['submitted','已交'],['missing',overviewReportOverdue()?'逾期未交':'待提交']],mode)}</div>${compactDaily(mode,group?.people||data.people)}<div class="wc-foot">${link('查看日报','tab','reports')}</div></section>`);
      dialog.setAttribute('aria-label',title);
      dialog._overviewGroup=groupId;
    }
    function overviewReportOverdue(){
      return Date.now()>=Date.parse(data.to+'T'+data.settings.deadline+':00+08:00');
    }

    function overviewGroups(){
      const org=window.XmWorkLegacy.reportingGroups?.(data.me,data.options.people,data.people.map(p=>({personId:p.id})));
      const groups=(org?.groups||data.teams).map(({id,name})=>({id,name,people:[],tasks:[]}));
      const byId=new Map(groups.map(group=>[group.id,group]));
      for(const p of data.people)byId.get(org?org.personGroups.get(p.id):p.teamId)?.people.push(p);
      for(const task of data.tasks){
        const stored=[task.team_leader_id,...(task.manager_ids||[]),...(task.scope_ids||[])];
        const recorded=org?groups.find(group=>stored.includes(group.id)):byId.get(task.team_id);
        const current=org?byId.get(org.personGroups.get(task.assignee)):null;
        (recorded||current)?.tasks.push(task);
      }
      return groups;
    }

    function overviewTaskTabs(){
      const tasks=data.tasks,me=data.me.id;
      return [
        ['published','我发布',tasks.filter(t=>t.publisher===me)],
        ['mine','我收到',tasks.filter(t=>taskReceivedBy(t,me))],
        ['soon','即将逾期',tasks.filter(t=>t.dueSoon)],
        ['overdue','已逾期',tasks.filter(t=>t.overdue)],
        ['all','全部',tasks]
      ];
    }
    function overviewTaskRows(tasks,limit=tasks.length){
      return [...tasks]
        .sort((a,b)=>Number(!!b.reviewLate)-Number(!!a.reviewLate)||Number(!!b.overdue)-Number(!!a.overdue)||
          Number(!!b.dueSoon)-Number(!!a.dueSoon)||taskTimestamp(a.due_at)-taskTimestamp(b.due_at))
        .slice(0,limit)
        .map(t=>{
          const state=t.reviewLate?badge('验收超时','red'):t.overdue?badge('任务逾期','red'):
            t.dueSoon?badge('即将逾期','orange'):t.state==='待验收'?badge(t.state,'orange'):status(t.state);
          const action=t.actions?.includes('approve')?'去验收':t.state==='待验收'?'查看验收':'查看任务';
          const due=taskTimestamp(t.due_at);
          return `<li>${state}<div><strong>${esc(t.title)}</strong>
            <small>${esc(t.assigneeName||'未分配')} · ${esc(t.team_name||'未归属团队')}${Number.isFinite(due)?' · '+taskDateFormat.format(due)+' 截止':''}</small></div>
            ${btn(action,'task','',`data-id="${esc(t.id)}"`)}</li>`;
        });
    }

    function overviewFollowing(tabs){
      const [, ,tasks]=tabs.find(([key])=>key===overviewFollow);
      const chooser=dashboardSwitch('overview-follow','任务筛选',tabs.map(([key,label,entries])=>[key,label+' '+entries.length]),overviewFollow);
      const list=tasks.length?`<ul class="wc-mgmt-task-list">${overviewTaskRows(tasks,3).join('')}</ul>`:
        empty('当前筛选下暂无任务');
      const tools=`${data.alerts.length&&can('overview')?compactLink('异常提醒','alerts'):''}${link('任务管理','tab','tasks')}`;
      const more=tasks.length>3?`<div class="wc-panel-more">${compactLink('查看全部 '+tasks.length+' 项','follow-up')}</div>`:'';
      return overviewPanel('任务情况','task',chooser+list+more,tools,'wc-mgmt-follow');
    }

    function selectOverviewTaskFilter(id,scroll=false){
      const section=root.querySelector('.wc-mgmt-follow');
      if(!section)return;
      const tabs=overviewTaskTabs();
      if(!tabs.some(([key])=>key===id))return;
      overviewFollow=id;
      section.outerHTML=overviewFollowing(tabs);
      applyPermissions();
      root.querySelector('[data-kind="overview-follow"][aria-pressed="true"]')?.focus({preventScroll:!scroll});
    }

    function overviewMeter(value,total){
      return `<span class="wc-mgmt-meter" aria-hidden="true"><i style="width:${total?Math.min(100,Math.round(value*100/total)):0}%"></i></span>`;
    }

    function overviewReportGroups(groups){
      const assigned=new Set(groups.flatMap(group=>group.people.map(person=>person.id)));
      const others=data.people.filter(person=>!assigned.has(person.id));
      return others.length?[...groups,{id:'work-overview-other',name:'其他人员',people:others}]:groups;
    }
    function overviewReports(c,groups){
      const late=overviewReportOverdue();
      const missingLabel=late?'逾期未交':'待提交';
      const rows=overviewReportGroups(groups).filter(g=>g.people.some(person=>person.required)).map(g=>{
        const should=g.people.filter(p=>p.required).length;
        const submitted=g.people.filter(p=>p.required&&['已提交','迟交'].includes(p.reportStatus)).length;
        const missing=should-submitted;
        return `<tr><th scope="row">${esc(g.name)}</th><td>${submitted?link(submitted+' / '+should,'overviewSubmitted',g.id):'0 / '+should}</td>
          <td class="${late?'wc-mgmt-red':'wc-mgmt-amber'}">${missing?link(String(missing),'overviewMissing',g.id):0}</td></tr>`;
      }).join('');
      const progress=`<div class="wc-panel-report-summary"><div class="wc-panel-report-metrics">
        ${dashboardMetric('已交 / 应交',`${c.reported} <small>/ ${c.should} 人</small>`,'overviewSubmitted')}
        ${dashboardMetric(missingLabel,`${c.missing} <small>人</small>`,'overviewMissing',late&&c.missing?'red':'')}
        <div class="wc-panel-cutoff"><span>日报截止</span><strong>${esc(data.settings.deadline)}</strong></div>
        </div>${overviewMeter(c.reported,c.should)}</div>`;
      const groupTable=rows?`<div class="wc-mgmt-table-wrap"><table><thead><tr><th scope="col">组别</th>
        <th scope="col">已交 / 应交</th><th scope="col">${missingLabel}</th></tr></thead><tbody>${rows}</tbody></table></div>`:empty('当日暂无应交日报');
      const tools=can('reports')?link('历史日报','dailyHistory','')+link('工作汇报','tab','reports'):'';
      return overviewPanel('日报情况','daily',progress+groupTable,tools,'wc-panel-reports');
    }

    const planStates=[['todo','未开始',''],['doing','进行中','blue'],['blocked','有阻塞','red'],['incomplete','未完成','red'],['done','已完成','green']];
    const planBadges=new Map(planStates.map(([value,label,tone])=>[value,badge(label,tone)]));
    const shortPlanDate=date=>date.slice(5).replace('-','/');
    function overviewPlanPeriod(){
      const date=data.to;
      const week=daysBefore(date,(new Date(date).getUTCDay()+6)%7);
      const key=planPeriod==='week'?week:date.slice(0,7);
      const range=planPeriod==='week'?`${shortPlanDate(week)} 至 ${shortPlanDate(daysBefore(week,-6))}`
        :`${key.slice(0,4)} 年 ${Number(key.slice(5))} 月`;
      return {key,range};
    }
    function overviewPlanData(key){
      const visible=new Set(data.people.map(person=>person.id));
      const people=new Map(planSeed.people.filter(person=>visible.has(person.id)).map(person=>[person.id,person]));
      const visibleGroups=new Set([...people.values()].map(person=>person.reportingGroupId));
      const groups=new Map((planSeed.reportingGroups||[]).filter(group=>visibleGroups.has(group.id))
        .map(group=>[group.id,{...group,items:[]}]));
      const items=planSeed.items.filter(item=>item.kind===planPeriod&&item.period===key&&people.has(item.owner));
      for(const item of items)groups.get(people.get(item.owner).reportingGroupId)?.items.push(item);
      return {people,items,groups};
    }
    function planTotals(items){
      const totals={todo:0,doing:0,blocked:0,incomplete:0,done:0};
      for(const item of items)totals[item.status]++;
      return totals;
    }
    function planOrder(items){
      const order={incomplete:0,blocked:1,doing:2,todo:3,done:4};
      const start=item=>item.startDate||item.date||'9999';
      return [...items].sort((a,b)=>order[a.status]-order[b.status]||start(a).localeCompare(start(b)));
    }
    function planTiming(item){
      const start=item.startDate||item.date;
      if(!start)return '待排期';
      return item.endDate&&item.endDate!==start?shortPlanDate(start)+' 至 '+shortPlanDate(item.endDate):shortPlanDate(start);
    }
    function overviewPlanTeams(groups){
      const rows=[...groups.values()].map(group=>{
        const totals=planTotals(group.items);
        const count=group.items.length;
        const rate=count?Math.round(totals.done*100/count):0;
        const completion=count?`<div class="wc-plan-group-progress"><strong>${totals.done} / ${count}</strong>${overviewMeter(totals.done,count)}<span>${rate}%</span></div>`
          :'<span class="wc-muted">暂无计划</span>';
        return `<tr><th scope="row">${link(group.name,'overviewPlanGroup',group.id)}</th>
          <td>${totals.todo}</td><td>${totals.doing}</td><td class="${totals.blocked?'wc-plan-blocked':''}">${totals.blocked}</td>
          <td class="${totals.incomplete?'wc-plan-blocked':''}">${totals.incomplete}</td><td>${completion}</td></tr>`;
      }).join('');
      return `<div class="wc-mgmt-table-wrap wc-panel-plan-teams"><table aria-label="直属小组计划进度"><thead><tr>
        <th scope="col">小组</th><th scope="col">未开始</th><th scope="col">进行中</th><th scope="col">有阻塞</th><th scope="col">未完成</th><th scope="col">已完成 / 总数</th>
        </tr></thead><tbody>${rows}</tbody></table></div>`;
    }
    function openOverviewPlanGroup(id){
      if(!planSeed||tab!=='overview')return;
      const {key,range}=overviewPlanPeriod();
      const {groups,people}=overviewPlanData(key);
      const group=groups.get(id);
      if(!group)return;
      const period=planPeriod==='week'?'周计划':'月计划';
      const tot=planTotals(group.items);
      const header=`<p class="wc-muted">${range} · 已完成 ${tot.done} / ${group.items.length} 项</p>`;
      const rows=planOrder(group.items).map(item=>[
        esc(item.title)+(item.incompleteReason?`<div class="wc-small wc-plan-incomplete-reason">未完成原因 ${esc(item.incompleteReason)}</div>`:''),
        esc(people.get(item.owner).name),esc(planTiming(item)),planBadges.get(item.status)
      ]);
      modal(group.name+' · '+period,header+(rows.length?table(['计划事项','负责人','计划时间','状态'],rows):empty('该小组本周期暂无计划')));
    }
    function planPanelContent(){
      const chooser=dashboardSwitch('overview-plan','计划周期',[['week','周计划'],['month','月计划']],planPeriod);
      const {key,range}=overviewPlanPeriod();
      const toolbar=`<div class="wc-panel-plan-period">${chooser}<span>${range}</span></div>`;
      if(!planSeed)return toolbar+(planError
        ?`<div class="wc-panel-plan-state" role="status">计划暂时无法读取 ${link('重试','retryOverviewPlans','')}</div>`
        :'<div class="wc-panel-plan-state" role="status">正在读取计划…</div>');
      const {people,items,groups}=overviewPlanData(key);
      const totals=planTotals(groups.size?[...groups.values()].flatMap(group=>group.items):items);
      const metrics=`<dl class="wc-panel-plan-metrics">${planStates.map(([status,label])=>
        `<div data-status="${status}"><dt>${label}</dt><dd>${totals[status]}</dd></div>`).join('')}</dl>`;
      if(groups.size)return toolbar+metrics+overviewPlanTeams(groups);
      const rows=planOrder(items).slice(0,2);
      const list=rows.length?`<ul class="wc-panel-plan-list">${rows.map(item=>`<li>
        ${planBadges.get(item.status)||''}
        <strong title="${esc(item.title)}">${esc(item.title)}</strong>
        <small>${esc(people.get(item.owner).name)} · ${esc(planTiming(item))}</small></li>`).join('')}</ul>`
        :empty('该周期暂无计划');
      return toolbar+metrics+list;
    }
    function updatePlanPanel(){
      const host=root.querySelector('[data-overview-plan]');
      if(!alive||!host)return;
      const restoreFocus=host.contains(document.activeElement);
      host.innerHTML=planPanelContent();
      if(restoreFocus)host.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
    }
    function loadOverviewPlans(){
      if(!loadPlanner||planSeed||planError||!root.querySelector('[data-overview-plan]'))return;
      void loadPlanSeed().then(updatePlanPanel,updatePlanPanel);
    }
    function overviewPeople(groups){
      const total=data.people.length;
      const roster=overviewReportGroups(groups).filter(group=>group.people.length);
      const rows=roster.map(group=>`<li><div><strong>${esc(group.name)}</strong><span><b>${group.people.length}</b> 人 <small>${Math.round(group.people.length*100/total)}%</small></span></div>
        ${overviewMeter(group.people.length,total)}</li>`).join('');
      const body=total?`<div class="wc-panel-roster"><div class="wc-panel-headcount"><strong>${total}</strong><span>在职人数</span></div>
        <ul class="wc-panel-roster-list">${rows}</ul></div>`:empty('当前范围暂无人员');
      return overviewPanel('人员分布','people',body,compactLink('查看分布','distribution'),'wc-panel-people');
    }

    function overviewDue(groups){
      const workday=value=>value?.endsWith('Z')?new Date(Date.parse(value)+28800000).toISOString().slice(0,10):value?.slice(0,10);
      const rows=groups.map(g=>{
        const due=g.tasks.filter(task=>task.status!=='已取消'&&workday(task.due_at)===data.to);
        const done=due.filter(task=>task.state==='已完成'&&task.completed_at&&workday(task.completed_at)<=data.to).length;
        return `<li><span>${esc(g.name)}</span>${due.length?`${overviewMeter(done,due.length)}<b>${done} / ${due.length}</b>`:'<small>当日无到期任务</small>'}</li>`;
      });
      return compactCard('团队到期完成',rows.length?`<ul class="wc-mgmt-distribution wc-mgmt-due">${rows.join('')}</ul>`:empty('当日无到期任务'),
        compactLink('查看全部','teams'),'wc-mgmt-deadlines');
    }
    function workDate(){
      return `<div class="wc-overview-date">${esc(data.from===data.to?data.to:data.from+' 至 '+data.to)}</div>`;
    }
    function workIntro(description,meta=''){
      return `<header class="wc-overview-intro">
        ${meta?'<div class="wc-overview-meta">'+meta+'</div>':''}
        <h1>工作中心</h1>
        ${description?`<p class="wc-overview-description">${esc(description)}</p>`:''}
      </header>`;
    }
    const assistantStages=[
      ['waiting','待处理','task'],
      ['running','进行中','late'],
      ['finished','已提交与完成','done']
    ];
    const assistantDueFormat=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    function assistantDueLabel(value){
      if(!value)return '';
      const input=value.replace(' ','T');
      const date=new Date(/(?:Z|[+-]\d\d:\d\d)$/.test(input)?input:input+'+08:00');
      if(!Number.isFinite(date.getTime()))return '';
      const parts=Object.fromEntries(assistantDueFormat.formatToParts(date).map(part=>[part.type,part.value]));
      return parts.month+'-'+parts.day+' '+parts.hour+':'+parts.minute;
    }
    function assistantTaskStage(task){
      if(['待验收','已完成'].includes(task.state))return 'finished';
      if(task.status==='已退回'||task.state==='待开始')return 'waiting';
      if(task.state==='进行中')return 'running';
      return '';
    }
    function assistantTaskState(task){
      if(task.status==='已退回')return badge('需修改','orange');
      if(task.state==='待验收')return badge('成果已提交','blue');
      return status(task.state);
    }
    function canEditDaily(daily){
      return Boolean(daily?.submittedAt)&&daily.date===data.today&&String(daily.personId)===String(data.me.id)&&can('reports','edit');
    }
    function editDailyButton(daily){
      return btn('修改日报','editDaily','primary',`data-id="${esc(daily.date)}"`);
    }
    function draftSaves(daily){
      if(!daily)return [];
      return [...(daily.history||[]),daily].filter(version=>!version.submittedAt&&(version.updatedAt||version.createdAt)).reverse();
    }
    function draftSaveHistory(daily){
      const saves=draftSaves(daily);
      if(!saves.length)return '';
      const last=saves[0].updatedAt||saves[0].createdAt;
      return `<details class="wc-draft-saves"><summary>草稿保存记录（${saves.length}） <span class="wc-small">最近 ${esc(when(last))}</span></summary>
        <ol>${saves.map(version=>{
          const savedAt=version.updatedAt||version.createdAt;
          return `<li><time datetime="${esc(savedAt)}">${esc(when(savedAt))}</time>${version.revision?` <span class="wc-small">版本 ${esc(version.revision)}</span>`:''}</li>`;
        }).join('')}</ol></details>`;
    }
    function assistantDaily(){
      const daily=data.currentDaily;
      const person=data.people.find(p=>p.id===data.me.id);
      const required=person?.required||person?.reportStatus==='未提交';
      let label='无需提交',tone='',detail=person?.reportReason||'所选日期没有日报要求';
      let action=btn('写日报','writeDaily');
      if(daily?.submittedAt){
        label='已提交';tone='green';
        detail='提交于 '+when(daily.submittedAt);
        action=btn('查看日报','daily','',`data-id="${esc(daily.id)}"`)+(canEditDaily(daily)?editDailyButton(daily):'');
      }else if(daily||required){
        label=daily?'有草稿':'待提交';tone='orange';
        const savedAt=daily?.updatedAt||daily?.createdAt;
        detail=savedAt?'草稿保存于 '+when(savedAt):required&&data.settings.deadline?'截止 '+data.settings.deadline:'请填写所选日期的日报';
        action=btn(daily?'继续填写':'写日报','writeDaily','primary');
      }
      return `<section class="wc-assistant-daily" aria-label="我的日报">
        ${overviewIcon('daily')}<div><h2>我的日报</h2><small>${esc(data.to)} · ${esc(detail)}</small></div>
        ${badge(label,tone)}<div class="wc-actions">${action}${link('历史日报','dailyHistory',data.me.id)}</div>
      </section>`;
    }
    function assistantRecords(){
      const rows=data.works.filter(w=>w.personId===data.me.id)
        .sort((a,b)=>b.date.localeCompare(a.date)||String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
      return `<section class="wc-assistant-panel wc-assistant-records">
        <header><h2>自主工作记录 <small>${rows.length} 项</small></h2>${link('查看全部','assistantRecords','')}</header>
        ${rows.length?`<ul>${rows.slice(0,3).map(w=>`<li>
          <div>${link(w.title,'work',w.id)}${w.shopName?`<small>${esc(w.shopName)}</small>`:''}</div>
          <time datetime="${esc(w.date)}">${esc(w.date.slice(5))}</time>
        </li>`).join('')}</ul>`:'<div class="wc-assistant-empty">当前日期范围内暂无工作记录</div>'}
      </section>`;
    }
    function assistantTaskRow(task){
      const stage=assistantTaskStage(task);
      const due=assistantDueLabel(task.due_at);
      const belongsToMe=task.assignee===data.me.id;
      const action=[task.shop_name,belongsToMe?'':'协作任务',stage==='finished'?'':due?'截止 '+due:'未设截止'].filter(Boolean).join(' · ');
      const needsAttention=task.overdue&&stage!=='finished';
      return `<li class="wc-assistant-task${needsAttention?' is-overdue':''}">
        <div class="wc-assistant-task-content">
          ${link(task.title,'task',task.id)}
          ${action?`<small>${esc(action)}</small>`:''}
          ${stage==='running'?`<div class="wc-assistant-progress">${progress(task.progress||0,taskProgress(task))}</div>`:''}
        </div>
        <div class="wc-assistant-task-status">${needsAttention?badge('已逾期','red'):''}${assistantTaskState(task)}</div>
      </li>`;
    }
    function assistantOverviewPage(navigation){
      const own=tasksForMode('all',true);
      const grouped=Object.fromEntries(assistantStages.map(([key])=>[key,own.filter(t=>assistantTaskStage(t)===key)]));
      const unfinished=[...grouped.waiting,...grouped.running].sort((a,b)=>
        Number(Boolean(b.overdue))-Number(Boolean(a.overdue))||Number(b.status==='已退回')-Number(a.status==='已退回')||
        String(a.due_at||'9999').localeCompare(String(b.due_at||'9999')));
      const daily=can('reports')?assistantDaily():'';
      const records=can('records')||can('reports')?assistantRecords():'';
      const focus=`<div class="wc-assistant-focus">
        <section class="wc-assistant-panel wc-assistant-priorities">
          <header><h2>优先处理 <small>${unfinished.length} 项</small></h2>${link('查看我的任务','assistantTasks','all')}</header>
          ${unfinished.length?`<ul>${unfinished.slice(0,5).map(assistantTaskRow).join('')}</ul>`:
            `<div class="wc-assistant-empty">${overviewIcon('done')}<div><strong>暂无待处理任务</strong><small>待开始和进行中的任务会显示在这里。</small></div></div>`}
        </section>
        <div class="wc-assistant-side">${daily}${records}</div>
      </div>`;
      const metrics=`<div class="wc-assistant-summary" aria-label="个人任务概况">
        ${[['waiting','待处理','task',grouped.waiting.length],['running','进行中','late',grouped.running.length],
          ['overdue','已逾期','late',unfinished.filter(t=>t.overdue).length],['finished','已提交与完成','done',grouped.finished.length]].map(([key,label,icon,count])=>
          `<div class="wc-assistant-metric wc-assistant-metric-${key}">
            <div>${can('tasks')?link(label,'assistantTasks',key):`<span>${label}</span>`}<strong>${count}<small>项</small></strong></div>${overviewIcon(icon)}
          </div>`).join('')}
      </div>`;
      return `<div class="wc-dashboard wc-compact-dashboard wc-assistant-page">
        ${workIntro('处理个人待办并提交日报。',`${workDate()}<div class="wc-compact-scope">个人视角</div>`)}
        ${navigation}<div class="wc-dash-control-row wc-overview-tools">${toolbar(true)}${btn('刷新','refresh')}</div>
        ${metrics}${focus}
      </div>`;
    }
    function overview(navigation){
      if(isAssistant())return assistantOverviewPage(navigation());
      const summary=can('overview'),statistics=can('statistics'),management=canOpenManagement();
      const views=[
        ['management','管理跟进',management],['analysis','数据分析',statistics]
      ];
      const tools=views.filter(([, ,visible])=>visible).map(([id,label])=>compactLink(label,id)).join('');
      const selectedTeam=data.options.people.find(p=>p.teamId===filters.team)?.teamName;
      const selectedBoard=data.options.boards.find(b=>b.id===filters.board)?.name;
      const scope=[selectedBoard,selectedTeam].filter(Boolean).join(' / ');
      const filtered=Object.entries(filters).some(([key,value])=>key!=='from'&&key!=='to'&&value);
      const scopeLabel=scope||(filtered?'当前筛选范围':data.me.role==='总监'?'公司管理':data.me.role==='经理'?data.me.name+'组':'当前可见范围');
      const groups=overviewGroups();
      const taskTabs=overviewTaskTabs();
      const controls=`<div class="wc-mgmt-controls">
        ${tools?`<div class="wc-mgmt-tools">${tools}</div>`:''}
        <div class="wc-mgmt-tools">${toolbar()}${statistics&&can('export')?btn('导出','export'):''}${btn('刷新','refresh')}</div>
      </div>`;
      return `<div class="wc-dashboard wc-compact-dashboard wc-management-overview">
        ${workIntro('查看待处理任务、日报提交、工作计划和人员分布。',`${workDate()}
          <div class="wc-compact-scope">当前视角 <strong>${esc(scopeLabel)}</strong>${filtered?link('清除筛选','dashboardScope',''):''}</div>`)}
        ${navigation(controls)}
        ${summary?dashboardSummary(data.counts,taskTabs):''}
        <div class="wc-management-panels">
          ${overviewFollowing(taskTabs)}
          ${overviewReports(data.counts,groups)}
          ${loadPlanner?overviewPanel('计划情况','plan',`<div data-overview-plan>${planPanelContent()}</div>`,link('查看计划','openOverviewPlans',''),'wc-panel-plans'):''}
          ${overviewPeople(groups)}
        </div>
      </div>`;
    }
    function tasksForMode(filter=mode,ignoreSearch=false){
      let rows=data.tasks;
      if(isAssistant()){
        rows=rows.filter(t=>taskReceivedBy(t,data.me.id));
        if(assistantStages.some(([key])=>key===filter))rows=rows.filter(t=>assistantTaskStage(t)===filter);
        if(filter==='overdue')rows=rows.filter(t=>t.overdue&&['waiting','running'].includes(assistantTaskStage(t)));
      }
      if(taskView==='acceptance'){
        rows=rows.filter(t=>filter==='processed'
          ?(t.events||[]).some(e=>e.actor===data.me.id&&['检查通过','退回修改'].includes(e.action))
          :t.state==='待验收'&&(filter==='all'||t.reviewer===data.me.id));
      }else if(filter==='mine')rows=rows.filter(t=>taskReceivedBy(t,data.me.id));
      else if(filter==='published')rows=rows.filter(t=>t.publisher===data.me.id);
      else if(filter==='overdue')rows=rows.filter(t=>t.overdue);
      else if(filter==='completed')rows=rows.filter(t=>t.state==='已完成');
      else if(filter==='pending')rows=rows.filter(t=>t.state==='待验收');
      const query=ignoreSearch?'':search.toLowerCase();
      return query?rows.filter(t=>[t.title,t.batch_id||t.id,ownerNames(t),t.publisherName,t.shop_name,t.description,t.criteria].join(' ').toLowerCase().includes(query)):rows;
    }
    function taskListButton(label,id,className){
      return `<button type="button" class="wc-task-open ${className}" data-action="task" data-id="${esc(id)}" title="查看任务详情"><span>${esc(label)}</span></button>`;
    }
    function taskTable(rows,presentation){
      return table(['负责人','优先级','任务','任务编号','任务说明','发布时间','截止时间','进度','状态','实际发布人','归属团队','操作'],rows.map(t=>{
        const subtitle=[t.parent_id?'子任务':'',t.shop_name].filter(Boolean).join(' · ');
        const names=owners(t).map(person=>person.name).filter(Boolean);
        const assignees=names.map((name,index)=>`<span>${esc(name)}${index<names.length-1?'、':''}</span>`).join('<wbr>');
        const number=String(t.batch_id||t.id||'');
        const shortNumber=number.replace(/^([\da-f]{8}-[\da-f]{4})-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i,'$1');
        return [
          `<div class="wc-task-assignees" title="${esc(names.join('、'))}">${assignees||'—'}</div>`,
          taskPriorityBadge(t.priority),
          `${taskListButton(t.title,t.id,'wc-task-list-title')}${subtitle?`<div class="wc-small">${esc(subtitle)}</div>`:''}`,
          `<span title="${esc(number)}">${esc(shortNumber||'—')}</span>`,
          taskListPreview(t),
          taskTimeCell(taskPublishedAt(t)),
          taskTimeCell(t.due_at),
          progress(t.progress||0,taskProgress(t)),
          `<div class="wc-badges">${t.batch?badge('个人 · '+t.state):status(t.state)}${t.overdue?badge('已逾期','red'):''}${t.returned?badge('已退回','orange'):''}${t.blocked?badge('有阻碍','red'):''}${t.delayed?badge('已延期','purple'):''}</div>${t.batch?`<div class="wc-small">批次 · ${esc(t.batch.state)} · 已交 ${t.batch.submitted}/${t.batch.total}</div>`:''}`,
          `<div>${esc(t.publisherName)}</div><div class="wc-small">${esc(t.source||'历史任务')}</div>`,
          esc(taskTeamOption(t)[1]),
          taskListButton('查看详情',t.id,'wc-task-list-action')
        ];
      }),false,'wc-task-table',presentation);
    }
    const taskShortcuts = [
      ['all', '全部可见', 'task'],
      ['published', '我发布的任务', 'daily'],
      ['mine', '我收到的任务', 'received'],
      ['overdue', '已逾期', 'late'],
      ['completed', '已完成', 'done']
    ];
    const taskShortcutStorageKey = () => 'xm.work.task-shortcut-order.' + data.me.id;
    let taskShortcutOrder;
    let taskShortcutDrag = null;
    let suppressTaskShortcutClick = false;
    const taskColumnSelections = { assignee: null, priority: null, status: null, publisher: null, team: null };
    const taskPeriods = [['today', '今天'], ['week', '近7天'], ['yesterday', '昨天'], ['30days', '近30天'], ['month', '本月'], ['lastmonth', '上月'], ['custom', '自定义日期']];

    function taskPeriodRange(period) {
      const today = data.today;
      if (period === 'week') return [daysBefore(today, 6), today];
      if (period === 'yesterday') return Array(2).fill(daysBefore(today, 1));
      if (period === '30days') return [daysBefore(today, 29), today];
      if (period === 'month') return [today.slice(0, 7) + '-01', today];
      if (period === 'lastmonth') {
        const end = daysBefore(today.slice(0, 7) + '-01', 1);
        return [end.slice(0, 7) + '-01', end];
      }
      return [today, today];
    }

    function currentTaskPeriod() {
      return taskPeriods.slice(0, -1).find(([key]) => {
        const [from, to] = taskPeriodRange(key);
        return from === filters.from && to === filters.to;
      })?.[0] || 'custom';
    }

    function optionsMarkup(options, current) {
      return options.map(([value, label]) => `<option value="${esc(value)}"${value === current ? ' selected' : ''}>${esc(label)}</option>`).join('');
    }

    function readTaskShortcutOrder() {
      const defaults = taskShortcuts.map(([key]) => key);
      try {
        const stored = JSON.parse(localStorage.getItem(taskShortcutStorageKey()));
        if (Array.isArray(stored)) return [...new Set([...stored.filter(key => defaults.includes(key)), ...defaults])];
      } catch { /* Keep the default order if browser storage is unavailable. */ }
      return defaults;
    }

    function taskShortcutCards() {
      taskShortcutOrder ||= readTaskShortcutOrder();
      return `<div class="wc-task-metrics wc-task-ui-shortcuts" role="group" aria-label="任务快捷卡片" aria-description="可拖动排序，也可按住 Shift 并按左右方向键排序">
        <span class="wc-task-ui-shortcut-announcement" role="status"></span>
        ${taskShortcutOrder.map(key => {
          const [, label, icon] = taskShortcuts.find(([id]) => id === key);
          return `<button type="button" class="wc-task-metric" data-task-shortcut="${key}" aria-pressed="${key === mode}" aria-keyshortcuts="Shift+ArrowLeft Shift+ArrowRight">
            <span class="wc-task-metric-value"><span>${label}</span><strong>${filteredTaskRows(key, true).length}</strong></span>${overviewIcon(icon)}
            <span class="wc-task-ui-card-grip" aria-hidden="true" title="拖动排序">${taskControlIcon('grip')}</span>
          </button>`;
        }).join('')}
      </div>`;
    }

    function moveTaskShortcut(source, target) {
      if (!target || target === source || !source.isConnected || source.parentElement !== target.parentElement) return;
      const group = source.parentElement;
      const key = source.dataset.taskShortcut;
      const from = taskShortcutOrder.indexOf(key);
      const to = taskShortcutOrder.indexOf(target.dataset.taskShortcut);
      group.insertBefore(source, from < to ? target.nextElementSibling : target);
      taskShortcutOrder.splice(from, 1);
      taskShortcutOrder.splice(to, 0, key);
      try {
        localStorage.setItem(taskShortcutStorageKey(), JSON.stringify(taskShortcutOrder));
      } catch { /* The order still applies to this page. */ }
      source.focus({ preventScroll: true });
      const [, label] = taskShortcuts.find(([id]) => id === key);
      group.querySelector('.wc-task-ui-shortcut-announcement').textContent = `${label}已移到第 ${to + 1} 位`;
    }

    function finishTaskShortcutDrag(commit) {
      if (!taskShortcutDrag) return;
      const { source, target, moved, pointerId } = taskShortcutDrag;
      taskShortcutDrag = null;
      if (!moved) return;
      suppressTaskShortcutClick = true;
      source.classList.remove('wc-task-ui-card-dragging');
      source.parentElement?.classList.remove('wc-task-ui-shortcuts-dragging');
      target?.classList.remove('wc-task-ui-drop-before', 'wc-task-ui-drop-after');
      if (source.hasPointerCapture(pointerId)) source.releasePointerCapture(pointerId);
      if (commit) moveTaskShortcut(source, target);
    }

    function taskStatusLabels(task) {
      return [task.state, task.overdue && '已逾期', task.returned && '已退回', task.blocked && '有阻碍', task.delayed && '已延期'].filter(Boolean);
    }

    function taskPublisherOption(task) {
      const label = task.publisherName || '未记录';
      return [task.publisher == null || task.publisher === '' ? `name:${label}` : `id:${task.publisher}`, label];
    }

    function taskAssigneeOptions(task) {
      return owners(task).filter(person => person.name).map(person => [
        person.id ? `id:${person.id}` : `name:${person.name}`, person.name
      ]);
    }

    function taskTeamOption(task) {
      const label = task.team_name || '团队待确认';
      return [task.team_id ? `id:${task.team_id}` : `name:${label}`, label];
    }

    function filteredTaskRows(filter = mode, ignoreSearch = false) {
      const { assignee, priority, status, publisher, team } = taskColumnSelections;
      return tasksForMode(filter, ignoreSearch).filter(task =>
        (!assignee || taskAssigneeOptions(task).some(([value]) => value === assignee.value)) &&
        (!priority || taskPriorityLabel(task.priority) === priority.value) &&
        (!status || taskStatusLabels(task).includes(status.value)) &&
        (!publisher || taskPublisherOption(task)[0] === publisher.value) &&
        (!team || taskTeamOption(task)[0] === team.value)
      );
    }

    function taskColumnFilter(key, label, allLabel, options) {
      const selected = taskColumnSelections[key];
      if (selected) options.set(selected.value, selected.label);
      const value = selected?.value || '';
      const choices = optionsMarkup([['', allLabel], ...options], value);
      return `<label class="wc-task-ui-column-filter${selected ? ' is-filtered' : ''}" title="${selected ? esc(label + ' · ' + selected.label) : '筛选' + label}">
        <span class="wc-task-ui-column-filter-caption"><span>${label}</span>${taskControlIcon('funnel')}</span>
        ${selected ? `<span class="wc-task-ui-column-filter-value">${esc(selected.label)}</span>` : ''}
        <select aria-label="筛选${label}" data-task-column-filter="${key}">${choices}</select>
      </label>`;
    }

    function taskFilterHeading(label) {
      if (label === '负责人') {
        return taskColumnFilter('assignee', label, '全部负责人', new Map(data.tasks.flatMap(taskAssigneeOptions)));
      }
      if (label === '优先级') {
        return taskColumnFilter('priority', label, '全部优先级', new Map([...taskPriorityTones.keys()].map(priority => [priority, priority])));
      }
      if (label === '状态') {
        const statuses = [...new Set(data.tasks.flatMap(taskStatusLabels))];
        return taskColumnFilter('status', label, '全部状态', new Map(statuses.map(state => [state, state])));
      }
      if (label === '实际发布人') return taskColumnFilter('publisher', label, '全部发布人', new Map(data.tasks.map(taskPublisherOption)));
      if (label === '归属团队') return taskColumnFilter('team', label, '全部团队', new Map(data.tasks.map(taskTeamOption)));
      return esc(label);
    }

    function taskFilterMenu({ includeDate = false, dateOnly = false } = {}) {
      const current = currentTaskPeriod();
      const periodLabel = current === 'custom' ? [filters.from, filters.to].join(' 至 ') : taskPeriods.find(([key]) => key === current)[1];
      const fields = dateOnly ? [] : workFilterFields();
      const count = fields.filter(([, key]) => filters[key]).length;
      const date = includeDate ? `<label class="wc-field"><span>工作日期</span><select name="taskPeriod" data-task-list-period>${optionsMarkup(taskPeriods, current)}</select></label>
        <div class="wc-task-ui-date-fields" ${current === 'custom' ? '' : 'hidden'}>
          <label class="wc-field"><span>开始日期</span><input name="from" type="date" value="${esc(filters.from)}" required></label>
          <label class="wc-field"><span>结束日期</span><input name="to" type="date" value="${esc(filters.to)}" required></label>
        </div>` : '';
      const org = dateOnly ? '' : `<div class="wc-task-ui-filter-grid">${fields.map(([label, key, options, blank]) => select(label, key, options, filters[key], blank)).join('')}</div>`;
      const review = !dateOnly && can('acceptance') ? btn('任务验收', 'taskView', 'wc-task-review-link', 'data-id="acceptance"') : '';
      return `<details class="wc-task-ui-popover">
        <summary class="wc-task-ui-control">${dateOnly ? taskControlIcon('calendar') + '<span>' + esc(periodLabel) + '</span>' : taskControlIcon('filter') + '<span>筛选</span>' + (count ? '<span class="wc-task-ui-count">' + count + '</span>' : '')}${taskControlIcon('chevron')}</summary>
        <form class="wc-task-ui-filter-panel" data-task-list-filter>
          ${date}${org}
          <div class="wc-task-ui-filter-actions">${review}${dateOnly ? '' : '<button type="button" class="wc-btn" data-task-reset-filters>重置</button>'}<button type="submit" class="wc-btn primary">应用${dateOnly ? '日期' : '筛选'}</button></div>
        </form>
      </details>`;
    }

    function taskControlIcon(name) {
      const paths = {
        calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18"/>',
        filter: '<path d="M4 7h16M7 12h10m-7 5h4"/>',
        funnel: '<path d="M3 5h18l-7 8v5l-4 2v-7Z"/>',
        grip: '<path stroke-width="3" d="M9 5h.01m5.99 0h.01M9 12h.01m5.99 0h.01M9 19h.01m5.99 0h.01"/>',
        search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/>',
        chevron: '<path d="m7 10 5 5 5-5"/>',
        close: '<path d="m7 7 10 10M17 7 7 17"/>'
      };
      return `<svg class="wc-task-ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
    }

    function taskListSearch() {
      return `<form class="wc-task-ui-search" role="search" data-task-list-search>
        ${taskControlIcon('search')}<input name="search" type="search" aria-label="搜索任务" placeholder="搜索任务、编号、人员或店铺" value="${esc(search)}">
        <button type="button" data-task-clear-search aria-label="清除搜索" ${search ? '' : 'hidden'}>${taskControlIcon('close')}</button>
      </form>`;
    }

    function taskListResults() {
      const rows = newestPublishedFirst(filteredTaskRows());
      const size = 12;
      const max = Math.max(1, Math.ceil(rows.length / size));
      page = Math.min(page, max);
      const emptyTitle = search ? '没有找到匹配的任务' : '当前筛选下暂无任务';
      const emptyMessage = empty(emptyTitle, search ? '可以换个关键词试试。' : '可以调整筛选条件查看其他任务。');
      const tableMarkup = taskTable(rows.slice((page - 1) * size, page * size), { heading: taskFilterHeading, emptyMessage });
      return `${tableMarkup}<div class="wc-foot wc-task-ui-results-foot"><span role="status" aria-live="polite">共 ${rows.length} 项任务${max > 1 ? ` · 第 ${page} / ${max} 页` : ''}</span>
        ${max > 1 ? `<div class="wc-actions">${btn('上一页', 'prev', '', page === 1 ? 'disabled' : '')}${btn('下一页', 'next', '', page === max ? 'disabled' : '')}</div>` : ''}
      </div>`;
    }

    function taskWorkspace() {
      const title = taskShortcuts.find(([key]) => key === mode && (key === 'mine' || key === 'published'))?.[1] || '任务清单';
      const controls = `<div class="wc-task-controls">${taskListSearch()}${taskFilterMenu({ includeDate: true, dateOnly: true })}${taskFilterMenu()}</div>`;
      return taskShortcutCards() + compactCard(title, `<div data-task-list-results>${taskListResults()}</div>`, controls, 'wc-work-sheet wc-task-sheet wc-task-workspace');
    }

    root.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      suppressTaskShortcutClick = false;
      const source = event.target.closest('[data-task-shortcut]');
      if (!source || (event.pointerType === 'touch' && !event.target.closest('.wc-task-ui-card-grip'))) return;
      taskShortcutDrag = { source, target: null, pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    }, { signal: abort.signal });

    document.addEventListener('pointermove', event => {
      const drag = taskShortcutDrag;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const { source } = drag;
      if (!source.isConnected) {
        finishTaskShortcutDrag(false);
        return;
      }
      if (!drag.moved) {
        if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 7) return;
        drag.moved = true;
        source.setPointerCapture(event.pointerId);
        source.classList.add('wc-task-ui-card-dragging');
        source.parentElement.classList.add('wc-task-ui-shortcuts-dragging');
      }
      const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-task-shortcut]');
      const target = hit && hit !== source && hit.parentElement === source.parentElement ? hit : null;
      if (drag.target === target) return;
      drag.target?.classList.remove('wc-task-ui-drop-before', 'wc-task-ui-drop-after');
      drag.target = target;
      if (target) {
        const from = taskShortcutOrder.indexOf(source.dataset.taskShortcut);
        const to = taskShortcutOrder.indexOf(target.dataset.taskShortcut);
        target.classList.add(from < to ? 'wc-task-ui-drop-after' : 'wc-task-ui-drop-before');
      }
    }, { signal: abort.signal });

    document.addEventListener('pointerup', event => {
      if (event.pointerId === taskShortcutDrag?.pointerId) finishTaskShortcutDrag(true);
    }, { signal: abort.signal });

    document.addEventListener('pointercancel', event => {
      if (event.pointerId === taskShortcutDrag?.pointerId) finishTaskShortcutDrag(false);
    }, { signal: abort.signal });

    root.addEventListener('click', event => {
      const queue = event.target.closest('[data-task-shortcut]');
      if (queue) {
        if (suppressTaskShortcutClick && event.detail !== 0) {
          suppressTaskShortcutClick = false;
          event.preventDefault();
          return;
        }
        const next = queue.dataset.taskShortcut;
        mode = next;
        page = 1;
        paint();
        root.querySelector(`[data-task-shortcut="${next}"]`)?.focus({ preventScroll: true });
      }
      if (event.target.closest('[data-task-clear-search]')) {
        const input = root.querySelector('[data-task-list-search] input');
        input.value = '';
        input.focus();
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (event.target.closest('[data-task-reset-filters]')) {
        const form = event.target.closest('form');
        form.querySelectorAll('select').forEach(select => select.selectedIndex = 0);
        form.querySelector('[data-task-list-period]')?.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }, { signal: abort.signal });

    root.addEventListener('input', event => {
      if (!event.target.matches('[data-task-list-search] input') || event.isComposing) return;
      search = event.target.value.trim();
      page = 1;
      root.querySelector('[data-task-list-results]').innerHTML = taskListResults();
      root.querySelector('[data-task-clear-search]').hidden = !event.target.value;
    }, { signal: abort.signal });

    root.addEventListener('compositionend', event => {
      if (event.target.matches('[data-task-list-search] input')) event.target.dispatchEvent(new Event('input', { bubbles: true }));
    }, { signal: abort.signal });

    root.addEventListener('change', event => {
      const select = event.target;
      if (select.matches('[data-task-column-filter]')) {
        const key = select.dataset.taskColumnFilter;
        taskColumnSelections[key] = select.value ? { value: select.value, label: select.selectedOptions[0].textContent } : null;
        const scrollLeft = select.closest('.wc-table-wrap').scrollLeft;
        page = 1;
        paint();
        const nextSelect = root.querySelector(`[data-task-column-filter="${key}"]`);
        nextSelect.closest('.wc-table-wrap').scrollLeft = scrollLeft;
        nextSelect.focus({ preventScroll: true });
        return;
      }
      if (select.matches('[data-task-list-period]')) {
        const form = select.form;
        const [from, to] = select.value === 'custom' ? [filters.from, filters.to] : taskPeriodRange(select.value);
        form.elements.from.value = from;
        form.elements.to.value = to;
        form.elements.to.setCustomValidity('');
        form.querySelector('.wc-task-ui-date-fields').hidden = select.value !== 'custom';
        return;
      }
      if (select.type === 'date' && select.form?.matches('[data-task-list-filter]')) select.form.elements.to.setCustomValidity('');
    }, { signal: abort.signal });

    root.addEventListener('submit', async event => {
      const form = event.target;
      if (form.matches('[data-task-list-search]')) event.preventDefault();
      if (!form.matches('[data-task-list-filter]')) return;
      event.preventDefault();
      const values = new FormData(form);
      if (values.has('from') && values.get('from') > values.get('to')) {
        form.elements.to.setCustomValidity('结束日期不能早于开始日期');
        form.elements.to.reportValidity();
        return;
      }
      for (const key of Object.keys(filters)) if (values.has(key)) filters[key] = values.get(key);
      const dateOnly = values.has('from') && !values.has('board');
      page = 1;
      await reload();
      const menus = root.querySelectorAll('.wc-task-ui-popover summary');
      menus[dateOnly ? 0 : menus.length - 1]?.focus({ preventScroll: true });
    }, { signal: abort.signal });

    document.addEventListener('click', event => {
      root.querySelectorAll('.wc-task-ui-popover[open]').forEach(menu => { if (!menu.contains(event.target)) menu.open = false; });
    }, { signal: abort.signal });

    root.addEventListener('keydown', event => {
      const source = event.target.closest('[data-task-shortcut]');
      if (source && event.shiftKey && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
        event.preventDefault();
        const target = event.key === 'ArrowLeft' ? source.previousElementSibling : source.nextElementSibling;
        if (target?.matches('[data-task-shortcut]')) moveTaskShortcut(source, target);
        return;
      }
      if (event.key !== 'Escape') return;
      finishTaskShortcutDrag(false);
      const menu = event.target.closest('.wc-task-ui-popover[open]');
      if (!menu) return;
      menu.open = false;
      menu.querySelector('summary').focus();
    }, { signal: abort.signal });

    const usesTaskWorkspace=()=>taskView==='list'&&!isAssistant()&&can('tasks');
    function tasks(){
      if (usesTaskWorkspace()) return taskWorkspace();
      const acceptance=taskView==='acceptance';
      const modes=acceptance?[['all','待验收','review'],['review','由我验收','task'],['processed','我已处理','done']]
        :[['all','全部任务','task'],...assistantStages.map(([key,label,icon])=>[key,label,icon]),['overdue','已逾期','late']];
      const matchingRows=tasksForMode();
      const rows=acceptance?matchingRows:newestPublishedFirst(matchingRows),size=12,max=Math.max(1,Math.ceil(rows.length/size));
      page=Math.min(page,max);
      const views=isAssistant()?'':`<nav class="wc-subtabs" aria-label="任务管理导航">${[['list','任务列表','tasks'],['acceptance','任务验收','acceptance']].filter(([, ,feature])=>can(feature)).map(([key,label])=>`
        <button type="button" class="${taskView===key?'active':''}" data-action="taskView" data-id="${key}" aria-current="${taskView===key?'page':'false'}">${label}${key==='acceptance'&&data.counts.pending?' '+data.counts.pending:''}</button>`).join('')}</nav>`;
      const metrics=`<div class="wc-task-metrics" role="group" aria-label="${acceptance?'验收状态筛选':'任务状态筛选'}">${modes.map(([key,label,icon])=>`
        <button type="button" class="wc-task-metric" data-action="mode" data-id="${key}" aria-pressed="${mode===key}">
          <span class="wc-task-metric-value"><span>${label}</span><strong>${key===mode?rows.length:tasksForMode(key).length}</strong></span>${overviewIcon(icon)}
        </button>`).join('')}</div>`;
      return `${metrics}${compactCard(acceptance?'验收清单':'任务清单',`
        <div class="wc-task-tools">
          <form data-form="search" class="wc-toolbar">
            <input class="wc-search" name="search" aria-label="搜索任务" placeholder="搜索任务、编号、人员或店铺" value="${esc(search)}">
            <button class="wc-btn" type="submit">搜索</button>
          </form>
        </div>
        ${taskTable(rows.slice((page-1)*size,page*size))}
        <div class="wc-foot"><span>第 ${page} / ${max} 页，共 ${rows.length} 项</span><div class="wc-actions">${btn('上一页','prev','',page===1?'disabled':'')}${btn('下一页','next','',page===max?'disabled':'')}</div></div>`,
        views,'wc-work-sheet wc-task-sheet')}`;
    }
    function timeline(rows){return rows.length?`<div class="wc-timeline">${rows.slice(0,100).map(e=>`<div class="wc-event"><div class="wc-small">${esc(when(e.at))} · ${esc(e.actor||'')}</div><b>${esc(e.action)}</b> ${e.taskId?link(e.title,'task',e.taskId):esc(e.title)}${e.note?`<p class="wc-muted">${esc(e.note)}</p>`:''}</div>`).join('')}</div>`:empty('这段时间暂无工作记录','系统操作会自动记录到时间线。');}
    function departmentTable(centerMetrics=false){return table(['组织板块','在职人员','独立任务 / 子任务','已验收完成','待验收','当前逾期','日报 已交 / 应交'],(data.departments||[]).map(d=>[link(d.name,'board',d.id),d.members,d.metrics.roots+' / '+d.metrics.children,d.metrics.completedEvents,d.metrics.pending,d.metrics.overdue,d.reported+' / '+d.should]),centerMetrics);}
    function managementCards(hasExecutionTable) {
      const managers=(data.managers||[]).map(m=>[link(m.name,'person',m.id),m.members,m.teams,m.published,m.directorPublished,m.metrics.completedEvents,m.metrics.pending,m.metrics.overdue]);
      const teamHeaders=['管理团队 / 部门','负责人主动发布','总监发布','经理发布','运营发布','本期验收操作','通过','及时验收率'];
      const teamRows=data.teams.map(t=>[
        link(t.name,'team',t.id),t.selfPublished,t.directorPublished,t.managerPublished,t.operatorPublished,t.reviewed,t.accepted,percent(t.timelyReviewRate),
        ...(!hasExecutionTable?[t.metrics.overdue]:[]),`${t.issues} / ${t.resolved}`,percent(t.issueResolutionRate),t.training,status(t.dailyStatus)
      ]);
      const managementHeaders=[...teamHeaders,...(!hasExecutionTable?['逾期']:[]),'问题 / 已解决','问题解决率','培养记录','管理日结'];
      return `
        ${dashboardCard('经理管理范围',table(['经理','管理人数','主管 / 储备团队','本人发布','总监直派','已验收完成','待验收','逾期'],managers,true))}
        ${dashboardCard('团队管理情况',`<p class="wc-dash-table-note">实际发布人和团队归属分别记录，上级直派不会计入下级主动发布。</p>${table(managementHeaders,teamRows,true)}`)}
        ${dashboardCard('管理范围内的问题',issueTable(data.issues),btn('登记问题','newIssue'))}
        ${dashboardCard('管理人员日结',dailyTable(data.dailies.filter(r=>['经理','主管'].includes(r.role))))}
      `;
    }
    function dailyTable(rows){return table(['工作日期','员工','团队','状态','提交时间','版本','操作'],rows.map(r=>[esc(r.date),esc(r.personName),esc(r.teamName),status(r.submittedAt?(r.late?'迟交':'已提交'):'草稿'),esc(when(r.submittedAt)),r.revision,link('查看日报','daily',r.id)]));}
    function workTable(rows){return table(['日期','员工','自主工作','店铺','成果','操作'],rows.map(w=>[esc(w.date),esc(w.personName),esc(w.title),esc(w.shopName||'—'),`<span title="${esc(w.result)}">${esc(w.result||'—')}</span>`,link('查看','work',w.id)]));}
    function reportLegacyActions(){
      return `<div class="wc-actions wc-report-legacy">${btn('原有部门填报','legacy','',`data-id="today"`)}${btn('原有待办事项','legacy','',`data-id="todo"`)}${btn('原有提交情况','legacy','',`data-id="duty"`)}</div>`;
    }
    function reports(){
      const views=isAssistant()
        ?[['daily','我的日报'],['records','自主工作记录']]
        :[['submission','日报提交情况'],['daily','日报与团队日结'],['records','自主工作记录']];
      const selected=views.some(([id])=>id===reportView)?reportView:views[0][0];
      const navigation=`<nav class="wc-subtabs" aria-label="汇报明细导航">${views.map(([id,label])=>
        btn(label,'reportView',selected===id?'active':'',`data-id="${id}" aria-current="${selected===id?'page':'false'}"`)).join('')}</nav>`;
      const summary='<div data-work-summary><p class="wc-muted" role="status">正在读取工作汇总…</p></div>';
      if(isAssistant()){
        const rows=selected==='daily'?dailyTable(data.dailies.filter(r=>r.personId===data.me.id)):workTable(data.works.filter(w=>w.personId===data.me.id));
        const legacy=selected==='records'?reportLegacyActions():'';
        return assistantDaily()+summary+compactCard('个人汇报明细',rows+legacy,navigation,'wc-work-sheet');
      }
      const current=data.currentDaily,c=data.counts;
      const state=current?.submittedAt?'已提交':current?'草稿':'未提交';
      const personal=compactCard('我的日报',`
        <div class="wc-report-facts"><span>工作日期 <b>${esc(filters.to)}</b></span><span>关联任务 <b>${data.draft.tasks.length} 项</b></span><span>自主工作 <b>${data.draft.work.length} 项</b></span></div>
        <p class="wc-small">经理和主管日报包含管理范围日结；提交时保存当时的任务快照，修改保留版本。</p>
        <div class="wc-actions">${canEditDaily(current)?editDailyButton(current)+btn('查看日报','daily','',`data-id="${esc(current.id)}"`):btn(current&&!current.submittedAt?'继续填写':'填写日报','writeDaily','primary')}${link('历史日报','dailyHistory',data.me.id)}</div>`,
        status(state),'wc-work-sheet wc-report-self');
      const submission=compactCard('日报提交进度',`
        <div class="wc-report-totals">${[['应交',c.should],['已交',c.reported],['未交',c.missing]].map(([label,count])=>
          `<div><span>${label}</span><strong>${count??0}</strong></div>`).join('')}</div>
        <div class="wc-report-meter">${progress(c.reportRate,'提交率 '+percent(c.reportRate))}</div>`,
        overviewIcon('daily'),'wc-work-sheet wc-report-progress');
      const rows=selected==='submission'?peopleTable({showLate:false}):selected==='daily'?dailyTable(data.dailies):workTable(data.works);
      const legacy=selected==='records'?reportLegacyActions():'';
      return `<div class="wc-report-summary">${personal}${submission}</div>${summary}
        ${compactCard('汇报明细',rows+legacy,navigation,'wc-work-sheet')}`;
    }
    function issueTable(rows){return table(['问题','提出人','团队','状态','升级','操作'],rows.map(i=>[esc(i.title),esc(i.personName),esc(i.teamName),status(i.status),i.escalated?badge('上级协调','orange'):'—',link('查看处理','issue',i.id)]));}
    const overviewTrendRows=()=>overviewTrend?.source===data&&overviewTrend.rows?.length?overviewTrend.rows:data.trend||[];
    async function loadOverviewTrend(){
      if(tab!=='overview'||!root.querySelector('[data-wc-overview-chart]')||!can('statistics')||data.from!==data.to||!data.trend?.length||overviewTrend?.source===data)return;
      const to=data.to;
      const params=new URLSearchParams(Object.entries({...filters,from:daysBefore(to,6),to}).filter(([,value])=>value));
      const active={source:data,rows:null};
      const requestId=request;
      overviewTrend=active;
      try{
        const result=await api('center?'+params,undefined,'GET',readSignal());
        if(!alive||requestId!==request||overviewTrend!==active||!result.trend?.length)return;
        active.rows=result.trend;
        const section=tab==='overview'&&root.querySelector('[data-wc-overview-chart]');
        if(!section)return;
        const focus=document.activeElement;
        const focusSelector=section.contains(focus)&&(focus.dataset.mode?'[data-action="chartMode"][aria-pressed="true"]':focus.dataset.id?'.wc-trend-day[aria-pressed="true"]':'');
        section.outerHTML=chart();
        if(focusSelector)root.querySelector(focusSelector)?.focus({preventScroll:true});
      }catch{
        // Keep displaying the selected date if the historical data is unavailable.
      }
    }
    async function selectOverviewDay(date){
      if(tab!=='overview'||!can('statistics')||data.from===date&&data.to===date)return;
      const rows=overviewTrendRows();
      if(!rows.some(row=>row.date===date))return;
      filters.from=filters.to=date;
      closeDialog();
      await reload({focusDate:'[data-overview-date]'});
    }
    function chart() {
      const rows=overviewTrendRows();
      const switcher=[['line','折线图'],['bar','柱状图']].map(([mode,label])=>
        btn(label,'chartMode',chartMode===mode?'is-selected':'',`data-mode="${mode}" aria-pressed="${chartMode===mode}"`)).join('');
      const spanLabel=rows.length>1?rows[0].date.slice(5)+' 至 '+rows.at(-1).date.slice(5):'';
      const header=`<div class="wc-dash-chart-head"><div class="wc-overview-chart-title"><h2>近 7 天任务趋势</h2>${spanLabel?`<span>${spanLabel}</span>`:''}</div><div class="wc-dash-chart-tools">
        <div class="wc-dash-chart-legend"><span><i></i>新增任务</span><span><i class="completed"></i>验收完成</span></div>
        <div class="wc-dash-chart-switch">${switcher}</div></div></div>`;
      const wrap=body=>`<section class="wc-card wc-compact-card wc-overview-chart" data-wc-overview-chart>${header}${body}</section>`;
      if(!rows.length)return wrap(empty('当前范围暂无趋势数据'));
      const max=Math.max(4,Math.ceil(Math.max(...rows.map(row=>Math.max(row.created,row.completed)))/4)*4);
      const step=720/rows.length;
      const x=i=>step*(i+.5);
      const y=value=>144-value/max*144;
      const ticks=Array.from({length:5},(_,i)=>max-i*max/4);
      const selected=data.from===data.to?rows.find(row=>row.date===data.to):null;
      const description=row=>`${row.date} · 新增 ${row.created} 项 · 验收完成 ${row.completed} 项`;
      const columns=rows.length<=14;
      const labelStep=Math.max(1,Math.ceil(rows.length/7));
      const showLabel=i=>i===rows.length-1||i%labelStep===0&&i+labelStep<rows.length;
      const guides=ticks.map(value=>`<line x1="0" y1="${y(value)}" x2="720" y2="${y(value)}" class="wc-overview-chart-grid"/>`).join('');
      const bars=()=>rows.map((row,i)=>['created','completed'].map((key,j)=>{
        const value=row[key],width=Math.min(24,step*.32);
        return `<rect class="wc-dash-bar ${key}" x="${x(i)+(j?2:-width-2)}" y="${y(value)}" width="${width}" height="${144-y(value)}" rx="${Math.min(3,width/3)}"/>`;
      }).join('')).join('');
      const lines=()=>{
        const curve=key=>rows.map((row,i)=>{
          const point=`${x(i)} ${y(row[key])}`;
          if(!i)return 'M'+point;
          const mid=(x(i-1)+x(i))/2;
          return `C${mid} ${y(rows[i-1][key])},${mid} ${y(row[key])},${point}`;
        }).join(' ');
        const created=curve('created');
        return `<path class="wc-overview-chart-area" d="${created} L${x(rows.length-1)} 144 H${x(0)} Z"/>
          <path pathLength="1" class="wc-overview-chart-line created" d="${created}"/><path pathLength="1" class="wc-overview-chart-line completed" d="${curve('completed')}"/>`;
      };
      const controls=columns?`<div class="wc-trend-days" style="--wc-trend-days:${rows.length}">${rows.map((row,i)=>{
        const label=esc(description(row));
        return `<button type="button" class="wc-trend-day" data-action="chartDate" data-id="${esc(row.date)}" aria-label="${label}" aria-pressed="${row===selected}" title="${label}"><i style="--wc-point:${row.created/max*100}%" aria-hidden="true"></i><i class="completed" style="--wc-point:${row.completed/max*100}%" aria-hidden="true"></i><span aria-hidden="true">${showLabel(i)?esc(row.date.slice(5)):''}</span></button>`;
      }).join('')}</div>`:`<div class="wc-trend-wide-dates">${rows.map((row,i)=>showLabel(i)?`<span style="left:${x(i)/720*100}%">${esc(row.date.slice(5))}</span>`:'').join('')}</div>`;
      const dateSelect=columns?'':`<select data-wc-trend-select aria-label="查看指定日期的任务">${opts(rows.map(row=>({id:row.date,name:description(row)})),selected?.date,'选择日期')}</select>`;
      const period=selected?description(selected):rows[0].date+' 至 '+rows.at(-1).date;
      const summary=!rows.some(row=>row.created||row.completed)?period+' · 暂无新增或验收完成':period;
      return wrap(`<div class="wc-overview-plot">
        <div class="wc-trend-axis" aria-hidden="true">${ticks.map(value=>`<span>${value}</span>`).join('')}</div>
        <div class="wc-trend-graph"><svg aria-hidden="true" viewBox="0 0 720 144" preserveAspectRatio="none">
          <defs><linearGradient id="wc-overview-trend-fill" x2="0" y2="1"><stop stop-color="var(--wc-dash-chart-new)" stop-opacity=".19"/><stop offset="1" stop-color="var(--wc-dash-chart-new)" stop-opacity=".018"/></linearGradient></defs>
          ${guides}${chartMode==='bar'||rows.length===1?bars():lines()}
        </svg>${controls}</div>
      </div><div class="wc-trend-caption"><span>${esc(summary)}</span>${dateSelect}</div>`);
    }
    function performanceCards(c,summary,statistics) {
      const metrics=[
        ...(!summary?[['任务完成率',percent(c.completionRate),'tasks'],['日报提交率',percent(c.reportRate),'reports']]:[]),
        ['按时首次提交率',percent(c.onTimeSubmissionRate),'tasks'],
        ['按时验收完成率',percent(c.onTimeCompletionRate),'completed'],
        ...(statistics?[
          ['按时有效提交率',percent(c.validSubmissionRate),'tasks'],
          ['当前逾期率',percent(c.overdueRate),'overdue'],
          ['验收通过率',percent(c.reviewPassRate),'acceptance'],
          ['本期验收工作量',c.completedEvents,'completed']
        ]:[])
      ];
      return compactCard('执行指标',`<div class="wc-dash-rates">${metrics.map(([label,value,action])=>dashboardMetric(label,value,action)).join('')}</div>`,'','wc-overview-performance');
    }
    function analysisCards() {
      const byRole=data.options.roles.map(role=>({
        role,people:data.people.filter(p=>p.role===role),
        tasks:data.tasks.filter(t=>data.people.find(p=>p.id===t.assignee)?.role===role)
      }));
      const shopRows=data.options.shops.map(s=>({shop:s,rows:data.tasks.filter(t=>t.shop_id===s.id)})).filter(x=>x.rows.length);
      const ranked=[...data.people].sort((a,b)=>b.metrics.completedEvents-a.metrics.completedEvents||b.workCount-a.workCount).slice(0,10);
      return `
        ${dashboardCard('员工统计',peopleTable())}
        <div class="wc-dash-two">
          ${dashboardCard('岗位统计',table(['岗位','人数','承接任务','已验收完成','待验收'],byRole.map(r=>[r.role,r.people.length,r.tasks.length,r.tasks.filter(t=>t.state==='已完成').length,r.tasks.filter(t=>t.state==='待验收').length]),true))}
          ${dashboardCard('店铺统计',table(['店铺','独立任务','子任务','已验收完成'],shopRows.map(({shop,rows})=>[esc(shop.name),rows.filter(t=>!t.parent_id).length,rows.filter(t=>t.parent_id).length,rows.filter(t=>t.state==='已完成').length]),true))}
        </div>
        ${dashboardCard('工作量参考榜',table(['员工','验收完成事项','自主工作记录'],ranked.map(p=>[personCell(p),p.metrics.completedEvents,p.workCount]),true))}
        <p class="wc-small">取消任务不进入完成率。父子任务分别计数。延期保留原截止时间与修改记录。工作量仅作参考，不直接等于绩效。</p>
      `;
    }
    function reportPolicySettings(s){
      return card('日报与提醒规则',`<form data-form="policy" class="wc-form">
        ${field('日报截止时间（北京时间）','deadline','time',s.deadline)}
        ${field('验收超时提醒（小时）','reviewHours','number',s.reviewHours,false,'min="1" max="720"')}
        ${field('重点任务未更新站内提示（小时）','staleHours','number',s.staleHours,false,'min="1" max="720"')}
        ${select('允许补交','allowLate',[{id:'true',name:'允许并标记迟交'},{id:'false',name:'不允许'}],String(s.allowLate),null)}
        <fieldset class="wc-field full wc-report-roles">
          <legend>需要日报的岗位</legend>
          <div class="wc-checks">${data.options.reportPolicyRoles.map(r=>`<label><input type="checkbox" name="reportRoles" value="${esc(r)}" ${s.reportRoles.includes(r)?'checked':''}>${esc(r)}</label>`).join('')}</div>
        </fieldset>
        <div class="wc-field full"><span>填报工作日</span><div class="wc-checks">${['周日','周一','周二','周三','周四','周五','周六'].map((r,i)=>`<label><input type="checkbox" name="weekdays" value="${i}" ${s.weekdays.includes(i)?'checked':''}>${r}</label>`).join('')}</div></div>
        ${field('例外休息日（逗号分隔，YYYY-MM-DD）','restDays','text',s.restDays.join(', '),true)}
        <div class="wc-field full"><button type="submit" class="wc-btn primary">保存规则</button></div>
      </form>`);
    }
    function diaryTeamPicker(name){
      return select('选择适用团队',name,data.diarySettingsTeams.map(team=>({...team,name:team.name+'团队'})),data.diarySettingsTeamId,'全公司默认');
    }
    function stashReportTemplateDraft(){
      const form=root.querySelector('form[data-form="reportTemplates"]');
      if(!form||!can('settings','edit'))return;
      const fields=data.settings.reportFields;
      const edited=[...form.querySelectorAll('textarea')].some(input=>input.value!==(fields[input.name.slice('fields_'.length)]||[]).join('\n'));
      if(edited||form._wtInlineFiles?.().length)reportTemplateDrafts.set(form.dataset.diaryTeamId,form);
    }
    function reportTemplateSettings(s){
      const scope=esc(data.diarySettingsScope||'');
      const description=`<p class="wc-muted">按岗位设置新版日报的「当日工作补充」栏目。${scope?'适用范围 '+scope+'。':''}</p>`;
      return card('岗位日报模板',`
        ${data.diarySettingsTeams?.length?`<div class="wc-diary-team-picker wc-role-diary-team">${diaryTeamPicker('diarySettingsTeam')}${description}</div>`:description}
        <form data-form="reportTemplates" class="wc-form" data-diary-team-id="${esc(data.diarySettingsTeamId||'')}"
          data-template-revision="${data.reportTemplateRevision??s.revision??0}" data-template-source="${esc(data.reportTemplateSource||'')}">
          ${(data.reportTemplateRoles||[]).map(r=>field(r+'补充栏目（每行一个）','fields_'+r,'textarea',(s.reportFields[r]||[]).join('\n'))).join('')}
          <div class="wc-field wc-actions full"><button class="wc-btn primary" type="submit">保存日报模板</button>${scope?`<span class="wc-muted">保存范围 ${scope}</span>`:''}</div>
        </form>`);
    }
    function mountShopDiarySettings(view, previousTeamId){
      const previous=view.querySelector('[data-diary-settings-host]');
      const teamId=data.diarySettingsTeamId||'';
      const drafts=view._shopDiaryDrafts;
      if(previous._diaryFields&&JSON.stringify(previous._diaryFields)!==previous._diaryFieldsSaved){
        drafts.set(previousTeamId,previous);
      }
      const draft=drafts.get(teamId);
      drafts.delete(teamId);
      const host=draft||previous.cloneNode(false);
      previous.replaceWith(host);
      if(!draft)window.XmWorkLegacy.mountDiarySettings(host,'fields',can('settings','edit'),
        data.diarySettingsScope,teamId,view.querySelector('[name="shopDiarySettingsTeam"]'));
    }
    function settingsPage(){
      if(!data.canManage)return card('店铺日报设置',
        '<p class="wc-muted">维护自己团队在填报日报时使用的商品截图模板。</p>',
        btn('打开店铺日报设置','shopDiarySettings'));
      const s=data.settings;
      const sections=[
        ['policy','日报与提醒规则',reportPolicySettings(s)],
        ['ding','钉钉设置',dingSettings(s)],
        ['report-templates','岗位日报模板',reportTemplateSettings(s)],
        ['shop-diary','店铺日报设置',card('店铺日报设置',
          `<p class="wc-muted">设置「填写日报 → 店铺日报」里的商品与评价、活动与库存、订单处置填报项。${data.diarySettingsScope?'适用范围 '+esc(data.diarySettingsScope)+'。':''}</p>`,
          btn('打开店铺日报设置','shopDiarySettings'))],
        ['history','设置操作日志',card('设置操作日志',table(['时间','操作人','原因','详情'],(s.history||[]).slice().reverse().map((h,i)=>
          [esc(when(h.at)),esc(name(h.actor)),esc(h.reason),link('查看变更','audit',s.history.length-1-i)])))]
      ];
      return `<div class="wc-settings-layout">
        <nav class="wc-card wc-work-sheet wc-settings-nav" aria-label="设置目录"><h2>设置目录</h2>
          ${sections.map(([id,label])=>btn(label,'settingsSection','',`data-id="${id}" aria-controls="wc-settings-${id}" aria-current="${id===settingsSection?'page':'false'}"`)).join('')}
        </nav>
        <div class="wc-settings-sections">${sections.map(([id,,content])=>
          `<div id="wc-settings-${id}" data-settings-panel="${id}" tabindex="-1"${id===settingsSection?'':' hidden'}>${content}</div>`).join('')}</div>
      </div>`;
    }
    function name(id){return data.options.people.find(p=>p.id===String(id))?.name||data.options.assignees.find(p=>p.id===String(id))?.name||String(id||'—');}
    function animateOverviewMetrics(previous){
      if(window.XmChartMotion||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
      root.querySelectorAll('.wc-mgmt-kpis strong').forEach((metric,index)=>{
        const label=metric.firstChild;
        if(label?.nodeType!==Node.TEXT_NODE)return;
        const end=Number(label.data),start=previous[index]??0;
        if(!Number.isFinite(end)||end===start)return;
        label.data=start;
        let began;
        function advance(now){
          if(!metric.isConnected)return;
          began??=now;
          const progress=Math.min(1,(now-began)/310);
          label.data=Math.round(start+(end-start)*(1-(1-progress)**3));
          if(progress<1)requestAnimationFrame(advance);
        }
        requestAnimationFrame(advance);
      });
    }
    function paint({keepDialog=false}={}){
      const previousMetrics=Array.from(root.querySelectorAll('.wc-mgmt-kpis strong'),el=>Number(el.firstChild?.data)||0);
      const tabs=(data.tabs||[])
        .filter(t=>!hiddenTabs.has(t.tab)&&(t.tab==='settings'?data.canManage||data.canManageProductProofTemplates:can(t.id.slice(5)))&&(!isAssistant()||t.tab!=='acceptance'))
        .map(t=>t.tab==='acceptance'?['tasks','任务管理']:t.tab==='tasks'&&isAssistant()?['tasks','我的任务']:[t.tab,t.name])
        .filter(([id],index,rows)=>rows.findIndex(([key])=>key===id)===index);
      if(dashboardAvailable())tabs.unshift(['overview','工作总览']);
      if(data.assistantPerformance){
        const index=tabs.findIndex(([id])=>id==='settings');
        tabs.splice(index<0?tabs.length:index,0,['assistant-efficiency','助理人效']);
      }
      if(loadPlanner){
        const settingsIndex=tabs.findIndex(([id])=>id==='settings');
        tabs.splice(settingsIndex<0?tabs.length:settingsIndex,0,['plans','工作计划']);
      }
      if(!tabs.some(([id])=>id===tab))tab=tabs[0]?.[0]||'';
      if(tab==='tasks'&&(isAssistant()&&(taskView==='acceptance'||mode==='published')||!can(taskView==='acceptance'?'acceptance':'tasks'))){taskView=can('tasks')?'list':'acceptance';mode='all';page=1;}
      const tabsMarkup=tabs.map(([id,label])=>`<button data-action="tab" data-id="${id}" class="${tab===id?'active':''}" aria-current="${tab===id?'page':'false'}">${label}${tabBadgeLabels[id]?`<span class="wc-nav-count" data-wc-tab-count="${id}" hidden></span>`:''}</button>`).join('');
      const roleLabel=data.me.orgRole==='储备'?'储备':data.me.role;
      const secondaryActions=tab==='overview'&&!isAssistant()?'':btn('消息 '+(data.notices.filter(n=>!n.readAt).length+data.alerts.length),'notifications');
      const pageActions=tab==='overview'?secondaryActions:`${badge(data.me.name+' · '+roleLabel,'blue')}${secondaryActions}${isAssistant()?'':data.canPublish?btn('发布任务','publish','primary'):btn('写日报','writeDaily','primary')}`;
      const actionGroup=pageActions?`<div class="wc-actions wc-page-actions">${pageActions}</div>`:'';
      const navigation=(actions=actionGroup)=>`<div class="wc-navigation-row"><nav class="wc-nav" aria-label="工作中心导航">${tabsMarkup}</nav>${actions}</div>`;
      const body=!tab?empty('尚未开放工作功能','请在组织中心配置工作中心的功能与操作权限。')
        :tab==='overview'?overview(navigation):tab==='tasks'?tasks():tab==='reports'?reports():tab==='plans'?'<div data-work-plan-host></div>':tab==='assistant-efficiency'?'<div data-work-performance></div>':settingsPage();
      const descriptions={tasks:isAssistant()?'查看个人任务并跟进执行进度。':'跟进任务进度、验收和逾期事项。',reports:'填写日报，查看提交情况、工作汇总和自主工作记录。',settings:'配置日报规则、提醒和日报模板。',plans:'查看周计划和月计划，跟进团队的具体事项。'};
      const showFilters=tab==='tasks'&&!usesTaskWorkspace()||tab==='reports';
      const pageBody=tab==='overview'?body:`<div class="wc-dashboard wc-compact-dashboard wc-work-stack">
        ${workIntro(descriptions[tab],(tab==='tasks'||showFilters)?workDate():'')}${navigation()}
        ${showFilters?`<div class="wc-dash-control-row wc-overview-tools">${toolbar(isAssistant())}</div>`:''}
        <div class="wc-work-content">${body}</div>
      </div>`;
      const footer=tab==='plans'?'北京时间':'北京时间 · 数据来自组织、任务及工作记录';
      const footerAction=tab==='plans'?btn('刷新计划','refreshPlans'):['overview','assistant-efficiency'].includes(tab)?'':btn('刷新数据','refresh');
      const markup=`<main class="wc ${tab==='overview'?'wc-overview-page':'wc-work-page'}${tab==='plans'?' wc-plan-page':''}"><div data-wc-body>${pageBody}</div><footer class="wc-foot"><span>${footer}</span>${footerAction}</footer></main>`;
      if(dialog?.open&&(keepDialog||dialog.querySelector('form[data-form="daily"]'))){
        const page=document.createElement('template');
        page.innerHTML=markup;
        root.querySelector('main').replaceWith(page.content);
      }else root.innerHTML=markup;
      const performance=root.querySelector('[data-work-performance]');
      if(performance)import('/shared/modules/work-performance.js').then(feature=>{
        if(performance.isConnected)feature.mount(performance);
      }).catch(()=>{if(performance.isConnected)performance.textContent='助理绩效加载失败，请刷新重试。';});
      const templateForm=root.querySelector('form[data-form="reportTemplates"]');
      const teamId=data.diarySettingsTeamId||'';
      const templateDraft=templateForm&&reportTemplateDrafts.get(teamId);
      if(templateDraft&&can('settings','edit')){
        templateForm.replaceWith(templateDraft);
        reportTemplateDrafts.delete(teamId);
      }
      root.querySelectorAll('main form').forEach(form=>{
        if(form!==templateDraft)window.XmWorkRich.upgrade(form);
      });
      const summaryHost=root.querySelector('[data-work-summary]');
      if(summaryHost&&data.shopDiarySummary)window.XmWorkLegacy.loadShopDiaryUi().then(()=>{
        if(summaryHost.isConnected)window.XmWorkLegacy.mountSummary(summaryHost,data.shopDiarySummary,filters.sku,{...data.me,assistantPerformance:data.assistantPerformance},data.options.people,openSummaryDaily);
      }).catch(error=>{if(summaryHost.isConnected)summaryHost.textContent=error.message;});
      applyPermissions();
      paintTabBadges();
      if(tab==='plans')mountPlans(root.querySelector('[data-work-plan-host]'));
      if(tab==='overview')animateOverviewMetrics(previousMetrics);
      loadOverviewPlans();
    }
    function fileInput(label='其他附件（与正文图片合计最多 3 个、3 MB）'){return `<label class="wc-field full"><span>${label}</span><input type="file" name="files" multiple accept=".png,.jpg,.jpeg,.webp,.gif,.bmp,.pdf,.txt,.csv,.xls,.xlsx,.doc,.docx,.ppt,.pptx,.zip"><small class="wc-small">任务说明、验收要求中可直接粘贴图片；这里添加其他附件。</small><div data-file-previews></div></label>`;}
    function formEnd(label='保存'){return `<div class="wc-field full"><div data-form-error role="alert"></div><div class="wc-actions"><button class="wc-btn primary" type="submit">${label}</button>${btn('取消','close')}</div></div></form>`;}
    function setupFiles(form){const input=form.querySelector('[name=files]');if(!input)return;let files=[],urls=[];input._wtFiles=files;const box=form.querySelector('[data-file-previews]');function draw(){input._wtFiles=files;urls.forEach(URL.revokeObjectURL);urls=[];box.innerHTML=files.map((f,i)=>{const url=f.type.startsWith('image/')?URL.createObjectURL(f):'';if(url)urls.push(url);return `<span class="wc-inline-image">${url?`<img src="${url}" alt="${esc(f.name)}">`:esc(f.name)}<button type="button" data-remove-file="${i}" aria-label="移除${esc(f.name)}">×</button></span>`;}).join('');}function add(newFiles){if(files.length+(form._wtInlineFiles?.().length||0)+newFiles.length>3||[...files,...(form._wtInlineFiles?.()||[]),...newFiles].reduce((n,f)=>n+f.size,0)>3*1024*1024){notify('附件最多 3 个，合计 3 MB',true);return;}files.push(...newFiles);draw();}input.addEventListener('change',()=>{add([...input.files]);input.value='';});box.addEventListener('click',e=>{const b=e.target.closest('[data-remove-file]');if(b){files.splice(Number(b.dataset.removeFile),1);draw();}});form.addEventListener('paste',e=>{if(e.defaultPrevented||e.target.closest('.wt-rich-field'))return;const pasted=[...(e.clipboardData?.files||[])].filter(f=>f.type.startsWith('image/'));if(pasted.length){e.preventDefault();add(pasted);}});form._files=()=>files;dialog.addEventListener('close',()=>urls.forEach(URL.revokeObjectURL),{once:true});}
    async function publish(parent=null){
      window.XmWorkRich.style();
      const start=filters.to===data.today?new Date(Date.now()+8*3600000).toISOString().slice(0,16):data.today+'T09:00';
      modal(parent?'拆分子任务':'发布任务',`
        <div class="wc-note">${parent?'父任务：'+esc(parent.title)+'。子任务完成后，父任务仍需单独验收。':'选择多人会为每位负责人发布一条任务，分别提交和验收。'}</div>
        <form class="wc-form" data-form="publish" data-key="${crypto.randomUUID()}" data-parent="${esc(parent?.id||'')}">
          ${field('任务标题 *','title','text','',true,'required maxlength="200"')}
          ${assigneePicker(data.options.assignees)}
          ${select('验收人 *','reviewer',data.options.reviewers,data.me.id,null)}
          ${select('关联店铺','shop_id',data.options.shops,'','不关联店铺')}
          ${select('优先级','priority',['普通','高','紧急','低'],'普通',null)}
          ${field('计划开始 *','start_at','datetime-local',start,false,'required')}
          ${field('截止时间 *','due_at','datetime-local',data.today+'T18:00',false,'required')}
          <div class="wc-field full">${window.XmWorkRich.editor('任务说明','description',4000)}</div>
          <div class="wc-field full">${window.XmWorkRich.editor('验收要求','criteria',2000)}</div>
          <div class="wt-rich-message wc-field full" data-rich-message role="status"></div>
          ${fileInput()}${formEnd('发布任务')}
        </form>`);
      const form=dialog.querySelector('form');
      bindTaskPeople(form);
      setupFiles(form);
      window.XmWorkRich.bind(form);
    }
    function bindTaskPeople(form,task){
      const selected=task?owners(task):[];
      const candidates=data.options.assignees;
      const reviewerOptions=[...data.options.reviewers];
      if(task&&!reviewerOptions.some(p=>p.id===task.reviewer))reviewerOptions.push({id:task.reviewer,name:task.reviewerName});
      bindAssigneePicker(form,selected,ids=>{
        const people=ids.map(id=>candidates.find(p=>String(p.id)===id));
        const reviewer=form.elements.reviewer;
        const sameAssignment=ids.length===selected.length&&ids.every((id,i)=>id===String(selected[i].id));
        const eligible=reviewerOptions.filter(person=>!ids.includes(String(person.id))&&(
          (task&&sameAssignment&&person.id===task.reviewer)||people.every(p=>!p||p.reviewerIds.includes(person.id))));
        const possible=[reviewer.value,task?.reviewer,data.me.id].find(id=>eligible.some(p=>p.id===id));
        reviewer.innerHTML=opts(eligible,possible,'请选择验收人');
        reviewer.required=true;
        const shop=form.elements.shop_id;
        if(shop){
          const shops=data.options.shops.filter(s=>people.every(p=>p?.shops.includes(s.name)));
          shop.innerHTML=opts(shops,shop.value,'不关联店铺');
        }
      });
    }
    const taskImageMime=/^image\/(?:png|jpeg|gif|webp|bmp)$/i;
    const taskImageExtension=/\.(?:png|jpe?g|gif|webp|bmp)$/i;
    function taskFileButton(file){
      return btn(file.name||'下载附件','file','',`data-id="${esc(file.id)}"`);
    }
    function taskImage(src,label,fallback='图片暂不可用'){
      return `<figure class="wc-task-image"><button type="button" class="wc-task-image-preview" data-action="previewComposer" data-src="${esc(src)}" aria-label="放大查看 ${esc(label)}" title="点击放大"><img src="${esc(src)}" alt="${esc(label)}" loading="lazy" decoding="async"></button><span data-task-image-fallback hidden>${fallback}</span></figure>`;
    }
    function taskFileImage(file){
      const src='/api/work/tasks/file?'+new URLSearchParams({id:file.id,inline:'1'});
      return taskImage(src,file.name||'任务图片',taskFileButton(file));
    }
    function taskFiles(files){
      const images=[],attachments=[];
      for(const file of files||[]){
        const image=taskImageMime.test(file.mime)||((!file.mime||file.mime==='application/octet-stream')&&taskImageExtension.test(file.name));
        if(image)images.push(taskFileImage(file));
        else attachments.push(taskFileButton(file));
      }
      return images.join('')+(attachments.length?`<div class="wc-actions wc-task-files">${attachments.join('')}</div>`:'');
    }
    function taskComposerImages(images,taskId,field){
      return (images||[]).filter(image=>!field||image.field===field)
        .map(image=>taskImage(imageUrl(image,taskId,true),image.name||'任务图片')).join('');
    }
    function taskBody(task,field,empty='<p class="wc-small">—</p>'){
      const doc=task[field+'_doc'];
      const content=doc?.length?doc.map(node=>{
        if(node.type==='text'&&node.text)return `<div class="wc-text">${esc(node.text)}</div>`;
        if(node.type==='image')return taskFileImage((task.files||[]).find(file=>file.id===node.fileId)||{id:node.fileId});
        return '';
      }).join(''):task[field]?`<p class="wc-text">${esc(task[field])}</p>`:'';
      return content+taskComposerImages(task.composerImages,task.id,field)||empty;
    }
    function taskListPreview(task){
      const preview=['description','criteria'].map(field=>{
        const doc=task[field+'_doc'];
        const text=doc?.length
          ?doc.filter(node=>node.type==='text').map(node=>node.text).join(' ').trim()
          :String(task[field]||'').trim();
        const hasImage=doc?.some(node=>node.type==='image')
          ||task.composerImages?.some(image=>image.field===field);
        const content=[text,hasImage?'含图片':''].filter(Boolean).join(' · ');
        return field==='criteria'&&content?'验收要求：'+content:content;
      }).filter(Boolean).join(' · ');
      return taskListButton(preview||'暂无说明',task.id,'wc-task-list-description');
    }
    function taskOutcomeLinks(event){
      const links=event.changes?.links;
      if(!Array.isArray(links))return '';
      const valid=links.filter(url=>typeof url==='string'&&/^https?:\/\//i.test(url));
      return valid.length?`<ul class="wc-task-links">${valid.map(url=>`<li><a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(url)}</a></li>`).join('')}</ul>`:'';
    }
    function taskEventContent(task,event){
      return (event.note?`<p class="wc-text">${esc(event.note)}</p>`:'')+
        taskComposerImages(event.composerImages,task.id)+taskFiles(event.files)+taskOutcomeLinks(event);
    }
    function replyForm(task,event){
      if(!task.canReply||!event.id||!['更新进度','提交检查','回复进度'].includes(event.action))return '';
      return `<details class="wc-task-reply">
        <summary>回复</summary>
        <form class="wc-form" data-form="taskReply" data-id="${esc(task.id)}" data-reply-to="${esc(event.id)}" data-revision="${task.revision}">
          ${field('回复内容','note','textarea','',true,'required maxlength="2000"')}
          ${formEnd('发送回复')}
        </form>
      </details>`;
    }
    function currentTaskEvents(task){
      const events=task.events||[];
      const assignment=events.findLastIndex(event=>event.changes?.assignee&&
        (!event.changes.assignees||!event.changes.assignees.before.some(id=>event.changes.assignees.after.includes(id))));
      return events.slice(assignment+1);
    }
    function taskExecution(task,reviewActions){
      const current=currentTaskEvents(task);
      const progress=current.findLast(event=>event.action==='更新进度');
      const outcome=current.findLast(event=>event.action==='提交检查');
      const show=(label,event)=>event?`<div class="wc-task-execution"><h4>${label}</h4><div class="wc-small">${esc(when(event.at))}</div>${taskEventContent(task,event)}${replyForm(task,event)}</div>`:'';
      return card('执行内容与成果',`<div class="wc-small">执行人 · ${esc(outcome?.actor_name||progress?.actor_name||task.assigneeName)}</div>${progress||outcome?show('最近执行进度',progress)+show('提交成果',outcome):'<p class="wc-muted">暂未记录执行内容或提交成果</p>'}`,reviewActions);
    }
    function taskHistoryProgress(task){
      const events=currentTaskEvents(task);
      const publishedAt=taskPublishedAt(task);
      const executionAt=events.find(event=>['开始执行','更新进度'].includes(event.action))?.at;
      const submittedAt=task.submitted_at||events.findLast(event=>event.action==='提交检查')?.at;
      const returnedAt=events.findLast(event=>event.action==='退回修改')?.at;
      const steps=[{label:'已发布',at:publishedAt,state:'done'}];

      if(task.state==='已取消'){
        if(executionAt||submittedAt)steps.push({label:'已执行',at:executionAt,state:'done'});
        if(submittedAt)steps.push({label:'已提交',at:submittedAt,state:'done'});
        steps.push({label:'已取消',at:task.cancelled_at||events.findLast(event=>event.action==='取消任务')?.at,state:'cancelled'});
      }else{
        const completed=task.state==='已完成';
        const reviewing=task.state==='待验收';
        const executing=task.state==='进行中';
        const returned=executing&&(task.returned||task.status==='已退回');
        const executionDone=reviewing||completed;
        steps.push(
          {label:executionDone?'已执行':returned?'退回修改':executing?'进行中':'待开始',
            at:returned?returnedAt:executing||executionDone?executionAt:'',state:executionDone?'done':'current'},
          {label:completed?'已提交':reviewing?'待验收':'提交验收',
            at:executionDone?submittedAt:'',state:completed?'done':reviewing?'current':'pending'},
          {label:completed?'已完成':'验收完成',
            at:completed?(task.completed_at||events.findLast(event=>event.action==='检查通过')?.at):'',state:completed?'done':'pending'}
        );
      }

      return `<ol class="wc-task-steps" role="list" aria-label="任务流程">${steps.map(({label,at,state},index)=>`
        <li class="wc-task-step is-${state}"${state==='current'||state==='cancelled'?' aria-current="step"':''}>
          <span class="wc-task-step-marker" aria-hidden="true">${state==='done'?'✓':state==='cancelled'?'×':index+1}</span>
          <span class="wc-task-step-text"><span class="wc-task-step-label">${label}</span>
            ${at?`<span class="wc-task-step-time">${esc(when(at))}</span>`:''}
          </span>
        </li>`).join('')}</ol>`;
    }
    function taskHistory(task){
      const labels={due_at:'截止时间',assignee:'负责人',assignees:'负责人',reviewer:'验收人',title:'标题',progress:'进度',team_id:'团队',description:'说明',criteria:'验收要求'};
      const records=task.events||[];
      const byId=new Map(records.map(event=>[event.id,event]));
      const displayChange=(key,value)=>key==='assignees'&&Array.isArray(value)?value.map(id=>owners(task).find(p=>p.id===id)?.name||name(id)).join('、'):value;
      const events=records.slice().reverse().map(event=>{
        const actor=event.actor_name||(event.actor===task.publisher?task.publisherName:event.actor===task.assignee?task.assigneeName:event.actor===task.reviewer?task.reviewerName:name(event.actor));
        const changes=Object.entries(event.changes||{}).filter(([key])=>key!=='links'&&!(key==='assignee'&&event.changes?.assignees)).map(([key,value])=>
          `<div class="wc-small">${esc(labels[key]||key)}：${esc(displayChange(key,value?.before))} → ${esc(displayChange(key,value?.after))}</div>`).join('');
        const quoted=byId.get(event.replyTo);
        const replyContext=quoted?`<div class="wc-task-reply-context"><span class="wc-small">回复 ${esc(quoted.actor_name||name(quoted.actor))} · ${esc(quoted.action)}</span>${quoted.note?`<span class="wc-task-reply-quote">${esc(quoted.note)}</span>`:''}</div>`:'';
        return `<div class="wc-event" data-task-event="${esc(event.id||'')}" tabindex="-1"><div class="wc-small">${esc(when(event.at))} · ${esc(actor)}</div><b>${event.revises?'修改成果':esc(event.action)}</b>${replyContext}${taskEventContent(task,event)}${changes}${replyForm(task,event)}</div>`;
      });
      const heading=task.batch_id?`个人操作历史 · ${task.assigneeName}`:'操作历史';
      return card(heading,`${taskHistoryProgress(task)}<div class="wc-timeline">${events.join('')}</div>`);
    }
    function taskBatchProgress(batch,currentId){
      const pending=batch.members.filter(member=>member.state==='待验收').length;
      const summary=`<div class="wc-badges">${status(batch.state)}<span>已提交 ${batch.submitted} / ${batch.total} 人 · 待验收 ${pending} 人</span></div>`;
      const members=table(['负责人','个人状态','提交时间'],batch.members.map(member=>[
        member.id===currentId?`<span aria-current="true">${esc(member.name)}（当前查看）</span>`:link(member.name,'task',member.id),
        status(member.state)+(member.overdue?badge('已逾期','red'):''),
        esc(when(member.submittedAt))+(member.state==='待验收'?`<div><button type="button" class="wc-link" data-action="taskSubmission" data-id="${esc(member.id)}" aria-label="查看 ${esc(member.name)} 的成果">查看成果</button></div>`:'')
      ]));
      return card('批次进度',summary+'<p class="wc-small">每人提交后可单独验收。</p>'+members);
    }
    async function taskDetail(requestedId,eventId,{showSubmission=false}={}){
      let detail;
      try{detail=await api('center/tasks/'+encodeURIComponent(requestedId));}
      catch(e){notify(e.message,true);return;}
      const {task,children,batch}=detail;
      const id=task.id;
      taskCache.set(task.id,task);
      children.forEach(child=>taskCache.set(child.id,child));
      const bodyImages=new Set([...(task.description_doc||[]),...(task.criteria_doc||[])].filter(node=>node.type==='image').map(node=>node.fileId));
      const attachments=taskFiles((task.files||[]).filter(file=>!bodyImages.has(file.id)));
      const labels={start:'开始执行',progress:'更新进度',submit:task.status==='待检查'?'修改成果':'提交成果',approve:'验收通过',return:'退回修改',edit:'修改 / 延期',cancel:'取消任务',review:'管理复核',split:'拆分子任务',confirmTeam:'确认历史团队'};
      const actionButton=action=>btn(labels[action],'taskAction',['submit','approve','start'].includes(action)?'primary':action==='cancel'?'danger':'',`data-id="${esc(id)}" data-kind="${action}"`);
      const isBatchReview=action=>task.batch_id&&['approve','return'].includes(action);
      const reviewActions=task.actions.filter(isBatchReview).map(actionButton).join('');
      const actions=task.actions.filter(action=>!isBatchReview(action)).map(actionButton).join('');
      const metadata=[['负责人',ownerNames(task)],['实际发布人',task.publisherName],['验收人',task.reviewerName],
        ['归属团队',task.team_name||'历史归属待确认'],['计划开始',when(task.start_at)],['截止时间',when(task.due_at)],
        ['原截止时间',when(task.original_due_at||task.due_at)],['首次提交',when(task.first_submitted_at)],['验收完成',when(task.completed_at)]];
      modal(task.title,`<div class="wc-badges" style="margin-bottom:16px">${status(task.state)}${task.overdue?badge('已逾期','red'):''}${task.returned?badge('退回 '+task.return_count+' 次','orange'):''}${badge(task.priority||'普通')}${task.parent_id?link('查看父任务','task',task.parent_id):badge('独立任务','blue')}</div>
        <div class="wc-detail-grid">${metadata.map(([label,value])=>`<div><small>${label}</small>${esc(value)}</div>`).join('')}</div>
        <section class="wc-task-section"><h3>任务说明</h3><div class="wc-rich">${taskBody(task,'description')}</div></section>
        <section class="wc-task-section"><h3>验收要求</h3><div class="wc-rich">${taskBody(task,'criteria')}</div></section>
        ${attachments?`<section class="wc-task-section"><h3>任务附件</h3>${attachments}</section>`:''}
        <div data-task-execution>${taskExecution(task,reviewActions)}</div>
        ${batch?taskBatchProgress(batch,id):''}${children.length?card('子任务',taskTable(children)):''}
        <div class="wc-actions" style="margin:18px 0">${actions}${btn('反馈问题','newIssue','',`data-id="${esc(id)}"`)}</div>
        ${taskHistory(task)}`);
      if(showSubmission){
        const heading=dialog.querySelector('[data-task-execution] h2');
        heading.tabIndex=-1;
        heading.focus({preventScroll:true});
        heading.scrollIntoView({block:'center'});
      }else if(eventId){
        const record=[...dialog.querySelectorAll('[data-task-event]')].find(node=>node.dataset.taskEvent===eventId);
        record?.focus({preventScroll:true});
        record?.scrollIntoView({block:'nearest'});
      }
    }
    function taskAction(id,kind){
      const t=taskCache.get(id)||data.tasks.find(t=>t.id===id);
      if(!t)return;
      if(kind==='split'){publish(t);return;}
      if(kind==='start'){mutate('tasks/action',{id,action:kind,revision:t.revision});return;}
      const previous=kind==='submit'&&t.status==='待检查'?currentTaskEvents(t).findLast(event=>event.action==='提交检查'):null;
      const title=({progress:'更新进度',submit:previous?'修改成果':'提交成果',approve:'验收通过',return:'退回修改',edit:'修改任务 / 申请延期',cancel:'取消任务',review:'管理复核',confirmTeam:'确认历史任务团队'})[kind];
      let body='';
      if(kind==='progress'){
        body=select('执行情况','blocked',[{id:'false',name:'正常执行'},{id:'true',name:'遇到阻碍'}],String(Boolean(t.blocked)),null)+
          '<div class="wc-field full wc-small">根据执行说明自动识别进度，例如「已完成 3/5 项」。</div>';
      }
      if(kind==='edit'){
        body=field('任务标题','title','text',t.title,true,'required')+assigneePicker(data.options.assignees,owners(t),false)+
          select('验收人','reviewer',data.options.reviewers.some(p=>p.id===t.reviewer)?data.options.reviewers:[{id:t.reviewer,name:t.reviewerName},...data.options.reviewers],t.reviewer,null)+
          field('新的截止时间','due_at','datetime-local',t.due_at)+select('优先级','priority',['普通','高','紧急','低'],t.priority||'普通',null)+
          field('任务说明','description','textarea',t.description,true)+field('验收要求','criteria','textarea',t.criteria,true);
      }
      if(kind==='confirmTeam')body=select('任务当时所属主管','supervisor_id',data.options.people.filter(p=>p.role==='主管'));
      const noteLabel={progress:'执行说明 *',submit:'执行内容与成果说明 *',return:'退回原因 *',edit:'修改原因 *'}[kind]||'说明 / 验收意见';
      body+=field(noteLabel,'note','textarea',previous?.note||'',true,kind==='approve'?'':'required');
      if(kind==='submit'){
        body+=field('成果链接（每行一个 https / http 链接）','links','textarea',(previous?.changes?.links||[]).join('\n'),true);
        if(previous?.files?.length)body+=`<fieldset class="wc-field full"><legend>保留的附件</legend>${previous.files.map(file=>`<label><input type="checkbox" name="keepFileIds" value="${esc(file.id)}" checked> ${esc(file.name)}</label>`).join('')}</fieldset>`;
        body+=fileInput();
      }
      modal(title,`<form data-form="taskAction" data-id="${esc(id)}" data-kind="${kind}" data-revision="${t.revision}" class="wc-form">${body}${formEnd(previous?'保存修改':title)}</form>`);
      const form=dialog.querySelector('form');
      if(kind==='submit')setupFiles(form);
      if(previous){
        form.dataset.submissionId=previous.id;
        hydrateImages(form,{id:t.id,composerImages:previous.composerImages},true);
      }
      if(kind==='edit'){bindTaskPeople(form,t);hydrateImages(form,t,true);}
    }

    function teamSnapshot(team){return team?`<details><summary>团队日结快照 · ${esc(team.name)} · ${team.tasks.length} 项任务</summary>${table(['团队任务','负责人','状态','进度'],team.tasks.map(t=>[link(t.title,'task',t.id),esc(t.assigneeName),status(t.status),t.progress+'%']))}<p class="wc-small">自主工作 ${team.work.length} 项 · 团队问题 ${team.issues.length} 项 · 应交日报 ${team.members.filter(p=>p.required).length} 人 / 已交 ${team.members.filter(p=>p.required&&p.submitted).length} 人</p></details>`:'';}
    async function writeDaily({date=filters.to,editing=false}={}) {
      if (editing && date!==data.today) return;
      const openTab = tab;
      modal((editing?'修改 ':'填写 ')+date+' 日报','<p class="wc-loading" role="status">正在准备日报表单…</p>');
      const loading = dialog;
      const read = new AbortController();
      loading.addEventListener('close',()=>read.abort(),{once:true});
      const current = ()=>alive&&dialog===loading&&loading.open&&tab===openTab&&(editing||filters.to===date);
      const signal = AbortSignal.any([read.signal,readSignal()]);
      let shopDiary, formData=data;
      try {
        const diaryRequest=api('diary?format=combined&date=' + encodeURIComponent(date),undefined,'GET',signal);
        if (editing) {
          const dayQuery=new URLSearchParams({view:'reports',from:date,to:date});
          [shopDiary,formData]=await Promise.all([diaryRequest,api('center?'+dayQuery,undefined,'GET',signal)]);
        } else {
          shopDiary=await diaryRequest;
        }
        if (!current()) return;
        if (editing && (!canEditDaily(formData.currentDaily)||date!==formData.today||!formData.permissions?.['work.reports']?.edit)) {
          throw new Error('这份日报当前无法修改，请刷新后查看。');
        }
        if (shopDiary.shops?.length) await window.XmWorkLegacy.loadShopDiaryUi();
      } catch (error) {
        if(current()){
          const message=error.name==='TimeoutError'?'日报加载超时，请重试。':error.message;
          loading.querySelector('.wc-dialog-body .wc').innerHTML=`<p class="wc-error" role="alert">${esc(message)}</p>${btn('重新加载',editing?'editDaily':'writeDaily','primary',`data-id="${esc(date)}"`)}`;
        }
        return;
      }
      if (!current()) return;

      const previous = formData.currentDaily;
      const revision = previous?.revision || 0;
      const draft = drafts[date]?.revision===revision ? drafts[date].notes : previous?.notes || {};
      const hasShops = Boolean(shopDiary.shops?.length);
      const reportFields = shopDiary.reportFields || formData.settings.reportFields;
      const configured = reportFields[data.me.role] || ['今日工作', '遇到的问题', '明日计划'];
      const existingLabels = [...Object.keys(draft).filter(label=>draft[label]),...(previous?.composerImages||[]).map(image=>image.field)];
      const fields = [...new Set([...configured,...existingLabels])].map((label, index) => ({ label, index })).filter(({label}) =>
        label !== '商品优化' || !hasShops || Boolean(draft[label]) ||
        previous?.composerImages?.some(image => image.field === label));
      const editor = ({label,index}) => field(label, 'note'+index, 'textarea', draft[label]||'', true, `data-label="${esc(label)}"`);
      let notes = fields.map(editor).join('');
      if (hasShops) {
        const followUp = new Set(['未完成原因', '遇到的问题', '明日计划', '明日团队计划', '需要经理支持']);
        const dailyFields = fields.filter(({label}) => followUp.has(label));
        const additional = fields.filter(({label}) => !followUp.has(label));
        const details = additional.length ? `<details class="wc-daily-extra">
          <summary>${esc(additional.map(({label})=>label).join('、'))}</summary>
          <div class="wc-daily-note-grid">${additional.map(editor).join('')}</div>
        </details>` : '';
        notes = fields.length ? `<section class="wc-daily-notes">
          <h3>当日工作补充</h3>${details}<div class="wc-daily-note-grid">${dailyFields.map(editor).join('')}</div>
        </section>` : '';
      }
      const tasks = table(['任务','状态','进度'],formData.draft.tasks.map(t=>[esc(t.title),status(t.status),t.progress+'%']));
      const submitLabel = editing?'保存修改':['经理','主管'].includes(data.me.role)?'提交日报与管理日结':'提交日报';
      loading.querySelector('.wc-dialog-body .wc').innerHTML=`
        <div class="wc-note">已自动关联 ${formData.draft.tasks.length} 项任务、${formData.draft.work.length} 项自主工作。${editing?'保存修改后会保留原版本。':'提交时保存快照；任务状态需在任务中更新。'}</div>
        ${draftSaveHistory(previous)}
        <details><summary>查看自动关联任务</summary>${tasks}</details>
        ${teamSnapshot(formData.draft.team)}
        <form data-form="daily" data-date="${esc(date)}" data-revision="${revision}"${editing?' data-editing':''} class="wc-form${hasShops?' wc-daily-combined':''}">
          ${hasShops?'<div class="wc-legacy" data-daily-shop></div>':''}
          ${notes}
          ${fields.length?'<p class="wc-small wc-field full">图片可粘贴或拖入，保存时上传原图。每份日报最多 20 张。</p>':''}
          <div class="wc-field full wc-daily-footer">
            <div class="wc-small" data-daily-upload-progress role="status"></div>
            <div data-form-error role="alert" tabindex="-1"></div>
            <div class="wc-daily-submit">
              ${hasShops?`<span class="wc-muted">${previous?.submittedAt?'已提交':previous?'草稿':'未提交'}</span>`:''}
              <div class="wc-actions">
                ${!previous?.submittedAt?'<button class="wc-btn" type="submit" name="submitMode" value="draft">保存草稿</button>':''}
                <button class="wc-btn primary" type="submit" name="submitMode" value="submit">${submitLabel}</button>
              </div>
            </div>
          </div>
        </form>`;
      const form = dialog.querySelector('form');
      loading.setAttribute('closedby','none');
      loading.addEventListener('keydown',event=>{
        if(event.key!=='Escape'||event.defaultPrevented)return;
        const top=event.target.closest('dialog');
        if(top!==loading&&!top?.classList.contains('wc-daily-close'))return;
        event.preventDefault();
        if(event.repeat)return;
        if(top===loading)dismissDialog();
        else top.close();
      });
      window.XmWorkRich.upgrade(form);
      applyPermissions();
      if (hasShops) {
        const pending = new Map((previous?.pendingShopReports || []).map(row => [String(row.shopId), row]));
        shopDiary.mine = (shopDiary.mine || []).map(row => {
          const saved = pending.get(String(row.shopId));
          return saved?.revision===row.revision ? {...row,...saved} : row;
        });
        form._shopDiary = window.XmWorkLegacy.mountShopDiary(form.querySelector('[data-daily-shop]'),shopDiary,date);
      }
      hydrateImages(form,previous);
      form.addEventListener('input',()=>{
        drafts[date] = {revision,notes:Object.fromEntries([...form.querySelectorAll('[data-label]')].map(el=>[el.dataset.label,el.value]))};
      });
    }
    async function saveDailyForm(form,submitter){
      if(form._dailySaving)return;
      form._dailySaving=true;
      const submit=submitter?.value==='submit';
      const error=form.querySelector('[data-form-error]');
      const progress=form.querySelector('[data-daily-upload-progress]');
      const buttons=[...form.querySelectorAll('.wc-daily-footer button[type="submit"]:enabled')];
      const fields=[...form.children].filter(field=>!field.inert&&!field.classList.contains('wc-daily-footer'));
      buttons.forEach(button=>button.disabled=true);
      fields.forEach(field=>field.inert=true);
      error.innerHTML='';
      progress.textContent=submit?'正在提交日报…':'正在保存草稿…';
      try{
        const date=form.dataset.date;
        const body={date,revision:Number(form.dataset.revision),submit,
          notes:Object.fromEntries([...form.querySelectorAll('[data-label]')].map(field=>[field.dataset.label,field.value]))};
        if(form._shopDiary)body.shopDiary=form._shopDiary.collect();
        if(form._wtUploadComposerImages){
          body.composerImages=await form._wtUploadComposerImages((current,total)=>{
            progress.textContent=`正在上传图片 ${current}/${total}…`;
          });
          if(!form.isConnected||!form.closest('dialog')?.open)return;
        }
        progress.textContent=submit?'正在提交日报…':'正在保存草稿…';
        await api('center/daily',body);
        if(!dialog?.contains(form))return;
        delete drafts[date];
        closeDialog();
        notify(form.hasAttribute('data-editing')?'日报修改已保存':submit?'日报已提交':'草稿已保存');
        await reload();
      }catch(err){
        error.innerHTML=`<div class="wc-error">${esc(err.message)}</div>`;
        error.focus();
      }finally{
        form._dailySaving=false;
        progress.textContent='';
        buttons.forEach(button=>button.disabled=false);
        fields.forEach(field=>field.inert=false);
      }
    }
    function dailyDetail(id, historySearch) {
      const daily=historySearch?dialog?._dailyHistoryRows?.find(row=>row.id===id):
        data.dailies.find(row=>row.id===id)||dailyCache.get(id)||(data.currentDaily?.id===id?data.currentDaily:null);
      if(daily)showDailyDetail(daily,historySearch);
    }

    function showDailyDetail(daily, historySearch, shopOnly=false) {
      function report(version,shops='',actions='') {
        const notes=Object.entries(version.notes||{}).filter(([label,text])=>
          String(text||'').trim()||version.composerImages?.some(image=>image.field===label));
        const tasks=version.snapshot?.tasks||[],work=version.snapshot?.work||[];
        const revision=version.revision||daily.revision;
        return `<div class="wc-daily-detail-meta"><strong>${esc(version.personName)}</strong><time datetime="${esc(version.date)}">${esc(version.date)}</time>${version.teamName?`<span>${esc(version.teamName)}</span>`:''}${revision?`<span>版本 ${esc(revision)}</span>`:''}${actions}</div>
          ${shops}
          ${notes.map(([label,text])=>`<h3>${esc(label)}</h3><p class="wc-text">${esc(text)}</p>${imageCards(version.composerImages,daily.id,label)}`).join('')}
          ${tasks.length?table(['关联任务','提交时状态','进度'],tasks.map(t=>[link(t.title,'task',t.id),status(t.status),t.progress+'%'])):''}
          ${teamSnapshot(version.snapshot?.team)}${work.length?card('自主工作快照',workTable(work)):''}
          ${!shopOnly&&!notes.length&&!tasks.length&&!work.length&&!version.snapshot?.team?'<p class="wc-muted">本版没有填写工作补充或关联任务。</p>':''}`;
      }
      const shops=(shopOnly||daily.submittedAt)&&can('reports')?'<section data-daily-shops aria-live="polite">正在读取店铺日报…</section>':'';
      const history=(daily.history||[]).slice().reverse();
      const historyLink=can('reports')?`<div class="wc-actions wc-daily-detail-nav">${link(historySearch?'返回历史日报':'查看历史日报','dailyHistory',daily.personId)}${canEditDaily(daily)?editDailyButton(daily):''}</div>`:'';
      modal('工作日报',report(daily,shops,historyLink)+draftSaveHistory(daily)+(history.length?`<details><summary>当天修改版本（${history.length}）</summary>${history.map(v=>`<div class="wc-version">${report(v)}</div>`).join('')}</details>`:''));
      dialog.classList.add('wc-daily-detail');
      dialog.setAttribute('aria-label','工作日报');
      dialog._dailyHistoryRange=historySearch;
      if(shops)loadDailyShops(dialog.querySelector('[data-daily-shops]'),daily);
    }

    function openSummaryDaily(person) {
      if(!can('reports'))return;
      const dates=[...new Set(person.rows.map(row=>row.day))].sort((a,b)=>b.localeCompare(a));
      if(dates.length===1){void openDate(dates[0]);return;}
      modal(person.name+' · 日报日期',table(['工作日期','操作'],dates.map(date=>[
        esc(date),`<button type="button" class="wc-link" data-summary-daily-date="${esc(date)}">查看日报</button>`
      ])));
      dialog.setAttribute('aria-label',person.name+' · 日报日期');
      dialog.addEventListener('click',event=>{
        const date=event.target.closest('[data-summary-daily-date]')?.dataset.summaryDailyDate;
        if(date)void openDate(date);
      });

      async function openDate(date) {
        modal('工作日报','<p class="wc-muted" role="status">正在读取日报…</p>');
        const loading=dialog;
        loading.setAttribute('aria-label','工作日报');
        try {
          const params=new URLSearchParams({view:'reports',detail:'1',from:date,to:date,person:person.id});
          const result=await api('center?'+params);
          if(!loading.isConnected||!loading.open)return;
          const daily=result.dailies.find(row=>String(row.personId)===person.id&&row.date===date&&row.submittedAt);
          if(daily)showDailyDetail(daily);
          else showDailyDetail({personId:person.id,personName:person.name,date},undefined,true);
        }catch(error){
          if(loading.isConnected&&loading.open)loading.querySelector('[role=status]').textContent=error.message;
        }
      }
    }

    function dailyHistory(person='', range={}) {
      const to=range.to||data.today,from=range.from||daysBefore(to,6);
      modal('历史日报',`<form class="wc-daily-history-filter" aria-label="筛选历史日报">
        <label class="wc-field"><span>人员</span><select name="person" required disabled><option value="">正在读取人员…</option></select></label>
        ${field('开始日期','from','date',from,false,`required max="${esc(data.today)}"`)}
        ${field('结束日期','to','date',to,false,`required max="${esc(data.today)}"`)}
        <button class="wc-btn primary" type="submit" disabled>查询</button>
      </form><div class="wc-daily-history-results" data-daily-history-results aria-live="polite"></div>`);
      const view=dialog,form=view.querySelector('form'),selectPerson=form.elements.person;
      const result=view.querySelector('[data-daily-history-results]'),submit=form.querySelector('button');
      view.classList.add('wc-daily-detail');
      let requestId=0;
      async function search() {
        const dateFrom=form.elements.from.value,dateTo=form.elements.to.value;
        const selected=selectPerson.disabled?person:selectPerson.value;
        if(dateFrom>dateTo){
          result.innerHTML=empty('开始日期不能晚于结束日期');
          return;
        }
        const id=++requestId;
        view._dailyHistoryRows=[];
        result.textContent=selected?'正在读取日报…':'正在读取人员…';
        submit.disabled=true;
        try {
          const query=new URLSearchParams({view:'reports',detail:'1',from:dateFrom,to:dateTo});
          if(selected)query.set('person',selected);
          else query.set('from',dateTo);
          const history=await api('center?'+query);
          if(!view.isConnected||!view.open||id!==requestId)return;
          if(selectPerson.disabled) {
            const people=history.options.people.map(p=>({id:p.id,name:p.name+' · '+p.teamName}));
            selectPerson.innerHTML=opts(people,selected,'请选择人员');
            selectPerson.disabled=false;
          }
          const rows=history.dailies.filter(r=>selected&&String(r.personId)===selected&&(r.submittedAt||selected===String(data.me.id)))
            .sort((a,b)=>b.date.localeCompare(a.date));
          view._dailyHistoryRows=rows;
          view._dailyHistoryRange={person:selected,from:dateFrom,to:dateTo};
          if(!selected)result.innerHTML='<p class="wc-muted">选择人员和日期后查询。</p>';
          else if(!rows.length)result.innerHTML=empty('所选日期内暂无日报');
          else result.innerHTML=table(['工作日期','状态','最近保存草稿','操作'],rows.map(row=>{
            const [latest]=draftSaves(row);
            return [esc(row.date),status(row.submittedAt?(row.late?'迟交':'已提交'):'草稿'),
              esc(when(latest?.updatedAt||latest?.createdAt)),link('查看日报','dailyHistoryView',row.id)];
          }));
        } catch(error) {
          if(view.isConnected&&view.open&&id===requestId) {
            result.innerHTML=`<p class="wc-error" role="alert">${esc(error.message)}</p>`;
          }
        } finally {
          if(view.isConnected&&id===requestId)submit.disabled=false;
        }
      }
      form.addEventListener('submit',event=>{
        event.preventDefault();
        search();
      });
      search();
    }

    function bindDailyProofNavigation(viewer,button,readImage) {
      const group=button.closest('.wc-daily-row-panel,.wc-daily-shop-notes');
      const images=group?[...group.querySelectorAll('[data-preview-image]')]:[button];
      const title=viewer.querySelector('.wt-viewer-bar strong');
      const image=viewer.querySelector('img');
      const label=entry=>entry.getAttribute('aria-label')?.replace(/^查看\s*/,'')||image.alt;
      title.textContent=label(button);
      viewer.addEventListener('close',()=>button.focus({preventScroll:true}),{once:true});
      if(images.length<2)return;
      let index=images.indexOf(button),loading=false;
      viewer.insertAdjacentHTML('beforeend',`<div class="wc-daily-gallery">
        <button type="button" class="wc-btn" data-proof-previous>上一张</button>
        <span role="status" data-proof-position></span>
        <button type="button" class="wc-btn" data-proof-next>下一张</button>
      </div>`);
      const previous=viewer.querySelector('[data-proof-previous]'),next=viewer.querySelector('[data-proof-next]');
      const position=viewer.querySelector('[data-proof-position]');
      function refreshButtons(message='') {
        previous.disabled=loading||index===0;
        next.disabled=loading||index===images.length-1;
        position.textContent=message||`${index+1} / ${images.length}`;
      }
      async function move(step) {
        const target=index+step;
        if(loading||target<0||target>=images.length)return;
        loading=true;
        refreshButtons('正在读取截图…');
        let error='';
        try {
          const entry=images[target];
          const proof=await readImage(entry);
          if(!viewer.open)return;
          image.alt=proof.name||'截图';
          image.src='data:'+proof.mime+';base64,'+proof.data;
          title.textContent=label(entry);
          index=target;
        } catch(failure) {
          error=failure.message;
        } finally {
          loading=false;
          refreshButtons(error);
        }
      }
      previous.onclick=()=>move(-1);
      next.onclick=()=>move(1);
      viewer.addEventListener('keydown',event=>{
        if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
        if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
        event.preventDefault();
        move(event.key==='ArrowLeft'?-1:1);
      });
      refreshButtons();
    }

    function loadDailyThumbnails(host) {
      const images=[...host.querySelectorAll('[data-daily-thumbnail]')];
      const load=image=>{
        image.addEventListener('load',()=>image.parentElement.classList.add('is-loaded'),{once:true});
        image.addEventListener('error',()=>{
          image.parentElement.querySelector('.wc-daily-thumbnail-status').textContent='点击查看';
        },{once:true});
        image.src=image.dataset.dailyThumbnail;
      };
      if(!window.IntersectionObserver){
        images.forEach(load);
        return;
      }
      const viewer=host.closest('dialog');
      const observer=new IntersectionObserver(entries=>{
        for(const {isIntersecting,target} of entries){
          if(isIntersecting){observer.unobserve(target);load(target);}
        }
      },{root:viewer,rootMargin:'60px 0px'});
      images.forEach(image=>observer.observe(image));
      viewer?.addEventListener('close',()=>observer.disconnect(),{once:true});
    }

    async function loadDailyShops(host,daily) {
      const params=new URLSearchParams({from:daily.date,to:daily.date,personId:daily.personId});
      try {
        const summary=await api('diary/summary?'+params);
        if(!host.isConnected)return;
        const rows=summary.rows.filter(row=>row.day===daily.date&&String(row.personId)===String(daily.personId));
        host.innerHTML=rows.length?`<div class="wc-daily-shop-section-head"><h3>当日已交店铺日报</h3><span>${rows.length} 家店</span></div>${rows.map((row,index)=>window.XmWorkLegacy.dailyShopReport(row,summary.metrics,index===0)).join('')}`:
          '<p class="wc-muted">当天暂无可查看的已交店铺日报。</p>';
        loadDailyThumbnails(host);
        const readImage=button=>api('diary/image?id='+encodeURIComponent(button.dataset.previewImage));
        host.addEventListener('click',async event=>{
          const button=event.target.closest('[data-preview-image]');
          if(!button||button.disabled)return;
          button.disabled=true;
          button.parentElement.querySelector('[data-diary-image-error]')?.remove();
          try {
            const [image]=await Promise.all([readImage(button),window.XmWorkLegacy.loadShopDiaryUi()]);
            if(!host.isConnected||!dialog?.open||dialog.querySelector('.wt-image-viewer[open]'))return;
            window.XmWorkRich.preview(dialog,'data:'+image.mime+';base64,'+image.data,image.name||'截图');
            const viewer=dialog.querySelector('.wt-image-viewer[open]');
            if(viewer)bindDailyProofNavigation(viewer,button,readImage);
          } catch(error) {
            if(host.isConnected) {
              const message=document.createElement('span');
              message.className='wc-daily-image-error';
              message.dataset.diaryImageError='';
              message.setAttribute('role','status');
              message.textContent=error.message;
              button.after(message);
            }
          } finally {button.disabled=false;}
        });
      } catch(error) {
        if(host.isConnected)host.textContent='店铺日报读取失败：'+error.message;
      }
    }
    function editWork(w){
      modal('编辑自主工作',`<form data-form="work" data-id="${esc(w.id)}" data-revision="${w.revision||0}" class="wc-form">
        ${field('工作事项 *','title','text',w.title||'',true,'required maxlength="200"')}
        ${field('工作日期','date','date',w.date||filters.to,false,`max="${data.today}" required`)}
        ${select('关联店铺','shopId',data.options.shops,w.shopId||'','不关联店铺')}
        ${select('工作类型','category',['自主工作','员工培养','问题排查','其他'],w.category||'自主工作',null)}
        ${field('实际完成时间（手动记录）','completedAt','datetime-local',w.completedAt||'')}
        ${field('执行内容','content','textarea',w.content||'',true)}
        ${field('工作成果','result','textarea',w.result||'',true)}
        ${formEnd('保存工作记录')}`);
      hydrateImages(dialog.querySelector('form'),w);
    }
    function newIssue(taskId=''){modal('反馈问题',`<form data-form="issue" data-task="${esc(taskId)}" class="wc-form">${field('问题标题 *','title','text','',true,'required')}${field('问题描述','description','textarea','',true)}${field('影响范围','impact','textarea')}${field('已尝试措施','attempts','textarea')}${field('需要谁协助 / 协助事项','assistance','textarea','',true)}${select('处理级别','escalated',[{id:'false',name:'团队内处理'},{id:'true',name:'紧急，需要上级协调'}],'false',null)}${formEnd('提交问题')}`);}
    function issueDetail(id){const r=data.issues.find(i=>i.id===id);if(!r)return;modal(r.title,`<p>${esc(r.personName)} · ${esc(r.teamName)} ${status(r.status)}</p>${[['问题描述',r.description,'description'],['影响范围',r.impact,'impact'],['已尝试措施',r.attempts,'attempts'],['需要协助',r.assistance,'assistance']].map(([k,v,field])=>`<h3 style="margin-top:14px">${k}</h3><p class="wc-text">${esc(v||'—')}</p>${imageCards(r.composerImages,r.id,field)}`).join('')}<form data-form="resolveIssue" data-id="${r.id}" data-revision="${r.revision}" class="wc-form" style="margin-top:18px">${field('处理措施 *','resolution','textarea',r.resolution||'',true,'required')}${select('处理结果','status',['处理中','已解决'],r.status==='已解决'?'已解决':'处理中',null)}${formEnd('保存处理结果')}</form><div class="wc-timeline">${(r.history||[]).map(e=>`<div class="wc-event"><small>${esc(when(e.at))} · ${esc(name(e.actor))}</small><p>${esc(e.resolution)}</p>${imageCards(e.composerImages,r.id)}</div>`).join('')}</div>`);hydrateImages(dialog.querySelector('form'),r);}
    async function personDetail(id){try{const detail=await api('center?'+new URLSearchParams({...filters,person:id,view:tab,detail:'1'}));const p=detail.people.find(p=>p.id===id);if(!p)return;detail.works.forEach(w=>workCache.set(w.id,w));detail.dailies.forEach(r=>dailyCache.set(r.id,r));modal(p.name+'的工作',`<div class="wc-note">${esc(p.role)} · ${esc(p.teamName)} · ${esc(p.visibleShops.join('、')||'未关联店铺')}</div>${card('接收的任务',taskTable(detail.tasks))}${card('发布的任务',taskTable(detail.publishedTasks||[]))}${card('自主工作',workTable(detail.works.filter(w=>w.personId===id)))}${card('工作日报',dailyTable(detail.dailies.filter(r=>r.personId===id)))}${card('每日工作时间线',timeline(detail.timeline))}`);}catch(e){notify(e.message,true);}}
    function showReplyNotice(notices){
      if(dialog?.open||!can('messages'))return;
      const notice=notices.slice().sort((a,b)=>String(a.createdAt).localeCompare(String(b.createdAt))).find(n=>!shownReplies.has(n.id));
      if(!notice)return;
      shownReplies.add(notice.id);
      modal(notice.title,`<p class="wc-text">${esc(notice.text)}</p><div class="wc-actions wc-reply-popup-actions">
        ${btn('稍后再看','close')}${btn('查看回复','openReplyNotice','primary',`data-id="${esc(notice.id)}"`)}
      </div>`);
    }
    async function openReplyNotice(id){
      const notice=data.notices.find(n=>n.id===id&&n.eventKind==='task_reply');
      if(!notice)return;
      try{
        if(!notice.readAt){
          const result=await api('center/notices/read',{id});
          notice.readAt=result.record.readAt;
        }
        await taskDetail(notice.taskId,notice.eventId);
      }catch(error){notify(error.message,true);}
    }
    function notifications(){modal('消息与提醒',card('当前待处理',alerts())+card('工作消息',data.notices.length?data.notices.slice().reverse().map(n=>`<div class="wc-version"><b>${esc(n.title)}</b> ${n.readAt?'':badge('未读','blue')}<p>${esc(n.text)}</p><div class="wc-small">${esc(when(n.createdAt))}</div>${n.eventKind==='task_reply'?btn('查看回复','openReplyNotice','',`data-id="${esc(n.id)}"`):''}${n.readAt?'':btn('标为已读','readNotice','',`data-id="${n.id}"`)}</div>`).join(''):empty('暂无工作消息')));}
    function legacy(tab){modal('原有工作汇报',`<div class="wc-legacy" data-legacy-host></div>`);legacyCleanup=window.XmWorkLegacy.mount(dialog.querySelector('[data-legacy-host]'),tab);}
    async function file(id){try{const f=await api('tasks/file?id='+encodeURIComponent(id));const bytes=Uint8Array.from(atob(f.data),c=>c.charCodeAt(0)),blob=new Blob([bytes],{type:f.mime}),url=URL.createObjectURL(blob);if(/^image\/(png|jpeg|webp|gif)$/.test(f.mime)){const img=document.createElement('img');img.src=url;img.alt=f.name;img.style='max-width:100%;display:block;margin:auto';modal(f.name,'<div data-image></div>');dialog.querySelector('[data-image]').appendChild(img);dialog.addEventListener('close',()=>URL.revokeObjectURL(url),{once:true});}else{const a=document.createElement('a');a.href=url;a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}}catch(e){notify(e.message,true);}}
    root.addEventListener('error',e=>{
      if(!e.target.matches('.wc-task-image img'))return;
      const preview=e.target.closest('.wc-task-image');
      e.target.parentElement.hidden=true;
      preview.querySelector('[data-task-image-fallback]').hidden=false;
    },{capture:true,signal:abort.signal});
    root.addEventListener('click',async e=>{const el=e.target.closest('[data-action]');if(!el||!root.contains(el))return;const action=el.dataset.action,id=el.dataset.id;if(!actionAllowed(action,id,el.dataset.kind)){notify('组织中心未授予此操作权限',true);return;}if(action==='previewComposer'){window.XmWorkRich.preview(dialog||root,el.dataset.src,'图片');return;}if(action==='close'){dismissDialog();return;}
      if(action==='taskSubmission'){
        await taskDetail(id,null,{showSubmission:true});
        return;
      }
      if(action==='refresh'){
        await reload({refreshPlanData:tab==='overview'});
        return;
      }
      if(action==='refreshPlans'){
        resetPlanData();
        mountPlans(root.querySelector('[data-work-plan-host]'));
        return;
      }
      if(action==='retryOverviewPlans'){
        planError=false;
        updatePlanPanel();
        loadOverviewPlans();
        return;
      }
      if(action==='openOverviewPlans'&&loadPlanner){
        planDestination={kind:planPeriod,date:data.to,team:filters.team,person:filters.person};
        tab='plans';
        paint();
        root.querySelector('.wc-nav [aria-current="page"]')?.focus({preventScroll:true});
        return;
      }
      if(action==='overviewPlanGroup'){openOverviewPlanGroup(id);return;}
      if(action==='chartMode'){
        if(!can('statistics'))return;
        chartMode=el.dataset.mode==='line'?'line':'bar';
        el.closest('[data-wc-overview-chart]').outerHTML=chart();
        root.querySelector('[data-action="chartMode"][aria-pressed="true"]')?.focus({preventScroll:true});
        return;
      }
      if(action==='dashboardDetail'){dashboardDetail(id);return;}
      if(action==='overviewTaskFilter'){selectOverviewTaskFilter(id,true);return;}
      if(action==='overviewSubmitted'||action==='overviewMissing'){
        overviewDailyDetail(action==='overviewMissing'?'missing':'submitted',id||'');return;
      }
      if(action==='dailyHistory'){dailyHistory(id,dialog?._dailyHistoryRange);return;}
      if(action==='dailyHistoryView'){const range=dialog?._dailyHistoryRange;if(range)dailyDetail(id,range);return;}
      if(action==='editDaily'){await writeDaily({date:id,editing:true});return;}
      if(action==='chartDate'){await selectOverviewDay(id);return;}
      if(action==='dashboardSwitch'){
        if(el.dataset.kind==='daily-detail'){
          if(!dashboardAvailable())return;
          overviewDailyDetail(id==='missing'?'missing':'submitted',dialog?._overviewGroup||'');
          dialog?.querySelector('[data-kind="daily-detail"][aria-pressed="true"]')?.focus({preventScroll:true});
          return;
        }
        if(el.dataset.kind==='distribution'){
          distributionMode=id==='board'?'board':'team';
          dashboardDetail('distribution');
          dialog?.querySelector('[data-kind="distribution"][aria-pressed="true"]')?.focus({preventScroll:true});
        }else if(el.dataset.kind==='overview-follow'&&dashboardAvailable()){
          selectOverviewTaskFilter(id);
        }else if(el.dataset.kind==='overview-plan'){
          planPeriod=id;
          updatePlanPanel();
        }
        return;
      }
      if(action==='settingsSection'){
        const section=root.querySelector('#'+el.getAttribute('aria-controls'));
        if(!section||settingsSection===id)return;
        settingsSection=id;
        root.querySelectorAll('[data-settings-panel]').forEach(panel=>{panel.hidden=panel!==section;});
        root.querySelectorAll('.wc-settings-nav [data-action="settingsSection"]').forEach(item=>{
          item.setAttribute('aria-current',item===el?'page':'false');
        });
        section.focus({preventScroll:true});
        section.scrollIntoView({block:'start',inline:'nearest'});
        return;
      }
      if(action==='shopDiarySettings'){
        const picker=data.diarySettingsTeams?.length
          ? `<div class="wc-diary-team-picker wc-shop-diary-team">${diaryTeamPicker('shopDiarySettingsTeam')}</div>
             <div class="wc-error" data-diary-team-error role="alert" hidden></div>`:'';
        modal('店铺日报设置',picker+'<div class="wc-legacy" data-diary-settings-host></div>');
        dialog._shopDiaryDrafts=new Map();
        mountShopDiarySettings(dialog);
        return;
      }
      if(action==='diaryAttendanceSettings'){
        modal('钉钉考勤与绑定','<div class="wc-legacy" data-diary-settings-host></div>');
        window.XmWorkLegacy.mountDiarySettings(dialog.querySelector('[data-diary-settings-host]'),'attendance',can('settings','edit'),data.diarySettingsScope);
        return;
      }
      if(action==='reportView'){
        reportView=id;
        paint();
        root.querySelector('[data-action="reportView"][aria-current="page"]')?.focus({preventScroll:true});
        return;
      }
      if(action==='assistantTasks'||action==='assistantRecords'){
        closeDialog();
        tab=action==='assistantTasks'?'tasks':'reports';
        taskView='list';reportView=tab==='reports'?'records':'submission';mode=id||'all';page=1;search='';
        await paintTab();
        root.querySelector('.wc-nav [aria-current="page"]')?.focus({preventScroll:true});
        return;
      }
      if(action==='dashboardScope'){
        closeDialog();
        if(el.dataset.kind==='board'){filters.board=id;filters.team='';}
        else if(el.dataset.kind==='team')filters.team=id;
        else {for(const key of ['board','team','role','shop'])filters[key]='';}
        filters.person='';filters.department='';
        await reload();
        return;
      }
      if(action==='board'||action==='team'){
        closeDialog();
        if(action==='board'){filters.board=id;filters.team='';filters.person='';filters.department='';}
        else filters.team=id;
        if(can('reports'))tab='reports';
        await reload();
        return;
      }
      if(['today','yesterday','week'].includes(action)){
        const end=data.today;
        if(tab==='overview'){
          filters.from=filters.to=action==='yesterday'?daysBefore(end,1):end;
          overviewFollow='all';
          await reload({focusDate:'[data-action="'+action+'"]'});
          return;
        }
        filters.to=action==='yesterday'?daysBefore(end,1):end;
        filters.from=action==='week'?daysBefore(end,6):filters.to;
        page=1;
        await reload();
        return;
      }
      if(action==='taskView'){closeDialog();tab='tasks';taskView=id;mode='all';page=1;search='';paint();return;}if(action==='tab'){closeDialog();tab=id==='acceptance'?'tasks':id;taskView=id==='acceptance'?'acceptance':'list';mode='all';page=1;search='';await paintTab();return;}if(['overview','tasks','reports','acceptance'].includes(action)){tab=action==='acceptance'?'tasks':action;taskView=action==='acceptance'?'acceptance':'list';mode='all';page=1;search='';await paintTab();return;}if(['overdue','completed'].includes(action)){tab='tasks';taskView='list';mode=action;page=1;search='';paint();return;}if(action==='mode'){mode=id;page=1;paint();root.querySelector('[data-action="mode"][aria-pressed="true"]')?.focus({preventScroll:true});return;}if(action==='prev'||action==='next'){page=Math.max(1,page+(action==='prev'?-1:1));paint();return;}if(action==='task')await taskDetail(id);if(action==='openReplyNotice')await openReplyNotice(id);if(action==='person')await personDetail(id);if(action==='publish')publish();if(action==='taskAction')taskAction(id,el.dataset.kind);if(action==='writeDaily')writeDaily();if(action==='daily')dailyDetail(id);if(action==='work'){const w=workCache.get(id)||data.works.find(w=>w.id===id);if(w?.personId===data.me.id&&can('records','edit'))editWork(w);else if(w)modal(w.title,`<p>${esc(w.personName)} · ${esc(w.date)}</p><h3>执行内容</h3><p class="wc-text">${esc(w.content)}</p><h3>工作成果</h3><p class="wc-text">${esc(w.result)}</p>${imageCards(w.composerImages,w.id)}`);}if(action==='newIssue')newIssue(id||'');if(action==='issue')issueDetail(id);if(action==='audit'){const h=data.settings.history[Number(id)];modal('设置变更记录',`<p>${esc(when(h.at))} · ${esc(name(h.actor))}</p><p>${esc(h.reason)}</p>${imageCards(h.composerImages,h.recordId||'settings')}<h3>修改前</h3><pre class="wc-text">${esc(JSON.stringify(h.before,null,2))}</pre><h3>修改后</h3><pre class="wc-text">${esc(JSON.stringify(h.after,null,2))}</pre>`);}if(action==='reminderStatus')await showReminderStatus();if(action==='notifications')notifications();if(action==='readNotice')await mutate('center/notices/read',{id});if(action==='legacy')legacy(id);if(action==='file')await file(id);if(action==='export'){const a=document.createElement('a');a.href='/api/work/center/export?'+new URLSearchParams(filters);a.download='工作统计.xlsx';a.click();}}, {signal:abort.signal});
    root.addEventListener('change',async e=>{
      if(e.target.matches('[name="shopDiarySettingsTeam"]')){
        const picker=e.target,view=picker.closest('dialog'),diaryTeamId=picker.value;
        const previousTeamId=data.diarySettingsTeamId||'';
        const host=view.querySelector('[data-diary-settings-host]');
        view.querySelector('[data-diary-team-error]').hidden=true;
        picker.disabled=true;
        host.inert=true;
        await reload({diaryTeamId,keepDialog:true});
        if(!view.open||!view.isConnected)return;
        host.inert=false;
        picker.value=data.diarySettingsTeamId||'';
        if(picker.value!==previousTeamId)mountShopDiarySettings(view,previousTeamId);
        picker.disabled=false;
        picker.focus({preventScroll:true});
        return;
      }
      if(e.target.matches('[name="diarySettingsTeam"]')){
        const picker=e.target,diaryTeamId=picker.value;
        const sections=root.querySelectorAll('#wc-settings-report-templates,#wc-settings-shop-diary');
        picker.disabled=true;
        sections.forEach(section=>section.inert=true);
        await reload({diaryTeamId});
        if(picker.isConnected){
          picker.value=data.diarySettingsTeamId;
          picker.disabled=false;
          sections.forEach(section=>section.inert=false);
        }
        root.querySelector('[name="diarySettingsTeam"]')?.focus({preventScroll:true});
        return;
      }
      if(e.target.matches('[data-wc-trend-select]')){await selectOverviewDay(e.target.value);return;}
      if(e.target.matches('[data-overview-date]')){
        if(!e.target.validity.valid){e.target.value=data.to;return;}
        if(e.target.value!==data.to){
          filters.from=filters.to=e.target.value;
          overviewFollow='all';
          await reload({focusDate:'[data-overview-date]'});
        }
        return;
      }
      if(!e.target.matches('[data-quick-range]')||!e.target.value)return;const end=data.today,value=e.target.value;let from=end,to=end;if(value==='yesterday')from=to=daysBefore(end,1);if(value==='30days')from=new Date(Date.parse(end)-29*86400000).toISOString().slice(0,10);if(value==='month')from=end.slice(0,8)+'01';if(value==='lastmonth'){to=new Date(Date.parse(end.slice(0,8)+'01')-86400000).toISOString().slice(0,10);from=to.slice(0,8)+'01';}filters.from=from;filters.to=to;page=1;await reload();},{signal:abort.signal});
    root.addEventListener('submit',async e=>{const form=e.target.closest('[data-form]');if(!form)return;e.preventDefault();const kind=form.dataset.form,fd=new FormData(form),values=Object.fromEntries(fd),submitter=e.submitter;if(kind==='daily'){await saveDailyForm(form,submitter);return;}if(kind==='filter'){for(const key of Object.keys(filters))if(fd.has(key))filters[key]=values[key];if(tab==='overview'){filters.to=filters.from;overviewFollow='all';}page=1;await reload();return;}if(kind==='search'){search=values.search;page=1;paint();return;}const buttons=[...form.querySelectorAll('button[type=submit]')];if(kind==='reportTemplates'){const picker=root.querySelector('[name=diarySettingsTeam]');if(picker)buttons.push(picker);}buttons.forEach(b=>b.disabled=true);const error=form.querySelector('[data-form-error]');if(error)error.innerHTML='';try{
      if(form._taskAssignees&&!form._taskAssignees().length){
        form.querySelector('.wc-people-picker>summary').focus();
        throw new Error('请至少选择一位负责人');
      }
      let path,body,method='POST';if(kind==='publish'){path='tasks/publish';body={...values,id:form.dataset.key,parent_id:form.dataset.parent,assignees:form._taskAssignees()};delete body.files;}if(kind==='taskAction'){path='tasks/action';body={...values,id:form.dataset.id,revision:Number(form.dataset.revision),action:form.dataset.kind,blocked:values.blocked==='true',links:String(values.links||'').split('\n').map(s=>s.trim()).filter(Boolean)};delete body.files;}if(kind==='taskReply'){
        path='tasks/action';
        body={id:form.dataset.id,action:'reply',revision:Number(form.dataset.revision),note:values.note,replyTo:form.dataset.replyTo};
      }
      if(kind==='taskAction'&&form.dataset.kind==='edit')body.assignees=form._taskAssignees();if(kind==='work'){path='center/work';body={...values,id:form.dataset.id,revision:Number(form.dataset.revision)};}if(kind==='issue'){path='center/issue';body={...values,taskId:form.dataset.task,escalated:values.escalated==='true'};}if(kind==='resolveIssue'){path='center/issue';body={...values,id:form.dataset.id,revision:Number(form.dataset.revision)};}if(['policy','reportTemplates','reminders'].includes(kind)){path='center/settings';method='PUT';body={revision:data.settings.revision||0};if(kind==='reminders')Object.assign(body,{taskReminders:values.taskReminders==='true',dailyReminders:values.dailyReminders==='true',dueSoonMinutes:Number(values.dueSoonMinutes),repeatReminderAt:values.repeatReminderAt,reason:'调整自动钉钉提醒'});if(kind==='policy')Object.assign(body,{deadline:values.deadline,reviewHours:Number(values.reviewHours),staleHours:Number(values.staleHours),allowLate:values.allowLate==='true',reportRoles:fd.getAll('reportRoles'),weekdays:fd.getAll('weekdays').map(Number),restDays:values.restDays.split(/[,，\s]+/).filter(Boolean)});if(kind==='reportTemplates'){body.revision=Number(form.dataset.templateRevision);body.sourceScope=form.dataset.templateSource;body.diaryTeamId=form.dataset.diaryTeamId;body.reportFields=Object.fromEntries(Object.entries(values).map(([k,v])=>[k.replace('fields_',''),v.split('\n').map(s=>s.trim()).filter(Boolean)]));}}
      if(kind==='taskAction'&&form.dataset.submissionId){
        body.submissionId=form.dataset.submissionId;
        body.keepFileIds=fd.getAll('keepFileIds');
      }
      if(form._wtUploadComposerImages){
        const button=buttons[0],label=button.textContent;
        try{
          body.composerImages=await form._wtUploadComposerImages((current,total)=>{
            button.textContent=`正在上传图片 ${current}/${total}…`;
          });
        }finally{button.textContent=label;}
        if(!form.closest('dialog')?.open)return;
      }else if(form._wtComposerPayload&&kind!=='publish'&&kind!=='taskReply')body.composerImages=form._wtComposerPayload();
      if(form._files){const rich=kind==='publish'&&form._wtRichPayload?form._wtRichPayload():null;if(rich)Object.assign(body,rich.fields);const files=await Promise.all((rich?rich.files:form._files()).map(f=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve({name:f.name,mime:f.type||'application/octet-stream',data:String(reader.result).split(',')[1]});reader.onerror=()=>reject(new Error('附件读取失败'));reader.readAsDataURL(f);})));body.files=files;}
      const result=await api(path,body,method);
      if(kind==='taskReply'){
        closeDialog();notify('回复已发送');
        await taskDetail(body.id,result.task?.events.at(-1)?.id);
        return;
      }
      const reviewed=kind==='taskAction'&&['approve','return'].includes(body.action);
      const performanceHost=reviewed&&tab==='assistant-efficiency'?root.querySelector('[data-work-performance]'):null;
      closeDialog();
      notify(reviewed?(body.action==='approve'?'任务已验收通过':'任务已退回修改'):'已保存');
      performanceHost?.dispatchEvent(new Event('work-task-reviewed'));
      if(reviewed&&body.action==='approve')await refreshPlanItems();
      await reload({performanceHost});
    }catch(err){if(error)error.innerHTML=`<div class="wc-error">${esc(err.message)}</div>`;else notify(err.message,true);}finally{buttons.forEach(b=>b.disabled=false);}}, {signal:abort.signal});
    reload();
    const badgeTimer=setInterval(refreshTabBadges,30000);
    document.addEventListener('visibilitychange',refreshTabBadges,{signal:abort.signal});
    return ()=>{alive=false;clearInterval(badgeTimer);abort.abort();closeDialog();root.innerHTML='';};
  }};
})();
