<script lang="ts">
  import * as m from '$lib/paraglide/messages';
  import { enhance } from '$app/forms';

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
    return async ({ result }: { result: any }) => {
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
    return async ({ result }: { result: any }) => {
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

<div class="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
  <h1 class="mb-2 text-3xl font-bold text-gray-900">{m.admin_title()}</h1>
  <p class="mb-8 text-gray-500">{m.admin_subtitle()}</p>

  <div class="mb-8 rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
    <h2 class="mb-6 text-xl font-semibold text-gray-900">{m.admin_create_user()}</h2>

    {#if !data.canCreateUsers}
      <div class="mb-6 rounded-lg border border-gray-200 bg-gray-50 p-4">
        <p class="text-sm text-gray-700">
          Creating new users requires the Supabase service role key. Add
          <code class="rounded bg-gray-200 px-1">SUPABASE_SERVICE_ROLE_KEY</code>
          to your project's environment variables or secrets to enable this feature.
        </p>
      </div>
    {/if}

    {#if createError}
      <div class="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
        <p class="text-sm text-red-700">{createError}</p>
      </div>
    {/if}

    {#if createSuccess}
      <div class="mb-6 rounded-lg border border-gray-200 bg-gray-50 p-4">
        <p class="text-sm text-gray-900">{m.admin_create_success()}</p>
      </div>
    {/if}

    <form
      method="POST"
      action="?/createUser"
      use:enhance={handleCreateSubmit}
      class="space-y-6"
    >
      <div>
        <label for="username" class="mb-2 block text-sm font-medium text-gray-700">
          {m.admin_new_username()}
        </label>
        <input
          type="text"
          name="username"
          id="username"
          bind:value={newUsername}
          required
          minlength="3"
          maxlength="30"
          pattern="[a-zA-Z0-9_]+"
          class="w-full rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-gray-900 placeholder-gray-400 transition-colors focus:border-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900/10"
          placeholder={m.admin_username_placeholder()}
        />
      </div>

      <div>
        <label for="password" class="mb-2 block text-sm font-medium text-gray-700">
          {m.admin_new_password()}
        </label>
        <input
          type="password"
          name="password"
          id="password"
          bind:value={newPassword}
          required
          minlength="10"
          class="w-full rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-gray-900 placeholder-gray-400 transition-colors focus:border-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900/10"
          placeholder={m.login_password_placeholder()}
        />
      </div>

      <div>
        <label for="role" class="mb-2 block text-sm font-medium text-gray-700">
          {m.admin_new_role()}
        </label>
        <select
          name="role"
          id="role"
          bind:value={newRole}
          class="w-full rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-gray-900 transition-colors focus:border-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900/10"
        >
          <option value="user">{m.admin_role_user()}</option>
          <option value="admin">{m.admin_role_admin()}</option>
        </select>
      </div>

      <button
        type="submit"
        disabled={isCreating || !data.canCreateUsers}
        class="w-full rounded-md bg-gray-900 px-6 py-3 font-medium text-white transition-colors duration-200 hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isCreating ? m.admin_creating() : m.admin_create_button()}
      </button>
    </form>
  </div>

  <div class="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
    <h2 class="mb-6 text-xl font-semibold text-gray-900">{m.admin_existing_users()}</h2>

    {#if roleError}
      <div class="mb-4 rounded-lg border border-red-200 bg-red-50 p-4">
        <p class="text-sm text-red-700">{roleError}</p>
      </div>
    {/if}

    {#if roleSuccess}
      <div class="mb-4 rounded-lg border border-gray-200 bg-gray-50 p-4">
        <p class="text-sm text-gray-900">{roleSuccess}</p>
      </div>
    {/if}

    {#if data.profiles.length === 0}
      <p class="text-gray-500">{m.admin_no_users()}</p>
    {:else}
      <div class="overflow-x-auto">
        <table class="w-full text-left text-sm">
          <thead class="border-b border-gray-200 text-gray-600">
            <tr>
              <th class="pb-3 pr-4 font-medium">{m.admin_new_username()}</th>
              <th class="pb-3 pr-4 font-medium">{m.admin_new_role()}</th>
              <th class="pb-3 font-medium">{m.admin_change_role()}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            {#each data.profiles as profile (profile.id)}
              <tr class="py-3">
                <td class="py-3 pr-4 text-gray-900">{profile.username}</td>
                <td class="py-3 pr-4">
                  <span
                    class="rounded-full px-2.5 py-1 text-xs font-medium {profile.role === 'admin'
                      ? 'bg-gray-900 text-white'
                      : 'bg-gray-100 text-gray-600'}"
                  >
                    {profile.role === 'admin' ? m.admin_role_admin() : m.admin_role_user()}
                  </span>
                </td>
                <td class="py-3">
                  <form
                    method="POST"
                    action="?/changeRole"
                    use:enhance={handleRoleSubmit}
                    class="flex items-center gap-2"
                  >
                    <input type="hidden" name="userId" value={profile.id} />
                    <select
                      name="newRole"
                      class="rounded-md border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-900 focus:border-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900/10"
                    >
                      <option value="user" selected={profile.role === 'user'}>
                        {m.admin_role_user()}
                      </option>
                      <option value="admin" selected={profile.role === 'admin'}>
                        {m.admin_role_admin()}
                      </option>
                    </select>
                    <button
                      type="submit"
                      class="rounded-md bg-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-300"
                    >
                      {m.admin_change_role()}
                    </button>
                  </form>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </div>
</div>
