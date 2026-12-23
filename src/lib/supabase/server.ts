import { createClient } from '@supabase/supabase-js';
import type { Cookies } from '@sveltejs/kit';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export function createServerClient(cookies: Cookies) {
  const sessionCookie = cookies.get('sb-access-token');

  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
    },
    global: {
      headers: sessionCookie
        ? { Authorization: `Bearer ${sessionCookie}` }
        : {},
    },
  });
}
