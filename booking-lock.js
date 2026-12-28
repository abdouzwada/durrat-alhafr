async function resolveApartmentId(client, branch, unitCode) {
  const byBranchAndUnit = await client.query(
    `SELECT id FROM apartments
     WHERE (branch = $1 OR $1 = '')
       AND (CAST(id AS text) = $2 OR to_jsonb(apartments)->>'unit_code' = $2 OR to_jsonb(apartments)->>'apartment_number' = $2)
     ORDER BY id ASC
     LIMIT 1`,
    [branch, unitCode]
  );
  if (byBranchAndUnit.rows.length > 0) {
    return byBranchAndUnit.rows[0].id;
  }

  const fallback = await client.query(`SELECT id FROM apartments ORDER BY id ASC LIMIT 1`);
  return fallback.rows.length > 0 ? fallback.rows[0].id : null;
}

async function createBookingAtomic(pool, io, booking) {
  const branch = String(booking.branch || "").trim();
  const unitCode = String(booking.unit_code || booking.apartment_number || "").trim();
  const checkIn = String(booking.check_in || "").trim();
  const checkOut = String(booking.check_out || "").trim();
  const guestName = booking.guest_name ? String(booking.guest_name).trim() : "Guest";
  const guestPhone = booking.guest_phone ? String(booking.guest_phone).trim() : "N/A";
  const source = booking.source ? String(booking.source).trim() : "web";
  const bookingCode = booking.booking_code
    ? String(booking.booking_code).trim()
    : `DH-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

  if (!branch || !unitCode || !checkIn || !checkOut) {
    return { status: 400, body: { ok: false, error: "MISSING_BOOKING_FIELDS" } };
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const apartmentId = booking.apartment_id
      ? Number(booking.apartment_id)
      : await resolveApartmentId(client, branch, unitCode);

    if (!apartmentId) {
      await client.query("ROLLBACK");
      return { status: 400, body: { ok: false, error: "APARTMENT_NOT_FOUND" } };
    }

    await client.query(
      `SELECT id FROM bookings
       WHERE status <> 'cancelled'
         AND (
           apartment_id = $1
           OR (branch = $2 AND COALESCE(unit_code, apartment_number) = $3)
         )
       FOR UPDATE`,
      [apartmentId, branch, unitCode]
    );

    const conflict = await client.query(
      `SELECT id, check_in, check_out FROM bookings
       WHERE status <> 'cancelled'
         AND check_in < $5::date
         AND check_out > $4::date
         AND (
           apartment_id = $1
           OR (branch = $2 AND COALESCE(unit_code, apartment_number) = $3)
         )
       LIMIT 1`,
      [apartmentId, branch, unitCode, checkIn, checkOut]
    );

    if (conflict.rows.length > 0) {
      await client.query("ROLLBACK");
      return {
        status: 409,
        body: {
          ok: false,
          error: "UNIT_ALREADY_BOOKED",
          conflict: conflict.rows[0]
        }
      };
    }

    const inserted = await client.query(
      `INSERT INTO bookings (
         apartment_id,
         booking_code,
         branch,
         apartment_number,
         unit_code,
         guest_name,
         guest_phone,
         check_in,
         check_out,
         status,
         source
       )
       VALUES ($1, $2, $3, $4, $4, $5, $6, $7::date, $8::date, 'confirmed', $9)
       RETURNING *`,
      [apartmentId, bookingCode, branch, unitCode, guestName, guestPhone, checkIn, checkOut, source]
    );

    await client.query("COMMIT");

    const row = inserted.rows[0];
    if (io) {
      io.emit("booking:created", row);
      io.emit("state:updated", { type: "booking", branch, unit_code: unitCode, booking: row });
    }

    return { status: 201, body: { ok: true, booking: row } };
  } catch (err) {
    try { await client.query("ROLLBACK"); } catch (_) {}
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { createBookingAtomic };