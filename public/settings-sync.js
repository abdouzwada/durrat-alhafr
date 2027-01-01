import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const url = window.DURRAT_SUPABASE_URL || '';
const key = window.DURRAT_SUPABASE_ANON_KEY || '';
export const supabase = (url && key) ? createClient(url, key) : null;
export async function loadSettings(propertyId = 1) {
  if (!supabase) return null;
  const { data, error } = await supabase.from('property_settings').select('*').eq('property_id', Number(propertyId)).single();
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
  const { data, error } = await supabase.from('property_settings').upsert(row, { onConflict: 'property_id' }).select().single();
  if (error) throw error;
  return data;
}
export function subscribeSettings(propertyId, onUpdate) {
  const id = Number(propertyId || 1);
  loadSettings(id).then((d) => d && onUpdate(d)).catch(() => {});
  if (!supabase) return () => {};
  const ch = supabase.channel('durrat-settings-' + id).on('postgres_changes', { event: '*', schema: 'public', table: 'property_settings', filter: 'property_id=eq.' + id }, (p) => p.new && onUpdate(p.new)).subscribe();
  return () => supabase.removeChannel(ch);
}
