const fs = require("fs");
const path = "server.js";
let src = fs.readFileSync(path, "utf8").replace(/\r\n/g, "\n");

const target = 'if (!apartment_id || !guest_name || !guest_phone || !check_in || !check_out)';
if (!src.includes(target)) {
  console.error("Target check not found");
  process.exit(1);
}

const normalizer = [
  'const body = req.body || {};',
  'const normApartmentId = apartment_id || body.apartmentId || body.room_id || body.roomId || body.apartment || body.unit_id || body.unitId;',
  'const normGuestName = (guest_name || body.guestName || body.customer_name || body.customerName || body.name || "").toString().trim();',
  'const normGuestPhone = (guest_phone || body.guestPhone || body.phone || body.mobile || body.whatsapp || "").toString().trim();',
  'const normCheckIn = check_in || body.checkIn || body.start_date || body.startDate || body.date || new Date().toISOString().slice(0, 10);',
  'const nightsVal = Math.max(1, Number(body.nights || body.duration || 1) || 1);',
  'const defaultOut = (() => { const d = new Date(normCheckIn); if (Number.isNaN(d.getTime())) return ""; d.setUTCDate(d.getUTCDate() + nightsVal); return d.toISOString().slice(0, 10); })();',
  'const normCheckOut = check_out || body.checkOut || body.end_date || body.endDate || defaultOut;',
  'req.body = { ...body, apartment_id: normApartmentId, guest_name: normGuestName, guest_phone: normGuestPhone, check_in: normCheckIn, check_out: normCheckOut, payment_ref: payment_ref || body.paymentRef || body.payment_method || body.method || "CASH" };',
  'const apartment_id_eff = req.body.apartment_id; const guest_name_eff = req.body.guest_name; const guest_phone_eff = req.body.guest_phone; const check_in_eff = req.body.check_in; const check_out_eff = req.body.check_out;',
  'if (!apartment_id_eff || !guest_name_eff || !guest_phone_eff || !check_in_eff || !check_out_eff)'
].join("\n");

if (!src.includes("normApartmentId")) {
  src = src.replace(target, normalizer);
  fs.writeFileSync(path, src, "utf8");
  console.log("Normalized booking fields in server.js");
} else {
  console.log("Already normalized");
}
