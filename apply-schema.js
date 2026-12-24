require('dotenv').config();
const fs = require('fs');
const { Pool } = require('pg');

async function runSchema() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const sql = fs.readFileSync('schema.sql', 'utf8');
  try {
    await pool.query(sql);
    console.log('schema.sql applied successfully.');
  } finally {
    await pool.end();
  }
}

runSchema().catch((err) => {
  console.error('Failed to apply schema.sql:', err.message);
  process.exit(1);
});
