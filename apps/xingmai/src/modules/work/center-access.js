import { permissionsFor } from '../people/feature-policy.js';
import { orgPeople, matchPerson, orgBoardName, ORG_BOARDS, isWorkAdmin } from './store.js';
import { loadOrg } from './diary.js';
import { DEFAULT_SETTINGS, settings, fault, scopedDiaryRecord } from './center-db.js';

export const WORK_ROLES=['总监','经理','主管','运营','运营助理','员工'];
export const roleLevel=role=>({总监:5,经理:4,主管:3,运营:2,运营助理:1,员工:1})[role]||1;
export function normalizedRole(role){
  const value=String(role||'').trim();
  if(value.endsWith('总监'))return '总监';
  if(value.endsWith('经理'))return '经理';
  if(value.endsWith('主管')||value==='主管/储备')return '主管';
  if(['运营','店长'].includes(value))return '运营';
  if(['助理','运营助理'].includes(value))return '运营助理';
  return '员工';
}
const cleanDepartment=p=>!p.department||['其他','未分配'].includes(p.department)?orgBoardName(p.board)||'未归属部门':p.department;
const ORG_REPORTING_LINE=[
  ['director','总监'],['lineManager','经理'],['supervisor','主管'],
  ['reserve','储备'],['operator','运营'],['assistant','运营助理']
];
function reportingRank(person){
  const role=person.orgRole==='储备'?'储备':person.role;
  const rank=ORG_REPORTING_LINE.findIndex(([,post])=>role===post);
  return rank<0?ORG_REPORTING_LINE.length:rank;
}

function reportingLeaders(person, byId, activeByName) {
  const ancestors = person.ancestorIds.map(id => byId.get(id));
  const isManager = candidate => candidate.role === '经理';
  const isSupervisor = candidate => candidate.role === '主管';
  const isReserve = candidate => candidate.orgRole === '储备';
  const assigned = (field, matches) => {
    const candidate = activeByName.get(person[field]);
    return candidate && candidate.id !== person.id && matches(candidate) ? candidate : null;
  };
  const within = (candidate, leader) => !leader || candidate.ancestorIds.includes(leader.id);
  const explicitManager = assigned('lineManager', isManager);
  const supervisor = assigned('supervisor', isSupervisor) ||
    ancestors.find(candidate => isSupervisor(candidate) && within(candidate, explicitManager));
  const reserve = assigned('reserve', isReserve) ||
    ancestors.find(candidate => isReserve(candidate) && within(candidate, supervisor || explicitManager));
  return { reserve, supervisor, manager: explicitManager || ancestors.find(isManager) };
}

