import test from 'node:test';
import assert from 'node:assert/strict';
import { createDailyReportCollector } from '../src/modules/bound/daily-channel.js';
import { DAILY_VERIFIED } from '../src/modules/bound/persist.js';
import { mergeShopFinanceRecheck, shopFinanceRechecks, shopReport } from '../src/modules/bound/shop-finance-recheck.js';

const incident = '2026-11-29';
const shop = (date, shopId, values = {}) => ({ date, shopId, shopName: '样例店', platform: 'JD',
  gmv: '1890', tghf: '0', profit: '1448', refund: '383', ...values });
const sheet = (date, rows, updatedAt) => ({ ...shopReport, startOn: date, endOn: date,
  pageNo: 1, rowCount: rows.length, pageSize: 100, totalRows: rows.length, kind: 'list',
  status: 'done', errorText: DAILY_VERIFIED, updatedAt, payload: { rows, columnInfo: [] } });
const response = rows => ({ httpStatus: 200, payload: { code: 0, data: { columnData: rows } },
  list: { rows, totalKnown: true, total: rows.length } });

test('复采按北京时间到点，误差发生日可在之后补跑', () => {
  const date = '2026-12-02';
  const headers = [sheet(date, [], '2026-12-02 18:01:00'), sheet(incident, [], '2026-11-30 06:02:00')];
  const before = shopFinanceRechecks(date, Date.parse('2026-12-03T08:29:00+08:00'), headers);
  assert.deepEqual(before.map(r => r.date), [incident]);
  const morning = shopFinanceRechecks(date, Date.parse('2026-12-03T08:30:00+08:00'), headers);
  assert.deepEqual(morning.map(r => [r.date, r.verified]), [[date, false], [incident, false]]);
  headers[0].updatedAt = '2026-12-03 00:31:00';
  const afterMorning = shopFinanceRechecks(date, Date.parse('2026-12-03T08:32:00+08:00'), headers);
  assert.equal(afterMorning[0].verified, true);
  const noon = shopFinanceRechecks(date, Date.parse('2026-12-03T12:00:00+08:00'), headers);
  assert.deepEqual(noon.map(r => [r.date, r.verified]), [[date, false], [incident, false]]);
  headers[0].updatedAt = '2026-12-03 04:01:00';
  const again = shopFinanceRechecks(date, Date.parse('2026-12-03T12:05:00+08:00'), headers);
  assert.equal(again[0].verified, true);
  const evening = shopFinanceRechecks(date, Date.parse('2026-12-03T18:00:00+08:00'), headers);
  assert.equal(evening[0].verified, false);
});

test('昨天尚无店铺日报时，08:30 优先采集并在填报前重试缺失金额', async () => {
  const date = '2026-12-02';
  let clock = Date.parse('2026-12-03T08:29:00+08:00');
  let archive = [];
  const calls = [];
  const options = {
    selection: [shopReport], recheckShopFinance: true, today: () => '2026-12-03', now: () => clock,
    readHeads: async () => archive,
    readArchive: async () => archive,
    request: async (report, day) => {
      calls.push([report.reportId, day]);
      return response([shop(day, '1'), shop(day, '2', { tghf: calls.length === 1 ? null : '80' })]);
    },
    save: async sheets => { archive = sheets.map(s => ({ ...s, updatedAt: new Date(clock).toISOString() })); }
  };
  const beforeBackfill = async () => { calls.push('历史补采'); return true; };
  const collector = createDailyReportCollector(options);
  assert.deepEqual((await collector.status()).shopFinanceRechecks, []);
  clock += 60000;
  assert.equal(await collector.tick({ beforeBackfill }), true);
  assert.deepEqual(calls, [[shopReport.reportId, date]]);
  assert.equal((await collector.status()).shopFinanceRechecks[0].failure.reason, 'finance_metrics_missing');
  assert.deepEqual(archive, []);
  assert.equal(await collector.tick({ beforeBackfill }), true);
  assert.equal(calls.at(-1), '历史补采');
  clock += 15 * 60000;
  assert.equal(await collector.tick({ beforeBackfill }), true);
  assert.deepEqual(calls.at(-1), [shopReport.reportId, date]);
  assert.deepEqual(archive[0].payload.rows.map(row => row.tghf), ['0', '80']);
  const restarted = createDailyReportCollector(options);
  assert.equal((await restarted.status()).shopFinanceRechecks[0].verified, true);
  assert.equal(await restarted.tick({ beforeBackfill }), true);
  assert.equal(calls.at(-1), '历史补采');
});

test('复采覆盖旧金额，保留未返回或金额缺失的旧店铺', () => {
  const date = '2026-12-02';
  const old = [shop(date, '1'), shop(date, '2', { tghf: '80' }), shop(date, '3', { tghf: '90' })];
  const fresh = [shop(date, '1', { tghf: '2166', profit: '-1153' }), shop(date, '3', { tghf: null }), shop(date, '4')];
  const result = mergeShopFinanceRecheck([sheet(date, old)], [sheet(date, fresh)]);
  assert.equal(result.refreshed, 2);
  assert.equal(result.retained, 2);
  assert.deepEqual(result.sheets[0].payload.rows, [fresh[0], old[1], old[2], fresh[2]]);
  assert.equal(result.sheets[0].totalRows, 4);
});

test('29 日复采拿到经核对店铺的推广费后写入，重启后同一时段不重复执行', async () => {
  let clock = Date.parse('2026-11-30T15:40:00+08:00');
  const stale = shop(incident, '16501691');
  const verified = shop(incident, '16501691', { tghf: '2166', profit: '-1153' });
  const retained = shop(incident, '92', { tghf: '100' });
  let archive = [sheet(incident, [stale, retained], '2026-11-30 06:02:02')];
  let requestCount = 0, writeCount = 0;
  const options = {
    selection: [], recheckShopFinance: true, today: () => '2026-11-30', now: () => clock,
    readHeads: async () => archive,
    readArchive: async () => archive,
    request: async (_report, day) => {
      assert.equal(day, incident);
      requestCount++;
      return response([requestCount === 1 ? stale : verified]);
    },
    save: async sheets => { writeCount++; archive = sheets.map(s => ({ ...s, updatedAt: new Date(clock).toISOString() })); }
  };
  const collector = createDailyReportCollector(options);
  assert.equal(await collector.tick(), true);
  const initial = await collector.status();
  assert.equal(initial.shopFinanceRechecks[0].failure.reason, 'verified_spend_not_returned');
  assert.equal(writeCount, 0);
  assert.equal(await collector.tick(), false);
  clock += 15 * 60000;
  assert.equal(await collector.tick(), true);
  assert.deepEqual(archive[0].payload.rows, [verified, retained]);
  assert.equal((await collector.status()).shopFinanceRechecks[0].verified, true);
  assert.equal(await createDailyReportCollector(options).tick(), false);
  assert.equal(requestCount, 2);
  assert.equal(writeCount, 1);
});
