import type { PageServerLoad, Actions } from './$types';
import { createServerClient } from '$lib/supabase/server';
import { createAdminClient } from '$lib/supabase/admin';
import { env } from '$env/dynamic/private';
import { redirect, fail } from '@sveltejs/kit';

const MIN_PASSWORD_LENGTH = 10;
const FAKE_DOMAIN = 'ferretgallery.local';
const USERNAME_RE = /^[a-z0-9_]{3,30}$/;
const MAX_TAG_LENGTH = 50;

export const load: PageServerLoad = async ({ locals, cookies }) => {
  if (!locals.user || locals.role !== 'admin') {
    throw redirect(302, '/');
  }

  const supabase = createServerClient(cookies);
  // The account list is fetched through a database function that authorizes the
  // caller itself, so ordinary signed-in users cannot read roles at all.
  const [{ data, error: err }, { data: tagRows }] = await Promise.all([
    supabase.rpc('admin_list_profiles'),
    supabase.from('illustrations').select('id, tags'),
  ]);

  // tag -> ids of the works that carry it (counts and merge previews).
  const tagWorks: Record<string, string[]> = {};
  for (const row of tagRows ?? []) {
    for (const tag of (row.tags as string[] | null) ?? []) {
      (tagWorks[tag] ??= []).push(row.id as string);
    }
  }

  return {
    profiles: err ? [] : data ?? [],
    canCreateUsers: !!env.SUPABASE_SERVICE_ROLE_KEY,
    tagWorks,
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

  // Replace one or more tags with a target tag on every illustration that has
  // them (merging duplicates / typos, or renaming when the target is new).
  mergeTags: async ({ request, locals, cookies }) => {
    if (!locals.user || locals.role !== 'admin') {
      return fail(403, { tagError: 'Admin access required.' });
    }

    const formData = await request.formData();
    const target = (formData.get('target')?.toString() ?? '').trim();
    const sources = [
      ...new Set(
        formData
          .getAll('source')
          .map((v) => v.toString().trim())
          .filter((v) => v.length > 0 && v !== target),
      ),
    ];

    if (!target || target.length > MAX_TAG_LENGTH) {
      return fail(400, { tagError: 'Please enter a target tag of up to 50 characters.' });
    }
    if (sources.length === 0) {
      return fail(400, { tagError: 'Select at least one tag to merge.' });
    }

    const supabase = createServerClient(cookies);
    const { data: rows, error: selectError } = await supabase
      .from('illustrations')
      .select('id, tags')
      .overlaps('tags', sources);

    if (selectError) {
      console.error('mergeTags select failed:', selectError);
      return fail(500, { tagError: 'Could not read illustrations.' });
    }

    let updated = 0;
    for (const row of rows ?? []) {
      const tags = [
        ...new Set(((row.tags as string[]) ?? []).map((t) => (sources.includes(t) ? target : t))),
      ];
      // .select() so a write silently blocked by RLS shows up as zero rows.
      const { data: changed, error: updateError } = await supabase
        .from('illustrations')
        .update({ tags })
        .eq('id', row.id)
        .select('id');

      if (updateError || !changed || changed.length === 0) {
        console.error('mergeTags update failed:', updateError);
        return fail(500, {
          tagError: `Stopped after updating ${updated} illustration(s): an update was rejected.`,
          updated,
        });
      }
      updated += 1;
    }

    return { tagSuccess: true, updated };
  },
};
