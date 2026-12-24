<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { afterNavigate } from '$app/navigation';
  import * as m from '$lib/paraglide/messages';
  import { locales, setLocale, getLocale } from '$lib/paraglide/runtime';
  import { theme } from '$lib/stores/theme';

  import ferretLogo from '../assets/ferret_logo.png';
  import NotificationBell from '$lib/components/NotificationBell.svelte';

  export let data;

  $: isLoggedIn = !!data?.user;
  $: isAdmin = data?.role === 'admin';
  $: displayName = data?.user?.username ?? '';
  $: initial = (displayName || '?').slice(0, 1).toUpperCase();

  $: links = [
    { href: '/gallery', label: m.nav_gallery(), show: true },
    { href: '/favorites', label: m.nav_favorites(), show: isLoggedIn },
    { href: '/upload', label: m.nav_upload(), show: isAdmin },
    { href: '/admin', label: m.nav_admin(), show: isAdmin },
  ].filter((l) => l.show);

  $: pathname = $page.url.pathname;
  function isActive(href: string, path: string) {
    // Artwork pages live under the gallery.
    if (href === '/gallery' && path.startsWith('/artwork')) return true;
    return path === href || path.startsWith(href + '/');
  }

  const localeShort: Record<string, string> = { en: 'EN', 'zh-CN': '中' };
  function localeName(lang: string) {
    return lang === 'en' ? m.language_en() : m.language_zh();
  }

  let openMenu: 'lang' | 'user' | 'mobile' | null = null;
  function toggleMenu(name: 'lang' | 'user' | 'mobile') {
    openMenu = openMenu === name ? null : name;
  }

  function switchLanguage(lang: string) {
    openMenu = null;
    if (lang !== getLocale()) setLocale(lang as 'en' | 'zh-CN');
  }

  function handleWindowClick(e: MouseEvent) {
    // composedPath() is captured at dispatch, so it still works when the clicked
    // node (e.g. a swapped icon) has already been removed from the DOM.
    const inside = e
      .composedPath()
      .some((el) => el instanceof HTMLElement && el.hasAttribute('data-menu-root'));
    if (openMenu && !inside) openMenu = null;
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') openMenu = null;
  }

  afterNavigate(() => (openMenu = null));
  onMount(() => theme.sync());
</script>

<svelte:window on:click={handleWindowClick} on:keydown={handleKeydown} />

