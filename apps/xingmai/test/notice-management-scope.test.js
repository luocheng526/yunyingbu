import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import { noticesRouter } from "../src/modules/notices/router.js";
import { resetNotices, upsertNotice } from "../src/modules/notices/store.js";
import { createPerson, listPeople, patchPerson, resetPeopleStore } from "../src/modules/people/store.js";
import { peopleRouter } from "../src/modules/people/router.js";
import { effectiveSiteAcl, navVisibility, resetSiteAcl, savePersonSiteAcl } from "../src/modules/people/site-acl.js";

test("公告管理与团队可见范围", async t => {
  resetPeopleStore();
  resetNotices();
  resetSiteAcl();
  const people = [
    { name: "甲经理", username: "manager-a", lineManager: "甲经理" },
    { name: "乙经理", username: "manager-b", lineManager: "乙经理" },
    { name: "甲员工", username: "member-a", lineManager: "甲经理", operator: "甲员工" },
    { name: "乙员工", username: "member-b", lineManager: "乙经理", assistant: "乙员工" },
    { name: "人事成员", username: "hr-user", board: "hr", role: "助理" },
    { name: "技术经理", username: "tech-user", board: "tech", lineManager: "技术经理" }
  ];
  for (const person of people) assert.ok((await createPerson(person)).ok);
  await savePersonSiteAcl("罗成", "人事成员", { modules: {} });
  const all = { see: true, enter: true, edit: true };
  await savePersonSiteAcl("罗成", "乙员工", { modules: { notices: { ...all, features: { "notices.all": all } } } });

  const hrNav = navVisibility("hr-user");
  assert.ok(hrNav.modules.people.features["people.notices"].edit);
  assert.equal(hrNav.modules.people.features["people.members"].edit, false);
  assert.equal(effectiveSiteAcl("hr-user").modules.people.edit, false);
  assert.equal(navVisibility("member-b").modules.people.features["people.notices"].edit, false);

  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const username = Buffer.from(req.get("x-test-user") || "", "base64").toString();
    if (username) req.user = { username };
    next();
  });
  app.use("/api/people", peopleRouter);
  app.use("/api/notices", noticesRouter);
  const server = await new Promise(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
  t.after(() => new Promise(resolve => server.close(resolve)));
  async function api(username, path = "", method = "GET", body) {
    const url = "http://127.0.0.1:" + server.address().port + (path.startsWith("/api/") ? path : "/api/notices" + path);
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json", "x-test-user": Buffer.from(username).toString("base64") }, body: body && JSON.stringify(body) });
    return { status: res.status, data: await res.json() };
  }
  const notice = title => ({ title, body: title, popup: true, banner: true });
  let company, team;
  await t.test("四类发布者及发布范围由登录身份确定", async () => {
    assert.equal((await api("", "", "POST", notice("匿名"))).status, 401);
    for (const who of ["罗成", "hr-user", "tech-user"]) {
      const result = await api(who, "", "POST", { ...notice("全员"), audience: "team" });
      assert.equal(result.status, 201);
      company = result.data.item;
      assert.equal(company.audience, "company");
      for (const reader of ["member-a", "member-b", "manager-a"]) assert.equal((await api(reader, "/" + company.id)).status, 200);
    }
    const result = await api("manager-a", "", "POST", { ...notice("甲团队"), audience: "company", author: "罗成", managerId: "other", id: company.id });
    assert.equal(result.status, 201);
    team = result.data.item;
    assert.notEqual(team.id, company.id);
    assert.equal(team.author, "甲经理");
    assert.equal(team.audience, "team");
  });
  await t.test("详情、分类列表、统计、公告栏及弹窗一致", async () => {
    for (const reader of ["member-a", "manager-a", "member-b", "manager-b", "罗成", "hr-user", "tech-user"]) {
      const inside = ["member-a", "manager-a"].includes(reader);
      assert.equal((await api(reader, "/" + team.id)).status, inside ? 200 : 404);
      const list = (await api(reader, "?category=general")).data;
      assert.equal(list.items.some(item => item.id === team.id), inside);
      assert.equal(list.stats.active, inside ? 4 : 3);
      const banner = (await api(reader, "/banner")).data.items;
      assert.equal(banner.some(item => item.id === team.id), inside);
      assert.equal((await api(reader, "/popup")).data.item.id, inside ? team.id : company.id);
    }
  });
  await t.test("员工只有读权限，写操作也校验实际范围", async () => {
    for (const who of ["member-a", "member-b"]) {
      assert.equal((await api(who)).data.canCreate, false);
      assert.equal((await api(who, "", "POST", notice("无权"))).status, 403);
      assert.equal((await api(who, "/" + company.id, "PUT", notice("无权"))).status, 403);
      assert.equal((await api(who, "/" + company.id, "DELETE")).status, 403);
    }
    assert.equal((await api("manager-b", "/api/people/notices/" + team.id, "DELETE")).status, 404);
    const edit = await api("manager-a", "/" + team.id, "PUT", { ...notice("团队更新"), author: "罗成", audience: "company" });
    assert.equal(edit.data.item.audience, "team");
    assert.equal(edit.data.item.author, "甲经理");
    assert.equal((await api("hr-user", "/" + company.id, "DELETE")).status, 200);
  });
  await t.test("旧公告兼容，员工调组后立即按新关系查看", async () => {
    const legacy = (await upsertNotice({ title: "旧版公告", author: "甲经理" })).item;
    assert.equal((await api("member-a", "/" + legacy.id)).status, 200);
    assert.equal((await api("member-b", "/" + legacy.id)).status, 404);
    const member = listPeople().find(row => row.username === "member-a");
    assert.ok((await patchPerson(member.id, { lineManager: "乙经理" })).ok);
    assert.equal((await api("member-a", "/" + team.id)).status, 404);
    assert.equal((await api("manager-a", "/" + team.id, "DELETE")).status, 200);
    assert.equal((await api("manager-a", "/" + team.id)).status, 404);
  });
  await t.test("发布时只向可见团队推送，新建普通公告和编辑均不推送", async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    async function subscribe(user, stopAt) {
      const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/notices/events", {
        headers: { "x-test-user": Buffer.from(user).toString("base64") }, signal: controller.signal
      });
      assert.equal(response.status, 200);
      return async () => {
        let text = "";
        for await (const bytes of response.body) {
          text += Buffer.from(bytes).toString();
          const ids = [...text.matchAll(/^data: (.+)$/gm)].map(match => JSON.parse(match[1]));
          if (ids.includes(stopAt())) return ids;
        }
        throw Error("事件流提前结束");
      };
    }
    let last;
    try {
      const [inside, outside] = await Promise.all(["member-b", "manager-a"].map(user => subscribe(user, () => last)));
      await api("manager-b", "", "POST", notice("仅登录弹窗"));
      const sent = await api("manager-b", "", "POST", { title:"团队即时通知", publishPopup:true });
      assert.equal(sent.data.item.publishPopup, true);
      assert.equal(sent.data.item.popup, false);
      await api("manager-b", "/" + sent.data.item.id, "PUT", {title:"更新正文"});
      last = (await api("罗成", "", "POST", {title:"全员即时通知", publishPopup:true})).data.item.id;
      assert.deepEqual(await inside(), [sent.data.item.id, last]);
      assert.deepEqual(await outside(), [last]);
    } finally {
      clearTimeout(timeout);
      controller.abort();
    }
  });
  await t.test("首页海报按组织和展示日期过滤，旧版编辑保留合刊", async () => {
    const presentation = {type:"people",people:[{kind:"welcome",name:"新人",department:"运营部",role:"运营助理",photo:""}]};
    const published = await api("manager-b","","POST",{title:"本期人事",homePopup:true,presentation});
    assert.equal(published.status,201);
    const id = published.data.item.id;
    assert.deepEqual((await api("member-b","/home-popup")).data.item.presentation,presentation);
    assert.equal((await api("manager-a","/home-popup")).data.item,null);
    assert.deepEqual((await api("member-b")).data.items.find(row=>row.id===id).presentation,{type:"people"});
    assert.equal((await api("manager-b","/"+id,"PUT",{title:"修订",presentation:{type:"image",image:"invalid"}})).status,400);
    assert.deepEqual((await api("manager-b","/"+id,"PUT",{title:"修订",alwaysShow:false,startOn:"2000-01-01",endOn:"2000-01-02"})).data.item.presentation,presentation);
    assert.equal((await api("member-b","/home-popup")).data.item,null);
  });
  await t.test("旧组织公告入口遵守团队范围", async () => {
    const path = "/api/people/org/notices";
    assert.equal((await api("member-a", path, "POST", notice("无权"))).status, 403);
    const published = await api("manager-b", path, "POST", notice("乙组旧入口"));
    assert.equal(published.status, 201);
    assert.ok((await api("member-a", path)).data.items.some(row => row.title === "乙组旧入口"));
    assert.ok(!(await api("manager-a", path)).data.items.some(row => row.title === "乙组旧入口"));
  });
});
