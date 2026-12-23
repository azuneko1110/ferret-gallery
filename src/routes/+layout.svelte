<script lang="ts">
  import '../app.css';
  import * as m from '$lib/paraglide/messages';
  import { locales, setLocale, getLocale } from '$lib/paraglide/runtime';

  import ferretLogo from '../assets/ferret_logo.png';
  import NotificationBell from '$lib/components/NotificationBell.svelte';

  export let data;

  $: isLoggedIn = !!data?.user;
  $: isAdmin = data?.role === 'admin';
  $: displayName = data?.user?.username ?? '';

  function switchLanguage(lang: string) {
    setLocale(lang as 'en' | 'zh-CN');
  }

  let mobileMenuOpen = false;
</script>

<div class="flex min-h-screen flex-col bg-gray-50">
  <nav
    class="sticky top-0 z-50 border-b border-gray-200 bg-white/90 backdrop-blur-md"
  >
    <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div class="flex h-16 items-center justify-between">
        <div class="flex items-center gap-8">
          <a href="/" class="group flex items-center" aria-label="Ferret Gallery home">
            <img
              src={ferretLogo}
              alt="Ferret Gallery"
              class="h-14 w-14 object-contain transition-transform duration-300 group-hover:scale-105"
            />
          </a>

          <div class="hidden items-center gap-1 md:flex">
            <a
              href="/"
              class="rounded-md px-3.5 py-2 text-sm text-gray-600 transition-colors duration-200 hover:text-gray-900"
            >
              {m.nav_home()}
            </a>
            <a
              href="/gallery"
              class="rounded-md px-3.5 py-2 text-sm text-gray-600 transition-colors duration-200 hover:text-gray-900"
            >
              {m.nav_gallery()}
            </a>
            {#if isLoggedIn}
              <a
                href="/favorites"
                class="rounded-md px-3.5 py-2 text-sm text-gray-600 transition-colors duration-200 hover:text-gray-900"
              >
                {m.nav_favorites()}
              </a>
            {/if}
            {#if isAdmin}
              <a
                href="/upload"
                class="rounded-md px-3.5 py-2 text-sm text-gray-600 transition-colors duration-200 hover:text-gray-900"
              >
                {m.nav_upload()}
              </a>
              <a
                href="/admin"
                class="rounded-md px-3.5 py-2 text-sm text-gray-600 transition-colors duration-200 hover:text-gray-900"
              >
                {m.nav_admin()}
              </a>
            {/if}
          </div>
        </div>

        <div class="flex items-center gap-3">
          {#if isAdmin}
            <NotificationBell {isAdmin} initialUnreadCount={data?.unreadNotifications ?? 0} />
          {/if}
          <div class="relative hidden sm:block">
            <select
              on:change={(e) => switchLanguage(e.currentTarget.value)}
              class="input-field w-auto cursor-pointer appearance-none py-2 pl-3 pr-8 text-sm font-medium"
            >
              {#each locales as lang}
                <option value={lang} selected={getLocale() === lang}>
                  {lang === 'en' ? m.language_en() : m.language_zh()}
                </option>
              {/each}
            </select>
            <svg
              class="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 20 20"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M19 9l-7 7-7-7"
              />
            </svg>
          </div>

          {#if isLoggedIn}
            <span class="hidden text-sm text-gray-600 sm:inline">{displayName}</span>
            <form method="POST" action="/logout" class="inline">
              <button
                type="submit"
                class="btn-secondary"
              >
                {m.nav_logout()}
              </button>
            </form>
          {:else}
            <a
              href="/login"
              class="btn-primary"
            >
              {m.nav_login()}
            </a>
          {/if}

          <button
            on:click={() => (mobileMenuOpen = !mobileMenuOpen)}
            class="btn-icon md:hidden"
            aria-label="Toggle menu"
            aria-expanded={mobileMenuOpen}
          >
            {#if mobileMenuOpen}
              <svg class="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            {:else}
              <svg class="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M4 6h16M4 12h16M4 18h16"
                />
              </svg>
            {/if}
          </button>
        </div>
      </div>
    </div>

    {#if mobileMenuOpen}
      <div class="border-t border-gray-200 bg-white md:hidden">
        <div class="space-y-1 px-4 py-3">
          <a
            href="/"
            on:click={() => (mobileMenuOpen = false)}
            class="block rounded-md px-4 py-2.5 text-sm text-gray-600 transition-colors duration-200 hover:bg-gray-100 hover:text-gray-900"
          >
            {m.nav_home()}
          </a>
          <a
            href="/gallery"
            on:click={() => (mobileMenuOpen = false)}
            class="block rounded-md px-4 py-2.5 text-sm text-gray-600 transition-colors duration-200 hover:bg-gray-100 hover:text-gray-900"
          >
            {m.nav_gallery()}
          </a>
          {#if isLoggedIn}
            <a
              href="/favorites"
              on:click={() => (mobileMenuOpen = false)}
              class="block rounded-md px-4 py-2.5 text-sm text-gray-600 transition-colors duration-200 hover:bg-gray-100 hover:text-gray-900"
            >
              {m.nav_favorites()}
            </a>
          {/if}
          {#if isAdmin}
            <a
              href="/upload"
              on:click={() => (mobileMenuOpen = false)}
              class="block rounded-md px-4 py-2.5 text-sm text-gray-600 transition-colors duration-200 hover:bg-gray-100 hover:text-gray-900"
            >
              {m.nav_upload()}
            </a>
            <a
              href="/admin"
              on:click={() => (mobileMenuOpen = false)}
              class="block rounded-md px-4 py-2.5 text-sm text-gray-600 transition-colors duration-200 hover:bg-gray-100 hover:text-gray-900"
            >
              {m.nav_admin()}
            </a>
            <a
              href="/notifications"
              on:click={() => (mobileMenuOpen = false)}
              class="block rounded-md px-4 py-2.5 text-sm text-gray-600 transition-colors duration-200 hover:bg-gray-100 hover:text-gray-900"
            >
              {m.notifications_title()}
            </a>
          {/if}

          <div class="border-t border-gray-100 pt-3">
            <div class="flex items-center gap-3">
              <div class="relative">
                <select
                  on:change={(e) => switchLanguage(e.currentTarget.value)}
                  class="input-field w-auto cursor-pointer appearance-none py-2 pl-3 pr-8 text-sm font-medium"
                >
                  {#each locales as lang}
                    <option value={lang} selected={getLocale() === lang}>
                      {lang === 'en' ? m.language_en() : m.language_zh()}
                    </option>
                  {/each}
                </select>
                <svg
                  class="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M19 9l-7 7-7-7"
                  />
                </svg>
              </div>
              {#if isLoggedIn}
                <span class="text-sm text-gray-600">{displayName}</span>
              {/if}
            </div>
          </div>
        </div>
      </div>
    {/if}
  </nav>

  <main class="flex-1">
    <slot />
  </main>

  <footer class="relative z-10 mt-auto border-t border-gray-200 bg-white py-8 transition-colors">
    <div class="mx-auto max-w-7xl px-4 text-center sm:px-6 lg:px-8">
      <p class="text-sm text-gray-700">
        {m.footer_text()}
      </p>
    </div>
  </footer>
</div>
