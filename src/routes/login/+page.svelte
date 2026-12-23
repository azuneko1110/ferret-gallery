<script lang="ts">
  import * as m from '$lib/paraglide/messages';

  export let form;
  let isLoading = false;

  $: errorMessage = form?.error ?? '';
</script>

<svelte:head>
  <title>{m.login_title()} - Ferret Gallery</title>
</svelte:head>

<div class="mx-auto max-w-md px-4 py-16 sm:px-6 lg:px-8">
  <div class="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
    <h1 class="mb-2 text-center text-2xl font-bold text-gray-900">{m.login_title()}</h1>
    <p class="mb-8 text-center text-gray-500">{m.login_subtitle()}</p>

    {#if errorMessage}
      <div class="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
        <p class="text-sm text-red-700">{errorMessage}</p>
      </div>
    {/if}

    <form method="POST" class="space-y-6">
      <div>
        <label for="username" class="mb-2 block text-sm font-medium text-gray-700">
          {m.login_username()}
        </label>
        <input
          type="text"
          id="username"
          name="username"
          required
          autocomplete="username"
          class="w-full rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-gray-900 placeholder-gray-400 transition-colors focus:border-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900/10"
          placeholder={m.login_username_placeholder()}
        />
      </div>

      <div>
        <label for="password" class="mb-2 block text-sm font-medium text-gray-700">
          {m.login_password()}
        </label>
        <input
          type="password"
          id="password"
          name="password"
          required
          autocomplete="current-password"
          class="w-full rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-gray-900 placeholder-gray-400 transition-colors focus:border-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900/10"
          placeholder={m.login_password_placeholder()}
        />
      </div>

      <button
        type="submit"
        disabled={isLoading}
        class="w-full rounded-md bg-gray-900 px-6 py-3 font-medium text-white transition-colors duration-200 hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isLoading ? m.login_loading() : m.login_submit()}
      </button>
    </form>
  </div>
</div>
