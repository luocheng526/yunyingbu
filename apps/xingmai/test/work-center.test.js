import test,{beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import express from 'express';
import { resetPeopleStore, createPerson, createShop, createGrant, patchPerson } from '../src/modules/people/store.js';
import { resetWorkStore } from '../src/modules/work/store.js';
import { getDiary, resetOrgMemo, saveDiary, saveDiaryImage } from '../src/modules/work/diary.js';
import { resetCenterRecords, day, record, settings, writeRecord } from '../src/modules/work/center-db.js';
import { access, normalizedRole } from '../src/modules/work/center-access.js';
import { publishTask,listTasks,actTask,readTaskFile,resetTaskStore,setTaskNotifier,exportTasks,importTasks } from '../src/modules/work/tasks.js';
import { centerBadges,centerData,saveDaily,saveWork,saveIssue,saveSettings } from '../src/modules/work/center.js';
import { workRouter } from '../src/modules/work/router.js';
import { DAILY_IMAGE_CHUNK_BYTES } from '../src/modules/work/composer-images.js';
import { enableDesktopReminders, unreadDesktopNotices } from '../src/modules/work/desktop-notices.js';
import { taskReminderPlan } from '../src/modules/work/reminders.js';
const users={director:{username:'罗成'},managerB:{username:'韩梦凯'},manager:{username:'沈子晗'},lead:{username:'杨润泽'},leadB:{username:'高丽男'},op:{username:'张文静'},assistant:{username:'陈明婧'},opB:{username:'郭桂良'},assistantB:{username:'王博'}};
const today=()=>day();
beforeEach(async()=>{
  resetPeopleStore();resetWorkStore();resetOrgMemo();resetCenterRecords();resetTaskStore();setTaskNotifier(async()=>false);
  await patchPerson(3,{name:'罗成',username:'罗成',role:'总监'});
  await patchPerson(11,{role:'主管'});
  await patchPerson(4,{supervisor:'杨润泽'});
  await patchPerson(5,{role:'助理',supervisor:'杨润泽'});
  await patchPerson(6,{supervisor:'高丽男'});
  await patchPerson(7,{role:'助理',supervisor:'高丽男'});
  await saveSettings(users.director,{revision:0,weekdays:[0,1,2,3,4,5,6],deadline:'23:59'});
});
const draft=(overrides={})=>({title:'测试任务',assignee:'5',start_at:today()+'T09:00',due_at:today()+'T23:59',...overrides});
async function create(user=users.manager,overrides={}){const result=await publishTask(user,draft(overrides));assert.equal(result.ok,true,result.error);return result.task;}
async function act(user,task,action,extra={}){const result=await actTask(user,{id:task.id,revision:task.revision,action,note:'验证成果与说明',...extra});assert.equal(result.ok,true,result.error);return result.task;}

test('daily image uploads exceed the old aggregate limit and retain access and history', async () => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.user = { username: decodeURIComponent(req.get('x-test-user')) }; next(); });
  app.use('/api/work', workRouter);
  const server = await new Promise(resolve => { const listening = app.listen(0, '127.0.0.1', () => resolve(listening)); });
  const base = 'http://127.0.0.1:' + server.address().port + '/api/work/center/';
  const request = (route, user, type, body) => fetch(base + route, {
    method: body === undefined ? 'GET' : 'POST', body,
    headers: { 'x-test-user': encodeURIComponent(user.username), ...(type ? { 'Content-Type': type } : {}) }
  });
  const upload = (bytes, { token = randomUUID(), part = 0, last = true, user = users.assistant } = {}) =>
    request(`daily/image?upload=${token}&part=${part}&last=${last ? 1 : 0}`, user, 'image/png', bytes);
  const notes = { '商品上架': '已处理', '主图与详情优化': '已更新' };
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const save = (user, revision, composerImages, submit = false) => request('daily', user,
    'application/vnd.xm-work+json', JSON.stringify({ date: today(), notes, revision, composerImages, submit }));
  try {
    assert.equal((await upload(Buffer.alloc(DAILY_IMAGE_CHUNK_BYTES + 1))).status, 413);
    assert.equal((await upload(Buffer.from('invalid image'))).status, 400);
    assert.equal((await upload(png, { user: { username: '未登记账号' } })).status, 403);
    assert.equal((await upload(png, { part: 1 })).status, 409);
    const token = randomUUID();
    const original = Buffer.alloc(21 * 1024 * 1024 + 1, 107);
    png.copy(original);
    let id;
    for (let offset = 0; offset < original.length; offset += DAILY_IMAGE_CHUNK_BYTES) {
      const part = offset / DAILY_IMAGE_CHUNK_BYTES;
      const last = offset + DAILY_IMAGE_CHUNK_BYTES >= original.length;
      const bytes = original.subarray(offset, offset + DAILY_IMAGE_CHUNK_BYTES);
      const result = await upload(bytes, { token, part, last });
      assert.equal(result.status, 200);
      id = (await result.json()).id;
      if (last) assert.equal((await (await upload(bytes, { token, part, last })).json()).id, id);
    }
    const image = { field: '主图与详情优化', name: '大截图.png', uploadId: id };
    assert.equal((await save(users.assistantB, 0, [image])).status, 403);
    const legacy = { field: '商品上架', name: '旧截图.png', mime: 'image/png', data: png.toString('base64') };
    const first = await save(users.assistant, 0, [legacy]);
    assert.equal(first.status, 200);
    const { record: draft } = await first.json();
    const imagePath = `image/${encodeURIComponent(image.uploadId)}?record=${encodeURIComponent(draft.id)}`;
    assert.equal((await request(imagePath, users.assistant)).status, 404);
    const keepLegacy = { field: legacy.field, id: draft.composerImages[0].id };
    assert.equal((await save(users.assistant, draft.revision, Array(21).fill(image))).status, 400);
    const submitted = await save(users.assistant, draft.revision, [keepLegacy, image], true);
    assert.equal(submitted.status, 200);
    const { record: report } = await submitted.json();
    assert.equal(report.composerImages.length, 2);
    assert.equal(report.composerImages[1].size, original.length);
    const savedImage = await request(imagePath, users.assistant);
    assert.equal(savedImage.status, 200);
    assert.equal(savedImage.headers.get('content-length'), String(original.length));
    assert.deepEqual(Buffer.from(await savedImage.arrayBuffer()), original);
    assert.equal((await request(imagePath, users.assistantB)).status, 404);
    const edited = await save(users.assistant, report.revision, [keepLegacy], true);
    assert.equal(edited.status, 200);
    assert.equal((await edited.json()).record.history.at(-1).composerImages.length, 2);
    const historicalImage = await request(imagePath, users.assistant);
    assert.equal(historicalImage.status, 200);
    await historicalImage.body.cancel();
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('task screenshots upload in retryable chunks, bind to their task and remain readable after correction', async () => {
  const task=await create(), other=await create();
  const app=express();
  app.use((req,_res,next)=>{req.user={username:decodeURIComponent(req.get('x-test-user'))};next();});
  app.use('/api/work',workRouter);
  const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
  const request=(user,path,body,type)=>fetch('http://127.0.0.1:'+server.address().port+'/api/work/'+path,{
    method:body?'POST':'GET',headers:{'x-test-user':encodeURIComponent(user.username),...(type?{'Content-Type':type}:{})},body
  });
  const token=randomUUID(), bytes=Buffer.alloc(DAILY_IMAGE_CHUNK_BYTES+100000,7);
  Buffer.from('89504e470d0a1a0a','hex').copy(bytes);
  const upload=(part,user=users.assistant)=>request(user,`center/tasks/${task.id}/image?upload=${token}&part=${part}&last=${part}`,
    part?bytes.subarray(DAILY_IMAGE_CHUNK_BYTES):bytes.subarray(0,DAILY_IMAGE_CHUNK_BYTES),'image/png');
  try {
    assert.equal((await upload(0,users.manager)).status,403);
    assert.equal((await upload(1)).status,409);
    assert.equal((await upload(0)).status,200);
    assert.equal((await upload(0)).status,200);
    const last=await upload(1);
    assert.equal(last.status,200);
    const {id:uploadId}=await last.json();
    assert.equal((await (await upload(1)).json()).id,uploadId);
    const image={field:'note',uploadId,name:'成果.png'};
    const submit=(t,images,extra={})=>request(users.assistant,'tasks/action',JSON.stringify({
      id:t.id,revision:t.revision,action:'submit',note:'成果说明',links:['https://example.org/result'],composerImages:images,...extra
    }),'application/vnd.xm-work+json');
    assert.equal((await submit(other,[image])).status,403);
    assert.equal((await submit(task,[image,image,image])).status,400);
    const result=await submit(task,[image]);
    assert.equal(result.status,200);
    const {task:saved}=await result.json(), event=saved.events.at(-1);
    assert.deepEqual(event.changes.links,['https://example.org/result']);
    assert.equal(event.composerImages[0].size,bytes.length);
    assert.equal((await submit(saved,[{field:'note',id:uploadId}],{submissionId:event.id})).status,200);
    const path='center/image/'+uploadId+'?task='+task.id;
    assert.deepEqual(Buffer.from(await (await request(users.manager,path)).arrayBuffer()),bytes);
    assert.equal((await request(users.assistantB,path)).status,404);
  } finally {await new Promise(resolve=>server.close(resolve));}
});

test('daily report policy counts reserves under their organization role', async () => {
  await patchPerson(4, { role: '储备' });
  resetOrgMemo();
  const getCenter = () => centerData(users.director, { date: today() });
  const before = await getCenter();
  const reserveOf = data => data.people.find(person => person.id === '4');
  assert.deepEqual(before.options.reportPolicyRoles, ['总监', '经理', '主管', '储备', '运营', '运营助理']);
  assert.equal(reserveOf(before).orgRole, '储备');
  assert.equal(reserveOf(before).required, false);

  const config = await settings();
  await saveSettings(users.director, { revision: config.revision, reportRoles: [...config.reportRoles, '储备'] });
  const after = await getCenter();
  assert.equal(reserveOf(after).required, true);
  assert.equal(after.counts.should, before.counts.should + 1);

  const stored = await record('settings');
  await writeRecord('settings', 'settings', { ...stored, reportRoles: ['员工', '助理'] }, stored.revision);
  assert.deepEqual((await settings()).reportRoles, ['储备', '运营助理']);
  assert.equal(reserveOf(await getCenter()).required, true);
});

test('shop diary summary and screenshots follow the full reporting line', async () => {
  const manager = '汇总经理', lead = '汇总主管', reserve = '汇总储备';
  const operator = '汇总运营', assistant = '汇总助理', other = '汇总外组经理';
  const entries = [
    [manager, '经理', {}],
    [lead, '主管', { lineManager: manager }],
    [reserve, '储备', { supervisor: lead }],
    [operator, '运营', { reserve }],
    [assistant, '助理', { operator }],
    [other, '经理', {}]
  ];
  const shopResult = await createShop({ name: '相同店铺' });
  assert.ok(shopResult.ok, shopResult.error);
  const shopId = String(shopResult.shop.id);
  const people = new Map();
  for (const [name, role, reporting] of entries) {
    const result = await createPerson({ name, username: name, role, ...reporting });
    assert.ok(result.ok, result.error);
    people.set(name, result.person.id);
    const grant = await createGrant({ personId: result.person.id, shopId, role });
    assert.ok(grant.ok, grant.error);
  }
  resetOrgMemo();
  const date = today();
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  async function upload(username) {
    const result = await saveDiaryImage({ username }, { date, shopId, fieldKey: '优化:1:basic', name: '截图.png', mime: 'image/png', data: png });
    assert.ok(result.ok, result.error);
    return result.image;
  }
  const proof = await upload(assistant);
  const unsubmittedProof = await upload(assistant);
  for (const [username] of entries) {
    const result = await saveDiary({ username }, { date, status: '已提交', reports: [{ shopId, items: {
      优化: { count: 1, products: [{ position: 1, sku: username === assistant ? '001023672535171' : '234', basic: username === assistant ? proof : undefined }] },
      一键低价商品: { count: 1 }
    } }] }, false);
    assert.ok(result.ok, result.error);
  }

  const app = express();
  app.use((req, _res, next) => { req.user = { username: decodeURIComponent(req.get('x-test-user')) }; next(); });
  app.use('/api/work', workRouter);
  const server = await new Promise(resolve => { const listening = app.listen(0, '127.0.0.1', () => resolve(listening)); });
  const base = 'http://127.0.0.1:' + server.address().port + '/api/work/diary/';
  const get = (username, path) => fetch(base + path, { headers: { 'x-test-user': encodeURIComponent(username) } });
  const sum = 'summary?from=' + date + '&to=' + date;
  try {
    for (const [username, expected] of [[assistant, [assistant]], [operator, [operator, assistant]],
      [reserve, [reserve, operator, assistant]], [lead, [lead, reserve, operator, assistant]],
      [manager, [manager, lead, reserve, operator, assistant]], [other, [other]]]) {
      const response = await get(username, sum);
      assert.equal(response.status, 200);
      const summary = await response.json();
      assert.deepEqual(summary.rows.map(row => row.personName).sort(), expected.slice().sort());
      assert.deepEqual(summary.people.map(person => person.name).sort(), expected.slice().sort());
      assert.equal(summary.metrics.find(metric => metric.id === '优化').total, expected.length);
    }
    const own = await (await get(assistant, sum)).json();
    assert.equal(own.rows[0].items.优化.products[0].sku, '001023672535171');
    const reportsQuery = 'center?view=reports&from=' + date + '&to=' + date;
    const reportPage = await (await get(operator, '../' + reportsQuery)).json();
    assert.deepEqual(reportPage.people.map(person => person.name).sort(), [operator, assistant].sort());
    assert.equal(reportPage.shopDiarySummary.reportCount, 2);
    const filteredPage = await (await get(operator, '../' + reportsQuery + '&person=' + people.get(assistant) + '&shop=' + shopId)).json();
    assert.deepEqual(filteredPage.people.map(person => person.name), [assistant]);
    assert.deepEqual(filteredPage.shopDiarySummary.rows.map(row => row.personName), [assistant]);
    const otherPage = await (await get(other, '../' + reportsQuery + '&person=' + people.get(assistant))).json();
    assert.equal(otherPage.shopDiarySummary.reportCount, 0);
    assert.equal((await (await get(other, sum + '&personId=' + people.get(assistant))).json()).reportCount, 0);
    assert.equal((await get(operator, 'image?id=' + proof.id)).status, 200);
    assert.equal((await get(other, 'image?id=' + proof.id)).status, 403);
    assert.equal((await get(manager, 'image?id=' + unsubmittedProof.id)).status, 403);
    assert.equal((await get(assistant, 'image?id=' + unsubmittedProof.id)).status, 200);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('shop diary summaries exclude submitted shops with no report content', async () => {
  const author = users.assistantB;
  const authorId = (await access(author)).me.id;
  const date = today();
  const reports = [];
  for (const [label, payload] of [
    ['空白店铺', {}],
    ['零值店铺', { items: { 评价数: { count: 0, detail: ' ', sku: ' ', spus: ' ', actions: [' '] } }, notes: ' ', extra: [' '] }],
    ['数量店铺', { items: { 评价数: { count: 2 } } }],
    ['备注店铺', { notes: '补充了店铺说明' }],
    ['编号店铺', { items: { 评价数: { sku: '00123' } } }],
    ['选项店铺', { extra: ['其他工作'] }],
    ['截图店铺', {}]
  ]) {
    const { shop } = await createShop({ name: label });
    const shopId = String(shop.id);
    assert.ok((await createGrant({ personId: authorId, shopId, role: '运营助理' })).ok);
    reports.push({ shopId, ...payload });
  }
  resetOrgMemo();
  const proofReport = reports.at(-1);
  const proof = await saveDiaryImage(author, { date, shopId: proofReport.shopId, fieldKey: '评价数', name: '记录.png', mime: 'image/png',
    data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' });
  assert.ok(proof.ok, proof.error);
  proofReport.proofs = { 补充截图: [proof.image] };
  const saved = await saveDiary(author, { date, status: '已提交', reports }, false);
  assert.ok(saved.ok, saved.error);

  const query = { view: 'reports', from: date, to: date, person: authorId };
  const { shopDiarySummary: summary } = await centerData(users.director, query);
  assert.equal(summary.reportCount, 5);
  assert.equal(summary.peopleCount, 1);
  assert.equal(summary.shopCount, 5);
  assert.deepEqual(summary.rows.map(row => row.shopId).sort(), reports.slice(2).map(row => row.shopId).sort());
  assert.equal(summary.metrics.find(metric => metric.id === '评价数').total, 2);
  const blankShop = await centerData(users.director, { ...query, shop: reports[0].shopId });
  assert.equal(blankShop.shopDiarySummary.reportCount, 0);
  const { mine } = await getDiary(author, { date }, false);
  assert.equal(mine.filter(row => row.status === '已提交').length, reports.length);
});

test('unified daily validates both stores before saving and commits one version', async () => {
  const user = users.assistantB;
  const date = today();
  const { shops } = await getDiary(user, { date }, false);
  assert.ok(shops.length >= 2);
  const [first, second] = shops;
  const reports = [
    { shopId: first.id, revision: 0, items: { '评价数': { count: 2 } } },
    { shopId: second.id, revision: 0, items: { '即将超时订单': { count: 1 } } }
  ];
  const input = { date, revision: 0, submit: true, notes: { '明日计划': '复查主图' }, shopDiary: { reports, removed: [] } };
  await assert.rejects(() => saveDaily(user, input), /请填写即将超时订单的原因/);
  assert.equal((await centerData(user)).currentDaily, null);
  assert.deepEqual((await getDiary(user, { date }, false)).mine, []);

  const saved = await saveDaily(user, { ...input, submit: false });
  assert.equal(saved.submittedAt, null);
  const drafts = (await getDiary(user, { date }, false)).mine;
  assert.equal(drafts.length, 2);
  const [storedFirst, storedSecond] = drafts;
  const revised = { ...input, revision: saved.revision, shopDiary: {
    reports: [{ ...reports[0], revision: storedFirst.revision }],
    removed: [{ shopId: storedSecond.shopId, revision: storedSecond.revision }]
  } };
  const results = await Promise.allSettled([saveDaily(user, revised), saveDaily(user, revised)]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(results.find(result => result.status === 'rejected').reason.statusCode, 409);
  const latest = (await centerData(user)).currentDaily;
  assert.ok(latest.submittedAt);
  assert.equal(latest.notes['明日计划'], '复查主图');
  const [stored] = (await getDiary(user, { date }, false)).mine;
  assert.equal(stored.status, '已提交');
  assert.equal(stored.items['评价数'].count, 2);
  assert.equal((await getDiary(user, { date }, false)).mine.length, 1);
});

test('unified daily drafts preserve edits to previously submitted shop reports', async () => {
  const user = users.assistantB;
  const date = today();
  const { shops } = await getDiary(user, { date }, false);
  const shopId = shops[0].id;
  const initial = await saveDiary(user, { date, status: '已提交', reports: [
    { shopId, revision: 0, items: { '评价数': { count: 2 } } }
  ] }, false);
  const old = initial.mine[0];
  const shopDiary = { reports: [{ shopId, revision: old.revision, items: { '评价数': { count: 3 } } }], removed: [] };
  const saved = await saveDaily(user, { date, submit: false, shopDiary });
  assert.equal(saved.pendingShopReports[0].items['评价数'].count, 3);
  assert.equal((await getDiary(user, { date }, false)).mine[0].items['评价数'].count, 2);
  const submitted = await saveDaily(user, { date, revision: saved.revision, submit: true, shopDiary });
  assert.equal(submitted.pendingShopReports, undefined);
  assert.equal((await getDiary(user, { date }, false)).mine[0].items['评价数'].count, 3);
});

test('operators and assistants report on the stores of their nearest team leader', async () => {
  const people = new Map();
  for (const [name, role, reporting] of [
    ['填报经理甲', '经理', {}],
    ['填报经理乙', '经理', {}],
    ['直属储备', '储备', { lineManager: '填报经理甲' }],
    ['填报主管', '主管', { lineManager: '填报经理甲' }],
    ['储备组运营', '运营', { reserve: '直属储备' }],
    ['储备组助理', '助理', { operator: '储备组运营' }],
    ['主管组运营', '运营', { supervisor: '填报主管' }],
    ['指定主管组助理', '助理', { operator: '储备组运营', supervisor: '填报主管' }],
    ['经理直属运营', '运营', { lineManager: '填报经理乙' }],
    ['经理直属助理', '助理', { operator: '经理直属运营' }]
  ]) {
    const result = await createPerson({ name, username: name, role, ...reporting });
    assert.ok(result.ok, result.error);
    people.set(name, result.person);
  }
  const shops = new Map();
  for (const [name, owner, endOn] of [
    ['储备领管店', '直属储备'],
    ['储备员工店', '储备组运营'],
    ['主管领管店', '填报主管'],
    ['主管员工店', '主管组运营'],
    ['直属经理店', '填报经理乙'],
    ['直属员工店', '经理直属运营'],
    ['同经理未进组店', '填报经理甲'],
    ['过期店', '直属储备', '2000-01-01']
  ]) {
    const result = await createShop({ name });
    assert.ok(result.ok, result.error);
    const person = people.get(owner);
    const grant = await createGrant({ personId: person.id, shopId: result.shop.id, role: person.role, endOn });
    assert.ok(grant.ok, grant.error);
    shops.set(name, String(result.shop.id));
  }
  resetOrgMemo();
  const date = today();
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = { username: decodeURIComponent(req.get('x-test-user')) };
    next();
  });
  app.use('/api/work', workRouter);
  const server = await new Promise(resolve => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  async function request(username, path, data) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/work/' + path, {
      method: data ? 'POST' : 'GET',
      headers: { 'x-test-user': encodeURIComponent(username), 'Content-Type': 'application/json' },
      body: data ? JSON.stringify(data) : undefined
    });
    return { status: response.status, body: await response.json() };
  }
  const diaryPath = 'diary?format=combined&date=' + date;
  try {
    for (const [reporters, name, role, expectedShops] of [
      [['储备组运营', '储备组助理'], '直属储备', '储备', ['储备领管店', '储备员工店']],
      [['主管组运营', '指定主管组助理'], '填报主管', '主管', ['主管领管店', '主管员工店']],
      [['经理直属运营', '经理直属助理'], '填报经理乙', '经理', ['直属经理店', '直属员工店']]
    ]) {
      for (const reporter of reporters) {
        const report = await request(reporter, diaryPath);
        assert.equal(report.status, 200, report.body.error);
        assert.deepEqual(report.body.shopScope, { name, role });
        assert.deepEqual(report.body.shops.map(shop => shop.id).sort(), expectedShops.map(name => shops.get(name)).sort());
      }
    }
    const manager = await centerData({ username: '填报经理甲' });
    const reserveTeamId = 'team-' + people.get('直属储备').id;
    const reserveTeam = manager.teams.find(team => team.id === reserveTeamId);
    assert.equal(reserveTeam.kind, '储备团队');
    assert.equal(reserveTeam.name, '直属储备团队');
    assert.equal(reserveTeam.members, 3);
    assert.equal(manager.managers.find(row => row.name === '填报经理甲').teams, 2);
    for (const username of ['直属储备', '储备组运营', '储备组助理']) {
      assert.equal((await access({ username })).me.teamId, reserveTeamId);
    }
    assert.equal((await access({ username: '指定主管组助理' })).me.teamId, 'team-' + people.get('填报主管').id);

    const username = '储备组助理';
    const { body: diary } = await request(username, diaryPath);
    const shopId = shops.get('储备领管店');
    const otherShopId = shops.get('主管领管店');
    const imageInput = { date, shopId, format: 'combined', fieldKey: '通版:评价数', mime: 'image/png',
      data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' };
    assert.equal((await request(username, 'diary/image', { ...imageInput, shopId: otherShopId })).status, 400);
    const upload = await request(username, 'diary/image', imageInput);
    assert.equal(upload.status, 200, upload.body.error);
    const submit = { date, submit: true, shopDiary: {
      detailFormat: diary.combinedDetailFormat, catalogRevision: diary.catalog.revision, catalogSource: diary.catalogSource,
      productProofRevision: diary.productProofRevision, productProofSource: diary.productProofSource,
      reports: [{ shopId: otherShopId, revision: 0, items: {} }], removed: []
    } };
    assert.equal((await request(username, 'center/daily', submit)).status, 400);
    submit.shopDiary.reports[0].shopId = shopId;
    const submission = await request(username, 'center/daily', submit);
    assert.equal(submission.status, 200, submission.body.error);
    assert.equal((await request(username, diaryPath)).body.mine[0].shopId, shopId);

    const reserve = '直属储备';
    const config = await settings();
    await saveSettings(users.director, { revision: config.revision, reportFields: { 员工: [] } });
    const defaultDiary = await request(reserve, diaryPath);
    assert.equal(defaultDiary.status, 200, defaultDiary.body.error);
    assert.ok(defaultDiary.body.shops.some(shop => shop.id === shopId));
    assert.deepEqual(defaultDiary.body.reportFields, { 员工: config.reportFields.主管 });

    const managerId = String(people.get('填报经理甲').id);
    const scopedFields = ['团队主要工作', '明日团队计划', '需要经理支持'];
    await writeRecord('diary-template', 'diary-template:' + managerId, {
      scopeId: managerId, templateRevision: 1, reportFields: { 主管: scopedFields, 员工: [] }
    });
    const reserveDiary = await request(reserve, diaryPath);
    assert.equal(reserveDiary.status, 200, reserveDiary.body.error);
    assert.deepEqual(reserveDiary.body.reportFields, { 员工: scopedFields });
    const reserveCenter = await request(reserve, 'center?date=' + date);
    assert.deepEqual(reserveCenter.body.settings.reportFields, reserveDiary.body.reportFields);

    const notes = { 团队主要工作: '复核店铺活动数据' };
    const reserveSubmission = await request(reserve, 'center/daily', { ...submit, notes });
    assert.equal(reserveSubmission.status, 200, reserveSubmission.body.error);
    assert.deepEqual(reserveSubmission.body.record.notes, notes);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('team product screenshot templates and personal additions stay scoped through submission', async () => {
  await patchPerson(11,{lineManager:'韩梦凯',managerId:2});
  resetOrgMemo();
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = { username: decodeURIComponent(req.get('x-test-user')) };
    next();
  });
  app.use('/api/work', workRouter);
  const server = await new Promise(resolve => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  async function request(user, path, input, method = input ? 'PUT' : 'GET') {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/work/' + path, {
      method,
      headers: { 'x-test-user': encodeURIComponent(user.username), 'Content-Type': 'application/json' },
      body: input ? JSON.stringify(input) : undefined
    });
    return { status: response.status, body: await response.json() };
  }
  const settingsPath = 'center/settings/diary-fields';
  const templateId = 't-12345678-1234-1234-1234-123456789012';
  const temporaryId = 'a-12345678-1234-1234-1234-123456789012';
  const date = today();
  const diaryPath = 'diary?format=combined&date=' + date;
  try {
    const { body: managerSettings } = await request(users.managerB, settingsPath);
    assert.equal(managerSettings.canEditProductProofTemplates, true);
    assert.equal((await request(users.manager, settingsPath)).body.canEditProductProofTemplates, true);
    assert.equal((await request(users.director, settingsPath)).body.canEditProductProofTemplates, true);
    const update = {
      productProofRevision: managerSettings.productProofRevision,
      productProofSource: managerSettings.productProofSource,
      productProofTemplates: {
        ...managerSettings.productProofTemplates,
        上品: [{ id: 'main', title: '团队主图', required: false },
          { id: templateId, title: '团队验收截图', required: true }]
      }
    };
    assert.equal((await request(users.assistantB, settingsPath, update)).status, 403);
    const otherManager = (await access(users.manager)).me.id;
    assert.equal((await request(users.managerB, settingsPath + '?diaryTeamId=' + otherManager, update)).status, 403);
    assert.equal((await request(users.managerB, settingsPath, update)).status, 200);
    assert.equal((await request(users.managerB, settingsPath, update)).status, 409);

    const { body: report } = await request(users.assistantB, diaryPath);
    assert.deepEqual(report.productProofTemplates.上品, update.productProofTemplates.上品);
    assert.equal((await request(users.assistant, diaryPath)).body.productProofTemplates.上品[0].title, '商品主图');

    const shopId = report.shops[0].id;
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    async function upload(id, position) {
      const { body: result } = await request(users.assistantB, 'diary/image', {
        date, shopId, fieldKey: `上品:${position}:${id}`, format: 'combined', mime: 'image/png', data: png
      }, 'POST');
      assert.ok(result.ok, result.error);
      return result.image;
    }
    const builtIn = await upload('main', 1);
    const team = await upload(templateId, 1);
    const personal = await upload(temporaryId, 1);
    const otherPlacement = await upload(templateId, 2);
    const product = { position: 1, sku: '00123', main: builtIn, extraProofs: [
      { id: templateId, title: '客户端伪造标题', image: otherPlacement },
      { id: temporaryId, title: '当日补充', image: personal }
    ] };
    const input = { date, submit: true, shopDiary: {
      detailFormat: report.combinedDetailFormat, catalogRevision: report.catalog.revision, catalogSource: report.catalogSource,
      productProofRevision: report.productProofRevision, productProofSource: report.productProofSource,
      reports: [{ shopId, revision: 0, items: { 上品: { count: 1, products: [product] } } }], removed: []
    } };
    await assert.rejects(() => saveDaily(users.assistantB, input), /团队验收截图/);
    product.extraProofs[0].image = team;
    product.extraProofs[1].title = '';
    await assert.rejects(() => saveDaily(users.assistantB, input), /补充截图标题/);
    product.extraProofs[1].title = '当日补充';
    await saveDaily(users.assistantB, input);

    const { body: submitted } = await request(users.assistantB, diaryPath);
    const [saved] = submitted.mine[0].items.上品.products;
    assert.equal(saved.main.title, '团队主图');
    assert.deepEqual(saved.extraProofs.map(proof => proof.title), ['团队验收截图', '当日补充']);
    assert.equal((await request(users.managerB, 'diary/image?id=' + personal.id)).status, 200);
    assert.equal((await request(users.manager, 'diary/image?id=' + personal.id)).status, 403);
    const changed = { ...update, productProofRevision: submitted.productProofRevision, productProofSource: submitted.productProofSource };
    changed.productProofTemplates.上品 = [{ id: 'main', title: '改版主图', required: true }];
    assert.equal((await request(users.managerB, settingsPath, changed)).status, 200);
    assert.deepEqual((await request(users.assistantB, diaryPath)).body.mine[0].items.上品.products[0], saved);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

for (const [metricId, label, kinds] of [
  ['上品', '新增商品', ['main', 'display']],
  ['优化', '优化商品', ['basic', 'skuInfo', 'main', 'detail', 'mainVideo', 'materials']]
]) {
  test('unified daily requires a separate SKU and screenshots for each '+label, async () => {
    const user = users.assistantB;
    const date = today();
    const { shops, combinedDetailFormat } = await getDiary(user, { date }, false);
    const shopId = shops[0].id;
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const products = [];
    for (let position = 1; position <= 3; position++) {
      const product = { position, sku: '00102367253517' + position };
      for (const kind of kinds) {
        const upload = await saveDiaryImage(user, { date, shopId, fieldKey: `${metricId}:${position}:${kind}`, mime: 'image/png', data: png });
        assert.ok(upload.ok, upload.error);
        product[kind] = { id: upload.image.id, name: upload.image.name };
      }
      products.push(product);
    }
    const lastKind = kinds.at(-1);
    const incomplete = [products[0], { ...products[1], [lastKind]: products[0][lastKind] }, products[2]];
    const input = { date, submit: false, shopDiary: { detailFormat: combinedDetailFormat, reports: [
      { shopId, revision: 0, items: { [metricId]: { count: 3, products: incomplete } } }
    ], removed: [] } };
    const draftReport = await saveDaily(user, input);
    const [draftShop] = (await getDiary(user, { date }, false)).mine;
    assert.equal(draftShop.items[metricId].products[1][lastKind], undefined);
    input.revision = draftReport.revision;
    input.submit = true;
    input.shopDiary.reports[0].revision = draftShop.revision;
    await assert.rejects(() => saveDaily(user, input), new RegExp('补齐第 2 个'+label));
    input.shopDiary.reports[0].items[metricId].products = products;
    const submitted = await saveDaily(user, input);
    assert.ok(submitted.submittedAt);
    const [saved] = (await getDiary(user, { date }, false)).mine;
    assert.deepEqual(saved.items[metricId].products, products);
  });
}

test('unified daily retains earlier product notes and requires SKU details when the count changes', async () => {
  const user = users.assistantB;
  const date = today();
  const { shops, combinedDetailFormat } = await getDiary(user, { date }, false);
  const { id: shopId } = shops[0];
  assert.equal(combinedDetailFormat, 'standard');
  const products = [{ position: 1, sku: '001023672535171' }];
  assert.ok((await saveDiary(user, { date, status: '已提交', reports: [
    { shopId, items: { 上品: { count: 1, products } } }
  ] }, false)).ok);
  const image = await saveDiaryImage(user, { date, shopId, fieldKey: '通版:上品',
    name: '截图.png', mime: 'image/png',
    data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' });
  assert.ok(image.ok, image.error);
  const input = { date, submit: true, shopDiary: { detailFormat: combinedDetailFormat, reports: [
    { shopId, revision: 1, items: { 上品: { count: 3, detail: '补充文字', images: [image.image] } } }
  ], removed: [] } };
  await assert.rejects(() => saveDaily(user, input), /请补齐第 1 个新增商品/);
  input.shopDiary.reports[0].items.上品.count = 1;
  await saveDaily(user, input);
  const { mine } = await getDiary(user, { date }, false);
  assert.equal(mine[0].items.上品.count, 1);
  assert.equal(mine[0].items.上品.detail, '补充文字');
  assert.deepEqual(mine[0].items.上品.products, products);
  assert.equal(mine[0].items.上品.images[0].id, image.image.id);
});

test('unified daily preserves all SKU detail screenshots in their own metric', async () => {
  const user = users.assistantB;
  const date = today();
  const { shops, skuPhotoMetrics } = await getDiary(user, { date }, false);
  assert.equal(skuPhotoMetrics.length, 9);
  const { id: shopId } = shops[0];
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const images = [];
  for (let index = 0; index < 7; index++) {
    const result = await saveDiaryImage(user, { date, shopId, fieldKey: '通版:评价数', name: `示例-${index}.png`, mime: 'image/png', data: png });
    assert.ok(result.ok, result.error);
    images.push(result.image);
  }
  const notes = { '评价数': { count: 14, sku: '001023672535171', images }, '评价合并': { count: 1, images: [images[0]] } };
  const draft = await saveDaily(user, { date, submit: false, shopDiary: { reports: [
    { shopId, revision: 0, items: notes }
  ], removed: [] } });
  const [shopDraft] = (await getDiary(user, { date }, false)).mine;
  assert.equal(shopDraft.items['评价数'].sku, '001023672535171');
  assert.deepEqual(shopDraft.items['评价数'].images.map(image => image.id), images.map(image => image.id));
  assert.deepEqual(shopDraft.items['评价合并'].images, []);
  await saveDaily(user, { date, revision: draft.revision, submit: true, shopDiary: { reports: [
    { shopId, revision: shopDraft.revision, items: shopDraft.items }
  ], removed: [] } });
  assert.equal((await getDiary(user, { date }, false)).mine[0].items['评价数'].images.length, 7);
});

test('director, manager and operator assistant remain distinct business roles',async()=>{
  assert.equal((await access(users.director)).me.role,'总监');assert.equal((await access(users.manager)).me.role,'经理');
  assert.equal(normalizedRole('运营助理'),'运营助理');assert.equal(normalizedRole('助理'),'运营助理');
  assert.equal(normalizedRole('人事经理'),'经理');assert.equal(normalizedRole('后端工程师'),'员工');
  assert.equal((await centerData(users.director)).canManage,true);assert.equal((await centerData(users.manager)).canManage,false);
});
test('director sees HR, technical and backend work; managers stay inside reporting scope',async()=>{
  const hr=await createPerson({name:'测试人事主管',username:'qa-hr',role:'人事主管',department:'人事部',board:'hrTech',director:'罗成'});
  const tech=await createPerson({name:'测试技术工程师',username:'qa-tech',role:'技术工程师',department:'技术部',board:'hrTech',director:'罗成'});
  const backend=await createPerson({name:'测试后端工程师',username:'qa-backend',role:'后端工程师',department:'后端部',board:'backend',director:'罗成',managerId:2,lineManager:'韩梦凯'});
  assert.ok(hr.ok&&tech.ok&&backend.ok);resetOrgMemo();
  const ht=await create(users.director,{assignee:String(hr.person.id)}),bt=await create(users.director,{assignee:String(backend.person.id)});
  await saveWork({username:'qa-tech'},{title:'开发事项',date:today()});await saveDaily({username:'qa-hr'},{date:today(),submit:true});
  const all=await centerData(users.director);assert.equal(all.departments.find(d=>d.id==='hrTech').members,2);assert.equal(all.departments.find(d=>d.id==='backend').members,1);
  assert.equal(all.people.find(p=>p.id===String(tech.person.id)).orgRole,'技术工程师');
  const filtered=await centerData(users.director,{board:'hrTech'});assert.deepEqual(filtered.tasks.map(t=>t.id),[ht.id]);assert.equal(filtered.works.length,1);assert.equal(filtered.dailies.length,1);
  const a=await centerData(users.manager),b=await centerData(users.managerB);assert.equal(a.tasks.some(t=>[ht.id,bt.id].includes(t.id)),false);assert.deepEqual(b.tasks.map(t=>t.id),[bt.id]);
  assert.equal((await publishTask(users.manager,draft({assignee:String(hr.person.id)}))).statusCode,403);
  assert.equal((await publishTask(users.manager,draft({assignee:'2'}))).statusCode,403);
  assert.equal(all.options.departments.includes('技术部'),true);
});
test('director tasks reach managers and supervisors without granting core edit permission',async()=>{
  const t=await create(users.director);assert.equal(t.publisher_role,'总监');assert.equal(t.team_id,'team-8');
  assert.equal((await listTasks(users.manager,'all')).rows.length,1);assert.equal((await listTasks(users.lead,'all')).rows.length,1);assert.equal((await listTasks(users.managerB,'all')).rows.length,0);
  assert.equal((await actTask(users.manager,{id:t.id,revision:t.revision,action:'edit',description:'更改总监要求',note:'测试'})).statusCode,403);
  assert.equal((await centerData(users.director)).teams.find(team=>team.id==='team-8').directorPublished,1);
  assert.equal((await create(users.director,{reviewer:'1'})).reviewer,'1');
  assert.equal((await create(users.director,{reviewer:'8'})).reviewer,'8');
  await assert.rejects(()=>saveSettings(users.manager,{revision:1,roleOverrides:{'1':'总监'}}),/工作设置编辑权限/);
});
test('manager transfer preserves task and daily management snapshots',async()=>{
  const old=await create(users.director);await saveDaily(users.assistant,{date:today(),submit:true});
  await patchPerson(8,{lineManager:'韩梦凯'});
  const fresh=await create(users.director);assert.deepEqual(old.manager_ids,['1']);assert.deepEqual(fresh.manager_ids,['2']);
  assert.deepEqual((await listTasks(users.manager,'all')).rows.map(t=>t.id),[old.id]);assert.deepEqual((await listTasks(users.managerB,'all')).rows.map(t=>t.id),[fresh.id]);
  assert.equal((await centerData(users.manager)).dailies.length,1);assert.equal((await centerData(users.managerB)).dailies.length,0);
});
test('organization assignments supersede stored work overrides and cannot be changed in work settings',async()=>{
  const s=await settings();
  const overrides={roleOverrides:{'5':'经理'},reportingOverrides:{'5':'2'},teamOverrides:{'5':'11'}};
  await writeRecord('settings','settings',{...s,...overrides},s.revision);
  const {me}=await access(users.assistant);
  assert.equal(me.role,'运营助理');
  assert.equal(me.parentName,'杨润泽');
  assert.equal(me.teamId,'team-8');
  const revision=(await settings()).revision;
  for(const [key,value] of Object.entries(overrides)){
    await assert.rejects(()=>saveSettings(users.director,{revision,[key]:value}),/组织中心维护/);
  }
  await saveSettings(users.director,{revision,deadline:'19:00'});
});

test('direct reporting follows organization level columns and skips gaps',async()=>{
  const lead=await createPerson({name:'新团队主管',role:'运营',supervisor:'新团队主管',lineManager:'韩梦凯'});
  await patchPerson(lead.person.id,{operator:''});
  const reserve=await createPerson({name:'新团队储备',role:'储备',reserve:'新团队储备',supervisor:'新团队主管',lineManager:'韩梦凯'});
  const operator=await createPerson({name:'新团队运营',role:'运营',supervisor:'新团队主管',lineManager:'韩梦凯',managerId:2});
  const assistant=await createPerson({name:'新团队助理',role:'助理',operator:'无',reserve:'新团队储备',supervisor:'新团队主管',lineManager:'韩梦凯'});
  const byId=(await access(users.director)).byId;
  assert.equal(byId.get(String(operator.person.id)).parentName,lead.person.name);
  assert.equal(byId.get(String(operator.person.id)).teamName,lead.person.name+'团队');
  assert.equal(byId.get(String(assistant.person.id)).parentName,reserve.person.name);
  assert.equal(byId.get(String(lead.person.id)).role,'主管');
  assert.equal(byId.get(String(lead.person.id)).parentName,'韩梦凯');
  const user={username:lead.person.name};
  const data=await centerData(user);
  assert.equal(data.me.role,'主管');
  assert.equal(data.canPublish,true);
  assert.deepEqual(data.options.assignees.map(p=>p.id).sort(),[reserve,operator,assistant].map(result=>String(result.person.id)).sort());
  const task=await create(user,{assignee:String(operator.person.id)});
  assert.equal(task.publisher_role,'主管');
  assert.equal((await publishTask(user,draft({assignee:'4'}))).statusCode,403);
});
test('manager direct assignment belongs to employee team without increasing supervisor publication',async()=>{
  const t=await create();assert.equal(t.publisher,'1');assert.equal(t.team_id,'team-8');assert.equal(t.reviewer,'1');
  assert.equal((await listTasks(users.lead,'all')).rows.length,1);
  assert.equal((await listTasks(users.leadB,'all')).rows.length,0);
  const data=await centerData(users.manager);const team=data.teams.find(t=>t.id==='team-8');assert.equal(team.selfPublished,0);assert.equal(team.managerPublished,1);assert.equal(team.metrics.total,1);
});
test('supervisor can assign assistant directly but not another team',async()=>{
  const t=await create(users.lead);assert.equal(t.reviewer,'8');
  const bad=await publishTask(users.lead,draft({assignee:'7'}));assert.equal(bad.statusCode,403);
});
test('operator can assign a direct assistant through the organization reporting line',async()=>{
  await patchPerson(5,{operator:'张文静'});
  resetOrgMemo();
  const data=await centerData(users.op);
  assert.equal(data.canPublish,true);
  assert.deepEqual(data.options.assignees.map(p=>p.id),['5']);
  assert.equal((await create(users.op)).reviewer,'4');
  assert.equal((await publishTask(users.op,draft({assignee:'7'}))).statusCode,403);

  await patchPerson(5,{operator:'郭桂良',supervisor:'高丽男'});
  resetOrgMemo();
  assert.equal((await centerData(users.op)).canPublish,false);
  assert.equal((await publishTask(users.op,draft())).statusCode,403);
  assert.equal((await centerData(users.opB)).canPublish,true);
});
test('legacy collaborations no longer grant dispatch and cannot be added through settings',async()=>{
  const config=await settings();
  const collaborations=[{operatorId:'4',assistantId:'7',enabled:true,startOn:today()}];
  await writeRecord('settings','settings',{...config,collaborations},config.revision);
  await patchPerson(5,{operator:'张文静'});
  resetOrgMemo();
  assert.deepEqual((await centerData(users.op)).options.assignees.map(p=>p.id),['5']);
  assert.equal((await publishTask(users.op,draft({assignee:'7'}))).statusCode,403);
  assert.equal((await publishTask(users.op,draft({collaborators:['7']}))).statusCode,403);
  const task=await create(users.op);
  assert.equal((await actTask(users.op,{id:task.id,revision:task.revision,action:'edit',assignee:'7',note:'测试跨组改派'})).statusCode,403);
  assert.equal((await publishTask(users.assistant,draft({assignee:'4'}))).statusCode,403);
  const saved=await settings();
  await assert.rejects(()=>saveSettings(users.director,{revision:saved.revision,collaborations}),/派单范围由组织中心/);
  await saveSettings(users.director,{revision:saved.revision,deadline:'19:00'});
  assert.deepEqual((await settings()).collaborations,collaborations);
});
test('reserve, supervisor, manager, and director can dispatch to direct and indirect reports only',async()=>{
  const line={director:'罗成',lineManager:'沈子晗',supervisor:'杨润泽'};
  const reserve=await createPerson({...line,name:'测试储备',role:'储备'});
  const operator=await createPerson({...line,reserve:'测试储备',name:'测试运营',role:'运营'});
  const assistant=await createPerson({...line,reserve:'测试储备',operator:'测试运营',name:'测试助理',role:'助理'});
  const otherDirector=await createPerson({name:'另一位总监',role:'总监'});
  const otherAssistant=await createPerson({director:'另一位总监',name:'另一支线助理',role:'助理'});
  assert.ok([reserve,operator,assistant,otherDirector,otherAssistant].every(result=>result.ok));
  resetOrgMemo();
  const reserveUser={username:reserve.person.name};
  const [reserveId,operatorId,assistantId,otherAssistantId]=[reserve,operator,assistant,otherAssistant].map(({person})=>String(person.id));
  const reserveData=await centerData(reserveUser);
  assert.equal(reserveData.canPublish,true);
  assert.equal(reserveData.me.orgRole,'储备');
  assert.deepEqual(reserveData.people.map(p=>p.id).sort(),[reserveId,operatorId,assistantId].sort());
  assert.equal(reserveData.teams.find(team=>team.id===reserveData.me.teamId).members,3);
  assert.deepEqual(reserveData.options.assignees.map(p=>p.id).sort(),[operatorId,assistantId].sort());
  const teamTask=await create(users.lead,{assignee:operatorId});
  const teamWork=await saveWork({username:operator.person.name},{title:'组内自主工作',date:today()});
  const outsider={username:otherAssistant.person.name};
  const otherWork=await saveWork(outsider,{title:'组外自主工作',date:today()});
  const teamDraft=await saveDaily({username:assistant.person.name},{date:today(),submit:false});
  const overview=await centerData(reserveUser);
  assert.ok(overview.tasks.some(task=>task.id===teamTask.id));
  assert.ok(overview.works.some(work=>work.id===teamWork.id));
  assert.ok(!overview.works.some(work=>work.id===otherWork.id));
  assert.ok(!overview.dailies.some(report=>report.id===teamDraft.id));
  await saveDaily({username:assistant.person.name},{date:today(),submit:true,revision:teamDraft.revision});
  const reports=await centerData(reserveUser,{view:'reports'});
  const submitted=reports.dailies.find(report=>report.id===teamDraft.id);
  assert.ok(submitted?.submittedAt);
  assert.deepEqual(submitted.history,[]);
  const ownReport=await saveDaily(reserveUser,{date:today(),submit:true});
  assert.ok(ownReport.submittedAt);
  assert.equal((await create(reserveUser,{assignee:operatorId})).reviewer,reserveId);
  const parent=await create(users.lead,{assignee:reserveId});
  assert.equal((await create(reserveUser,{assignee:assistantId,parent_id:parent.id})).parent_id,parent.id);
  for(const [user,outsideId] of [[reserveUser,'4'],[users.lead,'7'],[users.manager,otherAssistantId],[users.director,otherAssistantId]]){
    const assignees=(await centerData(user)).options.assignees.map(p=>p.id);
    assert.ok(assignees.includes(assistantId));
    assert.ok(!assignees.includes(outsideId));
    assert.equal((await create(user,{assignee:assistantId})).assignee,assistantId);
    assert.equal((await publishTask(user,draft({assignee:outsideId}))).statusCode,403);
  }
  assert.equal((await create({username:otherDirector.person.name},{assignee:otherAssistantId})).assignee,otherAssistantId);
});
test('manager can designate employee supervisor as reviewer; other reviewers rejected',async()=>{
  const t=await create(users.manager,{reviewer:'8'});assert.equal(t.reviewer,'8');
  assert.equal((await publishTask(users.manager,draft({reviewer:'11'}))).statusCode,403);
});
test('submission is pending until designated reviewer accepts; return keeps history',async()=>{
  let t=await create();t=await act(users.assistant,t,'submit');assert.equal(t.status,'待检查');assert.ok(t.first_submitted_at);assert.equal(t.completed_at,undefined);
  assert.equal((await actTask(users.lead,{id:t.id,revision:t.revision,action:'approve'})).statusCode,403);
  await assert.rejects(()=>actTask(users.manager,{id:t.id,revision:t.revision,action:'return',note:''}),/说明或原因/);
  t=await act(users.manager,t,'return');assert.equal(t.status,'进行中');assert.equal(t.return_count,1);assert.equal(t.returned,true);
  t=await act(users.assistant,t,'submit');t=await act(users.manager,t,'approve');assert.equal(t.status,'已完成');assert.ok(t.completed_at);assert.equal(t.events.filter(e=>e.action==='提交检查').length,2);
});
test('assignee corrects pending evidence and review uses the latest revision',async()=>{
  let task=await act(users.assistant,await create(),'progress',{progress:45});
  task=await act(users.assistant,task,'submit',{note:'第一版',links:['https://example.org/old'],
    files:[{name:'保留.txt',data:'YQ=='},{name:'旧版.txt',data:'Yg=='}]});
  const original=task.events.at(-1), revision=task.revision, first=task.first_submitted_at;
  const correction={id:task.id,revision,action:'submit',submissionId:original.id,note:'修订版',
    links:['https://example.org/new'],keepFileIds:[original.files[0].id],files:[{name:'新版.txt',data:'Yw=='}]};
  const actions=async user=>(await centerData(user)).tasks.find(row=>row.id===task.id).actions;
  assert.ok((await actions(users.assistant)).includes('submit'));
  assert.ok(!(await actions(users.manager)).includes('submit'));
  assert.equal((await actTask(users.manager,correction)).statusCode,403);
  assert.equal((await actTask(users.assistant,{...correction,submissionId:'old'})).statusCode,409);
  assert.equal((await actTask(users.assistant,{...correction,keepFileIds:['unrelated']})).statusCode,400);
  const saved=await actTask(users.assistant,correction);
  assert.ok(saved.ok,saved.error);
  task=saved.task;
  const latest=task.events.at(-1);
  assert.deepEqual(task.events.at(-2),original);
  assert.equal(latest.revises,original.id);
  assert.equal(latest.note,'修订版');
  assert.deepEqual(latest.changes.links,correction.links);
  assert.deepEqual(latest.files.map(file=>file.name).sort(),['保留.txt','新版.txt'].sort());
  assert.equal(task.first_submitted_at,first);
  assert.equal(task.status,'待检查');
  assert.equal((await actTask(users.manager,{id:task.id,revision,action:'approve'})).statusCode,409);
  assert.equal((await actTask(users.assistant,correction)).statusCode,409);
  task=await act(users.manager,task,'return');
  assert.equal(task.progress,45);
  task=await act(users.assistant,task,'submit');
  task=await act(users.manager,task,'approve');
  assert.equal((await actTask(users.assistant,{...correction,revision:task.revision})).statusCode,403);
  assert.ok(!(await actions(users.assistant)).includes('submit'));
});
test('task publishing needs no category and submission accepts optional attachments even with past rules',async()=>{
  const previous=await settings();
  await writeRecord('settings','settings',{...previous,requiredAttachmentCategories:['商品优化']},previous.revision);
  const existing=await create(users.manager,{category:'商品优化'});
  assert.equal(existing.category,'商品优化');
  const withoutFile=await act(users.assistant,existing,'submit');
  assert.equal(withoutFile.status,'待检查');

  const uncategorized=await create(users.manager);
  assert.equal(uncategorized.category,'');
  const withFile=await act(users.assistant,uncategorized,'submit',{files:[
    {name:'成果.txt',mime:'text/plain',data:Buffer.from('已完成').toString('base64')}
  ]});
  assert.equal(withFile.status,'待检查');
  assert.equal((await readTaskFile(users.manager,withFile.events.at(-1).files[0].id)).ok,true);
});
test('parent cannot submit before children accepted and never auto-completes',async()=>{
  let parent=await create(users.manager,{assignee:'8'});let child=await create(users.lead,{parent_id:parent.id});
  assert.equal((await actTask(users.lead,{id:parent.id,revision:parent.revision,action:'submit',note:'完成'})).ok,false);
  child=await act(users.assistant,child,'submit');child=await act(users.lead,child,'approve');
  assert.equal(child.status,'已完成');
  parent=(await listTasks(users.manager,'published')).rows.find(t=>t.id===parent.id);assert.equal(parent.status,'待执行');
  parent=await act(users.lead,parent,'submit');assert.equal(parent.status,'待检查');
  const data=await centerData(users.manager);assert.equal(data.counts.roots,1);assert.equal(data.counts.children,1);
});
test('team reassignment preserves old task snapshot, new tasks follow new team',async()=>{
  const old=await create();await patchPerson(5,{supervisor:'高丽男'});
  const fresh=await create();assert.equal(fresh.team_id,'team-11');assert.equal((await listTasks(users.lead,'all')).rows.find(t=>t.id===old.id).team_id,'team-8');assert.equal((await listTasks(users.leadB,'all')).rows.length,1);
});
test('supervisor cannot edit manager requirements; manager extension keeps old deadline',async()=>{
  let t=await create();assert.equal((await actTask(users.lead,{id:t.id,revision:t.revision,action:'edit',title:'更改',note:'原因'})).statusCode,403);
  const tomorrow=new Date(Date.parse(today())+86400000).toISOString().slice(0,10);t=await act(users.manager,t,'edit',{due_at:tomorrow+'T18:00'});
  assert.equal(t.original_due_at,today()+'T23:59');assert.equal(t.delayed,true);assert.ok(t.events.at(-1).changes.due_at.before);
});
test('concurrent retries use task id and revision to avoid duplicate actions',async()=>{
  const id='dedupe-task-0001';const a=await create(users.manager,{id}),b=await publishTask(users.manager,draft({id}));assert.equal(b.duplicate,true);
  const results=await Promise.all([actTask(users.assistant,{id:a.id,revision:1,action:'start'}),actTask(users.assistant,{id:a.id,revision:1,action:'start'})]);assert.equal(results.filter(r=>r.ok).length,1);assert.equal(results.filter(r=>r.statusCode===409).length,1);
});
test('one batch publishes independent tasks with isolated progress, deadlines and review',async()=>{
  const sent=[];
  setTaskNotifier(async id=>{sent.push(id);return 'test';});
  const input=draft({id:'batch-task-0001',assignees:['5','4','4'],start_at:'2020-01-01T09:00',due_at:'2020-01-01T18:00',
    description:'第一行\n第二行',criteria:'确认三项',files:[{name:'说明.txt',data:'YQ=='}]});
  const result=await publishTask(users.manager,input);
  assert.equal(result.ok,true,result.error);
  let [assistant,operator]=result.tasks;
  assert.deepEqual(result.tasks.map(task=>task.assignees),[['5'],['4']]);
  assert.notEqual(assistant.id,operator.id);
  assert.deepEqual(sent.slice().sort(),['4','5']);
  assert.deepEqual((await publishTask(users.manager,input)).tasks.map(task=>task.id),[assistant.id,operator.id]);
  assert.equal((await centerBadges(users.op)).badges.tasks,1);
  assert.deepEqual((await listTasks(users.assistant,'mine')).rows.map(task=>task.id),[assistant.id]);
  assert.equal((await readTaskFile(users.op,assistant.files[0].id)).ok,true);
  assert.equal(operator.description,'第一行\n第二行');
  assert.equal(operator.criteria,'确认三项');
  operator=await act(users.op,operator,'progress',{note:'整体进度：已完成 3/5 项'});
  assert.equal(operator.progress,60);
  assistant=await act(users.assistant,assistant,'progress',{note:'已完成 ７５％'});
  assert.equal(assistant.progress,75);
  operator=await act(users.op,operator,'progress',{note:'商品点击率为 95%，明日继续核对'});
  assert.equal(operator.progress,60);
  operator=await act(users.op,operator,'submit',{files:[{name:'成果.txt',data:'Yg=='}]});
  assert.equal((await readTaskFile(users.assistant,operator.events.at(-1).files[0].id)).statusCode,404);
  const partial=await centerData(users.manager);
  assert.deepEqual(partial.tasks.find(task=>task.id===operator.id).batch,{state:'进行中',submitted:1,total:2});
  assert.equal((await centerData(users.assistant)).tasks.find(task=>task.id===assistant.id).batch,undefined);
  assert.deepEqual(partial.tasks.filter(task=>task.overdue).map(task=>task.id),[assistant.id]);
  assert.equal(partial.people.find(person=>person.id==='4').metrics.overdue,0);
  assert.equal(partial.people.find(person=>person.id==='5').metrics.overdue,1);
  const ctx=await access(users.manager);
  const reminders=taskReminderPlan([assistant,operator],ctx,new Date('2026-12-11T23:59+08:00'));
  assert.deepEqual(reminders.filter(reminder=>reminder.reminderKind==='task_overdue').map(reminder=>reminder.personId),['5']);
  operator=await act(users.manager,operator,'return');
  assert.equal(operator.progress,60);
  operator=await act(users.op,operator,'submit');
  operator=await act(users.manager,operator,'approve');
  assert.equal(operator.status,'已完成');
  assistant=await act(users.assistant,assistant,'submit');
  assert.deepEqual((await centerData(users.manager)).tasks.find(task=>task.id===assistant.id).batch,
    {state:'待验收',submitted:2,total:2});
  assistant=await act(users.manager,assistant,'approve');
  assert.deepEqual((await centerData(users.manager)).tasks.find(task=>task.id===assistant.id).batch,
    {state:'已完成',submitted:2,total:2});
  assert.equal((await publishTask(users.manager,draft({assignees:['5','3']}))).statusCode,403);
});
test('unfinished legacy shared tasks preserve the submitting employee’s evidence and reopen the other assignments',async()=>{
  const old=await create();
  const at=today()+'T10:00';
  const evidence={id:randomUUID(),name:'旧成果.txt'};
  const submission={id:randomUUID(),actor:'4',action:'提交检查',at,note:'已经交过的内容',files:[evidence]};
  const legacy={...old,assignees:['5','4'],status:'待检查',revision:2,submitted_at:at,first_submitted_at:at,progress:100,
    events:[...old.events,submission]};
  const completed={...legacy,id:'completed-legacy-01',status:'已完成'};
  importTasks({tasks:[legacy,completed],files:[[evidence.id,'YQ==']]});
  const assistant=(await listTasks(users.assistant,'mine')).rows.find(task=>task.id===old.id);
  const operator=(await listTasks(users.op,'mine')).rows.find(task=>task.batch_id===old.id);
  assert.equal(assistant.status,'待执行');
  assert.equal(assistant.events.some(event=>event.id===submission.id),false);
  assert.equal(assistant.legacy_shared_events,undefined);
  assert.equal(operator.status,'待检查');
  assert.equal(operator.submitted_at,at);
  assert.deepEqual(operator.events.at(-1),submission);
  assert.equal((await readTaskFile(users.op,evidence.id)).ok,true);
  assert.equal((await listTasks(users.op,'mine')).rows.find(task=>task.id===completed.id).status,'已完成');
  assert.equal((await act(users.assistant,assistant,'submit')).status,'待检查');
});
test('reply to a progress record delivers an unread reminder only to its author',async()=>{
  await enableDesktopReminders('5');
  let task=await create();
  task=await act(users.assistant,task,'progress',{note:'已完成 30%'});
  const progress=task.events.at(-1),updatedAt=task.updated_at;
  assert.equal((await actTask(users.manager,{id:task.id,revision:task.revision,action:'reply',note:'收到',replyTo:task.events[0].id})).statusCode,404);
  task=await act(users.manager,task,'reply',{note:'请核对库存',replyTo:progress.id});
  const reply=task.events.at(-1);
  assert.equal(reply.replyTo,progress.id);
  assert.equal(task.updated_at,updatedAt);
  assert.equal(task.progress,30);
  const [popup]= (await centerBadges(users.assistant)).replyNotices;
  assert.equal(popup.eventId,reply.id);
  assert.match(popup.text,/请核对库存/);
  assert.equal((await record(popup.id)).channel,'desktop');
  assert.match((await unreadDesktopNotices('5')).find(n=>n.id===popup.id).url,new RegExp('reply='+reply.id+'$'));
  assert.deepEqual((await centerBadges(users.manager)).replyNotices,[]);
  task=await act(users.assistant,task,'reply',{note:'已核对',replyTo:reply.id});
  assert.equal((await centerBadges(users.manager)).replyNotices[0].eventId,task.events.at(-1).id);
});
test('files respect team visibility and reject unsafe extensions',async()=>{
  const t=await create(users.manager,{files:[{name:'result.txt',data:Buffer.from('work').toString('base64'),mime:'text/plain'}]});
  assert.equal((await readTaskFile(users.lead,t.files[0].id)).ok,true);assert.equal((await readTaskFile(users.leadB,t.files[0].id)).statusCode,404);
  assert.equal((await publishTask(users.manager,draft({files:[{name:'payload.html',data:Buffer.from('<script>').toString('base64')}]}))).ok,false);
});
test('work tab badges follow personal pending tasks and today’s report independently of filters',async()=>{
  const first=await create(),second=await create();
  await create(users.manager,{assignee:'4'});
  const oldDate=day(new Date(Date.now()-86400000));
  assert.deepEqual((await centerData(users.assistant,{date:oldDate,person:'4'})).badges,{tasks:2,reports:1,acceptance:0});
  assert.equal((await centerBadges(users.manager)).badges.tasks,0);

  const draftReport=await saveDaily(users.assistant,{date:today(),submit:false,notes:{'今日工作':'日报草稿'}});
  assert.deepEqual((await centerBadges(users.assistant)).badges,{tasks:2,reports:1,acceptance:0});
  await act(users.assistant,first,'start');
  assert.deepEqual((await centerBadges(users.assistant)).badges,{tasks:1,reports:1,acceptance:0});
  await act(users.manager,second,'cancel');
  await saveDaily(users.assistant,{date:today(),revision:draftReport.revision,submit:true});
  assert.deepEqual((await centerBadges(users.assistant)).badges,{tasks:0,reports:0,acceptance:0});

  const cfg=await settings();
  await saveSettings(users.director,{revision:cfg.revision,restDays:[today()]});
  assert.deepEqual((await centerBadges(users.op)).badges,{tasks:1,reports:0,acceptance:0});
});
test('daily snapshot is server generated, versioned and independent from live task',async()=>{
  let t=await create();await saveWork(users.assistant,{title:'主动优化',date:today(),result:'完成一项优化'});
  const r=await saveDaily(users.assistant,{date:today(),submit:true,revision:0,notes:{计划:'明日复盘'},snapshot:{tasks:[{id:'forged'}]}});
  assert.equal(r.snapshot.tasks[0].id,t.id);assert.equal(r.snapshot.work.length,1);assert.equal(r.snapshot.tasks[0].status,'待开始');
  t=await act(users.assistant,t,'submit');assert.equal((await record(r.id)).snapshot.tasks[0].status,'待开始');
  const revised=await saveDaily(users.assistant,{date:today(),submit:true,revision:r.revision,notes:{计划:'新计划'}});assert.equal(revised.history.length,1);assert.equal(revised.snapshot.tasks[0].status,'待验收');
  await assert.rejects(()=>saveDaily(users.assistant,{date:today(),submit:false,revision:revised.revision}),/已正式提交/);
});
test('each successful draft save keeps its own timestamp after submission', async () => {
  const date = today();
  const notes = { '明日计划': '复盘' };
  const first = await saveDaily(users.assistant, { date, notes, revision: 0 });
  const second = await saveDaily(users.assistant, { date, notes, revision: first.revision });
  await assert.rejects(() => saveDaily(users.assistant, { date, notes, revision: first.revision }), { statusCode: 409 });
  await saveDaily(users.assistant, { date, notes, revision: second.revision, submit: true });
  const { currentDaily } = await centerData(users.assistant, { date, view: 'reports' });
  assert.deepEqual(currentDaily.history.map(row => [row.revision, row.updatedAt, row.submittedAt]), [
    [first.revision, first.updatedAt, null],
    [second.revision, second.updatedAt, null]
  ]);
  assert.ok(currentDaily.history.every(row => Number.isFinite(Date.parse(row.updatedAt))));
  assert.ok(currentDaily.submittedAt);
});
test('daily late flag, role requirements and day off use separate task status',async()=>{
  const previous=new Date(Date.parse(today())-86400000).toISOString().slice(0,10);
  const r=await saveDaily(users.assistant,{date:previous,submit:true,revision:0,notes:{}});assert.equal(r.late,true);
  const s=await settings();await saveSettings(users.director,{revision:s.revision,restDays:[today()]});
  const d=await centerData(users.assistant);assert.equal(d.counts.should,0);assert.equal(d.counts.reportRate,null);
});
test('autonomous work does not grant assistant dispatch or expose another team records',async()=>{
  await saveWork(users.assistant,{title:'自主工作',date:today(),result:'结果'});
  assert.equal((await centerData(users.lead)).works.length,1);assert.equal((await centerData(users.leadB)).works.length,0);
  await assert.rejects(()=>saveSettings(users.assistant,{revision:1,roleOverrides:{'5':'经理'}}),/工作设置编辑权限/);
});
test('issues support escalation, resolution history and team isolation',async()=>{
  const r=await saveIssue(users.assistant,{title:'需要支持',escalated:true});assert.equal((await centerData(users.manager)).alerts.some(a=>a.type==='issue'),true);
  await assert.rejects(()=>saveIssue(users.leadB,{id:r.id,revision:r.revision,resolution:'越权'}),/没有/);
  const done=await saveIssue(users.lead,{id:r.id,revision:r.revision,resolution:'已协调',status:'已解决'});assert.equal(done.history.length,1);
});
test('unknown username cannot impersonate manager by display name',async()=>{
  await assert.rejects(()=>access({username:'unknown',displayName:'罗成'}),/未关联/);
});
test('team filtering applies to autonomous work, daily reports, issues and timeline',async()=>{
  await create();await create(users.manager,{assignee:'7'});
  await saveWork(users.assistant,{title:'A 组工作',date:today()});await saveWork(users.assistantB,{title:'B 组工作',date:today()});
  await saveDaily(users.assistant,{date:today(),submit:true});await saveDaily(users.assistantB,{date:today(),submit:true});
  await saveIssue(users.assistant,{title:'A 组问题'});await saveIssue(users.assistantB,{title:'B 组问题'});
  const data=await centerData(users.manager,{team:'team-8'});
  assert.equal(data.works.length,1);assert.equal(data.dailies.length,1);assert.equal(data.issues.length,1);
  assert.equal(data.timeline.some(e=>e.title==='B 组工作'),false);assert.equal(data.timeline.filter(e=>e.action==='发布任务').length,1);
});
test('supervisor daily captures team tasks from manager and team work independently',async()=>{
  const t=await create();await saveWork(users.assistant,{title:'团队自主事项',date:today()});
  await saveDaily(users.assistant,{date:today(),submit:true});
  const r=await saveDaily(users.lead,{date:today(),submit:true});
  assert.equal(r.snapshot.tasks.length,0);assert.equal(r.snapshot.team.tasks[0].id,t.id);
  assert.equal(r.snapshot.team.work.length,1);assert.equal(r.snapshot.team.members.find(p=>p.id==='5').submitted,true);
  await act(users.assistant,t,'submit');assert.equal((await record(r.id)).snapshot.team.tasks[0].status,'待开始');
});
test('changing rich task text updates displayed document and keeps earlier audit content',async()=>{
  let t=await create(users.manager,{description_doc:JSON.stringify([{type:'text',text:'原始说明'}])});
  t=await act(users.manager,t,'edit',{description:'更正说明'});
  assert.equal(t.description_doc[0].text,'更正说明');assert.equal(t.events.at(-1).changes.description.beforeDoc[0].text,'原始说明');
});
test('reassigning employee also checks the final reviewer scope',async()=>{
  const t=await create(users.manager,{reviewer:'8'});
  const response=await actTask(users.manager,{id:t.id,revision:t.revision,action:'edit',assignee:'7',note:'跨组重新分派'});
  assert.equal(response.statusCode,403);assert.equal((await listTasks(users.manager,'all')).rows[0].assignee,'5');
});
test('malformed settings are rejected without replacing valid configuration',async()=>{
  const s=await settings();for(const input of [{roleOverrides:null},{taskTemplates:{}},{reportRoles:null},{collaborations:[null]},{reportFields:{主管:'bad'}}])await assert.rejects(()=>saveSettings(users.director,{revision:s.revision,...input}),e=>e.statusCode===400);
  assert.equal((await settings()).revision,s.revision);
});
test('employee detail keeps received and published tasks separate under a person filter',async()=>{
  const received=await create(users.manager,{assignee:'8'}),published=await create(users.lead);
  const d=await centerData(users.manager,{person:'8'});
  assert.deepEqual(d.tasks.map(t=>t.id),[received.id]);assert.deepEqual(d.publishedTasks.map(t=>t.id),[published.id]);
});
test('upcoming tasks use the reminder window and exclude tasks with execution already submitted', async () => {
  const config = await settings();
  await saveSettings(users.director, { revision: config.revision, dueSoonMinutes: 30 });
  await create();
  const saved = exportTasks();
  const [template] = saved.tasks;
  const now = Date.now();
  const at = minutes => new Date(now + minutes * 60000).toISOString();
  saved.tasks = [
    ['near', '进行中', 15], ['far', '待执行', 45], ['late', '待执行', -5],
    ['review', '待检查', 15], ['done', '已完成', 15], ['cancelled', '已取消', 15]
  ].map(([id, status, minutes]) => ({
    ...template, id, status, created_at: at(-90), start_at: at(-60), due_at: at(minutes)
  }));
  importTasks(saved);

  const { tasks } = await centerData(users.director, { from: day(new Date(at(-1440))), to: day(new Date(at(1440))) });
  assert.equal(tasks.length, 6);
  assert.deepEqual(tasks.filter(task => task.dueSoon).map(task => task.id), ['near']);
  assert.deepEqual(tasks.filter(task => task.overdue).map(task => task.id), ['late']);
});
test('metrics separate deadline cohort, first submission, accepted submission and review time',async()=>{
  const t=await create();const saved=exportTasks();
  Object.assign(saved.tasks[0],{created_at:'2026-01-01T09:00',start_at:'2026-01-01T09:00',due_at:'2026-01-03T18:00',first_submitted_at:'2026-01-03T17:00',submitted_at:'2026-01-04T10:00',accepted_submission_at:'2026-01-04T10:00',completed_at:'2026-01-04T11:00',status:'已完成',reviewer:'8',events:[{actor:'5',action:'提交检查',at:'2026-01-03T17:00'},{actor:'8',action:'退回修改',at:'2026-01-03T19:00'},{actor:'5',action:'提交检查',at:'2026-01-04T10:00'},{actor:'8',action:'检查通过',at:'2026-01-04T11:00'}]});
  saved.tasks.push({...saved.tasks[0],id:'cancelled-test-01',status:'已取消'});importTasks(saved);
  const d=await centerData(users.manager,{from:'2026-01-03',to:'2026-01-04'});
  assert.equal(d.counts.created,0);assert.equal(d.counts.due,1);assert.equal(d.counts.completed,1);
  assert.equal(d.counts.onTimeSubmissionRate,100);assert.equal(d.counts.validSubmissionRate,0);assert.equal(d.counts.onTimeCompletionRate,0);assert.equal(d.counts.reviewPassRate,50);
  assert.equal(d.teams.find(team=>team.id===t.team_id).timelyReviewRate,100);
});
test('invalid dates and unrelated users are rejected by public routes',async()=>{
  const app=express();app.use(express.json());app.use((req,_res,next)=>{req.user=users.assistant;next();});app.use('/api/work',workRouter);
  const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
  try {const base='http://127.0.0.1:'+server.address().port;
    const response=await fetch(base+'/api/work/center?date=2026-02-31');assert.equal(response.status,400);
    const body=await (await fetch(base+'/api/work/center')).json();assert.equal(body.canManage,false);assert.equal(JSON.stringify(body).includes('password'),false);
    const denied=await fetch(base+'/api/work/center/settings',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:1})});assert.equal(denied.status,403);
  }finally{await new Promise(resolve=>server.close(resolve));}
});
