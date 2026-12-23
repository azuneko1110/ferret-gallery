import type { Actions } from './$types';
import { createServerClient } from '$lib/supabase/server';
import { fail, redirect } from '@sveltejs/kit';
import { dev } from '$app/environment';

const FAKE_DOMAIN = 'ferretgallery.local';

export const actions: Actions = {
  default: async ({ request, cookies }) => {
    const formData = await request.formData();
    const username = formData.get('username')?.toString().trim().toLowerCase();
    const password = formData.get('password')?.toString();

    if (!username || !password) {
      return fail(400, { error: 'Username and password are required' });
    }

    const supabase = createServerClient(cookies);

    // Every account signs in with the deterministic internal address derived from
    // its username, so no lookup is needed. Without a lookup there is no request
    // that reveals whether a username exists, and no place where a user's real
    // contact address could be returned.
    const loginEmail = `${username}@${FAKE_DOMAIN}`;

    const { data, error } = await supabase.auth.signInWithPassword({
      email: loginEmail,
      password,
    });

    if (error) {
      console.error('Sign-in failed:', error);
      return fail(400, { error: 'Invalid username or password.' });
    }

    if (data.session) {
      cookies.set('sb-access-token', data.session.access_token, {
        path: '/',
        maxAge: 3600,
        sameSite: 'lax',
        httpOnly: true,
        secure: !dev,
      });
      throw redirect(303, '/');
    }

    return fail(400, { error: 'Invalid username or password.' });
  },
};
