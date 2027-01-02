const { createBookingAtomic } = require("./booking-lock");
require("dotenv").config();

const express = require("express");
const http = require("http");
const path = require("path");
const cors = require("cors");
const { Server } = require("socket.io");
const { Pool } = require("pg");

const PORT = Number(process.env.PORT || 3000);
const SITE_STATE_ROW_ID = 1;

const ALLOWED_ORIGINS = [
  "https://abdouzwada.github.io",
  "http://localhost:3000",
  "http://127.0.0.1:3000"
];

const app = express();
// === LIVE SSE SYNC (AUTO-ADDED) ===
const sseClients = new Set();

app.get('/api/sync/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  res.write(`data: ${JSON.stringify({ type: 'connected', ts: Date.now() })}\n\n`);
  sseClients.add(res);

  const keepAlive = setInterval(() => {
    try { res.write(': keep-alive\n\n'); } catch (_) {}
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.delete(res);
  });
});

function broadcastSyncUpdate(source = 'postgres') {
  const payload = JSON.stringify({ type: 'sync-update', source, ts: Date.now() });
  for (const client of sseClients) {
    try { client.write(`data: ${payload}\n\n`); } catch (_) {}
  }
}
app.locals.broadcastSyncUpdate = broadcastSyncUpdate;
// === END LIVE SSE SYNC ===

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: ALLOWED_ORIGINS,
    methods: ["GET", "POST"]
  }
});

const pool = new Pool({
  host: process.env.PGHOST || "127.0.0.1",
  port: Number(process.env.PGPORT || 5432),
  database: process.env.PGDATABASE || "durrat_alhafr",
  user: process.env.PGUSER || "postgres",
  password: String(process.env.PGPASSWORD || "1234")
});

app.use(
  cors({
    origin(origin, cb) {
      if (!origin || ALLOWED_ORIGINS.includes(origin)) return cb(null, true);
      return cb(new Error("CORS origin not allowed"));
    }
  })
);
app.use(express.json({ limit: "10mb" }));
app.use(express.static(path.join(__dirname)));

async function ensureTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS site_state (
      id INTEGER PRIMARY KEY,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

async function readSiteState() {
  const { rows } = await pool.query(
    "SELECT payload, updated_at FROM site_state WHERE id = $1",
    [SITE_STATE_ROW_ID]
  );
  return rows[0] || null;
}

async function saveSiteState(payload) {
  const normalized = payload && typeof payload === "object" ? payload : {};
  await pool.query(
    `INSERT INTO site_state (id, payload, updated_at)
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (id) DO UPDATE
     SET payload = EXCLUDED.payload, updated_at = NOW()`,
    [SITE_STATE_ROW_ID, JSON.stringify(normalized)]
  );
    if (typeof broadcastSyncUpdate === 'function') broadcastSyncUpdate('postgres');
  return normalized;
}

app.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    return res.json({ ok: true, db: "connected", port: PORT });
  } catch (err) {
    return res.status(500).json({ ok: false, db: "error", error: err.message });
  }
});

app.get("/api/site-state", async (_req, res) => {
  try {
    const row = await readSiteState();
    if (!row) {
      return res.status(404).json({ ok: false, message: "No state yet" });
    }
    return res.json(row.payload);
  } catch (err) {
    console.error("GET /api/site-state error:", err.message);
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post("/api/site-state", async (req, res) => {
  try {
    const savedPayload = await saveSiteState(req.body);
    io.emit("site:updated", savedPayload);
    return res.json({ ok: true, updatedAt: Date.now() });
  } catch (err) {
    console.error("POST /api/site-state error:", err.message);
    return res.status(500).json({ ok: false, error: err.message });
  }
});

io.on("connection", (socket) => {
  socket.on("site:update", async (payload) => {
    try {
      if (!payload || typeof payload !== "object") return;
      const savedPayload = await saveSiteState(payload);
      socket.broadcast.emit("site:updated", savedPayload);
    } catch (err) {
      console.error("Socket site:update error:", err.message);
    }
  });
});

async function start() {
  try {
    await ensureTable();
    
app.post("/api/bookings", async (req, res) => {
  try {
    const ioRef = typeof io !== "undefined" ? io : (app.get("io") || null);
    const result = await createBookingAtomic(pool, ioRef, req.body || {});
    return res.status(result.status).json(result.body);
  } catch (err) {
    console.error("POST /api/bookings error:", err);
    return res.status(500).json({ ok: false, error: "BOOKING_LOCK_ERROR" });
  }
});
server.listen(PORT, () => {
      console.log(`Durrat Al-Hafr live server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error("PostgreSQL init error:", err.message);
    process.exit(1);
  }
}

start();


// Temporary /api/settings route for Durrat Al-Hafr sync
app.get("/api/settings", async (req, res) => {
  try {
    res.json({
      ok: true,
      properties: {
        durrat_1_units: 36,
        durrat_2_units: 18
      }
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

const { createSyncRouter, startCloudSyncLoop } = require('./sync-control');
app.use('/api/sync', createSyncRouter(express, typeof pool !== 'undefined' ? pool : null));
startCloudSyncLoop();
