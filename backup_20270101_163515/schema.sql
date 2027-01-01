CREATE TABLE IF NOT EXISTS apartments (
  id SERIAL PRIMARY KEY,
  building TEXT NOT NULL,
  floor_number INTEGER NOT NULL,
  unit_number TEXT NOT NULL,
  price_per_night NUMERIC(10, 2) NOT NULL DEFAULT 0,
  is_available BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS bookings (
  id SERIAL PRIMARY KEY,
  apartment_id INTEGER REFERENCES apartments(id) ON DELETE CASCADE,
  guest_name TEXT NOT NULL,
  guest_phone TEXT NOT NULL,
  check_in DATE NOT NULL,
  check_out DATE NOT NULL,
  payment_ref TEXT,
  status TEXT NOT NULL DEFAULT 'confirmed',
  created_at TIMESTAMP DEFAULT NOW()
);
-- مزامنة حالة درة الحفر بين الإدارة والواجهة
CREATE TABLE IF NOT EXISTS public.durra_sync_state (
  id text PRIMARY KEY,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_durra_sync_state_updated_at
  ON public.durra_sync_state (updated_at DESC);
