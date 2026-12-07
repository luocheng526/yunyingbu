import { obligationBundle, diaryObligation } from './diary.js';

export async function eligibility(ctx,date,people=ctx.active) {
  const {bundle,reportsByPerson,attendance}=await obligationBundle(date);
  const weekday=new Date(date+'T12:00:00+08:00').getUTCDay();
  const {weekdays,restDays,reportRoles}=ctx.config;
  const onDay=weekdays.includes(weekday)&&!restDays.includes(date);
  const originalPeople=new Map(ctx.bundle.people.map(person=>[String(person.id),person]));
  const eligible=new Map();
  for(const p of people) {
    const role=p.orgRole==='储备'?'储备':p.role;
    const included=reportRoles.includes(role);
    const pending=Boolean(attendance.get(Number(p.id))?.pending);
    if(!included||!onDay){
      eligible.set(p.id,{required:false,reason:!included?'岗位无需提交':'非填报工作日',pending});
      continue;
    }
    const obligation=await diaryObligation({person:originalPeople.get(p.id)||p,date,onRoster:false,templateFilled:false,templateLabels:[],bundle,reportsByPerson,attendance});
    eligible.set(p.id,{required:!obligation.exempt,reason:obligation.exempt?obligation.note:pending?'考勤待核对':'',pending});
  }
  return eligible;
}
