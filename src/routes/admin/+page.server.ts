import type { PageServerLoad, Actions } from './$types';
import { createServerClient } from '$lib/supabase/server';
import { createAdminClient } from '$lib/supabase/admin';
import { env } from '$env/dynamic/private';
import { redirect, fail } from '@sveltejs/kit';

const MIN_PASSWORD_LENGTH = 10;
const FAKE_DOMAIN = 'ferretgallery.local';
const USERNAME_RE = /^[a-z0-9_]{3,30}$/;

export const load: PageServerLoad = async ({ locals, cookies }) => {
  if (!locals.user || locals.role !== 'admin') {
    throw redirect(302, '/');
  }

  const supabase = createServerClient(cookies);
  // The account list is fetched through a database function that authorizes the
  // caller itself, so ordinary signed-in users cannot read roles at all.
  const { data, error: err } = await supabase.rpc('admin_list_profiles');

  return {
    profiles: err ? [] : data ?? [],
    canCreateUsers: !!env.SUPABASE_SERVICE_ROLE_KEY,
  };
};

export const actions: Actions = {
  createUser: async ({ request, locals, cookies }) => {
    if (!locals.user || locals.role !== 'admin') {
      return fail(403, { error: 'Admin access required.' });
    }

    if (!env.SUPABASE_SERVICE_ROLE_KEY) {
      return fail(500, {
        error:
          'User creation requires the Supabase service role key. Add SUPABASE_SERVICE_ROLE_KEY to your environment variables or project secrets.',
      });
    }

    const formData = await request.formData();
    const username = formData.get('username')?.toString().trim().toLowerCase() ?? '';
    const password = formData.get('password') as string;
    const role = formData.get('role') as string;

    if (!username || !password) {
      return fail(400, { error: 'Username and password are required.' });
    }

    if (!USERNAME_RE.test(username)) {
      return fail(400, {
        error: 'Username must be 3-30 characters: letters, numbers, and underscores only.',
      });
    }

    if (password.length < MIN_PASSWORD_LENGTH || password.length > 72) {
      return fail(400, {
        error: `Passwords must be at least ${MIN_PASSWORD_LENGTH} characters.`,
      });
    }

    if (role !== 'user' && role !== 'admin') {
      return fail(400, { error: 'Invalid role selected.' });
    }

    const admin = createAdminClient();

    // Check if username is already taken
    const { data: existing } = await admin
      .from('profiles')
      .select('id')
      .eq('username', username)
      .maybeSingle();

    if (existing) {
      return fail(400, { error: 'This username is already taken.' });
    }

    const internalEmail = `${username}@${FAKE_DOMAIN}`;

    const { data, error: createError } = await admin.auth.admin.createUser({
      email: internalEmail,
      password,
      email_confirm: true,
      user_metadata: { username },
      app_metadata: { username },
    });

    if (createError) {
      console.error('createUser failed:', createError);
      return fail(400, {
        error: 'Could not create this user. Check the username and password.',
      });
    }

    if (data.user && role === 'admin') {
      await admin
        .from('profiles')
        .update({ role: 'admin' })
        .eq('id', data.user.id);
    }

    return { success: true };
  },

  changeRole: async ({ request, locals, cookies }) => {
    if (!locals.user || locals.role !== 'admin') {
      return fail(403, { error: 'Admin access required.' });
    }

    const formData = await request.formData();
    const userId = formData.get('userId') as string;
    const newRole = formData.get('newRole') as string;

    if (!userId || !newRole) {
      return fail(400, { error: 'User ID and role are required.' });
    }

    if (newRole !== 'user' && newRole !== 'admin') {
      return fail(400, { error: 'Invalid role selected.' });
    }

    const supabase = createServerClient(cookies);
    const { error: updateError } = await supabase.rpc('admin_set_user_role', {
      target_user_id: userId,
      new_role: newRole,
    });

    if (updateError) {
      console.error('changeRole failed:', updateError);
      return fail(400, { error: 'Could not change this user\u2019s role.' });
    }

    return { success: true };
  },
};
