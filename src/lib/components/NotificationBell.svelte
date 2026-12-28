<script lang="ts">
  import { resolve } from '$app/paths';
  import { onMount, onDestroy } from 'svelte';
  import { browser } from '$app/environment';
  import { goto } from '$app/navigation';
  import type { ArtworkNotification } from '$lib/types/notification';
  import * as m from '$lib/paraglide/messages';

  export let isAdmin = false;
  export let initialUnreadCount = 0;

  let unreadCount = initialUnreadCount;
  let dropdownOpen = false;
  let notifications: ArtworkNotification[] = [];
  let isLoading = false;
  let pollTimer: ReturnType<typeof setInterval> | null = null;

  function formatRelative(ts: string): string {
    const now = Date.now();
    const then = new Date(ts).getTime();
    const diffMin = Math.floor((now - then) / 60000);
    const diffHr = Math.floor(diffMin / 60);
    const diffDay = Math.floor(diffHr / 24);

    if (diffMin < 1) return m.comments_just_now();
    if (diffMin < 60) return m.comments_minutes_ago({ count: diffMin });
    if (diffHr < 24) return m.comments_hours_ago({ count: diffHr });
    if (diffDay === 1) return m.notifications_yesterday();
    if (diffDay < 30) return m.comments_days_ago({ count: diffDay });

    const d = new Date(ts);
    return m.comments_date_format({
      month: String(d.getMonth() + 1).padStart(2, '0'),
      day: String(d.getDate()).padStart(2, '0'),
      year: String(d.getFullYear()),
    });
  }

  function badgeText(count: number): string {
    if (count <= 0) return '';
    if (count > 9) return '9+';
    return String(count);
  }

  async function fetchUnreadCount() {
    try {
      const res = await fetch('/api/notifications?count=true');
      if (res.ok) {
        const body = await res.json();
        unreadCount = body?.unreadCount ?? 0;
      }
    } catch {
      // non-critical
    }
  }

  async function fetchRecent() {
    isLoading = true;
    try {
      const res = await fetch('/api/notifications?limit=8');
      if (res.ok) {
        const body = await res.json();
        notifications = body?.notifications ?? [];
        unreadCount = body?.unreadCount ?? 0;
      }
    } catch {
      // non-critical
    } finally {
      isLoading = false;
    }
  }

  function toggleDropdown() {
    if (!dropdownOpen) {
      fetchRecent();
    }
    dropdownOpen = !dropdownOpen;
  }

  function closeDropdown() {
    dropdownOpen = false;
  }

  async function markAllRead() {
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markAll: true }),
      });
      if (res.ok) {
        notifications = notifications.map((n) => ({ ...n, is_read: true }));
        unreadCount = 0;
      }
    } catch {
      // non-critical
    }
  }

  async function clickNotification(n: ArtworkNotification) {
    // Mark as read locally and server-side
    notifications = notifications.map((item) =>
      item.id === n.id ? { ...item, is_read: true } : item
    );
    if (!n.is_read) {
      unreadCount = Math.max(0, unreadCount - 1);
      fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notificationId: n.id }),
      }).catch(() => {});
    }
    closeDropdown();

    // Navigate to the artwork page, with anchor for comment/rating section
    const anchor = n.type === 'comment' ? '#comments' : '#rating';
    goto(resolve(`/artwork/${n.illustration_id}${anchor}`));
  }

  function handleClickOutside(e: MouseEvent) {
    if (!dropdownOpen) return;
    const target = e.target as HTMLElement;
    if (target.closest('#notification-bell-container')) return;
    closeDropdown();
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') closeDropdown();
  }

  onMount(() => {
    if (browser && isAdmin) {
      document.addEventListener('click', handleClickOutside);
      document.addEventListener('keydown', handleKeydown);
      // Poll for new notifications every 30 seconds
      pollTimer = setInterval(fetchUnreadCount, 30000);
    }
  });

  onDestroy(() => {
    if (browser) {
      document.removeEventListener('click', handleClickOutside);
      document.removeEventListener('keydown', handleKeydown);
      if (pollTimer) clearInterval(pollTimer);
    }
  });