export async function organizationContext(){
  const [bundle,config]=await Promise.all([loadOrg(),settings()]);
  const listed=await orgPeople(bundle);
  const people=listed.map(person=>({...person,id:String(person.id),orgRole:person.role,
    role:normalizedRole(person.role),department:cleanDepartment(person),boardName:orgBoardName(person.board)||person.board||'未归属板块'}));
  const byId=new Map(people.map(p=>[p.id,p]));
  const activeByName=new Map();
  for(const person of people.filter(p=>p.status!=='离职'&&p.name)){
    activeByName.set(person.name,activeByName.has(person.name)?null:person);
  }
  const ranks=new Map(people.map(p=>[p.id,reportingRank(p)]));
  for(const p of people){
    const rank=ranks.get(p.id);
    const eligible=candidate=>candidate&&candidate.status!=='离职'&&ranks.get(candidate.id)<rank;
    const parent=ORG_REPORTING_LINE.slice(0,rank).reverse()
      .map(([field])=>activeByName.get(p[field])).find(eligible);
    const recorded=byId.get(p.managerId);
    const direct=parent||(eligible(recorded)?recorded:null);
    p.parentId=direct?.id||'';
    p.parentName=direct?.name||'';
  }
  for(const p of people){
    const ancestors=[];let next=byId.get(p.parentId);const seen=new Set([p.id]);
    while(next&&!seen.has(next.id)){seen.add(next.id);ancestors.push(next);next=byId.get(next.parentId);}
    p.ancestorIds=ancestors.map(a=>a.id);p.scopeIds=ancestors.filter(a=>['总监','经理','主管'].includes(a.role)).map(a=>a.id);p.managerIds=ancestors.filter(a=>a.role==='经理').map(a=>a.id);
  }
  for(const p of people){
    const lineage=reportingLeaders(p,byId,activeByName);
    const lead=p.role==='主管'||p.orgRole==='储备'?p:lineage.reserve||lineage.supervisor;
    const manager=p.role==='经理'?p:lineage.manager;
    p.supervisorId=(p.role==='主管'?p:lineage.supervisor)?.id||'';
    p.teamLeaderId=lead?.id||manager?.id||'';
    p.teamKind=lead?(lead.orgRole==='储备'?'储备团队':'主管团队'):manager?'经理直属团队':'部门';
    p.teamId=p.role==='总监'?'':lead?'team-'+lead.id:manager?'manager-'+manager.id:'department:'+encodeURIComponent(p.board+':'+p.department);
    p.teamName=p.role==='总监'?'公司管理':lead?lead.name+'团队':manager?manager.name+'直属团队':p.department;
  }
  return {people,active:people.filter(p=>p.status!=='离职'),byId,activeByName,config,bundle};
}
export async function access(user){
  const [{people,active,byId,activeByName,config,bundle},matched]=await Promise.all([organizationContext(),matchPerson(user)]);
  const login=String(user?.username||'').trim(),exact=people.filter(p=>p.username===login),candidates=exact.length?exact:people.filter(p=>p.name===login);
  const legacyOwner=['罗成','luocheng'].includes(login)&&matched&&[matched.username,matched.name,matched.employeeNo].some(v=>['罗成','luocheng','XM001'].includes(v));
  const me=candidates.length===1?candidates[0]:legacyOwner?byId.get(String(matched.id)):null;
  if(!me||me.status==='离职')fault('当前账号未关联在职员工，请先核对组织中心',403);
  const ctx={me,people,active,byId,activeByName,config,bundle,permissions:permissionsFor(user,"work"),director:me.role==='总监',manager:me.role==='经理',management:['总监','经理','主管'].includes(me.role)};
  ctx.canManageSeniorReportTemplates=ctx.director&&isWorkAdmin({username:login});
  ctx.visiblePeople=active.filter(p=>canSeePerson(ctx,p));ctx.boards=ORG_BOARDS.filter(b=>ctx.director||ctx.visiblePeople.some(p=>p.board===b.code));return ctx;
}
function inReserveTeam(ctx, teamId) {
  return ctx.me.orgRole === '储备' && Boolean(teamId) && teamId === ctx.me.teamId;
}
export function canSeePerson(ctx,p){
  return Boolean(p)&&(ctx.director||p.id===ctx.me.id||inReserveTeam(ctx,p.teamId)||(ctx.management&&p.ancestorIds.includes(ctx.me.id)));
}
export function canUseWorkSettings(ctx,right='enter'){
  return (ctx.director||ctx.permissions.configured)&&ctx.permissions.can('settings',right);
}
export function reportTemplateRoles(ctx){
  return ctx.canManageSeniorReportTemplates?WORK_ROLES:WORK_ROLES.filter(role=>role!=='总监'&&role!=='经理');
}
export function diarySettingsScopes(person){
  return !person||person.role==='总监' ? [] : [person.id,...(person.ancestorIds||[])];
}
export function diaryShopScope(ctx) {
  const person = ctx.me;
  if (!['运营', '运营助理'].includes(person.role)) return null;
  const { reserve, supervisor, manager } = reportingLeaders(person, ctx.byId, ctx.activeByName);
  const owner = reserve || supervisor || manager;
  if (!owner) return null;
  const level = reserve ? 'reserve' : supervisor ? 'supervisor' : 'manager';
  const members = ctx.active.filter(candidate =>
    reportingLeaders(candidate, ctx.byId, ctx.activeByName)[level]?.id === owner.id);
  return { reporterId: person.id, memberIds: [owner.id, ...members.map(candidate => candidate.id)],
    name: owner.name, role: reserve ? '储备' : owner.role };
}
export function diarySettingsOwner(ctx, teamId, right='enter'){
  if(teamId===undefined||teamId==='')return ctx.me;
  if(!ctx.director||!canUseWorkSettings(ctx,right))fault('只有总监可以切换日报设置团队',403);
  const manager=ctx.byId.get(String(teamId));
  if(manager?.role!=='经理'||manager.status==='离职')fault('没有这个在职经理团队',404);
  return manager;
}
export const DIARY_TEMPLATE_KIND='diary-template';
export function diaryReportTemplate(person){
  return scopedDiaryRecord(DIARY_TEMPLATE_KIND,diarySettingsScopes(person));
}
export function personalReportFields(person, fields) {
  if (person.orgRole !== '储备') return { [person.role]: fields[person.role] };
  const supervisorFields = fields.主管;
  return { [person.role]: supervisorFields?.length ? supervisorFields : DEFAULT_SETTINGS.reportFields.主管 };
}
export function canSeeShopDiaryAuthor(ctx,person){
  if(!person)return false;
  if(ctx.me.role==='运营'&&person.role==='运营助理'&&person.parentId===ctx.me.id)return true;
  return canSeePerson(ctx,person);
}
export function isDirectAssistant(ctx,person){
  return ctx.me.role==='运营'&&person?.role==='运营助理'&&person.status!=='离职'&&person.parentId===ctx.me.id;
}
export function canAssign(ctx,target){
  if(!target||target.status==='离职'||target.id===ctx.me.id)return false;
  if(ctx.me.role==='运营')return isDirectAssistant(ctx,target);
  return (ctx.management||ctx.me.orgRole==='储备')&&target.ancestorIds.includes(ctx.me.id);
}
// Saved scopes remain authoritative after a person changes team or manager.
export function managedRecord(ctx,row){
  if(ctx.director)return true;if(!ctx.management)return false;
  const scope=row.scope_ids??row.scopeIds;if(Array.isArray(scope))return scope.includes(ctx.me.id);
  const team=row.team_id??row.teamId;if(ctx.me.role==='主管')return team===ctx.me.teamId&&Boolean(team);
  return Boolean(team)&&ctx.visiblePeople.some(p=>p.teamId===team);
}
export function recordVisible(ctx,row){return row.personId===ctx.me.id||managedRecord(ctx,row)||inReserveTeam(ctx,row.teamId);}
export function taskAssigneeIds(task){
  return [...new Set([task.assignee,...(task.assignees||[])].filter(Boolean))];
}
export function isTaskAssignee(task,personId){return taskAssigneeIds(task).includes(personId);}
export function taskVisible(ctx,t){return isTaskAssignee(t,ctx.me.id)||[t.publisher,t.reviewer,...(t.collaborators||[])].includes(ctx.me.id)||managedRecord(ctx,t)||inReserveTeam(ctx,t.team_id);}
export function canReadTaskDetails(permissions){
  return ['tasks','acceptance','overview','people','management','reports','statistics'].some(feature=>permissions.can(feature));
}
export function canEditTask(ctx,t){return ctx.director||t.publisher===ctx.me.id||(ctx.manager&&managedRecord(ctx,t)&&['主管','运营','助理','运营助理','员工'].includes(t.publisher_role));}
export function canReviewTask(ctx,t){return ctx.director||(ctx.manager&&managedRecord(ctx,t));}
export function canReplyToTask(ctx,task){
  if(!ctx.permissions.can('messages','enter'))return false;
  return (task.publisher===ctx.me.id&&ctx.permissions.can('publish','edit'))||
    (task.reviewer===ctx.me.id&&ctx.permissions.can('acceptance','edit'))||
    (isTaskAssignee(task,ctx.me.id)&&ctx.permissions.can('execute','edit'))||
    (canReviewTask(ctx,task)&&ctx.permissions.can('acceptance','edit'));
}
export function allowedReviewers(ctx,target){
  if(!target)return [];
  if(ctx.director||ctx.manager)return ctx.active.filter(p=>p.id!==target.id&&(p.id===ctx.me.id||(target.ancestorIds.includes(p.id)&&['经理','主管'].includes(p.role)&&roleLevel(p.role)<roleLevel(ctx.me.role))));
  return [ctx.me];
}
export function reviewerOptions(ctx){const ids=new Set([ctx.me.id]);for(const p of ctx.active.filter(p=>canAssign(ctx,p)))for(const r of allowedReviewers(ctx,p))ids.add(r.id);return ctx.active.filter(p=>ids.has(p.id));}
export function scopeSnapshot(p){return {scopeIds:[...p.scopeIds],managerIds:[...p.managerIds],department:p.department,board:p.board,teamLeaderId:p.teamLeaderId,teamKind:p.teamKind};}
export function taskScope(task){return task.team_id?task:{...task,team_id:'',team_name:task.created_at?'团队待确认':'历史任务 · 团队待确认',supervisor_id:'',legacy:!task.created_at};}
