import { WORK_FEATURES, workTaskActionFeature } from '../people/work-permissions.js';
import { permissionsFor } from '../people/feature-policy.js';
import { saveComposerImages, containsComposerImage, uploadComposerImageChunk, readDailyImageChunks, DAILY_IMAGE_CHUNK_BYTES } from './composer-images.js';
import { Router, raw } from 'express';
import { createHash, randomUUID } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { access, canAssign, canEditTask, canReviewTask, canSeeShopDiaryAuthor, canUseWorkSettings, diaryReportTemplate, diarySettingsOwner, diarySettingsScopes, diaryShopScope, DIARY_TEMPLATE_KIND, isDirectAssistant, allowedReviewers, reviewerOptions, recordVisible, managedRecord, scopeSnapshot, reportTemplateRoles, personalReportFields, WORK_ROLES, normalizedRole, roleLevel } from './center-access.js';
import { reminderTasks, visibleTasks } from './tasks.js';
import { records, record, scopedDiaryRecord, writeRecord, withNotice, fault, copy, stamp, day, validDay, normalizeReportPolicyRoles, REPORT_POLICY_ROLES } from './center-db.js';
import { eligibility } from './center-reporting.js';
import { performanceScope } from './performance.js';
import { diarySummary, getCombinedDiaryFields, prepareDiarySave, saveCombinedDiaryFields, saveProductProofTemplates } from './diary.js';
import { isWorkAdmin } from './store.js';
import { reminderStatus, taskReminderPlan } from './reminders.js';
import { acknowledgeNotice, enableDesktopReminders, unreadDesktopNotices } from './desktop-notices.js';
import { exportWorkCenter } from './center-export.js';
import { workLink } from './dingtalk.js';
import { taskAssigneeIds, isTaskAssignee, canReplyToTask, canReadTaskDetails } from './center-access.js';
import { unreadTaskReplies } from './center-db.js';
import { listPlans, listPlanTasks, savePlan } from './plans.js';

