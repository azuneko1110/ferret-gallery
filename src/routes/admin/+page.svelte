<script lang="ts">
  import { resolve } from '$app/paths';
  import * as m from '$lib/paraglide/messages';
  import type { ActionResult } from '@sveltejs/kit';
  import { enhance } from '$app/forms';
  import TagManager from '$lib/components/TagManager.svelte';

  export let data;

  let createError = '';
  let createSuccess = false;
  let isCreating = false;
  let roleError = '';
  let roleSuccess = '';

  let newUsername = '';
  let newPassword = '';
  let newRole = 'user';

  function handleCreateSubmit() {
    isCreating = true;
    createError = '';
    createSuccess = false;
    return async ({
      result,
    }: {
      result: ActionResult<Record<string, unknown>, { error?: string }>;
    }) => {
      isCreating = false;
      if (result.type === 'success') {
        createSuccess = true;
        newUsername = '';
        newPassword = '';
        newRole = 'user';
      } else if (result.type === 'failure') {
        createError = result.data?.error ?? m.admin_create_error();
      }
    };
  }

  function handleRoleSubmit() {
    roleError = '';
    roleSuccess = '';
    return async ({
      result,
    }: {
      result: ActionResult<Record<string, unknown>, { error?: string }>;
    }) => {
      if (result.type === 'success') {
        roleSuccess = m.admin_create_success();
      } else if (result.type === 'failure') {
        roleError = result.data?.error ?? m.admin_create_error();
      }
    };
  }
</script>

<svelte:head>
  <title>{m.admin_title()} - Ferret Gallery</title>
</svelte:head>

