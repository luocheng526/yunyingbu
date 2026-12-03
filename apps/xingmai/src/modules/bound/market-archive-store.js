import { getPool, query } from "../profile/auth.js";

const LOCK = "xingmai.bound-market-archive.v1";
const TABLE = "bound_market_archive";
const CREATE = "CREATE TABLE IF NOT EXISTS bound_market_archive (" +
  "owner CHAR(64) NOT NULL, job_key CHAR(64) NOT NULL, view_name VARCHAR(20) NOT NULL," +
  "report VARCHAR(18) NOT NULL, report_month CHAR(7) NOT NULL, priority SMALLINT NOT NULL," +
  "job TEXT NOT NULL, status VARCHAR(16) NOT NULL DEFAULT 'pending', attempts SMALLINT NOT NULL DEFAULT 0," +
  "retry_at BIGINT UNSIGNED NOT NULL DEFAULT 0, saved_at BIGINT UNSIGNED NOT NULL DEFAULT 0," +
  "message VARCHAR(300) NOT NULL DEFAULT '', payload LONGTEXT NULL," +
  "PRIMARY KEY(owner,job_key), INDEX market_pending(owner,status,priority,report_month,retry_at)," +
  "INDEX market_coverage(owner,view_name,report_month,report,status)" +
  ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci";

export function createMarketArchiveStore({ run = query, pool = getPool } = {}) {
  let schema;
  async function ready() {
    schema ||= run(CREATE).catch(error => { schema = null; throw error; });
    await schema;
  }

  return {
    async locked(work) {
      await ready();
      const client = await (await pool()).getConnection();
      try {
        const [rows] = await client.query("SELECT GET_LOCK(?,0) AS acquired", [LOCK]);
        if (Number(rows[0]?.acquired) !== 1) return false;
        try { await work(); }
        finally { await client.query("SELECT RELEASE_LOCK(?)", [LOCK]); }
        return true;
      } finally { client.release(); }
    },

    async enqueue(owner, jobs) {
      await ready();
      const items = [...jobs];
      for (let start = 0; start < items.length; start += 200) {
        const rows = items.slice(start, start + 200);
        const values = rows.flatMap(job => [
          owner, job.key, job.args.view, job.args.report, job.args.month ?? "",
          job.priority, JSON.stringify(job.args)
        ]);
        await run("INSERT IGNORE INTO " + TABLE + " (owner,job_key,view_name,report,report_month,priority,job) VALUES " +
          rows.map(() => "(?,?,?,?,?,?,?)").join(","), values);
      }
    },

    async next(owner, now) {
      await ready();
      const [rows] = await run("SELECT job_key,job,attempts FROM " + TABLE +
        " WHERE owner=? AND status='pending' AND retry_at<=? ORDER BY priority,report_month DESC,retry_at,job_key LIMIT 1",
        [owner, now]);
      return rows.length ? { key: rows[0].job_key, args: JSON.parse(rows[0].job), attempts: Number(rows[0].attempts) } : null;
    },

    async save(owner, job, result) {
      await ready();
      await run("UPDATE " + TABLE + " SET status=?,attempts=?,retry_at=?,saved_at=?,message=?,payload=?" +
        " WHERE owner=? AND job_key=? AND status='pending'", [
        result.status, result.attempts, result.retryAt ?? 0, result.savedAt ?? 0,
        result.message ?? "", result.data === undefined ? null : JSON.stringify(result.data), owner, job.key
      ]);
    },

    async importVisibleReports(owner, entries, savedAt) {
      await ready();
      const values = entries.flatMap(({ job, data }) => [
        owner, job.key, job.args.view, job.args.report, job.args.month ?? "",
        job.priority, JSON.stringify(job.args), savedAt, JSON.stringify(data)
      ]);
      await run("INSERT INTO " + TABLE +
        " (owner,job_key,view_name,report,report_month,priority,job,status,saved_at,payload) VALUES " +
        entries.map(() => "(?,?,?,?,?,?,?,'ready',?,?)").join(",") +
        " ON DUPLICATE KEY UPDATE payload=IF(status='ready',payload,VALUES(payload))," +
        " saved_at=IF(status='ready',saved_at,VALUES(saved_at)), message=IF(status='ready',message,'')," +
        " retry_at=IF(status='ready',retry_at,0), status='ready'", values);
    },

    async get(owner, key) {
      await ready();
      const [rows] = await run("SELECT status,saved_at,message,payload FROM " + TABLE + " WHERE owner=? AND job_key=?",
        [owner, key]);
      const row = rows[0];
      if (!row) return null;
      return { status: row.status, savedAt: Number(row.saved_at), message: row.message,
        data: row.payload === null ? null : JSON.parse(row.payload) };
    },

    async newest(owner, keys, { readyOnly = false } = {}) {
      await ready();
      if (!keys.length) return null;
      const [rows] = await run("SELECT status,saved_at,payload,report_month FROM " + TABLE +
        " WHERE owner=? AND status IN " + (readyOnly ? "('ready')" : "('ready','empty')") +
        " AND job_key IN (" + keys.map(() => "?").join(",") +
        ") ORDER BY report_month DESC LIMIT 1", [owner, ...keys]);
      const row = rows[0];
      if (!row) return null;
      return { status: row.status, savedAt: Number(row.saved_at), month: row.report_month,
        data: row.payload === null ? null : JSON.parse(row.payload) };
    },

    async coverage(owner) {
      await ready();
      const [rows] = await run("SELECT view_name AS view,report_month AS month,report,status,COUNT(*) AS total FROM " + TABLE +
        " WHERE owner=? GROUP BY view_name,report_month,report,status ORDER BY view_name,report_month,report,status", [owner]);
      return rows.map(row => ({ view: row.view, month: row.month, report: row.report, status: row.status, total: Number(row.total) }));
    },

    async retryLegacyDiscoveryFailures(owner) {
      await ready();
      await run("UPDATE " + TABLE + " SET status='pending',attempts=0,retry_at=0,message=''" +
        " WHERE owner=? AND ((report='platforms' AND status='failed' AND message=?)" +
        " OR (status IN ('pending','failed') AND message=?))",
        [owner, "旧站平台列表格式未核验。", "边界 BI 暂未返回市场数据。请确认该账号开通了对应报告。"]);
    },

    async retry(owner) {
      await ready();
      const [result] = await run("UPDATE " + TABLE + " SET status='pending',attempts=0,retry_at=0,message=''" +
        " WHERE owner=? AND status='failed'", [owner]);
      return Number(result.affectedRows);
    }
  };
}
