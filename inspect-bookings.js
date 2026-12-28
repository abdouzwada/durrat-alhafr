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

  const cols = await pool.query(`
    SELECT column_name, data_type, is_nullable
    FROM information_schema.columns
    WHERE table_name = 'bookings'
    ORDER BY ordinal_position
  `);
  console.log("BEFORE:", cols.rows);

  await pool.query(`
    ALTER TABLE bookings
      ADD COLUMN IF NOT EXISTS branch TEXT,
      ADD COLUMN IF NOT EXISTS unit_code TEXT,
      ADD COLUMN IF NOT EXISTS check_in DATE,
      ADD COLUMN IF NOT EXISTS check_out DATE,
      ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'confirmed',
      ADD COLUMN IF NOT EXISTS guest_name TEXT,
      ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'web',
      ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW()
  `);

  const after = await pool.query(`
    SELECT column_name, data_type, is_nullable
    FROM information_schema.columns
    WHERE table_name = 'bookings'
    ORDER BY ordinal_position
  `);
  console.log("AFTER:", after.rows);
  await pool.end();
})();