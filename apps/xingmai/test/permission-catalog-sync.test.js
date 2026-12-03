import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import express from 'express';
import { SITE_MODULES, SITE_NAV, SITE_FEATURE_PATHS, resetSiteAcl, savePersonSiteAcl, grantBatchSiteAcl, effectiveSiteAcl } from '../src/modules/people/site-acl.js';
import { featureForRequest } from '../src/modules/people/access-policy.js';
import { siteAclGuard } from '../src/modules/people/site-acl-guard.js';
import { WORK_FEATURES, migrateWorkCap } from '../src/modules/people/work-permissions.js';
import { resetPeopleStore, patchPerson, createPerson, createShop, createGrant } from '../src/modules/people/store.js';
import { resetWorkStore } from '../src/modules/work/store.js';
import { diarySummary, getDiary, resetOrgMemo, saveDiaryImage } from '../src/modules/work/diary.js';
import { resetCenterRecords, day, writeRecord } from '../src/modules/work/center-db.js';
import { centerData, saveDaily, saveSettings, saveWork } from '../src/modules/work/center.js';
import { access, diarySettingsScopes } from '../src/modules/work/center-access.js';
import { publishTask, actTask, resetTaskStore, setTaskNotifier } from '../src/modules/work/tasks.js';
import { workRouter } from '../src/modules/work/router.js';
import { filterMeetingBoard, permissionsFor } from '../src/modules/people/feature-policy.js';

