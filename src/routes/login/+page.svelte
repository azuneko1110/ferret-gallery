<script lang="ts">
  import * as m from '$lib/paraglide/messages';
  import ferretLogo from '../../assets/ferret_logo.webp';

  export let form;
  let isLoading = false;

  $: errorMessage = form?.error ?? '';
  $: if (errorMessage) isLoading = false;
</script>

<svelte:head>
  <title>{m.login_title()} - Ferret Gallery</title>
</svelte:head>

<div
  class="relative flex min-h-[calc(100dvh-10rem)] items-center justify-center overflow-hidden px-4 py-16"
>
  <!-- Soft accent glow -->
  <div
    class="pointer-events-none absolute left-1/2 top-1/3 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent-300/20 blur-3xl dark:bg-accent-500/10"
    aria-hidden="true"
  ></div>

  <div class="relative w-full max-w-sm">
    <div class="mb-8 flex flex-col items-center text-center">
      <img
        src={ferretLogo}
        alt=""
        class="mb-5 h-16 w-16 rounded-full bg-white object-contain shadow-float ring-1 ring-gray-200/70"
      />
      <h1 class="text-3xl font-semibold tracking-tight text-gray-900">{m.login_title()}</h1>
      <p class="mt-2 text-[15px] text-gray-500">{m.login_subtitle()}</p>
    </div>

    <div class="rounded-3xl border border-gray-200/70 bg-white p-6 shadow-float sm:p-7">
      {#if errorMessage}
        <div
          class="mb-5 flex items-start gap-2.5 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700"
          role="alert"
        >
          <svg
            class="mt-0.5 h-4 w-4 shrink-0"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            viewBox="0 0 24 24"
          >
            <circle cx="12" cy="12" r="9" />
            <path stroke-linecap="round" d="M12 8v4.5M12 16h.01" />
          </svg>
          {errorMessage}
        </div>
      {/if}

      <form method="POST" class="space-y-4" on:submit={() => (isLoading = true)}>
        <div>
          <label for="username" class="mb-1.5 block text-sm font-medium text-gray-700">
            {m.login_username()}
          </label>
          <input
            type="text"
            id="username"
            name="username"
            required
            autocomplete="username"
            class="input-field py-3"
            placeholder={m.login_username_placeholder()}
          />
        </div>

        <div>
          <label for="password" class="mb-1.5 block text-sm font-medium text-gray-700">
            {m.login_password()}
          </label>
          <input
            type="password"
            id="password"
            name="password"
            required
            autocomplete="current-password"
            class="input-field py-3"
            placeholder={m.login_password_placeholder()}
          />
        </div>

        <button type="submit" disabled={isLoading} class="btn-primary !mt-6 w-full py-3">
          {isLoading ? m.login_loading() : m.login_submit()}
        </button>
      </form>
    </div>
  </div>
</div>
