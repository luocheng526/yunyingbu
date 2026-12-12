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
  await t.test("旧组织公告入口遵守团队范围", async () => {
    const path = "/api/people/org/notices";
    assert.equal((await api("member-a", path, "POST", notice("无权"))).status, 403);
    const published = await api("manager-b", path, "POST", notice("乙组旧入口"));
    assert.equal(published.status, 201);
    assert.ok((await api("member-a", path)).data.items.some(row => row.title === "乙组旧入口"));
    assert.ok(!(await api("manager-a", path)).data.items.some(row => row.title === "乙组旧入口"));
  });
});
