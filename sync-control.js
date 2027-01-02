const { execFile } = require("child_process");
const DIR = "C:\\Users\\dell\\my-project", MS = 5 * 60 * 1000;
let syncing = false, lastAt = null, lastStatus = "idle", lastErr = null, timer = null;
const git = a => new Promise((res, rej) => execFile("git", a, { cwd: DIR, windowsHide: true }, (e, o, s) => e ? rej(new Error(s || o || e.message)) : res(o.trim())));
async function runCloudSync(reason = "scheduled") {
  if (syncing) return { ok: false, skipped: true };
  syncing = true; lastStatus = "running"; lastErr = null;
  try {
    await git(["add", "index.html", "schema.sql", "server.js", "sync-control.js"]);
    if (await git(["status", "--porcelain"])) {
      await git(["commit", "-m", "chore(sync): " + reason + " " + new Date().toISOString()]);
      await git(["push", "origin", "main"]);
    }
    lastAt = new Date().toISOString(); lastStatus = "ok"; return { ok: true, lastAt, reason };
  } catch (e) { lastStatus = "error"; lastErr = e.message; return { ok: false, error: e.message, reason }; }
  finally { syncing = false; }
}
function startCloudSyncLoop() { if (timer) return; runCloudSync("startup"); timer = setInterval(() => runCloudSync("interval_5m"), MS); }
function createSyncRouter(express, pool) {
  const r = express.Router();
  r.get("/status", (req, res) => res.json({ ok: true, intervalMinutes: 5, syncing, lastAt, lastStatus, lastErr }));
  r.post("/push", async (req, res) => { const x = await runCloudSync("manual_push"); res.status(x.ok ? 200 : 500).json(x); });
  r.post("/realtime-event", async (req, res) => {
    try { if (pool) await pool.query("SELECT NOW()"); res.json({ ok: true, realtime: true, at: new Date().toISOString() }); }
    catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });
  return r;
}
module.exports = { createSyncRouter, startCloudSyncLoop, runCloudSync };
