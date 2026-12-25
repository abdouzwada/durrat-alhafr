require("dotenv").config();

const http = require("http");

const path = require("path");

const express = require("express");

const cors = require("cors");

const { Pool } = require("pg");

const { Server } = require("socket.io");



const app = express();

const port = Number(process.env.PORT || 3000);



const pool = new Pool({

  connectionString: process.env.DATABASE_URL,

  ssl:

    process.env.DATABASE_URL &&

    !/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL)

      ? { rejectUnauthorized: false }

      : false,

});



const server = http.createServer(app);

const io = new Server(server, {

  cors: { origin: "*", methods: ["GET", "POST", "PUT", "DELETE"] },

});



app.use(cors());

app.use(express.json({ limit: "15mb" }));

app.use(express.static(path.join(__dirname, "public")));

app.use(express.static(__dirname));



let memorySiteState = null;



async function ensureSiteStateTable() {

  await pool.query(`

    CREATE TABLE IF NOT EXISTS site_state (

      id INTEGER PRIMARY KEY,

      state_json JSONB NOT NULL,

      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()

    )

  `);

}



async function loadPersistedState() {

  await ensureSiteStateTable();

  const { rows } = await pool.query("SELECT state_json FROM site_state WHERE id = 1");

  if (rows.length && rows[0].state_json) {

    memorySiteState = rows[0].state_json;

  }

  return memorySiteState;

}



async function savePersistedState(stateObj) {

  await ensureSiteStateTable();

  memorySiteState = stateObj;

  await pool.query(

    `INSERT INTO site_state (id, state_json, updated_at)

     VALUES (1, $1::jsonb, NOW())

     ON CONFLICT (id) DO UPDATE

     SET state_json = EXCLUDED.state_json, updated_at = NOW()`,

    [JSON.stringify(stateObj)]

  );

}



async function buildFullPayload() {

  const [state, aptRes, bookRes] = await Promise.all([

    loadPersistedState(),

    pool.query("SELECT * FROM apartments ORDER BY id"),

    pool.query("SELECT * FROM bookings ORDER BY id DESC"),

  ]);



  const apartments = aptRes.rows.map((row) => ({

    ...row,

    price: Number(row.price ?? row.price_per_night ?? 0),

    isAvailable: Boolean(row.is_available),

    apartmentNumber: String(row.apartment_number ?? ""),

    imageUrl: row.image_url ?? "",

  }));



  const mergedState = state

    ? { ...state, apartments }

    : { updatedAt: Date.now(), apartments };



  return {

    ok: true,

    state: mergedState,

    apartments,

    bookings: bookRes.rows,

  };

}



io.on("connection", (socket) => {

  socket.on("site:update", async (payload) => {

    try {

      const incoming = payload?.state || payload;

      if (!incoming || typeof incoming !== "object") return;

      await savePersistedState(incoming);

      socket.broadcast.emit("site:updated", incoming);

    } catch (e) {

      console.error("Socket site:update error:", e.message);

    }

  });

});