const on={see:true,enter:true,edit:true},read={see:true,enter:true,edit:false};
const assistant={username:'陈明婧'}, owner={username:'罗成'}, manager={username:'沈子晗'};
async function grant(name, module, features, cap=on){
  const result=await savePersonSiteAcl('罗成',name,{modules:{[module]:{...cap,catalogVersion:2,features}}});
  assert.equal(result.ok,true,result.error);return result.sheet;
}
beforeEach(async()=>{resetPeopleStore();resetWorkStore();resetOrgMemo();resetCenterRecords();resetTaskStore();resetSiteAcl();setTaskNotifier(async()=>false);await patchPerson(3,{name:'罗成',username:'罗成',role:'总监'});});
test('all 16 module names and routed feature names agree with navigation',()=>{
  assert.equal(SITE_MODULES.length,16);
  const nav=fs.readFileSync(new URL('../src/modules/home/nav-items.js',import.meta.url),'utf8');
  for(const item of SITE_NAV){const mod=SITE_MODULES.find(m=>m.id===item.id);assert.ok(mod);if(item.id!=='notices')assert.ok(nav.includes(`href: "${item.href}",`)&&nav.includes(`label: "${mod.name}"`),mod.name);}
  for(const [href,id] of Object.entries(SITE_FEATURE_PATHS)){const f=SITE_MODULES.flatMap(m=>m.features).find(f=>f.id===id);assert.ok(f,id);if(!href.startsWith('/academy')&&!href.startsWith('/stores'))assert.ok(nav.includes(`href: "${href}", label: "${f.name}"`),id);}
  assert.deepEqual(WORK_FEATURES.filter(f=>f.tab).map(f=>f.name),['工作总览','人员明细','任务管理','工作汇报','管理看板','任务验收','工作统计','工作设置']);
  assert.equal(SITE_MODULES.find(m=>m.id==='hr').features.length,8);
});
test('legacy work grants migrate without granting unrelated management powers',()=>{
  const migrated=migrateWorkCap({...on,features:{'work.today':read}});
  assert.deepEqual(migrated.features['work.tasks'],read);
  assert.equal(migrated.features['work.publish'].edit,false);
  assert.equal(migrated.features['work.acceptance'].enter,false);
  assert.equal(migrated.features['work.settings'].enter,false);
});
test('saving then revoking a migrated feature does not revive it',async()=>{
  const old=await savePersonSiteAcl('罗成','陈明婧',{modules:{work:{...on,features:{'work.today':on,'work.settings':on}}}});
  const cap=old.sheet.modules.work;cap.features['work.publish']={see:false,enter:false,edit:false};cap.features['work.legacySettings']={see:false,enter:false,edit:false};
  assert.equal((await savePersonSiteAcl('罗成','陈明婧',{modules:{work:cap}})).ok,true);
  const saved=effectiveSiteAcl('陈明婧').modules.work;
  assert.equal(saved.features['work.publish'].enter,false);assert.equal(saved.features['work.legacySettings'].enter,false);assert.equal(saved.features['work.settings'].edit,true);
});
test('task-only permission loads work center without old today permission',async()=>{
  await grant('陈明婧','work',{'work.tasks':read},read);
  const result=await centerData(assistant);assert.equal(result.ok,true);assert.equal(result.permissions['work.tasks'].enter,true);assert.equal(result.permissions['work.reports'].enter,false);assert.deepEqual(result.dailies,[]);assert.equal(result.canPublish,false);
});
test('work settings follow explicit grants for manager entry, saving, and revocation', async () => {
  await patchPerson(5, { role: '助理', lineManager: manager.username });
  resetOrgMemo();
  const staffScopes = diarySettingsScopes((await access(assistant)).me);
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.user = manager; next(); });
  app.use(siteAclGuard);
  app.use('/api/work', workRouter);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/work/center';
  const load = async () => (await fetch(base)).json();
  const save = (body) => fetch(base + '/settings', { method: 'PUT',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const diaryFields = (body) => fetch(base + '/settings/diary-fields', body ? { method: 'PUT',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  try {
    assert.equal((await load()).canManage, false);
    assert.equal((await save({ revision: 0, deadline: '18:30' })).status, 403);
    assert.equal((await diaryFields()).status, 403);
    await grant(manager.username, 'work', { 'work.settings': read });
    let view = await load();
    assert.equal(view.canManage, true);
    assert.equal(view.permissions['work.settings'].edit, false);
    assert.equal((await save({ revision: view.settings.revision, deadline: '18:30' })).status, 403);
    const initialFields = await (await diaryFields()).json();
    assert.deepEqual(initialFields.fields.map(field => field.id), [
      '上品','优化','评价合并','差评整改','评价数','穿热销数量','一键低价商品','新增入仓量','即将超时订单'
    ]);
    const updates = { revision: initialFields.revision,
      fields: [{ id: '差评整改', name: '差评处理', unit: '条', enabled: true }] };
    assert.equal((await diaryFields(updates)).status, 403);
    await grant(manager.username, 'work', { 'work.settings': on });
    view = await load();
    assert.equal(view.me.role, '经理');
    assert.equal(view.permissions['work.settings'].edit, true);
    const result = await save({ revision: view.settings.revision, deadline: '18:30' });
    assert.equal(result.status, 200);
    assert.equal((await load()).settings.deadline, '18:30');
    assert.equal((await centerData(owner)).settings.history.at(-1).actor, view.me.id);
    assert.equal((await save({ revision: view.settings.revision, deadline: '19:00' })).status, 409);
    assert.equal((await save({ revision: view.settings.revision + 1, roleOverrides: { '1': '总监' } })).status, 400);
    const competingSaves = await Promise.all([diaryFields(updates),diaryFields(updates)]);
    assert.deepEqual(competingSaves.map(response => response.status).sort(), [200,409]);
    const diary = await getDiary(assistant, { date: day() }, false, staffScopes);
    assert.equal(diary.catalog.nodes.find(node=>node.id==='差评整改').name,'差评处理');
    assert.equal(diary.catalog.nodes.find(node=>node.id==='新增SPU').name,'新增SPU');
    assert.equal((await diaryFields({revision:initialFields.revision + 1, fields:[{id:'新增SPU',name:'越界字段',unit:'个',enabled:true}]})).status,400);
    const addedResult = await diaryFields({ revision: initialFields.revision + 1, fields: [
      { laneId: 'campaign', name: '已核对价格', unit: '款', enabled: true }
    ] });
    assert.equal(addedResult.status, 200);
    const added = await addedResult.json();
    const field = added.fields.find(item => item.name === '已核对价格');
    assert.equal(field.lane, '价格星级');
    const staffDiary = await getDiary(assistant, { date: day() }, false, staffScopes);
    const shopId = staffDiary.shops[0].id;
    assert.ok(staffDiary.combinedMetricIds.includes(field.id));
    assert.ok(staffDiary.skuPhotoMetrics.includes(field.id));
    const proof = await saveDiaryImage(assistant, { date: day(), shopId, fieldKey: '通版:' + field.id,
      name: '价格截图.png', mime: 'image/png',
      data:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' }, staffScopes);
    assert.ok(proof.ok, proof.error);
    const saved = await saveDaily(assistant, { date: day(), submit: true, shopDiary: { detailFormat: 'standard', reports: [{ shopId, items: {
      [field.id]: { count: 2, detail: '已检查价格', images: [proof.image] }
    } }], removed: [] } });
    assert.ok(saved.submittedAt);
    const retireResult = await diaryFields({ revision: added.revision, fields: [{ ...field, enabled: false }] });
    assert.equal(retireResult.status, 200);
    const retired = await retireResult.json();
    assert.equal((await getDiary(assistant, { date: day() }, false, staffScopes)).catalog.nodes.find(node => node.id === field.id).enabled, false);
    const summary = await diarySummary({ from: day(), to: day() }, id => Number(id) === 5, undefined, staffScopes);
    assert.equal(summary.metrics.find(item => item.id === field.id).total, 2);
    assert.equal(summary.rows[0].items[field.id].images[0].id, proof.image.id);
    const restoreResult = await diaryFields({ revision: retired.revision, fields: [{ ...field, enabled: true }] });
    assert.equal(restoreResult.status, 200);
    const restored = await restoreResult.json();
    assert.equal(restored.fields.find(item => item.id === field.id).enabled, true);
    const newGroupResult = await diaryFields({ revision: restored.revision, lanes: [
      { clientId: 'new-inventory', sectionId: 'goods', name: '商品巡检', enabled: true }
    ], fields: [{ laneId: 'new-inventory', name: '已巡检商品', unit: '款', enabled: true }] });
    assert.equal(newGroupResult.status, 200);
    const groups = await newGroupResult.json();
    const group = groups.lanes.find(item => item.lane === '商品巡检');
    const groupField = groups.fields.find(item => item.name === '已巡检商品');
    assert.equal(groupField.laneId, group.id);
    assert.equal(group.sectionId, 'goods');
    const suspendResult = await diaryFields({ revision: groups.revision, lanes: [
      { id: group.id, name: group.lane, enabled: false }
    ], fields: [] });
    assert.equal(suspendResult.status, 200);
    const suspended = await suspendResult.json();
    assert.equal(suspended.lanes.find(item => item.id === group.id).enabled, false);
    assert.equal(suspended.fields.find(item => item.id === groupField.id).enabled, true);
    const withoutGroup = await diarySummary({ from: day(), to: day() }, id => Number(id) === 5, undefined, staffScopes);
    assert.equal(withoutGroup.metrics.some(item => item.id === groupField.id), false);
    assert.equal((await diaryFields({ revision: suspended.revision, lanes: [
      { id: group.id, name: group.lane, enabled: true }
    ], fields: [] })).status, 200);
    assert.equal((await fetch(base.replace('/center','/diary/settings'))).status,403);
    await writeRecord('notice','notice:own', { personId: view.me.id, title: '本组提醒', reminderKind: 'daily' }, 0);
    await writeRecord('notice','notice:other', { personId: '2', title: '外组提醒', reminderKind: 'daily' }, 0);
    const reminders = await fetch(base + '/reminders');
    assert.equal(reminders.status, 200);
    assert.deepEqual((await reminders.json()).recent.map(item => item.title), ['本组提醒']);
    await grant(manager.username, 'work', { 'work.reports': read });
    view = await load();
    assert.equal(view.canManage, false);
    assert.equal(view.settings.history, undefined);
    assert.equal((await save({ revision: 1, deadline: '19:00' })).status, 403);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
test('shop diary fields and role templates follow each manager’s reporting line', async () => {
  const otherManager = { username: '韩梦凯' };
  const managers = [manager, otherManager];
  const anotherDirector = { username: '另一位日报总监' };
  assert.ok((await createPerson({ ...anotherDirector, name: anotherDirector.username, role: '总监' })).ok);
  await grant(anotherDirector.username, 'work', { 'work.settings': on });
  const shop = await createShop({ name: '日报隔离验证店铺' });
  assert.equal(shop.ok, true, shop.error);
  const staff = [];
  for (const lead of managers) {
    const username = lead.username + '日报测试运营';
    const worker = await createPerson({ name: username, username, role: '运营', lineManager: lead.username });
    assert.equal(worker.ok, true, worker.error);
    const shopGrant = await createGrant({ personId: worker.person.id, shopId: shop.shop.id, role: '运营' });
    assert.equal(shopGrant.ok, true, shopGrant.error);
    await grant(lead.username, 'work', { 'work.settings': on, 'work.reports': read });
    await grant(username, 'work', { 'work.reports': on });
    staff.push({ username, person: worker.person });
  }
  resetOrgMemo();
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = [...managers, ...staff, owner][Number(req.get('X-Test-User'))];
    next();
  });
  app.use(siteAclGuard);
  app.use('/api/work', workRouter);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/work';
  async function request(user, path, method = 'GET', body, status = 200) {
    const response = await fetch(base + path, { method, headers: {
      'X-Test-User': String(user), 'Content-Type': 'application/json'
    }, body: JSON.stringify(body) });
    const result = await response.json();
    assert.equal(response.status, status, result.error || path);
    return result;
  }
  const fieldsPath = '/center/settings/diary-fields';
  const diaryPath = '/diary?format=combined&date=' + day();
  const summaryPath = '/center?view=reports&from=' + day() + '&to=' + day();
  const defaultOperatorTemplate = (await centerData(owner)).settings.reportFields['运营'];
  const lowerRoles = ['主管', '运营', '运营助理', '员工'];
  const seniorDefaults = { '总监': ['公司总监工作栏目'], '经理': ['公司经理工作栏目'] };
  try {
    const initialOwner = await request(4, '/center');
    assert.deepEqual(initialOwner.reportTemplateRoles, ['总监', '经理', ...lowerRoles]);
    await request(4, '/center/settings', 'PUT', { revision: initialOwner.reportTemplateRevision, reportFields: seniorDefaults });
    const anotherView = await centerData(anotherDirector);
    assert.deepEqual(anotherView.reportTemplateRoles, lowerRoles);
    await assert.rejects(() => saveSettings(anotherDirector, {
      revision: anotherView.reportTemplateRevision, reportFields: { '总监': ['越权修改'] }
    }), error => error.statusCode === 403);
    const staleDiary = await request(2, diaryPath);
    const defaultFields = await request(0, fieldsPath);
    assert.equal(defaultFields.sourceScope, '');
    for (const [i, label] of ['沈团队', '韩团队'].entries()) {
      const config = await request(i, fieldsPath);
      assert.equal(config.sourceScope, '');
      const saved = await request(i, fieldsPath, 'PUT', {
        revision: config.revision, sourceScope: config.sourceScope,
        fields: [{ laneId: 'products', name: label + '填报项', unit: '项', enabled: true }]
      });
      const center = await request(i, '/center');
      assert.equal(center.diarySettingsScope, managers[i].username + '及下属');
      assert.deepEqual(center.reportTemplateRoles, lowerRoles);
      assert.ok(!JSON.stringify(center.settings).includes(seniorDefaults['经理'][0]));
      const scopeVersion = { revision: center.reportTemplateRevision, sourceScope: center.reportTemplateSource };
      for (const role of ['总监', '经理']) {
        await request(i, '/center/settings', 'PUT', {
          ...scopeVersion, reportFields: { [role]: ['越权修改'], '运营': ['混合越权修改'] }
        }, 403);
      }
      const result = await request(i, '/center/settings', 'PUT', {
        ...scopeVersion,
        reportFields: { '运营': [label + '补充'] }
      });
      assert.equal(result.record.reportFields['总监'], undefined);
      assert.equal(result.record.reportFields['经理'], undefined);
      assert.ok(!JSON.stringify(result.record.history).includes(seniorDefaults['经理'][0]));
      assert.deepEqual((await request(i, '/center')).settings.reportFields['运营'], [label + '补充']);
      const newlySaved = saved.fields.find(field => field.name === label + '填报项');
      for (const user of [i, i + 2]) {
        const view = await request(user, diaryPath);
        assert.equal(view.catalogSource, center.me.id);
        assert.ok(view.combinedMetricIds.includes(newlySaved.id));
        assert.deepEqual(view.reportFields, user === i ? { '经理': seniorDefaults['经理'] } : { '运营': [label + '补充'] });
      }
      const otherView = await request(3 - i, diaryPath);
      assert.ok(!otherView.combinedMetricIds.includes(newlySaved.id));
      assert.deepEqual(otherView.reportFields['运营'], i === 0 ? defaultOperatorTemplate : ['沈团队补充']);
    }
    const [directorSummary, shenSummary, hanSummary] = await Promise.all(
      [4, 0, 1].map(user => request(user, summaryPath))
    );
    const teamFields = summary => summary.shopDiarySummary.metrics.filter(field => field.id.startsWith('custom-'));
    assert.deepEqual(teamFields(directorSummary).map(field => field.name).sort(), ['沈团队填报项', '韩团队填报项']);
    assert.ok(teamFields(directorSummary).every(field => field.total === 0));
    assert.deepEqual(teamFields(shenSummary).map(field => field.name), ['沈团队填报项']);
    assert.deepEqual(teamFields(hanSummary).map(field => field.name), ['韩团队填报项']);
    const shenPerson = staff[0].person.id;
    const filtered = await request(4, summaryPath + '&person=' + shenPerson);
    assert.deepEqual(teamFields(filtered).map(field => field.name), ['沈团队填报项']);
    const directSummary = await request(4, '/diary/summary?from=' + day() + '&to=' + day() + '&personId=' + shenPerson);
    assert.deepEqual(directSummary.metrics.filter(field => field.id.startsWith('custom-')).map(field => field.name), ['沈团队填报项']);

    const directorView = await request(4, diaryPath);
    assert.equal(directorView.catalogSource, '');
    assert.deepEqual(directorView.reportFields, { '总监': seniorDefaults['总监'] });
    const directorCenter = await request(4, '/center');
    const shenTeam = directorCenter.diarySettingsTeams.find(team => team.name === manager.username);
    const hanTeam = directorCenter.diarySettingsTeams.find(team => team.name === otherManager.username);
    assert.ok(shenTeam && hanTeam);
    assert.equal(directorCenter.diarySettingsTeamId, '');
    assert.deepEqual(directorCenter.settings.reportFields['运营'], defaultOperatorTemplate);
    assert.deepEqual((await request(0, '/center')).diarySettingsTeams, []);
    const hanScope = '?diaryTeamId=' + hanTeam.id;
    await request(0, '/center' + hanScope, 'GET', undefined, 403);
    await request(0, fieldsPath + hanScope, 'GET', undefined, 403);
    await request(0, fieldsPath + hanScope, 'PUT', { revision: 1, fields: [] }, 403);
    await request(0, '/center/settings', 'PUT', { diaryTeamId: hanTeam.id, reportFields: { '运营': ['越权'] } }, 403);
    await request(4, '/center?diaryTeamId=' + directorCenter.me.id, 'GET', undefined, 404);
    for (const [i, team] of [shenTeam, hanTeam].entries()) {
      const scope = '?diaryTeamId=' + team.id;
      const previous = await request(4, '/center' + scope);
      assert.equal(previous.diarySettingsTeamId, team.id);
      assert.equal(previous.diarySettingsScope, team.name + '及下属');
      assert.deepEqual(previous.settings.reportFields['运营'], [i === 0 ? '沈团队补充' : '韩团队补充']);
      const reportFields = { '运营': [team.name + '团队新补充'] };
      const seniorFields = { '总监': [team.name + '总监栏目'], '经理': [team.name + '经理栏目'] };
      const templateEdit = { revision: previous.reportTemplateRevision, sourceScope: previous.reportTemplateSource, reportFields };
      const ownerSave = await request(4, '/center/settings', 'PUT', {
        ...templateEdit, diaryTeamId: team.id, reportFields: { ...reportFields, ...seniorFields },
        composerImages: [{ field: 'fields_经理', name: '经理模板.png', mime: 'image/png',
          data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' }]
      });
      await request(i, '/center/settings', 'PUT', templateEdit, 409);
      const audit = (await request(4, '/center' + scope)).settings.history.find(entry => entry.after.reportFields?.['运营']?.[0] === reportFields['运营'][0]);
      assert.equal(audit.actor, directorCenter.me.id);
      assert.equal(audit.recordId, 'diary-template:' + team.id);
      assert.deepEqual(audit.after.reportFields['经理'], seniorFields['经理']);
      const image = ownerSave.record.history.at(-1).composerImages[0];
      const imagePath = '/center/image/' + image.id + '?record=' + encodeURIComponent(audit.recordId);
      await request(i, imagePath, 'GET', undefined, 404);
      await request(i, imagePath.split('?')[0] + '?record=settings', 'GET', undefined, 404);
      const imageResponse = await fetch(base + imagePath, { headers: { 'X-Test-User': '4' } });
      assert.equal(imageResponse.status, 200);
      await imageResponse.arrayBuffer();
      const managerCenter = await request(i, '/center');
      const managerSettings = managerCenter.settings;
      assert.deepEqual(managerSettings.reportFields['运营'], reportFields['运营']);
      assert.ok(!JSON.stringify(managerSettings).includes(seniorFields['经理'][0]));
      assert.ok(!JSON.stringify(managerSettings).includes(image.id));
      await request(i, '/center/settings', 'PUT', {
        revision: managerCenter.reportTemplateRevision, sourceScope: managerCenter.reportTemplateSource,
        reportFields: { '员工': [team.name + '员工栏目'] }
      });
      const updatedTemplate = (await request(4, '/center' + scope)).settings.reportFields;
      assert.deepEqual(updatedTemplate['员工'], [team.name + '员工栏目']);
      assert.deepEqual(updatedTemplate['经理'], seniorFields['经理']);
      assert.deepEqual(updatedTemplate['总监'], seniorFields['总监']);
      const teamFields = await request(4, fieldsPath + scope);
      assert.equal(teamFields.sourceScope, team.id);
      const updated = await request(4, fieldsPath + scope, 'PUT', {
        revision: teamFields.revision, sourceScope: teamFields.sourceScope,
        fields: [{ laneId: 'products', name: team.name + '团队新增项', unit: '项', enabled: true }]
      });
      const newField = updated.fields.find(field => field.name === team.name + '团队新增项');
      for (const user of [i, i + 2]) {
        const diary = await request(user, diaryPath);
        assert.ok(diary.combinedMetricIds.includes(newField.id));
        assert.deepEqual(diary.reportFields, user === i ? { '经理': seniorFields['经理'] } : reportFields);
      }
      for (const user of [1 - i, 3 - i, 4]) {
        const diary = await request(user, diaryPath);
        assert.ok(!diary.combinedMetricIds.includes(newField.id));
        assert.notDeepEqual(diary.reportFields['运营'], reportFields['运营']);
      }
    }
    const shenView = await request(2, diaryPath);
    const shenField = shenView.catalog.nodes.find(field => field.name === '沈团队填报项');
    const standardReport = {
      detailFormat: 'standard', catalogRevision: shenView.catalog.revision, catalogSource: shenView.catalogSource,
      reports: [{ shopId: shop.shop.id, items: { [shenField.id]: { count: 2, detail: '已核对' } } }], removed: []
    };
    await request(2, '/center/daily', 'POST', { date: day(), submit: true, shopDiary: {
      ...standardReport, catalogRevision: staleDiary.catalog.revision, catalogSource: staleDiary.catalogSource
    } }, 409);
    await request(2, '/center/daily', 'POST', { date: day(), submit: true, shopDiary: standardReport });
    assert.equal((await request(0, summaryPath)).shopDiarySummary.metrics.find(field => field.id === shenField.id).total, 2);
    assert.ok(!(await request(1, summaryPath)).shopDiarySummary.metrics.some(field => field.id === shenField.id));
    const current = await request(0, fieldsPath);
    const erase = { revision: current.revision, sourceScope: current.sourceScope,
      deletedIds: [shenField.id, 'reviews'], fields: [] };
    await request(0, fieldsPath, 'PUT', { ...erase, deletedIds: ['goods'] }, 400);
    await request(2, fieldsPath, 'PUT', erase, 403);
    await request(0, fieldsPath, 'PUT', erase);
    await request(0, fieldsPath, 'PUT', erase, 409);
    const afterDelete = await request(0, fieldsPath);
    assert.ok(!afterDelete.lanes.some(item => item.id === 'reviews'));
    assert.ok(!afterDelete.fields.some(item => item.id === shenField.id || item.laneId === 'reviews'));
    const afterFill = await request(2, diaryPath);
    assert.ok(!afterFill.catalog.nodes.some(node => node.id === shenField.id || node.parent === 'reviews'));
    assert.ok((await request(3, diaryPath)).catalog.nodes.some(node => node.id === 'reviews'));
    const history = (await request(0, summaryPath)).shopDiarySummary;
    assert.equal(history.metrics.find(item => item.id === shenField.id).name, shenField.name);
    assert.equal(history.metrics.find(item => item.id === shenField.id).total, 2);
    assert.equal(history.rows.find(row => row.items[shenField.id]).items[shenField.id].detail, '已核对');
    await patchPerson(staff[0].person.id, { lineManager: otherManager.username });
    resetOrgMemo();
    const transferred = await request(2, diaryPath);
    assert.equal(transferred.catalogSource, (await request(1, diaryPath)).catalogSource);
    assert.deepEqual(transferred.reportFields['运营'], ['韩梦凯团队新补充']);
    assert.equal((await request(2, summaryPath)).shopDiarySummary.metrics.find(field => field.id === shenField.id).total, 2);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
test('team permission editors cannot grant company-wide work settings to themselves or their staff', async () => {
  const input = { modules: { work: { ...on, catalogVersion: 2, features: { 'work.settings': on } } } };
  for (const name of [manager.username, assistant.username]) {
    const result = await savePersonSiteAcl(manager.username, name, input);
    assert.equal(result.statusCode, 403);
    assert.equal(effectiveSiteAcl(name).modules.work.features['work.settings'].edit, false);
  }
  await grant(manager.username, 'work', { 'work.settings': read });
  assert.equal((await savePersonSiteAcl(manager.username, manager.username, input)).statusCode, 403);
  assert.equal((await centerData(manager)).permissions['work.settings'].edit, false);
  const batch = { ...input, targetIds: ['5'] };
  assert.equal((await grantBatchSiteAcl(manager.username, batch)).statusCode, 403);
  assert.equal(effectiveSiteAcl(assistant.username).modules.work.features['work.settings'].edit, false);
  assert.equal((await grantBatchSiteAcl(owner.username, batch)).ok, true);
  assert.equal(effectiveSiteAcl(assistant.username).modules.work.features['work.settings'].edit, true);
});
test('assistant execution, daily and work record rights are independent',async()=>{
  const task=(await publishTask(owner,{title:'权限回归',assignee:'5',start_at:day()+'T00:00',due_at:day()+'T23:59'})).task;assert.ok(task);
  await grant('陈明婧','work',{'work.tasks':read,'work.execute':on,'work.reports':read});
  const started=await actTask(assistant,{id:task.id,revision:task.revision,action:'start'});assert.equal(started.ok,true,started.error);
  await assert.rejects(saveDaily(assistant,{date:day(),submit:true}),e=>e.statusCode===403);
  await assert.rejects(saveWork(assistant,{date:day(),title:'不允许登记'}),e=>e.statusCode===403);
  assert.equal((await publishTask(assistant,{title:'不允许发布'})).statusCode,403);
});
test('read-only manager cannot publish or approve through direct domain calls',async()=>{
  let task=(await publishTask(owner,{title:'验收检查',assignee:'5',reviewer:'1',start_at:day()+'T00:00',due_at:day()+'T23:59'})).task;
  assert.ok(task);
  task=(await actTask(assistant,{id:task.id,revision:task.revision,action:'submit',note:'已完成'})).task;
  assert.ok(task);
  await grant('沈子晗','work',{'work.tasks':read,'work.acceptance':read},read);
  assert.equal((await publishTask(manager,{title:'不允许发布'})).statusCode,403);
  assert.equal((await actTask(manager,{id:task.id,revision:task.revision,action:'approve'})).statusCode,403);
  await grant('沈子晗','work',{'work.acceptance':on});
  assert.equal((await actTask(manager,{id:task.id,revision:task.revision,action:'approve'})).ok,true);
});
test('legacy submission status does not newly grant approval and salary view needs both old gates',async()=>{
  const old=await savePersonSiteAcl('罗成','陈明婧',{modules:{work:{...on,features:{'work.duty':on}},hr:{...on,features:{'hr.staff':on}}}});
  assert.equal(old.sheet.modules.work.features['work.acceptance'].edit,false);
  assert.equal(old.sheet.modules.hr.features['hr.pay'].enter,false);
});
test('granting only shell entry never exposes the aggregate payload',async()=>{
  await grant('陈明婧','work',{});await assert.rejects(centerData(assistant),e=>e.statusCode===403);
});
test('work settings, execution, report, export and legacy endpoints map separately',()=>{
  for(const [tail,feature] of [['center/work','records'],['center/issue','records'],['center/daily','reports'],['center/settings','settings'],['center/export','export'],['center/notices/read','messages'],['tasks/publish','publish'],['diary/settings','legacyDiary'],['settings/templates','legacySettings']])assert.equal(featureForRequest('work','/api/work/'+tail),'work.'+feature);
  assert.equal(featureForRequest('work','/api/work/center'),'');
});
test('HR and meeting legacy grants migrate and can be revoked independently',async()=>{
  await savePersonSiteAcl('罗成','陈明婧',{modules:{hr:{...on,features:{'hr.staff':read}},meeting:{...on,features:{'meeting.hours':read}}}});
  const sheet=effectiveSiteAcl('陈明婧');assert.equal(sheet.modules.hr.features['hr.org'].enter,true);assert.equal(sheet.modules.meeting.features['meeting.profit'].enter,true);
  await grant('陈明婧','meeting',{'meeting.hours':read});
  const board=filterMeetingBoard({kpis:[{key:'hours'},{key:'profit'}],ranks:[],intros:[],levels:[],goals:['secret'],stars:[]},permissionsFor(assistant,'meeting'));
  assert.deepEqual(board.kpis,[{key:'hours'}]);assert.deepEqual(board.goals,[]);
});
test('HR shared requests allow only their supported features and safe organization edits',()=>{
  assert.deepEqual(featureForRequest('hr','/api/hr/effort'),['hr.overtime','hr.pay']);
  assert.equal(featureForRequest('hr','/api/hr/attendance'),'hr.clock');
  assert.deepEqual(featureForRequest('hr','/api/hr/staff/1',{},'PUT',{department:'技术部',replace:false}),['hr.staff','hr.org']);
  assert.equal(featureForRequest('hr','/api/hr/staff/1',{},'PUT',{department:'技术部',phone:'123',replace:false}),'hr.staff');
});
test('HTTP guard blocks custom-content task mutation and settings, permits only granted functions',async()=>{
  const task=(await publishTask(owner,{title:'HTTP检查',assignee:'5',start_at:day()+'T00:00',due_at:day()+'T23:59'})).task;
  await grant('陈明婧','work',{'work.tasks':read,'work.reports':on});
  const app=express();app.use(express.json());app.use((req,res,next)=>{req.user=assistant;next();});app.use(siteAclGuard);app.use('/api/work',workRouter);
  const server=app.listen(0);await new Promise(resolve=>server.once('listening',resolve));const url='http://127.0.0.1:'+server.address().port;
  try{
    assert.equal((await fetch(url+'/api/work/center')).status,200);
    assert.equal((await fetch(url+'/api/work/center/export')).status,403);
    assert.equal((await fetch(url+'/api/work/center/settings',{method:'PUT',headers:{'Content-Type':'application/vnd.xm-work+json'},body:'{}'})).status,403);
    assert.equal((await fetch(url+'/api/work/tasks/action',{method:'POST',headers:{'Content-Type':'application/vnd.xm-work+json'},body:JSON.stringify({id:task.id,revision:task.revision,action:'start'})})).status,403);
    await grant('陈明婧','work',{'work.messages':read},read);
    for(const path of ['/tasks/context','/tasks/file?id=any','/center/tasks/'+task.id,'/center/image/any']) assert.equal((await fetch(url+'/api/work'+path)).status,403,path);
  }finally{await new Promise(resolve=>server.close(resolve));}
});
test('organization-only HR read returns no employee contact or emergency data',async()=>{
  await grant('陈明婧','hr',{'hr.org':read},read);
  const app=express();app.use((req,res,next)=>{req.user=assistant;next();});app.use(siteAclGuard);app.get('/api/hr/staff',(req,res)=>res.json({staff:[{id:1,name:'员工',department:'运营部',position:'运营',status:'在职',phone:'private',emergencyPhone:'private'}]}));
  const server=app.listen(0);await new Promise(resolve=>server.once('listening',resolve));try{const result=await fetch('http://127.0.0.1:'+server.address().port+'/api/hr/staff');assert.equal(result.status,200);const body=await result.json();assert.equal(body.staff[0].name,'员工');assert.equal(body.staff[0].phone,undefined);}finally{await new Promise(resolve=>server.close(resolve));}
});
