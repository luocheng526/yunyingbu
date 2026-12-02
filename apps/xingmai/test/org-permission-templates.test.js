import assert from "node:assert/strict";
import { test } from "node:test";
import { checkStoreRequest, storeScope } from "../src/modules/people/access-policy.js";
import { createOrgStore, patchOrgStore, resetOrgBoard } from "../src/modules/people/org-board.js";
import {
  emptyCap, grantBatchSiteAcl, listSiteAclTemplates, readPersonSiteAcl, resetSiteAcl, savePersonSiteAcl
} from "../src/modules/people/site-acl.js";
import { createPerson, resetPeopleStore } from "../src/modules/people/store.js";

const owner = "罗成";
const full = { see: true, enter: true, edit: true };
const readOnly = { see: true, enter: true, edit: false };

test("管理员有八个固定模板，组长仅有本组模板", () => {
  const templates = listSiteAclTemplates(owner);
  assert.deepEqual(templates.map(({ name }) => name), ["韩梦凯", "沈子晗"]
    .flatMap(group => ["助理", "运营", "储备", "主管"].map(role => group + "组" + role + "模板")));
  assert.ok(templates.every(template => !Object.hasOwn(template, "stores")));
  assert.deepEqual(listSiteAclTemplates("沈子晗"), templates.slice(4));
  assert.deepEqual(listSiteAclTemplates("韩梦凯"), templates.slice(0, 4));
  assert.deepEqual(listSiteAclTemplates("测试非管理员"), []);
  assert.deepEqual(templates[4].modules.work.features["work.reports"], full);
  assert.deepEqual(templates[4].modules.work.features["work.publish"], emptyCap());
  assert.deepEqual(templates[5].modules.shen.features["shen.paid"], readOnly);
  assert.deepEqual(templates[7].modules.shen.features["shen.paid"], full);
});

test("套用模板后只继承本人最新的店铺分工，现有手动设置依然生效", async () => {
  resetPeopleStore();
  resetOrgBoard();
  resetSiteAcl();
  const member = "新入职助理测试";
  const colleague = "同组助理测试";
  for (const name of [member, colleague]) {
    const result = await createPerson({ name, role: "助理", lineManager: "沈子晗", assistant: name });
    assert.equal(result.ok, true);
  }
  async function assignStore(storeName, storeId, assistant) {
    const result = await createOrgStore({ storeName, storeId, manager: "沈子晗", assistant }, owner);
    assert.equal(result.ok, true, result.error);
    return result.store;
  }
  const own = await assignStore("新成员的店铺", "191001", member);
  const other = await assignStore("同组其他成员的店铺", "191002", colleague);
  const reassigned = await assignStore("待调整分工的店铺", "191003", colleague);
  const { person, sheet } = readPersonSiteAcl(owner, member);
  assert.deepEqual(sheet.stores[own.id], full);
  assert.deepEqual(sheet.stores[other.id], emptyCap());

  const { modules } = listSiteAclTemplates("沈子晗")[0];
  const saved = await savePersonSiteAcl("沈子晗", member, { modules, storeChanges: {} });
  assert.equal(saved.ok, true, saved.error);
  assert.deepEqual(saved.sheet.modules.work.features["work.reports"], full);
  assert.deepEqual(saved.sheet.stores[own.id], full);
  assert.deepEqual(saved.sheet.stores[other.id], emptyCap());
  const requestFor = row => ({ method: "GET", query: { shopId: row.storeId } });
  const initialScope = storeScope(member);
  assert.equal(checkStoreRequest(initialScope, "shen", requestFor(own)), true);
  assert.equal(checkStoreRequest(initialScope, "shen", requestFor(other)), false);

  assert.equal((await patchOrgStore(own.id, { assistant: colleague }, owner)).ok, true);
  assert.equal((await patchOrgStore(reassigned.id, { assistant: member }, owner)).ok, true);
  const updatedScope = storeScope(member);
  assert.equal(checkStoreRequest(updatedScope, "shen", requestFor(own)), false);
  assert.equal(checkStoreRequest(updatedScope, "shen", requestFor(reassigned)), true);

  const overridden = await savePersonSiteAcl(owner, member, {
    modules, storeChanges: { [other.id]: readOnly, [reassigned.id]: emptyCap() }
  });
  assert.equal(overridden.ok, true, overridden.error);
  const batch = await grantBatchSiteAcl(owner, {
    targetIds: [String(person.id)], modules: { profile: { see: true } }
  });
  assert.equal(batch.ok, true, batch.error);
  const resaved = await savePersonSiteAcl("沈子晗", member, { modules, storeChanges: {} });
  assert.equal(resaved.ok, true, resaved.error);
  assert.deepEqual(resaved.sheet.stores[other.id], readOnly);
  assert.deepEqual(resaved.sheet.stores[reassigned.id], emptyCap());
});
