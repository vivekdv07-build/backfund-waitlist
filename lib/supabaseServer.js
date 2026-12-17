import { createClient } from '@supabase/supabase-js';

/**
 * Creates a server-only Supabase client using the service-role key.
 * Never import this module in frontend code.
 */
export function createSupabaseServerClient(config) {
  return createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    }
  });
}
