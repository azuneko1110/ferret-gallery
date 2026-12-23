import { createClient } from '@supabase/supabase-js';
import { env } from '$env/dynamic/private';

export function createAdminClient() {
  return createClient(
    import.meta.env.VITE_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY ?? '',
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    },
  );
}
