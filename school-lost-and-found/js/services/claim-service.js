import { supabase, unwrap, pageResult } from './supabase-client.js';
import { photoName } from '../images.js';

const BUCKET = 'claim-proofs';
export const PAGE_SIZE = 10;

export async function uploadProof(userId, blob) {
  const path = `${userId}/${photoName()}`;
  unwrap(await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' }));
  return path;
}

export async function submitClaim(userId, itemId, proofText, photo) {
  const path = photo ? await uploadProof(userId, photo) : null;
  const { error } = await supabase.rpc('submit_claim', { p_item: itemId, p_proof_text: proofText, p_proof_path: path });
  if (error) {
    if (path) await supabase.storage.from(BUCKET).remove([path]); // do not keep an unused file
    throw error;
  }
}

export async function getMyActiveClaim(userId, itemId) {
  return unwrap(await supabase.from('claim_requests').select('status')
    .eq('item_id', itemId).eq('claimant_id', userId).in('status', ['pending', 'approved'])
    .maybeSingle());
}

/** Row Level Security returns only your own claims unless you are staff. */
export async function getClaims({ status, page }) {
  let query = supabase.from('claim_requests').select(
    `id, claimant_id, proof_text, proof_path, status, decision_note, created_at, released_at,
     items(id, name, reporter_id, item_private_details(hidden_marks, serial_no, storage_location)),
     claimant:profiles!claim_requests_claimant_id_fkey(full_name, school_id_no)`, { count: 'exact' });
  if (status) query = query.eq('status', status);
  const start = page * PAGE_SIZE;
  return pageResult(await query.order('created_at', { ascending: false }).order('id')
    .range(start, start + PAGE_SIZE - 1));
}

export async function getProofUrl(path) {
  return unwrap(await supabase.storage.from(BUCKET).createSignedUrl(path, 600)).signedUrl;
}

export async function cancelClaim(id) {
  unwrap(await supabase.rpc('cancel_claim', { p_claim: id }));
}

export async function decideClaim(id, approve, note) {
  unwrap(await supabase.rpc('decide_claim', { p_claim: id, p_approve: approve, p_note: note || null }));
}

export async function releaseItem(id) {
  unwrap(await supabase.rpc('release_item', { p_claim: id }));
}

export function onClaimChange(callback) {
  return supabase.channel('claims')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'claim_requests' }, callback)
    .subscribe();
}

export async function submitResponse(itemId, text) {
  unwrap(await supabase.rpc('submit_found_response', { p_item: itemId, p_message: text }));
}

export async function getResponses(itemId) {
  return unwrap(await supabase.from('found_responses')
    .select('id, responder_id, message, status, created_at, profiles(full_name)')
    .eq('item_id', itemId).order('created_at', { ascending: false }));
}

export async function setResponseStatus(id, status) {
  unwrap(await supabase.from('found_responses').update({ status }).eq('id', id));
}
