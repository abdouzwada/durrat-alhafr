require("dotenv").config();
const http = require("http");
const path = require("path");
const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");

const app = express();
const port = process.env.PORT || 3000;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl:
    process.env.DATABASE_URL &&
    !/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL)
      ? { rejectUnauthorized: false }
      : false,
});

app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/health", async (_, res) => {
  try {
    const r = await pool.query("SELECT NOW() AS now");
    res.json({ status: "ok", dbConnected: true, serverTime: r.rows[0].now });
  } catch (e) {
    res
      .status(500)
      .json({ status: "error", dbConnected: false, error: e.message });
  }
});

app.get("/api/apartments", async (_, res) => {
  try {
    const { rows } = await pool.query("SELECT * FROM apartments ORDER BY id");
    res.json({ data: rows });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/apartments/seed", async (_, res) => {
  const c = await pool.connect();
  try {
    const branches = [
      ["درة الحفر 1", 36],
      ["درة الحفر 2", 18],
    ];
    await c.query("BEGIN");
    let count = 0;
    for (const [branch, total] of branches) {
      for (let i = 1; i <= total; i++) {
        const fl = Math.ceil(i / 9);
        const unit = String(fl * 100 + ((i - 1) % 9) + 1);
        const price =
          unit.endsWith("2") || unit.endsWith("9")
            ? 250
            : unit.endsWith("1")
              ? 200
              : 150;
        await c.query(
          "INSERT INTO apartments (branch, apartment_number, content, price, is_available, image_url) VALUES ($1,$2,$3,$4,true,'') ON CONFLICT DO NOTHING",
          [branch, unit, "غرفة وصالة", price]
        );
        count++;
      }
    }
    await c.query("COMMIT");
    res.json({ ok: true, count });
  } catch (e) {
    await c.query("ROLLBACK");
    res.status(500).json({ error: e.message });
  } finally {
    c.release();
  }
});

app.post("/api/bookings", async (req, res) => {
  try {
    const {
      apartment_id,
      guest_name,
      guest_phone,
      check_in,
      check_out,
      payment_ref,
    } = req.body;
    if (
      !apartment_id ||
      !guest_name ||
      !guest_phone ||
      !check_in ||
      !check_out
    ) {
    }
    const { rows } = await pool.query(
      "INSERT INTO bookings (apartment_id, guest_name, guest_phone, check_in, check_out, payment_ref, status) VALUES ($1,$2,$3,$4,$5,$6,'confirmed') RETURNING *",
      [
        apartment_id,
        guest_name,
        guest_phone,
        check_in,
        check_out,
        payment_ref || null,
      ]
    );
    res.status(201).json({ booking: rows[0] });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

http
  .createServer(app)
  .listen(port, () =>
    console.log("Server running on http://localhost:" + port)
  );
app.delete("/api/bookings/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid booking id" });
    }
    const { rowCount } = await pool.query("DELETE FROM bookings WHERE id = ", [id]);
    if (rowCount === 0) {
      return res.status(404).json({ error: "Booking not found" });
    }
    return res.json({ deleted: true, id });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

app.delete("/api/bookings/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "Invalid booking id" });
    }
    const result = await pool.query("DELETE FROM bookings WHERE id = $1", [id]);
    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Booking not found" });
    }
    return res.json({ deleted: true, id });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

app.get("/api/site-state", async (req, res) => {
  try {
    if (typeof pool !== "undefined") {
      const apts = await pool.query("SELECT * FROM apartments ORDER BY id");
      const bookings = await pool.query("SELECT * FROM bookings ORDER BY id DESC");
      return res.json({ ok: true, apartments: apts.rows, bookings: bookings.rows });
    }
    return res.json({ ok: true, apartments: [], bookings: [] });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});