<div class="flex min-h-screen flex-col bg-gray-50">
  <header class="sticky top-0 z-50 px-3 pt-3 sm:px-6 sm:pt-4">
    <nav
      class="mx-auto grid h-14 max-w-7xl grid-cols-[1fr_auto] items-center rounded-full border border-gray-200/70 bg-white/75 pl-2 pr-2 shadow-float backdrop-blur-xl backdrop-saturate-150 md:grid-cols-[1fr_auto_1fr]"
      aria-label="Main"
    >
      <!-- Brand -->
      <a href="/gallery" class="group flex items-center gap-2.5 justify-self-start rounded-full pr-3" aria-label="Ferret Gallery home">
        <img
          src={ferretLogo}
          alt=""
          class="h-10 w-10 rounded-full bg-gray-100 object-contain transition-transform duration-300 group-hover:rotate-[-6deg] group-hover:scale-105"
        />
        <span class="hidden text-[15px] font-semibold tracking-tight text-gray-900 sm:inline">
          Ferret<span class="text-gray-400">&thinsp;Gallery</span>
        </span>
      </a>

      <!-- Primary links (desktop) -->
      <div class="hidden items-center gap-0.5 rounded-full bg-gray-100/70 p-1 md:flex">
        {#each links as link (link.href)}
          {@const active = isActive(link.href, pathname)}
          <a
            href={link.href}
            aria-current={active ? 'page' : undefined}
            class="rounded-full px-4 py-1.5 text-sm transition-all duration-200 {active
              ? 'bg-white font-medium text-gray-900 shadow-soft'
              : 'text-gray-500 hover:text-gray-900'}"
          >
            {link.label}
          </a>
        {/each}
      </div>

      <!-- Actions -->
      <div class="flex items-center gap-1 justify-self-end">
        {#if isAdmin}
          <div class="hidden sm:block">
            <NotificationBell {isAdmin} initialUnreadCount={data?.unreadNotifications ?? 0} />
          </div>
        {/if}

        <!-- Language -->
        <div class="relative hidden sm:block" data-menu-root>
          <button
            type="button"
            on:click={() => toggleMenu('lang')}
            class="btn-icon w-auto gap-1 px-2.5 text-xs font-semibold"
            aria-label={m.nav_language()}
            aria-haspopup="menu"
            aria-expanded={openMenu === 'lang'}
          >
            <svg class="h-[18px] w-[18px]" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="9" />
              <path stroke-linecap="round" d="M3 12h18M12 3c2.5 2.7 3.75 5.7 3.75 9S14.5 18.3 12 21c-2.5-2.7-3.75-5.7-3.75-9S9.5 5.7 12 3z" />
            </svg>
            {localeShort[getLocale()] ?? getLocale()}
          </button>
          {#if openMenu === 'lang'}
            <div class="menu-panel" role="menu">
              {#each locales as lang}
                <button type="button" role="menuitem" class="menu-item justify-between" on:click={() => switchLanguage(lang)}>
                  {localeName(lang)}
                  {#if getLocale() === lang}
                    <svg class="h-4 w-4 text-accent-500" fill="none" stroke="currentColor" stroke-width="2.25" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  {/if}
                </button>
              {/each}
            </div>
          {/if}
        </div>

        <!-- Theme -->
        <button
          type="button"
          on:click={theme.toggle}
          class="btn-icon"
          aria-label={m.nav_theme_toggle()}
          title={m.nav_theme_toggle()}
        >
          {#if $theme === 'dark'}
            <svg class="h-[18px] w-[18px]" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="4" />
              <path stroke-linecap="round" d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4" />
            </svg>
          {:else}
            <svg class="h-[18px] w-[18px]" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M20.5 14.1A8.5 8.5 0 019.9 3.5a8.5 8.5 0 1010.6 10.6z" />
            </svg>
          {/if}
        </button>

        <!-- Account -->
        {#if isLoggedIn}
          <div class="relative hidden md:block" data-menu-root>
            <button
              type="button"
              on:click={() => toggleMenu('user')}
              class="ml-1 flex h-9 w-9 items-center justify-center rounded-full bg-gray-900 text-sm font-semibold text-white ring-2 ring-transparent transition-all duration-200 hover:ring-accent-300/60"
              aria-label={m.nav_account()}
              aria-haspopup="menu"
              aria-expanded={openMenu === 'user'}
            >
              {initial}
            </button>
            {#if openMenu === 'user'}
              <div class="menu-panel w-56" role="menu">
                <div class="px-3 pb-2 pt-1.5">
                  <p class="truncate text-sm font-medium text-gray-900">{displayName}</p>
                  {#if isAdmin}
                    <p class="mt-0.5 text-xs text-gray-500">{m.nav_admin()}</p>
                  {/if}
                </div>
                <div class="my-1 h-px bg-gray-100"></div>
                <form method="POST" action="/logout">
                  <button type="submit" role="menuitem" class="menu-item">
                    <svg class="h-4 w-4 text-gray-400" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M15 17l5-5-5-5M20 12H9M12 21H6a2 2 0 01-2-2V5a2 2 0 012-2h6" />
                    </svg>
                    {m.nav_logout()}
                  </button>
                </form>
              </div>
            {/if}
          </div>
        {:else}
          <a href="/login" class="btn-primary ml-1 hidden px-5 sm:inline-flex">
            {m.nav_login()}
          </a>
        {/if}

        <!-- Mobile menu -->
        <div class="relative md:hidden" data-menu-root>
          <button
            type="button"
            on:click={() => toggleMenu('mobile')}
            class="btn-icon"
            aria-label={m.nav_menu()}
            aria-haspopup="menu"
            aria-expanded={openMenu === 'mobile'}
          >
            {#if openMenu === 'mobile'}
              <svg class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
                <path stroke-linecap="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            {:else}
              <svg class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
                <path stroke-linecap="round" d="M4 8h16M4 16h16" />
              </svg>
            {/if}
          </button>

          {#if openMenu === 'mobile'}
            <div class="menu-panel -right-2 mt-3 w-[min(20rem,calc(100vw-1.5rem))] p-2" role="menu">
              {#each links as link (link.href)}
                {@const active = isActive(link.href, pathname)}
                <a
                  href={link.href}
                  role="menuitem"
                  aria-current={active ? 'page' : undefined}
                  class="menu-item py-2.5 text-[15px] {active ? 'bg-gray-100 font-medium text-gray-900' : ''}"
                >
                  {link.label}
                  {#if active}<span class="ml-auto h-1.5 w-1.5 rounded-full bg-accent-500"></span>{/if}
                </a>
              {/each}
              {#if isAdmin}
                <a href="/notifications" role="menuitem" class="menu-item py-2.5 text-[15px]">
                  {m.notifications_title()}
                  {#if (data?.unreadNotifications ?? 0) > 0}
                    <span class="ml-auto rounded-full bg-accent-500 px-1.5 text-[11px] font-semibold text-[#fff]">
                      {data.unreadNotifications}
                    </span>
                  {/if}
                </a>
              {/if}

              <div class="my-2 h-px bg-gray-100"></div>

              <div class="flex items-center gap-1 px-1">
                {#each locales as lang}
                  <button
                    type="button"
                    on:click={() => switchLanguage(lang)}
                    class="flex-1 rounded-xl px-3 py-2 text-sm transition-colors {getLocale() === lang
                      ? 'bg-gray-100 font-medium text-gray-900'
                      : 'text-gray-500 hover:text-gray-900'}"
                  >
                    {localeName(lang)}
                  </button>
                {/each}
              </div>

              <div class="my-2 h-px bg-gray-100"></div>

              {#if isLoggedIn}
                <div class="flex items-center gap-3 px-3 py-1.5">
                  <span class="flex h-8 w-8 items-center justify-center rounded-full bg-gray-900 text-xs font-semibold text-white">
                    {initial}
                  </span>
                  <span class="min-w-0 flex-1 truncate text-sm font-medium text-gray-900">{displayName}</span>
                  <form method="POST" action="/logout">
                    <button type="submit" class="btn-secondary px-3 py-1.5 text-xs">{m.nav_logout()}</button>
                  </form>
                </div>
              {:else}
                <a href="/login" class="btn-primary w-full py-2.5">{m.nav_login()}</a>
              {/if}
            </div>
          {/if}
        </div>
      </div>
    </nav>
  </header>

  <main class="flex-1">
    <slot />
  </main>

  <footer class="mt-auto border-t border-gray-200/70 py-10">
    <div
      class="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-sm text-gray-500 sm:flex-row sm:px-6 lg:px-8"
    >
      <div class="flex items-center gap-2">
        <img src={ferretLogo} alt="" class="h-6 w-6 rounded-full object-contain opacity-80" />
        <span class="font-medium text-gray-700">Ferret Gallery</span>
      </div>
      <p>{m.footer_text()}</p>
    </div>
  </footer>
</div>
