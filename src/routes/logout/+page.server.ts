import type { Actions } from './$types';
import { redirect } from '@sveltejs/kit';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const actions: Actions = {
  default: async ({ cookies }) => {
    const accessToken = cookies.get('sb-access-token');

    // The server client only attaches the token as a request header, it never
    // holds a session, so `auth.signOut()` has nothing to revoke and the JWT
    // would stay valid until it expired. Revoke it explicitly instead.
    if (accessToken) {
      try {
        await fetch(`${supabaseUrl}/auth/v1/logout?scope=global`, {
          method: 'POST',
          headers: {
            apikey: supabaseAnonKey,
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
        });
      } catch (err) {
        // Clearing the cookie must happen even if the revoke call fails.
        console.error('Session revoke failed:', err);
      }
    }

    cookies.delete('sb-access-token', { path: '/' });
    throw redirect(303, '/');
  },
};
