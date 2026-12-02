// Standard role permissions are based on the rights shared by the configured
// members of each group and role. Levels are 1 = see, 2 = enter, 3 = edit.
const assistant = {
  work: 3, "work.overview": 2, "work.tasks": 2, "work.reports": 3,
  "work.execute": 3, "work.records": 3, "work.messages": 2,
  feedback: 3, "feedback.submit": 3,
  profile: 3, "profile.info": 3, "profile.password": 3
};

const operator = {
  ...assistant,
  "home.company": 2,
  shopkeep: 3, "shopkeep.reviews": 3, "shopkeep.violations": 3,
  "shopkeep.shipping": 3, "shopkeep.stock": 3,
  "work.acceptance": 3, "work.publish": 3
};

const lead = {
  ...operator,
  home: 3, "home.realtime": 3,
  academy: 2, "academy.courses": 2, "academy.exams": 2, "academy.handbook": 2,
  agent: 2, "agent.chat": 2, "agent.connect": 2, "agent.history": 2,
  "feedback.open": 3, "feedback.doing": 2, "feedback.closed": 2, "feedback.reject": 2
};

const leadWork = level => ({
  "work.overview": level, "work.people": level, "work.tasks": level,
  "work.reports": level, "work.management": level, "work.acceptance": level,
  "work.statistics": level, "work.messages": level
});

const hanLead = {
  han: 3, "han.selection": 3, "han.goods": 3, "han.paid": 3,
  "han.recharge": 3, "han.training": 3
};
const shenCenter = level => ({
  shen: level, "shen.jingcang": level, "shen.product": level, "shen.paid": level,
  "shen.recharge": level, "shen.training": level, "shen.tasks": level
});

export const SITE_ACL_TEMPLATES = [
  {
    branch: "han", name: "韩梦凯", operator: {
      home: 2, "home.realtime": 1, ...hanLead,
      "han.selection": 2, "han.goods": 2, "han.training": 2
    },
    lead: hanLead
  },
  {
    branch: "shen", name: "沈子晗",
    operator: { home: 3, "home.realtime": 3, ...shenCenter(2) },
    lead: shenCenter(3)
  }
].flatMap(group => [
  { position: "assistant", label: "助理", levels: assistant },
  { position: "operator", label: "运营", levels: { ...operator, ...group.operator } },
  { position: "reserve", label: "储备", levels: { ...lead, ...group.lead, ...leadWork(2) } },
  { position: "supervisor", label: "主管", levels: { ...lead, ...group.lead, ...leadWork(3) } }
].map(({ position, label, levels }) => ({
  id: group.branch + "-" + position,
  branch: group.branch,
  name: group.name + "组" + label + "模板",
  levels
})));
