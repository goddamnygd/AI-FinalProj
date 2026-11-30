import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0/+esm';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from '../config/supabase-config.js';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

/** One page of a list. Asking past the end (the list shrank) gives an empty page, not an error. */
export function pageResult({ data, count, error }) {
  if (error?.code === 'PGRST103') return { rows: [], total: 0 };
  if (error) throw error;
  return { rows: data, total: count };
}

/** Return the data of a Supabase response, or throw its error. */
export function unwrap({ data, error }) {
  if (error) throw error;
  return data;
}
