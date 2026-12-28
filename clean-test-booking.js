require("dotenv").config();
const { Pool } = require("pg");
(async () => {
  const pool = new Pool({
    host: process.env.PGHOST || "127.0.0.1",
    port: Number(process.env.PGPORT || 5432),
    database: process.env.PGDATABASE || "durrat_alhafr",
    user: process.env.PGUSER || "postgres",
    password: String(process.env.PGPASSWORD || "1234")
  });
  const res = await pool.query("DELETE FROM bookings WHERE source = 'local-test' RETURNING id, booking_code");
  console.log("Deleted test bookings:", res.rows);
  await pool.end();
})();