const MAX_RANGE=366;
const clean=(v,n=4000)=>String(v||'').trim().slice(0,n);
const stateOf=t=>t.status==='待执行'?'待开始':t.status==='待检查'?'待验收':t.status==='已退回'?'进行中':t.status;
const terminal=t=>['已完成','已取消'].includes(t.status);
const time=v=>Date.parse(/Z$|[+-]\d\d:\d\d$/.test(v||'')?v:v+'+08:00');
const taskOverdue=(task,now)=>!terminal(task)&&task.status!=='待检查'&&time(task.due_at)<=now;
const localDay=v=>v ? (/Z$/.test(v)?day(new Date(v)):v.slice(0,10)) : '';
const within=(value,from,to)=>value && localDay(value)>=from && localDay(value)<=to;
const rate=(a,b)=>b?Math.round(a/b*1000)/10:null;
function range(query={}) {
  const from=String(query.from||query.date||day()), to=String(query.to||query.date||from);
  if(!validDay(from)||!validDay(to)||from>to||(Date.parse(to)-Date.parse(from))/86400000>MAX_RANGE) fault('日期范围应有效且不超过一年');
  return {from,to};
}
async function navigationBadges(ctx,rows,today,report,absence) {
  const tasks=ctx.permissions.can('tasks')?rows.filter(t=>isTaskAssignee(t,ctx.me.id)&&t.status==='待执行').length:0;
  const acceptance=ctx.permissions.can('acceptance')?rows.filter(t=>t.reviewer===ctx.me.id&&t.status==='待检查').length:0;
  if(!ctx.permissions.can('reports')||report?.submittedAt)return {tasks,acceptance,reports:0};
  const obligations=absence??await eligibility(ctx,today,[ctx.me]);
  return {tasks,acceptance,reports:obligations.get(ctx.me.id)?.required?1:0};
}
export async function centerBadges(user) {
  const today=day(),{ctx,rows}=await visibleTasks(user);
  const [report,replies]=await Promise.all([
    ctx.permissions.can('reports')?record('daily:'+ctx.me.id+':'+today):null,
    ctx.permissions.can('messages')?unreadTaskReplies(ctx.me.id):[]
  ]);
  const visibleIds=new Set(rows.map(task=>task.id));
  const replyNotices=replies.filter(n=>visibleIds.has(n.taskId))
    .map(({id,taskId,eventId,title,text,createdAt})=>({id,taskId,eventId,title,text,createdAt}));
  return {ok:true,today,badges:await navigationBadges(ctx,rows,today,report),replyNotices};
}
function visibleRecord(ctx,r) {
  return recordVisible(ctx,r);
}
function dailyForViewer(ctx,report) {
  if(report.personId===ctx.me.id||managedRecord(ctx,report))return report;
  if(!report.submittedAt||!ctx.permissions.can('reports'))return null;
  const author=ctx.byId.get(report.personId);
  const canRead=isDirectAssistant(ctx,author)||(ctx.me.orgRole==='储备'&&canSeeShopDiaryAuthor(ctx,author));
  if(!canRead||report.teamId!==author.teamId)return null;
  return {...report,history:(report.history||[]).filter(version=>version.submittedAt&&version.teamId===report.teamId)};
}
function personSnapshot(p) {return {personId:p.id,personName:p.name,role:p.role,teamId:p.teamId,teamName:p.teamName,supervisorId:p.supervisorId,...scopeSnapshot(p)};}
function actionOptions(ctx,t) {
  const actions=[];
  if(isTaskAssignee(t,ctx.me.id)&&!terminal(t)&&t.status!=='待检查') {
    if(['待执行','已退回'].includes(t.status))actions.push('start');
    actions.push('progress','submit');
  }
  if(isTaskAssignee(t,ctx.me.id)&&t.status==='待检查')actions.push('submit');
  if(t.reviewer===ctx.me.id&&t.status==='待检查')actions.push('approve','return');
  if(canEditTask(ctx,t)&&!terminal(t))actions.push('edit','cancel');
  if((ctx.director||ctx.manager&&managedRecord(ctx,t)||isTaskAssignee(t,ctx.me.id))&&!terminal(t)&&t.status!=='待检查'&&ctx.active.some(p=>canAssign(ctx,p)))actions.push('split');
  if(canReviewTask(ctx,t)&&t.status==='已完成')actions.push('review');
  if(ctx.director&&!t.team_id)actions.push('confirmTeam');
  return actions.filter(action=>ctx.permissions.can(workTaskActionFeature(action),"edit"));
}
function decorate(ctx,t,now=Date.now()) {
  const due=time(t.due_at);
  const overdue=taskOverdue(t,now);
  const dueSoon=!terminal(t)&&t.status!=='待检查'&&due>now&&due-now<=ctx.config.dueSoonMinutes*60000;
  const reviewHours=t.status==='待检查'&&t.submitted_at?Math.max(0,(now-time(t.submitted_at))/3600000):0;
  const assigneePeople=taskAssigneeIds(t).map(id=>({
    id,name:(id===t.assignee&&t.assignee_name)||ctx.byId.get(id)?.name||'历史员工',teamName:ctx.byId.get(id)?.teamName||''
  }));
  return {...t,state:stateOf(t),overdue,dueSoon,reviewHours:Math.floor(reviewHours),reviewLate:reviewHours>ctx.config.reviewHours,
    stale:!terminal(t)&&['紧急','高'].includes(t.priority)&&(now-time(t.updated_at))/3600000>ctx.config.staleHours,
    publisherName:t.publisher_name||ctx.byId.get(t.publisher)?.name||'历史发布人',assigneeName:t.assignee_name||ctx.byId.get(t.assignee)?.name||'历史员工',reviewerName:t.reviewer_name||ctx.byId.get(t.reviewer)?.name||'历史验收人',
    assigneePeople,actions:actionOptions(ctx,t)};
}
function visibleBatches(ctx, tasks) {
  const batches = new Map();
  for (const task of tasks) {
    if (!task.batch_id || (task.publisher !== ctx.me.id && !ctx.director)) continue;
    if (!batches.has(task.batch_id)) batches.set(task.batch_id, []);
    batches.get(task.batch_id).push(task);
  }
  return batches;
}
function batchSummary(tasks) {
  const active = tasks.filter(task => task.status !== '已取消');
  const submitted = active.filter(task => ['待检查', '已完成'].includes(task.status)).length;
  let state = '进行中';
  if (!active.length) state = '已取消';
  else if (active.every(task => task.status === '已完成')) state = '已完成';
  else if (submitted === active.length) state = '待验收';
  else if (active.every(task => task.status === '待执行')) state = '待开始';
  return { state, submitted, total: active.length };
}
function stats(tasks,from,to) {
  const active=tasks.filter(t=>t.status!=='已取消');
  const due=active.filter(t=>within(t.due_at,from,to));
  const completed=due.filter(t=>t.status==='已完成'&&localDay(t.completed_at)<=to);
  const submitted=due.filter(t=>t.first_submitted_at&&time(t.first_submitted_at)<=time(t.due_at));
  const accepted=due.filter(t=>t.accepted_submission_at&&time(t.accepted_submission_at)<=time(t.due_at));
  const reviews=active.flatMap(t=>(t.events||[]).filter(e=>within(e.at,from,to)&&['检查通过','退回修改'].includes(e.action)));
  return {total:active.length,roots:active.filter(t=>!t.parent_id).length,children:active.filter(t=>t.parent_id).length,
    created:active.filter(t=>within(t.created_at,from,to)).length,due:due.length,completed:completed.length,
    completedEvents:active.filter(t=>within(t.completed_at,from,to)).length,pending:active.filter(t=>t.status==='待检查').length,
    overdue:active.filter(t=>t.overdue).length,completionRate:rate(completed.length,due.length),onTimeSubmissionRate:rate(submitted.length,due.length),validSubmissionRate:rate(accepted.length,due.length),onTimeCompletionRate:rate(due.filter(t=>t.completed_at&&time(t.completed_at)<=time(t.due_at)).length,due.length),
    overdueRate:rate(due.filter(t=>t.overdue).length,due.length),reviewPassRate:rate(reviews.filter(e=>e.action==='检查通过').length,reviews.length),
    returnCount:active.reduce((n,t)=>n+(t.return_count||0),0)};
}
async function dailyDraft(ctx,allTasks,date,workRows,dailyRows=[],issueRows=[]) {
  const relevant=allTasks.filter(t=>localDay(t.created_at||t.events?.[0]?.at)<=date&&(within(t.created_at,date,date)||within(t.completed_at,date,date)||within(t.submitted_at,date,date)||(t.events||[]).some(e=>within(e.at,date,date))||(!terminal(t)&&localDay(t.start_at)<=date)));
  const snapshot=t=>({id:t.id,title:t.title,status:stateOf(t),publisher:t.publisher,assignee:t.assignee,assigneeName:t.assignee_name||ctx.byId.get(t.assignee)?.name||'',reviewer:t.reviewer,teamId:t.team_id,shopId:t.shop_id||'',shopName:t.shop_name||'',dueAt:t.due_at,progress:t.progress||0,completedAt:t.completed_at||'',submittedAt:t.submitted_at||''});
  const result={tasks:relevant.filter(t=>isTaskAssignee(t,ctx.me.id)||[t.publisher,t.reviewer].includes(ctx.me.id)).map(snapshot),work:workRows.filter(w=>w.personId===ctx.me.id&&w.date===date).map(copy)};
  if(['经理','主管'].includes(ctx.me.role)) {
    const absence=await eligibility(ctx,date);
    result.team={id:ctx.me.teamId,name:ctx.me.name+'管理范围',tasks:relevant.filter(t=>managedRecord(ctx,t)||t.assignee===ctx.me.id).map(snapshot),
      work:workRows.filter(w=>visibleRecord(ctx,w)&&w.date===date).map(copy),
      issues:issueRows.filter(i=>visibleRecord(ctx,i)&&i.date<=date&&(i.date===date||i.status!=='已解决')).map(copy),
      members:ctx.visiblePeople.map(p=>({id:p.id,name:p.name,required:Boolean(absence.get(p.id)?.required),submitted:Boolean(dailyRows.find(r=>r.personId===p.id&&r.date===date&&r.submittedAt))}))};
  }
  return result;
}
export async function centerData(user,query={}) {
  const policy=permissionsFor(user,'work');if(!policy.any())fault('组织中心未授予工作中心功能权限',403);
  const {ctx,rows}=await visibleTasks(user); const {from,to}=range(query),today=day();
  const diaryScopes=diarySettingsScopes(ctx.me);
  const diaryOwner=diarySettingsOwner(ctx,query.diaryTeamId);
  const reportView=query.view==='reports'&&policy.can('reports');
  const canReadShopAuthor=id=>canSeeShopDiaryAuthor(ctx,ctx.byId.get(String(id)));
  const reportPeople=reportView?ctx.active.filter(p=>canReadShopAuthor(p.id)):ctx.visiblePeople;
  const personMatches=p=>(!query.team||p.teamId===query.team)&&(!query.person||p.id===query.person)&&(!query.role||p.role===query.role)&&(!query.department||p.department===query.department)&&(!query.board||p.board===query.board);
  const [daily,works,issues,notices,absence,shopDiarySummary,diaryTemplate]=await Promise.all([
    records('daily'),records('work'),records('issue'),records('notice'),eligibility(ctx,to),
    reportView&&!query.detail?diarySummary({from,to,personId:query.person,shopId:query.shop},canReadShopAuthor,id=>personMatches(ctx.byId.get(String(id))),diaryScopes,
      id=>diarySettingsScopes(ctx.byId.get(String(id)))):null,
    diaryReportTemplate(diaryOwner)
  ]);
  const batches=new Map([...visibleBatches(ctx,rows)].map(([id,tasks])=>[id,batchSummary(tasks)]));
  let tasks=rows.map(t=>({...decorate(ctx,t),batch:batches.get(t.batch_id)})).filter(t=>localDay(t.created_at||t.events?.[0]?.at)<=to && (within(t.due_at,from,to)||within(t.created_at||t.events?.[0]?.at,from,to)||within(t.completed_at,from,to)||(!terminal(t)&&localDay(t.start_at)<=to)));
  const relevant=(t,includePerson=true)=>(!query.team||t.team_id===query.team)&&(!includePerson||!query.person||isTaskAssignee(t,query.person))&&(!query.shop||t.shop_id===query.shop)&&(!query.role||ctx.byId.get(t.assignee)?.role===query.role)&&(!query.department||(t.department||ctx.byId.get(t.assignee)?.department)===query.department)&&(!query.board||(t.board||ctx.byId.get(t.assignee)?.board)===query.board);
  const publishedTasks=query.person?tasks.filter(t=>t.publisher===query.person&&relevant(t,false)):[];
  tasks=tasks.filter(t=>relevant(t));
  const selectedShop=ctx.bundle.shops.find(s=>String(s.id)===query.shop)?.name;
  const filteredPeople=reportPeople.filter(p=>personMatches(p)&&(!query.shop||p.visibleShops.includes(selectedShop)));
  const recordMatches=r=>(!query.team||r.teamId===query.team)&&(!query.person||r.personId===query.person)&&(!query.role||normalizedRole(r.role||ctx.byId.get(r.personId)?.role)===query.role)&&(!query.department||(r.department||ctx.byId.get(r.personId)?.department)===query.department)&&(!query.board||(r.board||ctx.byId.get(r.personId)?.board)===query.board)&&(!query.shop||r.shopId===query.shop||r.snapshot?.tasks?.some(t=>t.shopId===query.shop)||r.taskId&&tasks.some(t=>t.id===r.taskId&&t.shop_id===query.shop));
  const visibleDaily=daily.filter(r=>recordMatches(r)&&r.date>=from&&r.date<=to).map(r=>dailyForViewer(ctx,r)).filter(Boolean);
  const visibleWork=works.filter(r=>visibleRecord(ctx,r)&&recordMatches(r)&&r.date>=from&&r.date<=to);
  const visibleIssues=issues.filter(r=>visibleRecord(ctx,r)&&recordMatches(r)&&r.date<=to);
  const people=filteredPeople.map(p=>{
    const own=tasks.filter(t=>isTaskAssignee(t,p.id)), report=daily.find(r=>r.personId===p.id&&r.date===to);
    const obligation=absence.get(p.id)||{required:false,reason:'无需提交'};
    return {...p,metrics:stats(own,from,to),reportStatus:report?.submittedAt?(report.late?'迟交':'已提交'):obligation.required?'未提交':'无需提交',reportReason:obligation.reason,required:obligation.required,
      received:own.length,published:tasks.filter(t=>t.publisher===p.id).length,workCount:visibleWork.filter(w=>w.personId===p.id).length};
  });
  const teamMap=new Map();
  for(const p of people) if(p.teamId&&!teamMap.has(p.teamId)) teamMap.set(p.teamId,{id:p.teamId,name:p.teamName,supervisorId:p.teamLeaderId,kind:p.teamKind,board:p.board,department:p.department});
  for(const t of tasks) if(t.team_id&&!teamMap.has(t.team_id))teamMap.set(t.team_id,{id:t.team_id,name:t.team_name,supervisorId:t.team_leader_id||t.supervisor_id,kind:t.team_kind||'主管团队',board:t.board,department:t.department});
  const teams=[...teamMap.values()].map(team=>{
    const teamTasks=tasks.filter(t=>t.team_id===team.id), members=people.filter(p=>p.teamId===team.id);
    const should=members.filter(p=>p.required).length,done=members.filter(p=>p.required&&['已提交','迟交'].includes(p.reportStatus)).length;
    const events=teamTasks.flatMap(t=>(t.events||[]).filter(e=>within(e.at,from,to)&&e.actor===team.supervisorId));
    const reviews=teamTasks.flatMap(t=>(t.events||[]).flatMap((e,i)=>{
      if(e.actor!==team.supervisorId||!within(e.at,from,to)||!['检查通过','退回修改'].includes(e.action))return [];
      const submitted=t.events.slice(0,i).reverse().find(prior=>prior.action==='提交检查');
      return [{timely:submitted&&(time(e.at)-time(submitted.at))/3600000<=ctx.config.reviewHours}];
    }));
    const reports=visibleDaily.filter(r=>r.personId===team.supervisorId&&r.date===to&&r.submittedAt);
    const ownIssues=visibleIssues.filter(r=>r.teamId===team.id&&r.date>=from&&r.date<=to);
    return {...team,members:members.length,metrics:stats(teamTasks,from,to),selfPublished:teamTasks.filter(t=>t.publisher===team.supervisorId&&within(t.created_at||t.events?.[0]?.at,from,to)).length,
      directorPublished:teamTasks.filter(t=>t.publisher_role==='总监').length,managerPublished:teamTasks.filter(t=>t.publisher_role==='经理').length,operatorPublished:teamTasks.filter(t=>t.publisher_role==='运营').length,
      accepted:events.filter(e=>e.action==='检查通过').length,reviewed:events.filter(e=>['检查通过','退回修改'].includes(e.action)).length,
      timelyReviewRate:rate(reviews.filter(r=>r.timely).length,reviews.length),issueResolutionRate:rate(ownIssues.filter(i=>i.status==='已解决').length,ownIssues.length),
      issues:ownIssues.length,resolved:ownIssues.filter(i=>i.status==='已解决').length,training:visibleWork.filter(w=>w.personId===team.supervisorId&&w.category==='员工培养').length,
      reportRate:rate(done,should),dailyStatus:reports.length?'已提交':members.find(p=>p.id===team.supervisorId)?.reportStatus||'无需提交'};
  });
  const counts=stats(tasks,from,to);counts.should=people.filter(p=>p.required).length;counts.reported=people.filter(p=>p.required&&['已提交','迟交'].includes(p.reportStatus)).length;counts.missing=counts.should-counts.reported;counts.reportRate=rate(counts.reported,counts.should);
  const alerts=[...tasks.filter(t=>t.overdue||t.reviewLate||t.blocked||t.stale).map(t=>({id:t.id,type:'task',title:t.title,person:t.reviewLate?t.reviewerName:t.assigneeName,reason:[t.overdue?'任务逾期':'',t.reviewLate?'验收超时 '+t.reviewHours+' 小时':'',t.blocked?'执行有阻碍':'',t.stale?'重点任务长时间未更新':''].filter(Boolean).join(' · ')})),
    ...people.filter(p=>p.required&&p.reportStatus==='未提交'&&Date.now()>time(to+'T'+ctx.config.deadline)).map(p=>({id:p.id,type:'person',title:p.name+' 尚未提交日报',person:p.name,reason:'截止 '+ctx.config.deadline})),
    ...visibleIssues.filter(i=>i.status!=='已解决'&&i.escalated).map(i=>({id:i.id,type:'issue',title:i.title,person:i.personName,reason:'需要上级协调'}))];
  const currentDaily=daily.find(r=>r.personId===ctx.me.id&&r.date===to)||null;
  const todayDaily=to===today?currentDaily:daily.find(r=>r.personId===ctx.me.id&&r.date===today);
  const badges=await navigationBadges(ctx,rows,today,todayDaily,to===today?absence:undefined);
  const draft=await dailyDraft(ctx,rows,to,works,daily,issues);
  const timeline=[...rows.filter(t=>relevant(t,false)).flatMap(t=>(t.events||[]).filter(e=>within(e.at,from,to)&&(!query.person||[t.assignee,t.publisher,t.reviewer,e.actor].includes(query.person))).map(e=>({at:e.at,action:e.action,title:t.title,actor:ctx.byId.get(e.actor)?.name||e.actor_name||'历史员工',taskId:t.id,note:e.note}))),
    ...visibleWork.filter(w=>!query.person||w.personId===query.person).map(w=>({at:w.createdAt,action:'登记自主工作',title:w.title,actor:w.personName,note:w.result})),
    ...visibleDaily.filter(r=>r.submittedAt&&(!query.person||r.personId===query.person)).map(r=>({at:r.submittedAt,action:'提交日报',title:r.date+' 日报',actor:r.personName}))].sort((a,b)=>time(b.at)-time(a.at));
  const trend=[];for(let d=new Date(from+'T00:00:00Z');day(d)<=to;d=new Date(d.getTime()+86400000)) {const date=d.toISOString().slice(0,10);trend.push({date,created:tasks.filter(t=>within(t.created_at,date,date)).length,completed:tasks.filter(t=>within(t.completed_at,date,date)).length});}
  const departments=ctx.boards.filter(b=>!query.board||b.code===query.board).map(b=>{const members=people.filter(p=>p.board===b.code),boardTasks=tasks.filter(t=>(t.board||ctx.byId.get(t.assignee)?.board)===b.code);return {id:b.code,name:b.name,members:members.length,metrics:stats(boardTasks,from,to),reported:members.filter(p=>p.required&&['已提交','迟交'].includes(p.reportStatus)).length,should:members.filter(p=>p.required).length};});
  const managers=ctx.visiblePeople.filter(p=>p.role==='经理').map(p=>{const managedPeople=people.filter(m=>m.id===p.id||m.ancestorIds.includes(p.id)),ownTasks=tasks.filter(t=>t.assignee===p.id||(t.scope_ids?t.scope_ids.includes(p.id):managedPeople.some(m=>m.teamId===t.team_id)));return {id:p.id,name:p.name,members:managedPeople.length,teams:managedPeople.filter(m=>m.role==='主管'||m.orgRole==='储备').length,metrics:stats(ownTasks,from,to),published:tasks.filter(t=>t.publisher===p.id).length,directorPublished:ownTasks.filter(t=>t.publisher_role==='总监').length};});
  const options={roles:WORK_ROLES,reportPolicyRoles:REPORT_POLICY_ROLES,boards:ctx.boards.map(b=>({id:b.code,name:b.name})),departments:[...new Set(reportPeople.map(p=>p.department).filter(Boolean))],
    people:reportPeople.map(p=>({id:p.id,name:p.name,role:p.role,orgRole:p.orgRole,teamId:p.teamId,teamName:p.teamName,parentId:p.parentId,board:p.board,department:p.department})),
    assignees:ctx.active.filter(p=>canAssign(ctx,p)).map(p=>({id:p.id,name:p.name,role:p.role,teamId:p.teamId,teamName:p.teamName,supervisorId:p.supervisorId,shops:p.visibleShops,reviewerIds:allowedReviewers(ctx,p).map(r=>r.id)})),
    reviewers:reviewerOptions(ctx).map(p=>({id:p.id,name:p.name})),shops:ctx.bundle.shops.filter(s=>s.kind!=='店群'&&(ctx.director||ctx.visiblePeople.some(p=>p.visibleShops.includes(s.name)))).map(s=>({id:String(s.id),name:s.name}))};
  const canManage=canUseWorkSettings(ctx);
  const canManageProductProofTemplates=canEditProductProofTemplatesFor(ctx);
  const reportFields=diaryTemplate?.reportFields||ctx.config.reportFields;
  const teamTemplateHistory=diaryTemplate?.scopeId===diaryOwner.id
    ? (diaryTemplate.history||[]).map(entry=>({...entry,recordId:DIARY_TEMPLATE_KIND+':'+diaryOwner.id}))
    : [];
  const settingsView=canManage?visibleTemplateSettings(ctx,{...ctx.config,reportFields,history:[
    ...(ctx.config.history||[]),...teamTemplateHistory
  ].sort((a,b)=>a.at.localeCompare(b.at))}):{
    reportFields:personalReportFields(ctx.me,reportFields),deadline:ctx.config.deadline,reviewHours:ctx.config.reviewHours
  };
  const result={ok:true,from,to,today,assistantPerformance:performanceScope(user,ctx).allowed,me:{id:ctx.me.id,name:ctx.me.name,role:ctx.me.role,orgRole:ctx.me.orgRole,teamId:ctx.me.teamId},counts,badges,teams,departments,managers,people,tasks,publishedTasks,timeline,trend,alerts,works:visibleWork,issues:visibleIssues,dailies:visibleDaily,draft,currentDaily,notices:notices.filter(n=>n.personId===ctx.me.id),options,
    permissions:Object.fromEntries(WORK_FEATURES.map(f=>[f.id,Object.fromEntries(["see","enter","edit"].map(right=>[right,f.id==='work.settings'?canUseWorkSettings(ctx,right):ctx.permissions.can(f.id.slice(5),right)]))])),tabs:WORK_FEATURES.filter(f=>f.tab).map(({id,name,tab})=>({id,name,tab})),
    settings:settingsView,reportTemplateRoles:canManage?reportTemplateRoles(ctx):[],reportTemplateRevision:diaryTemplate?.templateRevision??(ctx.config.revision||0),
    reportTemplateSource:diaryTemplate?.scopeId||'',diarySettingsScope:diaryOwner.role==='总监'?'全公司默认':diaryOwner.name+'及下属',
    diarySettingsTeamId:diaryOwner.id===ctx.me.id?'':diaryOwner.id,
    diarySettingsTeams:ctx.director&&canManage?ctx.active.filter(p=>p.role==='经理').map(({id,name})=>({id,name})):[],
    canManage,canManageProductProofTemplates,legacyAdmin:canManage&&isWorkAdmin(user),canViewManagement:ctx.management&&ctx.permissions.can("management"),canPublish:options.assignees.length>0&&ctx.permissions.can("publish","edit")};
  const summary=['overview','people','management','statistics','export'].some(f=>policy.can(f));
  if(!summary&&!policy.can('tasks')&&!policy.can('acceptance')&&!policy.can('reports')){result.tasks=[];result.publishedTasks=[];result.alerts=[];result.timeline=[];}
  if(!summary&&!policy.can('reports')){result.dailies=[];result.currentDaily=null;result.draft={tasks:[],work:[]};}
  if(!summary&&!policy.can('reports')&&!policy.can('records'))result.works=[];
  if(!summary&&!policy.can('records'))result.issues=[];
  if(!summary){result.teams=[];result.departments=[];result.managers=[];result.trend=[];if(!reportView)result.people=result.people.filter(p=>p.id===ctx.me.id);}
  if(shopDiarySummary)result.shopDiarySummary=shopDiarySummary;
  if(!policy.can('messages'))result.notices=[];
  if(!policy.can('publish')){result.options.assignees=[];result.options.reviewers=[];}
  return result;
}
export async function saveDaily(user,input) {
  if(!permissionsFor(user,'work').can('reports','edit'))fault('组织中心未授予此操作权限',403);
  const {ctx,rows}=await visibleTasks(user);const date=clean(input.date,10);
  if(!validDay(date)||date>day())fault('请选择今天或之前的工作日期');
  const id='daily:'+ctx.me.id+':'+date,previous=await record(id);
  const revision=Number(input.revision)||0;if((previous?.revision||0)!==revision)fault('日报已更新，请刷新',409);
  const now=stamp(), submit=input.submit===true, late=Date.now()>time(date+'T'+ctx.config.deadline);
  if(previous?.submittedAt&&!submit)fault('此日报已正式提交，请使用「提交日报」保存新版本');
  if(submit&&late&&!ctx.config.allowLate&&!previous?.submittedAt)fault('当前规则不允许补交');
  let shopChanges = null;
  if (input.shopDiary !== undefined) {
    shopChanges = await prepareDiarySave(user, {
      ...input.shopDiary,
      date,
      status: submit ? '已提交' : '草稿'
    }, false, true, diarySettingsScopes(ctx.me), diaryShopScope(ctx));
    if (!shopChanges.ok) fault(shopChanges.error, shopChanges.statusCode);
  }
  const notes={};for(const [k,v]of Object.entries(input.notes||{}).slice(0,30))notes[clean(k,80)]=clean(v);
  const [workRows,dailyRows,issueRows]=await Promise.all([records('work'),records('daily'),records('issue')]);
  const snapshot=await dailyDraft(ctx,rows,date,workRows,dailyRows,issueRows);
  if(submit&&snapshot.team) {const me=snapshot.team.members.find(p=>p.id===ctx.me.id);if(me)me.submitted=true;}
  const history=copy(previous?.history||[]);if(previous)history.push({...previous,history:undefined});
  const composerImages=await saveComposerImages(input.composerImages,Object.keys(notes),previous?.composerImages,ctx.me.id,{daily:true});
  const pendingShopReports = shopChanges ? shopChanges.pending : previous?.pendingShopReports;
  const reviewer = ctx.byId.get(ctx.me.scopeIds?.[0]);
  if (submit && !previous?.submittedAt && reviewer) {
    const url = new URL(workLink('reports'));
    url.searchParams.set('date', date);
    const key = createHash('sha256').update(JSON.stringify([id, reviewer.id])).digest('hex');
    shopChanges = withNotice(shopChanges, {
      id: 'daily-submitted:' + key, personId: reviewer.id, personName: reviewer.name,
      reminderKind: 'daily_submitted', workDate: date, title: '下级已提交日报',
      text: ctx.me.name + '已提交 ' + date + ' 的日报。', url: url.href, button: '查看日报',
      createdAt: now, readAt: null, deliveryStatus: 'sent', channel: 'desktop', sentAt: now,
    });
  }
  return writeRecord('daily',id,{...personSnapshot(ctx.me),date,notes,composerImages,snapshot,createdAt:previous?.createdAt||now,
    submittedAt:previous?.submittedAt||(submit?now:null),late:previous?.submittedAt?previous.late:submit&&late,
    lastSubmittedAt:submit?now:previous?.lastSubmittedAt||null,history,
    ...(pendingShopReports?.length ? { pendingShopReports } : {})},revision,shopChanges);
}
export async function saveWork(user,input) {
  if(!permissionsFor(user,'work').can('records','edit'))fault('组织中心未授予此操作权限',403);
  const ctx=await access(user);const title=clean(input.title,200), date=clean(input.date,10);
  if(!title||!validDay(date)||date>day())fault('请填写事项和有效工作日期');
  const id=clean(input.id,80)||randomUUID(),old=await record(id);
  if(old&&(old.kind!=='work'||old.personId!==ctx.me.id))fault('无权修改此工作',403);
  const shopId=clean(input.shopId,80);if(shopId&&!ctx.bundle.shops.some(s=>String(s.id)===shopId&&ctx.me.visibleShops.includes(s.name)))fault('店铺不在本人职责范围内',403);
  const history=copy(old?.history||[]);if(old)history.push({...old,history:undefined});
  return writeRecord('work',id,{...personSnapshot(ctx.me),title,date,composerImages:await saveComposerImages(input.composerImages,['content','result'],old?.composerImages,ctx.me.id),content:clean(input.content),result:clean(input.result),category:clean(input.category,80)||'自主工作',shopId,shopName:ctx.bundle.shops.find(s=>String(s.id)===shopId)?.name||'',completedAt:clean(input.completedAt,40),createdAt:old?.createdAt||stamp(),history},Number(input.revision)||0);
}
export async function saveIssue(user,input) {
  if(!permissionsFor(user,'work').can('records','edit'))fault('组织中心未授予此操作权限',403);
  const ctx=await access(user);const id=clean(input.id,80)||randomUUID(),old=await record(id);
  if(old) {
    if(old.kind!=='issue'||!visibleRecord(ctx,old))fault('没有这个问题',404);
    if(!ctx.management&&ctx.me.id!==old.personId)fault('无权处理此问题',403);
    if(!clean(input.resolution))fault('请填写处理措施');
    const resolutionImages=await saveComposerImages(input.composerImages,['resolution'],(old.composerImages||[]).filter(i=>i.field==='resolution'),ctx.me.id);
    return writeRecord('issue',id,{...old,composerImages:[...(old.composerImages||[]).filter(i=>i.field!=='resolution'),...resolutionImages],status:input.status==='已解决'?'已解决':'处理中',resolution:clean(input.resolution),history:[...(old.history||[]),{at:stamp(),actor:ctx.me.id,composerImages:resolutionImages,resolution:clean(input.resolution),status:input.status}]},Number(input.revision)||0);
  }
  if(!clean(input.title))fault('请填写问题标题');
  if(input.taskId) {const {rows}=await visibleTasks(user);if(!rows.some(t=>t.id===input.taskId))fault('无权关联此任务',403);}
  return writeRecord('issue',id,{...personSnapshot(ctx.me),title:clean(input.title,200),composerImages:await saveComposerImages(input.composerImages,['description','impact','attempts','assistance'],[],ctx.me.id),date:day(),createdAt:stamp(),taskId:clean(input.taskId,80),description:clean(input.description),impact:clean(input.impact),attempts:clean(input.attempts),assistance:clean(input.assistance),escalated:Boolean(input.escalated),status:'待处理',history:[]});
}
function validateReportFields(reportFields) {
  if(!reportFields||typeof reportFields!=='object'||Array.isArray(reportFields))fault('日报模板格式不合法');
  for(const fields of Object.values(reportFields)){
    if(!Array.isArray(fields)||fields.length>30||fields.some(f=>typeof f!=='string'||!f.trim()||f.length>80))fault('日报字段不合法');
  }
}
const templateRole=role=>role==='助理'?'运营助理':role;
function visibleTemplateSettings(ctx,settings){
  if(ctx.canManageSeniorReportTemplates)return settings;
  const roles=reportTemplateRoles(ctx);
  const visibleSnapshot=snapshot=>snapshot?.reportFields?{
    ...snapshot,reportFields:Object.fromEntries(Object.entries(snapshot.reportFields).filter(([role])=>roles.includes(templateRole(role))))
  }:snapshot;
  return {...visibleSnapshot(settings),history:(settings.history||[]).map(entry=>({
    ...entry,before:visibleSnapshot(entry.before),after:visibleSnapshot(entry.after),
    composerImages:(entry.composerImages||[]).filter(image=>!image.field?.startsWith('fields_')||roles.includes(templateRole(image.field.slice(7))))
  }))};
}
function reportSettingsImageFields(ctx){
  return ['reason','fields_助理',...reportTemplateRoles(ctx).map(role=>'fields_'+role)];
}
async function saveScopedReportFields(ctx,input,diaryOwner) {
  const [scopeId,...ancestors]=diarySettingsScopes(diaryOwner);
  const key=DIARY_TEMPLATE_KIND+':'+scopeId;
  const saved=await record(key);
  const current=saved||await scopedDiaryRecord(DIARY_TEMPLATE_KIND,ancestors);
  const revision=current?.templateRevision??(ctx.config.revision||0);
  if(Number(input.revision)!==revision||(input.sourceScope!==undefined&&input.sourceScope!==(current?.scopeId||''))) {
    fault('日报模板已更新，请刷新后重试',409);
  }
  const before=current?.reportFields||ctx.config.reportFields;
  const reportFields={...before,...copy(input.reportFields)};
  const composerImages=await saveComposerImages(input.composerImages,reportSettingsImageFields(ctx),[],ctx.me.id);
  const history=[...(saved?.history||[]),{at:stamp(),actor:ctx.me.id,composerImages,reason:'调整团队岗位日报模板',
    before:{reportFields:before},after:{reportFields}}];
  return visibleTemplateSettings(ctx,await writeRecord(DIARY_TEMPLATE_KIND,key,{scopeId,templateRevision:revision+1,reportFields,history},saved?.revision||0));
}
export async function saveSettings(user,input) {
  const ctx=await access(user);
  if(!canUseWorkSettings(ctx,'edit'))fault('组织中心未授予工作设置编辑权限',403);
  if(['roleOverrides','teamOverrides','reportingOverrides'].some(key=>Object.hasOwn(input,key)))fault('人员角色和汇报关系请在组织中心维护');
  if(Object.hasOwn(input,'collaborations'))fault('派单范围由组织中心的上下级关系决定');
  if(['categories','requiredAttachmentCategories','taskTemplates'].some(key=>Object.hasOwn(input,key)))fault('任务分类、附件要求和任务模板设置已停用');
  const next=copy(ctx.config),allowed=['reportRoles','weekdays','restDays','deadline','allowLate','reviewHours','staleHours','reportFields','taskReminders','dailyReminders','dueSoonMinutes','repeatReminderAt'];
  const diaryOwner=diarySettingsOwner(ctx,input.diaryTeamId,'edit');
  const hasReportFields=Object.hasOwn(input,'reportFields');
  if(hasReportFields){
    validateReportFields(input.reportFields);
    if(Object.keys(input.reportFields).some(role=>!WORK_ROLES.includes(templateRole(role))))fault('日报岗位不合法');
    const roles=reportTemplateRoles(ctx);
    if(Object.keys(input.reportFields).some(role=>!roles.includes(templateRole(role))))fault('总监和经理的补充栏目仅罗成可以修改',403);
  }
  if(diaryOwner.id!==ctx.me.id||(!ctx.director&&hasReportFields)){
    if(!hasReportFields||allowed.some(key=>key!=='reportFields'&&Object.hasOwn(input,key)))fault('请单独保存岗位日报模板');
    return saveScopedReportFields(ctx,input,diaryOwner);
  }
  for(const key of allowed)if(key!=='reportFields'&&Object.hasOwn(input,key))next[key]=copy(input[key]);
  if(hasReportFields)next.reportFields={...ctx.config.reportFields,...copy(input.reportFields)};
  validateReportFields(next.reportFields);
  if(!Array.isArray(next.reportRoles))fault('设置格式不合法：reportRoles');
  if(typeof next.taskReminders!=='boolean'||typeof next.dailyReminders!=='boolean')fault('提醒开关不合法');
  if(!Number.isInteger(next.dueSoonMinutes)||next.dueSoonMinutes<1||next.dueSoonMinutes>1440)fault('到期前提醒应为 1～1440 分钟');
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(next.repeatReminderAt))fault('每日催办时间不合法');
  if(typeof next.allowLate!=='boolean')fault('补交设置不合法');
  next.reportRoles=normalizeReportPolicyRoles(next.reportRoles);
  if(next.reportRoles.some(r=>!REPORT_POLICY_ROLES.includes(r)))fault('日报岗位不合法');
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(next.deadline))fault('日报截止时间不合法');
  if(!Array.isArray(next.weekdays)||next.weekdays.some(n=>!Number.isInteger(n)||n<0||n>6))fault('工作日不合法');
  if(!Array.isArray(next.restDays)||next.restDays.some(d=>!validDay(d)))fault('休息日期不合法');
  for(const key of ['reviewHours','staleHours'])if(!(Number(next[key])>0&&Number(next[key])<=720))fault('提醒时长应为 1～720 小时');
  const composerImages=await saveComposerImages(input.composerImages,reportSettingsImageFields(ctx),[],ctx.me.id);
  next.history=[...(ctx.config.history||[]),{at:stamp(),actor:ctx.me.id,composerImages,reason:clean(input.reason,500)||'调整工作设置',before:Object.fromEntries(allowed.map(k=>[k,ctx.config[k]])),after:Object.fromEntries(allowed.map(k=>[k,next[k]]))}];
  return visibleTemplateSettings(ctx,await writeRecord('settings','settings',next,Number(input.revision)||0));
}
export async function readComposerImage(user,id,parentId,taskId) {
  const ctx=await access(user);let parent;
  if(taskId) { const {rows}=await visibleTasks(user);parent=rows.find(t=>t.id===taskId); }
  else if(parentId==='settings') {
    const ownTemplate=canUseWorkSettings(ctx)&&!ctx.director?await record(DIARY_TEMPLATE_KIND+':'+ctx.me.id):null;
    parent=canUseWorkSettings(ctx)?visibleTemplateSettings(ctx,{...ctx.config,history:[...(ctx.config.history||[]),...(ownTemplate?.history||[])]}):
      {taskTemplates:ctx.config.taskTemplates};
  }
  else {
    const candidate=await record(String(parentId||''));
    if(candidate?.kind==='daily')parent=dailyForViewer(ctx,candidate);
    else if(candidate?.kind===DIARY_TEMPLATE_KIND&&canUseWorkSettings(ctx)&&
      (ctx.director||candidate.scopeId===ctx.me.id))parent=visibleTemplateSettings(ctx,candidate);
    else if(['work','issue'].includes(candidate?.kind)&&visibleRecord(ctx,candidate))parent=candidate;
  }
  if(!parent||!containsComposerImage(parent,id))fault('没有这张图片',404);
  const image=await record(id);if(image?.kind!=='compose-image')fault('没有这张图片',404);
  return image;
}
export const centerRouter=Router();
const wrap=fn=>async(req,res)=>{try {const result=await fn(req,res);if(!res.headersSent)res.json(result);}catch(error){res.status(error.statusCode||500).json({ok:false,error:error.message});}};
centerRouter.get('/image/:id',wrap(async(req,res)=>{
  const image=await readComposerImage(req.user,req.params.id,req.query.record,req.query.task);
  res.set('Cache-Control','private, no-store');
  res.set('X-Content-Type-Options','nosniff');
  res.type(image.mime);
  if(!image.chunkCount){res.send(Buffer.from(image.data,'base64'));return;}
  res.set('Content-Length',String(image.size));
  if(req.method==='HEAD'){res.end();return;}
  await pipeline(readDailyImageChunks(image),res).catch(error=>res.destroy(error));
}));
centerRouter.get('/',wrap((req,res)=>{
  if(req.query.view==='plans'){
    res.set('Cache-Control','private, no-store');
    return listPlans(req.user);
  }
  if(req.query.view==='plan-tasks'){
    res.set('Cache-Control','private, no-store');
    return listPlanTasks(req.user,req.query.q);
  }
  if(req.query.diaryTeamId)res.set('Cache-Control','private, no-store');
  return centerData(req.user,req.query);
}));
centerRouter.put('/',wrap(req=>{
  if(req.body?.resource!=='plan')fault('工作中心操作无效');
  return savePlan(req.user,req.body.id,req.body);
}));
centerRouter.get('/badges',wrap((req,res)=>{
  res.set('Cache-Control','private, no-store');
  return centerBadges(req.user);
}));
centerRouter.get('/reminders',wrap(async req=>{const ctx=await access(req.user);if(!canUseWorkSettings(ctx))fault('组织中心未授予工作设置进入权限',403);return reminderStatus(ctx);}));
centerRouter.get('/tasks/:id',wrap(async req=>{
  if(!canReadTaskDetails(permissionsFor(req.user,'work')))fault('组织中心未授予查看任务权限',403);
  const {ctx,rows}=await visibleTasks(req.user);
  const task=rows.find(t=>t.id===req.params.id)||
    rows.find(t=>t.legacy_batch&&t.batch_id===req.params.id&&t.assignee===ctx.me.id);
  if(!task)fault('没有这条任务',404);
  const members=visibleBatches(ctx,rows).get(task.batch_id);
  const now=Date.now();
  const batch=members&&{...batchSummary(members),members:members.map(member=>({
    id:member.id, name:member.assignee_name||ctx.byId.get(member.assignee)?.name||'历史员工',
    state:stateOf(member), overdue:taskOverdue(member,now), submittedAt:member.submitted_at||''
  }))};
  return {ok:true,task:{...decorate(ctx,task,now),canReply:canReplyToTask(ctx,task)},batch,children:rows.filter(t=>t.parent_id===task.id).map(t=>decorate(ctx,t,now))};
}));
centerRouter.get('/export',wrap(async(req,res)=>{
  const data=await centerData(req.user,req.query);
  res.set('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.set('Content-Disposition',`attachment; filename="work-center.xlsx"; filename*=UTF-8''${encodeURIComponent('工作统计-'+data.from+'.xlsx')}`);
  res.send(exportWorkCenter(data));
}));
const imageChunkBody = raw({ type: 'image/*', limit: DAILY_IMAGE_CHUNK_BYTES, inflate: false });
centerRouter.post(['/daily/image','/'], (req,res,next)=>{
  const taskUpload=req.path==='/';
  if(taskUpload&&(typeof req.query.taskImage!=='string'||!req.query.taskImage))return res.status(400).json({ok:false,error:'任务编号无效'});
  if(!permissionsFor(req.user,'work').can(taskUpload?'execute':'reports','edit'))return res.status(403).json({ok:false,error:'组织中心未授予此操作权限'});
  if(!req.is('image/*'))return res.status(415).json({ok:false,error:'请上传图片文件'});
  imageChunkBody(req,res,error=>{
    if(error)return res.status(error.status||400).json({ok:false,error:'图片分片接收失败，请重试'});
    next();
  });
},wrap(async req=>{
  const taskId=req.path==='/'?req.query.taskImage:'';
  const ctx=await access(req.user);
  if(taskId){
    const [task]=await reminderTasks(taskId);
    if(!task||!isTaskAssignee(task,ctx.me.id)||terminal(task))fault('当前不能为这条任务提交成果',403);
  }
  const {upload,part,last}=req.query;
  if(typeof part!=='string'||!/^\d+$/.test(part)||!['0','1'].includes(last))fault('图片上传编号无效，请重新粘贴');
  const mime=String(req.get('Content-Type')).split(';')[0].trim().toLowerCase();
  return {ok:true,id:await uploadComposerImageChunk(ctx.me.id,upload,Number(part),last==='1',mime,req.body,taskId)};
}));
centerRouter.post('/daily',wrap(async req=>({ok:true,record:await saveDaily(req.user,req.body||{})})));
centerRouter.post('/work',wrap(async req=>({ok:true,record:await saveWork(req.user,req.body||{})})));
centerRouter.post('/issue',wrap(async req=>({ok:true,record:await saveIssue(req.user,req.body||{})})));
centerRouter.put('/settings',wrap(async req=>({ok:true,record:await saveSettings(req.user,req.body||{})})));
function canEditProductProofTemplatesFor(ctx) {
  return (ctx.manager && ['沈子晗','韩梦凯'].includes(ctx.me.name)) ||
    ((ctx.director || ctx.manager) && canUseWorkSettings(ctx,'edit'));
}

centerRouter.route('/settings/diary-fields')
  .get(wrap(async (req,res)=>{
    const ctx=await access(req.user);
    const canViewDiaryFields=canUseWorkSettings(ctx);
    const canEditProductProofTemplates=canEditProductProofTemplatesFor(ctx);
    if(!canViewDiaryFields&&!canEditProductProofTemplates)fault('组织中心未授予工作设置进入权限',403);
    const owner=diarySettingsOwner(ctx,req.query.diaryTeamId);
    res.set('Cache-Control','private, no-store');
    return {...await getCombinedDiaryFields(diarySettingsScopes(owner)),canViewDiaryFields,canEditProductProofTemplates};
  }))
  .put(wrap(async req=>{
    const ctx=await access(req.user);
    const proofEdit=Object.hasOwn(req.body||{},'productProofTemplates');
    const canEditProductProofTemplates=canEditProductProofTemplatesFor(ctx);
    if(proofEdit&&!canEditProductProofTemplates)fault('只有总监和经理可维护所属团队的截图模板',403);
    if(!proofEdit&&!canUseWorkSettings(ctx,'edit'))fault('组织中心未授予工作设置编辑权限',403);
    const owner=diarySettingsOwner(ctx,req.query.diaryTeamId,'edit');
    const scopes=diarySettingsScopes(owner);
    const result=proofEdit ? await saveProductProofTemplates(req.body,scopes) : await saveCombinedDiaryFields(req.body,scopes);
    if(!result.ok)fault(result.error,result.statusCode);
    return {...result,canViewDiaryFields:canUseWorkSettings(ctx),canEditProductProofTemplates};
  }));
centerRouter.get('/notices/desktop',wrap(async(req,res)=>{
  const ctx=await access(req.user);
  if(!ctx.permissions.can('messages'))fault('组织中心未授予消息权限',403);
  res.set('Cache-Control','private, no-store');
  const now=new Date(), notices=await unreadDesktopNotices(ctx.me.id,now);
  const current=await Promise.all(notices.map(async notice=>{
    if(notice.reminderKind!=='review_due')return true;
    const tasks=await reminderTasks(notice.taskId);
    return taskReminderPlan(tasks,ctx,now).some(item=>item.id===notice.id);
  }));
  return {ok:true,account:ctx.me.id,notices:notices.filter((_notice,index)=>current[index])};
}));
centerRouter.post('/notices/desktop',wrap(async(req,res)=>{
  const ctx=await access(req.user);
  if(!ctx.permissions.can('messages')||req.get('x-xm-desktop')!=='1'||req.body?.account!==ctx.me.id) {
    fault('当前账号无法启用桌面提醒',403);
  }
  await enableDesktopReminders(ctx.me.id);
  res.set('Cache-Control','private, no-store');
  return {ok:true};
}));
centerRouter.post('/notices/read',wrap(async req=>{
  const ctx=await access(req.user);
  const desktop=req.get('x-xm-desktop')==='1';
  if(desktop && (!ctx.permissions.can('messages') || req.body?.account!==ctx.me.id)) fault('无法确认此账号的提醒',403);
  return {ok:true,record:await acknowledgeNotice(ctx.me.id,clean(req.body?.id,120),desktop)};
}));
