
$root = "C:\Users\dell\my-project"
$publicDir = Join-Path$root "public"
$stamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backupDir = Join-Path $root "backup_all_$stamp"
$utf8 = New-Object System.Text.UTF8Encoding($false)

New-Item -ItemType Directory -Force -Path $publicDir,$backupDir | Out-Null

foreach ($rel in @("schema.sql", "server.js", "public\settings-sync.js", "public\durrat-sync-snippet.html")) {
  $src = Join-Path $root$rel
  if (Test-Path $src) {$dst = Join-Path $backupDir (Split-Path$rel -Leaf)
    Copy-Item $src$dst -Force
  }
}

$schemaSql = @"
CREATE TABLE IF NOT EXISTS property_settings (
  property_id INTEGER PRIMARY KEY,
  check_in_time VARCHAR(10) NOT NULL DEFAULT '12:00',
  check_out_time VARCHAR(10) NOT NULL DEFAULT '14:00',
  early_checkin_fee NUMERIC(10,2) NOT NULL DEFAULT 85,
  payment_methods JSONB NOT NULL DEFAULT '{"pay_at_property":true,"mada_card":true,"apple_pay":false,"bank_transfer":true}'::jsonb,
  bank_transfer_info JSONB NOT NULL DEFAULT '{"branch_1":"","branch_2":""}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO property_settings (property_id, check_in_time, check_out_time, early_checkin_fee, payment_methods, bank_transfer_info)
VALUES
  (1, '12:00', '14:00', 85, '{"pay_at_property":true,"mada_card":true,"apple_pay":false,"bank_transfer":true}'::jsonb, '{"branch":"درة الحفر 1"}'::jsonb),
  (2, '12:00', '14:00', 75, '{"pay_at_property":true,"mada_card":true,"apple_pay":false,"bank_transfer":true}'::jsonb, '{"branch":"درة الحفر 2"}'::jsonb)
ON CONFLICT (property_id) DO NOTHING;
"@
[System.IO.File]::WriteAllText((Join-Path $root "schema.sql"), $schemaSql,$utf8)

$syncJs = @"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const url = window.DURRAT_SUPABASE_URL || '';
const key = window.DURRAT_SUPABASE_ANON_KEY || '';
export const supabase = (url && key) ? createClient(url, key) : null;

export async function loadSettings(propertyId = 1) {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('property_settings')
    .select('*')
    .eq('property_id', Number(propertyId))
    .single();
  if (error) throw error;
  return data;
}

export async function saveSettings(payload) {
  if (!supabase) throw new Error('Supabase keys missing');
  const row = {
    property_id: Number(payload.property_id || 1),
    check_in_time: payload.check_in_time || '12:00',
    check_out_time: payload.check_out_time || '14:00',
    early_checkin_fee: Number(payload.early_checkin_fee ?? 85),
    payment_methods: payload.payment_methods || {},
    bank_transfer_info: payload.bank_transfer_info || {},
    updated_at: new Date().toISOString()
  };
  const { data, error } = await supabase
    .from('property_settings')
    .upsert(row, { onConflict: 'property_id' })
    .select()
    .single();
  if (error) throw error;
  return data;
}

{