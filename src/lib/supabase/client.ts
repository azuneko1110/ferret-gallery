import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// The session token is held in an httpOnly cookie and is never exposed to
// scripts, so the browser client is anonymous and is used only for reads of
// publicly readable data (the illustrations gallery). Anything that depends on
// the signed-in identity goes through a server route instead.
export const supabase: SupabaseClient = createClient(
  supabaseUrl,
  supabaseAnonKey,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  },
);
