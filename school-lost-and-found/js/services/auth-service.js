import { supabase, unwrap } from './supabase-client.js';

export async function getSession() {
  return unwrap(await supabase.auth.getSession()).session;
}

export async function signIn(email, password) {
  return unwrap(await supabase.auth.signInWithPassword({ email, password }));
}

export async function register({ email, password, fullName, schoolId }) {
  return unwrap(await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName, school_id_no: schoolId } },
  }));
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function requestPasswordReset(email, redirectTo) {
  unwrap(await supabase.auth.resetPasswordForEmail(email, { redirectTo }));
}

export async function setNewPassword(password) {
  unwrap(await supabase.auth.updateUser({ password }));
}

/** Profile of the signed-in user, with the role name. */
export async function getProfile(userId) {
  return unwrap(await supabase.from('profiles')
    .select('id, full_name, school_id_no, is_active, roles(name)')
    .eq('id', userId)
    .single());
}

export async function updateProfile(userId, fullName, schoolId) {
  unwrap(await supabase.from('profiles')
    .update({ full_name: fullName, school_id_no: schoolId || null })
    .eq('id', userId).select('id').single());
}
