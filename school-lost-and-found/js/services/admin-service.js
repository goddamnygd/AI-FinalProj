// Every call here is also restricted by Row Level Security or the database function itself.
import { supabase, unwrap, pageResult } from './supabase-client.js';

export const PAGE_SIZE = 20;

async function paged(query, page) {
  const start = page * PAGE_SIZE;
  return pageResult(await query.range(start, start + PAGE_SIZE - 1));
}

export function getUsers({ search, page }) {
  let query = supabase.from('profiles')
    .select('id, full_name, school_id_no, is_active, roles(name)', { count: 'exact' });
  const term = search.replace(/[,()%*\\"]/g, ' ').trim();
  if (term) query = query.or(`full_name.ilike.%${term}%,school_id_no.ilike.%${term}%`);
  return paged(query.order('full_name').order('id'), page);
}

export async function setUser(id, role, active) {
  unwrap(await supabase.rpc('admin_set_user', { p_user: id, p_role: role, p_active: active }));
}

export async function getAllCategories() {
  return unwrap(await supabase.from('categories').select('id, name, is_active').order('name'));
}

export async function addCategory(name) {
  unwrap(await supabase.from('categories').insert({ name }));
}

export async function updateCategory(id, changes) {
  unwrap(await supabase.from('categories').update(changes).eq('id', id).select('id').single());
}

export async function saveSetting(userId, key, value) {
  unwrap(await supabase.from('system_settings').update({ value, updated_by: userId })
    .eq('key', key).select('key').single());
}

export function getLogs({ type, from, to, page }) {
  let query = supabase.from('activity_logs')
    .select('id, action, target_type, target_id, details, created_at, profiles(full_name)', { count: 'exact' });
  if (type) query = query.eq('target_type', type);
  if (from) query = query.gte('created_at', new Date(`${from}T00:00:00`).toISOString());
  if (to) query = query.lte('created_at', new Date(`${to}T23:59:59.999`).toISOString());
  return paged(query.order('created_at', { ascending: false }).order('id'), page);
}

export async function getSummary(from, to) {
  return unwrap(await supabase.rpc('report_summary', { p_from: from, p_to: to }));
}

/** Every approved item in the date range, fetched in batches for export. */
export async function getItemsForExport(from, to) {
  const all = [];
  for (let start = 0; ; start += 500) {
    const rows = unwrap(await supabase.from('items')
      .select('report_type, name, status, location, event_date, categories(name)')
      .eq('review_state', 'approved').gte('event_date', from).lte('event_date', to)
      .order('event_date').order('id').range(start, start + 499));
    all.push(...rows);
    if (rows.length < 500) return all;
  }
}
