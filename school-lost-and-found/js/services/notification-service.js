import { supabase, unwrap, pageResult } from './supabase-client.js';

export async function getNotifications(userId, limit = 6) {
  return unwrap(await supabase.from('notifications')
    .select('id, message, read_at, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false }).limit(limit));
}

/** Tells the header bell to recount. */
const changed = () => window.dispatchEvent(new Event('notifications-changed'));

export async function markAllRead(userId) {
  unwrap(await supabase.from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', userId).is('read_at', null));
  changed();
}

export function onNewNotification(userId, callback, name = 'notifications') {
  return supabase.channel(`${name}:${userId}`)
    .on('postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
      callback)
    .subscribe();
}

export const PAGE_SIZE = 15;

export async function getNotificationPage(userId, { unreadOnly, page }) {
  let query = supabase.from('notifications')
    .select('id, item_id, type, message, read_at, created_at', { count: 'exact' })
    .eq('user_id', userId);
  if (unreadOnly) query = query.is('read_at', null);
  const start = page * PAGE_SIZE;
  return pageResult(await query.order('created_at', { ascending: false }).order('id')
    .range(start, start + PAGE_SIZE - 1));
}

export async function markRead(id) {
  unwrap(await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id));
  changed();
}

export async function countUnread(userId) {
  const { count, error } = await supabase.from('notifications')
    .select('id', { count: 'exact', head: true }).eq('user_id', userId).is('read_at', null);
  if (error) throw error;
  return count;
}
