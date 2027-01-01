CREATE TABLE IF NOT EXISTS property_settings (
  property_id INTEGER PRIMARY KEY,
  check_in_time VARCHAR(10) NOT NULL DEFAULT '12:00',
  check_out_time VARCHAR(10) NOT NULL DEFAULT '14:00',
  early_checkin_fee NUMERIC(10,2) NOT NULL DEFAULT 85,
  payment_methods JSONB NOT NULL DEFAULT '{"pay_at_property":true,"mada_card":true,"apple_pay":false,"bank_transfer":true}'::jsonb,
  bank_transfer_info JSONB NOT NULL DEFAULT '{"branch_1":"","branch_2":""}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