<section class="mx-auto max-w-4xl px-4 pb-16 pt-10 sm:px-6 sm:pt-14">
  <div class="mb-10 flex items-end justify-between gap-4">
    <h1 class="text-4xl font-semibold tracking-tight text-gray-900 sm:text-5xl">
      {m.admin_title()}
    </h1>
    <a href={resolve('/notifications')} class="btn-secondary shrink-0">{m.notifications_title()}</a>
  </div>

  <!-- Tags -->
  <section class="mb-6 rounded-3xl border border-gray-200/70 bg-white p-6 shadow-soft sm:p-8">
    <div class="mb-6">
      <h2 class="text-xl font-semibold tracking-tight text-gray-900">
        {m.admin_tags_title()}
        <span class="ml-1 text-base font-normal tabular-nums text-gray-400"
          >{Object.keys(data.tagWorks).length}</span
        >
      </h2>
      <p class="mt-1 text-sm text-gray-500">{m.admin_tags_subtitle()}</p>
    </div>
    <TagManager tagWorks={data.tagWorks} />
  </section>

  <div class="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
    <!-- Create user -->
    <section class="rounded-3xl border border-gray-200/70 bg-white p-6 shadow-soft sm:p-8">
      <h2 class="mb-6 text-xl font-semibold tracking-tight text-gray-900">
        {m.admin_create_user()}
      </h2>

      {#if !data.canCreateUsers}
        <div
          class="mb-5 rounded-2xl bg-gray-50 p-4 text-sm text-gray-600 ring-1 ring-inset ring-gray-200/60"
        >
          Creating new users requires the Supabase service role key. Add
          <code class="rounded bg-gray-200 px-1 text-[12px]">SUPABASE_SERVICE_ROLE_KEY</code>
          to your project's environment variables or secrets to enable this feature.
        </div>
      {/if}

      {#if createError}
        <div class="mb-5 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {createError}
        </div>
      {/if}

      {#if createSuccess}
        <div
          class="mb-5 rounded-2xl bg-gray-50 px-4 py-3 text-sm text-gray-900 ring-1 ring-inset ring-gray-200/60"
          role="status"
        >
          {m.admin_create_success()}
        </div>
      {/if}

      <form method="POST" action="?/createUser" use:enhance={handleCreateSubmit} class="space-y-4">
        <div>
          <label for="username" class="mb-1.5 block text-sm font-medium text-gray-700"
            >{m.admin_new_username()}</label
          >
          <input
            type="text"
            name="username"
            id="username"
            bind:value={newUsername}
            required
            minlength="3"
            maxlength="30"
            pattern="[a-zA-Z0-9_]+"
            class="input-field py-2.5"
            placeholder={m.admin_username_placeholder()}
          />
        </div>

        <div>
          <label for="password" class="mb-1.5 block text-sm font-medium text-gray-700"
            >{m.admin_new_password()}</label
          >
          <input
            type="password"
            name="password"
            id="password"
            bind:value={newPassword}
            required
            minlength="10"
            class="input-field py-2.5"
            placeholder={m.login_password_placeholder()}
          />
        </div>

        <div>
          <label for="role" class="mb-1.5 block text-sm font-medium text-gray-700"
            >{m.admin_new_role()}</label
          >
          <select
            name="role"
            id="role"
            bind:value={newRole}
            class="input-field cursor-pointer py-2.5"
          >
            <option value="user">{m.admin_role_user()}</option>
            <option value="admin">{m.admin_role_admin()}</option>
          </select>
        </div>

        <button
          type="submit"
          disabled={isCreating || !data.canCreateUsers}
          class="btn-primary !mt-6 w-full py-2.5"
        >
          {isCreating ? m.admin_creating() : m.admin_create_button()}
        </button>
      </form>
    </section>

    <!-- Users -->
    <section class="rounded-3xl border border-gray-200/70 bg-white p-6 shadow-soft sm:p-8">
      <h2 class="mb-6 text-xl font-semibold tracking-tight text-gray-900">
        {m.admin_users_title()}
        <span class="ml-1 text-base font-normal tabular-nums text-gray-400"
          >{data.profiles.length}</span
        >
      </h2>

      {#if roleError}
        <div class="mb-4 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {roleError}
        </div>
      {/if}
      {#if roleSuccess}
        <div
          class="mb-4 rounded-2xl bg-gray-50 px-4 py-3 text-sm text-gray-900 ring-1 ring-inset ring-gray-200/60"
          role="status"
        >
          {roleSuccess}
        </div>
      {/if}

      {#if data.profiles.length === 0}
        <p class="text-sm text-gray-500">{m.admin_no_users()}</p>
      {:else}
        <ul class="divide-y divide-gray-100">
          {#each data.profiles as profile (profile.id)}
            <li class="flex items-center gap-3 py-3">
              <span
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-semibold uppercase text-gray-600"
              >
                {profile.username?.slice(0, 2) ?? '?'}
              </span>
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-medium text-gray-900">{profile.username}</p>
                <span
                  class="mt-0.5 inline-block rounded-full px-2 py-px text-[11px] font-medium {profile.role ===
                  'admin'
                    ? 'bg-accent-50 text-accent-700 dark:bg-accent-500/10 dark:text-accent-300'
                    : 'bg-gray-100 text-gray-500'}"
                >
                  {profile.role === 'admin' ? m.admin_role_admin() : m.admin_role_user()}
                </span>
              </div>
              <form
                method="POST"
                action="?/changeRole"
                use:enhance={handleRoleSubmit}
                class="flex shrink-0 items-center gap-1.5"
              >
                <input type="hidden" name="userId" value={profile.id} />
                <select
                  name="newRole"
                  aria-label={m.admin_change_role()}
                  class="cursor-pointer rounded-full border border-gray-200 bg-white px-3 py-1.5 text-[13px] text-gray-900 focus:border-gray-400 focus:outline-none focus:ring-4 focus:ring-accent-400/15"
                >
                  <option value="user" selected={profile.role === 'user'}
                    >{m.admin_role_user()}</option
                  >
                  <option value="admin" selected={profile.role === 'admin'}
                    >{m.admin_role_admin()}</option
                  >
                </select>
                <button type="submit" class="btn-secondary px-3 py-1.5 text-[13px]"
                  >{m.admin_change_role()}</button
                >
              </form>
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  </div>
</section>