app.get("/api/health", async (_, res) => {

  try {

    const r = await pool.query("SELECT NOW() AS now");

    res.json({ status: "ok", dbConnected: true, serverTime: r.rows[0].now });

  } catch (e) {

    res.status(500).json({ status: "error", dbConnected: false, error: e.message });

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

          [branch, unit, "غرفة وصالة — الأسعار شاملة للخدمات وقيمة الضريبة المضافة", price]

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



app.get("/api/site-state", async (_, res) => {

  try {

    const payload = await buildFullPayload();

    res.json(payload);

  } catch (err) {

    res.status(500).json({ ok: false, error: err.message });

  }

});



const handleSaveSiteState = async (req, res) => {

  const client = await pool.connect();

  try {

    const body = req.body || {};

    const incomingState = body.state || body;

    await client.query("BEGIN");



    if (incomingState && typeof incomingState === "object") {

      await ensureSiteStateTable();

      memorySiteState = incomingState;

      await client.query(

        `INSERT INTO site_state (id, state_json, updated_at)

         VALUES (1, $1::jsonb, NOW())

         ON CONFLICT (id) DO UPDATE

         SET state_json = EXCLUDED.state_json, updated_at = NOW()`,

        [JSON.stringify(incomingState)]

      );



      if (Array.isArray(incomingState.apartments)) {

        for (const apt of incomingState.apartments) {

          if (!apt || apt.id == null) continue;

          const priceVal = Number(apt.price ?? apt.price_per_night ?? 0);

          const availVal = Boolean(apt.isAvailable ?? apt.is_available ?? true);

          await client.query(

            `UPDATE apartments

             SET branch = COALESCE($1, branch),

                 apartment_number = COALESCE($2, apartment_number),

                 content = COALESCE($3, content),

                 price = $4,

                 is_available = $5,

                 image_url = COALESCE($6, image_url)

             WHERE id = $7`,

            [

              apt.branch ?? null,

              apt.apartmentNumber ?? apt.apartment_number ?? null,

              apt.content ?? null,

              priceVal,

              availVal,

              apt.imageUrl ?? apt.image_url ?? "",

              Number(apt.id),

            ]

          );

        }

      }

    }



    await client.query("COMMIT");

    const payload = await buildFullPayload();

    io.emit("site:updated", payload.state);

    io.emit("bookings:updated", payload.bookings);

    res.json(payload);

  } catch (err) {

    await client.query("ROLLBACK");

    res.status(500).json({ ok: false, error: err.message });

  } finally {

    client.release();

  }

};



app.post("/api/site-state", handleSaveSiteState);

app.put("/api/site-state", handleSaveSiteState);



app.post("/api/bookings", async (req, res) => {

  const client = await pool.connect();

  try {

    const {

      apartment_id,

      guest_name,

      guest_phone,

      check_in,

      check_out,

      payment_ref,

    } = req.body || {};



    const body = req.body || {};
const normApartmentId = apartment_id || body.apartmentId || body.room_id || body.roomId || body.apartment || body.unit_id || body.unitId;
const normGuestName = (guest_name || body.guestName || body.customer_name || body.customerName || body.name || "").toString().trim();
const normGuestPhone = (guest_phone || body.guestPhone || body.phone || body.mobile || body.whatsapp || "").toString().trim();
const normCheckIn = check_in || body.checkIn || body.start_date || body.startDate || body.date || new Date().toISOString().slice(0, 10);
const nightsVal = Math.max(1, Number(body.nights || body.duration || 1) || 1);
const defaultOut = (() => { const d = new Date(normCheckIn); if (Number.isNaN(d.getTime())) return ""; d.setUTCDate(d.getUTCDate() + nightsVal); return d.toISOString().slice(0, 10); })();
const normCheckOut = check_out || body.checkOut || body.end_date || body.endDate || defaultOut;
req.body = { ...body, apartment_id: normApartmentId, guest_name: normGuestName, guest_phone: normGuestPhone, check_in: normCheckIn, check_out: normCheckOut, payment_ref: payment_ref || body.paymentRef || body.payment_method || body.method || "CASH" };
const apartment_id_eff = req.body.apartment_id; const guest_name_eff = req.body.guest_name; const guest_phone_eff = req.body.guest_phone; const check_in_eff = req.body.check_in; const check_out_eff = req.body.check_out;
if (!apartment_id_eff || !guest_name_eff || !guest_phone_eff || !check_in_eff || !check_out_eff) {

      return res.status(400).json({ error: "Missing required booking fields" });

    }



    await client.query("BEGIN");

    const { rows } = await client.query(

      `INSERT INTO bookings (apartment_id, guest_name, guest_phone, check_in, check_out, payment_ref, status)

       VALUES ($1,$2,$3,$4,$5,$6,'confirmed') RETURNING *`,

      [apartment_id, guest_name, guest_phone, check_in, check_out, payment_ref || null]

    );

    await client.query("UPDATE apartments SET is_available = false WHERE id = $1", [

      Number(apartment_id),

    ]);

    await client.query("COMMIT");



    const payload = await buildFullPayload();

    io.emit("bookings:updated", payload.bookings);

    io.emit("site:updated", payload.state);

    res.status(201).json({ booking: rows[0], ...payload });

  } catch (e) {

    await client.query("ROLLBACK");

    res.status(500).json({ error: e.message });

  } finally {

    client.release();

  }

});



app.delete("/api/bookings/:id", async (req, res) => {

  const client = await pool.connect();

  try {

    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {

      return res.status(400).json({ error: "Invalid booking id" });

    }



    await client.query("BEGIN");

    const deletedRes = await client.query(

      "DELETE FROM bookings WHERE id = $1 RETURNING apartment_id",

      [id]

    );

    if (deletedRes.rowCount === 0) {

      await client.query("ROLLBACK");

      return res.status(404).json({ error: "Booking not found" });

    }

    const aptId = deletedRes.rows[0].apartment_id;

    if (aptId) {

      await client.query("UPDATE apartments SET is_available = true WHERE id = $1", [aptId]);

    }

    await client.query("COMMIT");



    const payload = await buildFullPayload();

    io.emit("bookings:updated", payload.bookings);

    io.emit("site:updated", payload.state);

    return res.json({ deleted: true, id, ...payload });

  } catch (e) {

    await client.query("ROLLBACK");

    return res.status(500).json({ error: e.message });

  } finally {

    client.release();

  }

});



server.listen(port, async () => {

  try {

    await loadPersistedState();

  } catch (e) {

    console.error("Failed loading persisted site_state:", e.message);

  }

  console.log("Server running on http://localhost:" + port);

});