</script>

{#if isAdmin}
  <div id="notification-bell-container" class="relative">
    <button
      on:click={toggleDropdown}
      class="relative inline-flex h-9 w-9 items-center justify-center rounded-full text-gray-500 transition-colors duration-200 hover:bg-gray-100 hover:text-gray-900"
      aria-label={m.notifications_title()}
    >
      <svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
        />
      </svg>
      {#if unreadCount > 0}
        <span
          class="absolute -right-0.5 -top-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-accent-500 px-1 text-[10px] font-semibold text-[#fff] ring-2 ring-white"
        >
          {badgeText(unreadCount)}
        </span>
      {/if}
    </button>

    {#if dropdownOpen}
      <div
        class="absolute right-0 top-full z-[60] mt-2 w-80 overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-float"
      >
        <!-- Header -->
        <div class="flex items-center justify-between border-b border-gray-100 px-4 py-3">
          <span class="text-sm font-semibold text-gray-900">{m.notifications_title()}</span>
          {#if unreadCount > 0}
            <button
              on:click={markAllRead}
              class="text-xs font-medium text-gray-600 transition-colors duration-200 hover:text-gray-900"
            >
              {m.notifications_mark_all_read()}
            </button>
          {/if}
        </div>

        <!-- List -->
        <div class="max-h-96 overflow-y-auto">
          {#if isLoading}
            <div class="px-4 py-8 text-center text-sm text-gray-400">
              {m.notifications_loading()}
            </div>
          {:else if notifications.length === 0}
            <div class="px-4 py-8 text-center text-sm text-gray-400">
              {m.notifications_empty()}
            </div>
          {:else}
            {#each notifications as n (n.id)}
              <button
                on:click={() => clickNotification(n)}
                class="flex w-full items-start gap-3 border-b border-gray-50 px-4 py-3 text-left transition-colors hover:bg-gray-50 {n.is_read
                  ? ''
                  : 'bg-gray-50'}"
              >
                <!-- Thumbnail -->
                {#if n.artwork_image_url}
                  <img
                    src={n.artwork_image_url}
                    alt={n.artwork_title}
                    class="h-10 w-10 flex-shrink-0 rounded-lg object-cover"
                  />
                {:else}
                  <div class="h-10 w-10 flex-shrink-0 rounded-lg bg-gray-200"></div>
                {/if}

                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm text-gray-900">
                    <span class="font-medium">{n.actor_name}</span>
                    {#if n.type === 'comment'}
                      {m.notifications_commented_on({ title: n.artwork_title })}
                    {:else}
                      {m.notifications_rated({ title: n.artwork_title })}
                    {/if}
                  </p>

                  {#if n.type === 'comment' && n.comment_preview}
                    <p class="mt-0.5 truncate text-xs text-gray-500">"{n.comment_preview}"</p>
                  {/if}

                  {#if n.type === 'rating' && n.rating_value}
                    <p class="mt-0.5 text-xs text-gray-500">
                      {'★'.repeat(n.rating_value)}{'☆'.repeat(5 - n.rating_value)}
                    </p>
                  {/if}

                  <p class="mt-0.5 text-xs text-gray-400">{formatRelative(n.created_at)}</p>
                </div>

                {#if !n.is_read}
                  <span class="mt-1.5 h-2 w-2 flex-shrink-0 rounded-full bg-accent-500"></span>
                {/if}
              </button>
            {/each}
          {/if}
        </div>

        <!-- Footer -->
        <div class="border-t border-gray-100 px-4 py-2">
          <a
            href={resolve('/notifications')}
            on:click={closeDropdown}
            class="block py-1 text-center text-xs font-medium text-gray-500 transition-colors hover:text-gray-700"
          >
            {m.notifications_view_all()}
          </a>
        </div>
      </div>
    {/if}
  </div>
{/if}
