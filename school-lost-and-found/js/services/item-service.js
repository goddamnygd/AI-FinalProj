import { supabase, unwrap, pageResult } from './supabase-client.js';
import { photoName } from '../images.js';

const FIELDS = 'id, name, report_type, status, review_state, location, event_date';

export async function getMyRecentItems(userId, limit = 5) {
  return unwrap(await supabase.from('items').select(FIELDS)
    .eq('reporter_id', userId)
    .order('created_at', { ascending: false }).limit(limit));
}

export async function getRecentListings(limit = 5) {
  return unwrap(await supabase.from('items').select(FIELDS)
    .eq('review_state', 'approved').in('status', ['open', 'pending_claim'])
    .order('created_at', { ascending: false }).limit(limit));
}

async function count(table, filters) {
  let query = supabase.from(table).select('id', { count: 'exact', head: true });
  for (const [column, value] of Object.entries(filters)) query = query.eq(column, value);
  const { count: total, error } = await query;
  if (error) throw error;
  return total;
}

export async function getMyCounts(userId) {
  const mine = { reporter_id: userId };
  const [lost, found, pending, recovered, released] = await Promise.all([
    count('items', { ...mine, report_type: 'lost' }),
    count('items', { ...mine, report_type: 'found' }),
    count('claim_requests', { claimant_id: userId, status: 'pending' }),
    count('items', { ...mine, report_type: 'lost', status: 'claimed' }),
    count('claim_requests', { claimant_id: userId, status: 'released' }),
  ]);
  return { lost, found, pending, recovered: recovered + released };
}

export async function getStaffCounts() {
  return unwrap(await supabase.rpc('dashboard_counts'));
}

const BUCKET = 'item-photos';
export const PAGE_SIZE = 12;

export async function getCategories() {
  return unwrap(await supabase.from('categories').select('id, name').eq('is_active', true).order('name'));
}

/** Search one page of items. `mode` is lost, found or mine. */
export async function searchItems({ mode, userId, q, category, status, from, to, sort, page }) {
  let query = supabase.from('items')
    .select(`${FIELDS}, categories(name), item_images(storage_path)`, { count: 'exact' });

  if (mode === 'mine') query = query.eq('reporter_id', userId);
  else query = query.eq('report_type', mode);

  if (status === 'review') query = query.eq('review_state', 'pending').eq('status', 'open');
  else if (status === 'rejected') query = query.eq('review_state', 'rejected');
  else {
    if (mode !== 'mine') query = query.eq('review_state', 'approved');
    if (status === 'active') query = query.in('status', ['open', 'pending_claim']);
    else if (status) query = query.eq('status', status);
  }
  if (q) query = query.textSearch('search', q, { type: 'websearch', config: 'english' });
  if (category) query = query.eq('category_id', category);
  if (from) query = query.gte('event_date', from);
  if (to) query = query.lte('event_date', to);

  const ascending = sort === 'oldest';
  const start = page * PAGE_SIZE;
  return pageResult(await query
    .order('event_date', { ascending }).order('created_at', { ascending }).order('id')
    .range(start, start + PAGE_SIZE - 1));
}

export async function getItem(id) {
  return unwrap(await supabase.from('items')
    .select(`${FIELDS}, description, review_note, reporter_id, categories(name), profiles(full_name),
             item_images(storage_path), item_private_details(hidden_marks, serial_no, storage_location)`)
    .eq('id', id).maybeSingle());
}

/** Temporary links for private photos, keyed by storage path. */
export async function getPhotoUrls(paths) {
  if (!paths.length) return new Map();
  const rows = unwrap(await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600));
  return new Map(rows.filter((row) => row.signedUrl).map((row) => [row.path, row.signedUrl]));
}

export async function createItem(item) {
  return unwrap(await supabase.from('items').insert(item).select('id').single()).id;
}

export async function addPrivateDetails(details) {
  unwrap(await supabase.from('item_private_details').insert(details));
}

export async function addPhoto(userId, itemId, blob) {
  const path = `${userId}/${itemId}/${photoName()}`;
  unwrap(await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' }));
  unwrap(await supabase.from('item_images').insert({ item_id: itemId, storage_path: path }));
}

export async function reviewItem(id, approve, note) {
  unwrap(await supabase.rpc('review_item', { p_item: id, p_approve: approve, p_note: note || null }));
}

export async function markRecovered(id) {
  unwrap(await supabase.rpc('mark_recovered', { p_item: id }));
}

export async function getSetting(key, fallback) {
  const row = unwrap(await supabase.from('system_settings').select('value').eq('key', key).maybeSingle());
  return row ? Number(row.value) : fallback;
}

export async function getItemForEdit(id) {
  return unwrap(await supabase.from('items')
    .select(`id, reporter_id, report_type, status, review_state, name, description, location, event_date, category_id,
             categories(name), item_images(id, storage_path),
             item_private_details(hidden_marks, serial_no, storage_location)`)
    .eq('id', id).maybeSingle());
}

export async function updateItem(id, changes) {
  // .single() turns "no row was allowed to change" into an error.
  unwrap(await supabase.from('items').update(changes).eq('id', id).select('id').single());
}

export async function savePrivateDetails(details) {
  unwrap(await supabase.from('item_private_details').upsert(details, { onConflict: 'item_id' }));
}

export async function removePhoto(photo) {
  // Storage rules let staff delete another person's file only while the listing still points to it,
  // and an owner only after it no longer does. So try both; a refused attempt changes nothing.
  const dropFile = () => supabase.storage.from(BUCKET).remove([photo.storage_path]);
  await dropFile();
  unwrap(await supabase.from('item_images').delete().eq('id', photo.id).select('id').single());
  await dropFile();
}

export async function archiveItem(id) {
  unwrap(await supabase.rpc('archive_item', { p_item: id }));
}

export async function restoreItem(id) {
  unwrap(await supabase.rpc('restore_item', { p_item: id }));
}

export async function getHistory(id) {
  return unwrap(await supabase.from('item_status_history')
    .select('old_status, new_status, changed_at, profiles(full_name)')
    .eq('item_id', id).order('changed_at'));
}
