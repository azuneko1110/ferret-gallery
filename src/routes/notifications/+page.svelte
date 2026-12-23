<script lang="ts">
  import * as m from '$lib/paraglide/messages';
  import { enhance } from '$app/forms';
  import { browser } from '$app/environment';
  import NotificationCard from '$lib/components/NotificationCard.svelte';

  export let data;

  let clearError = '';
  let clearSuccess = false;

  $: totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));

  function isToday(ts: string): boolean {
    const d = new Date(ts);
    const now = new Date();
    return (
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate()
    );
  }

  function isYesterday(ts: string): boolean {
    const d = new Date(ts);
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    return (
      d.getFullYear() === yesterday.getFullYear() &&
      d.getMonth() === yesterday.getMonth() &&
      d.getDate() === yesterday.getDate()
    );
  }

  // Group notifications by Today / Yesterday / Earlier
  $: todayItems = data.notifications.filter((n) => isToday(n.created_at));
  $: yesterdayItems = data.notifications.filter((n) => isYesterday(n.created_at));
  $: earlierItems = data.notifications.filter(
    (n) => !isToday(n.created_at) && !isYesterday(n.created_at),
  );

  function handleClearRead() {
    clearError = '';
    clearSuccess = false;
    return async ({ result }: { result: any }) => {
      if (result.type === 'success') {
        clearSuccess = true;
        if (browser) window.location.reload();
      } else if (result.type === 'failure') {
        clearError = result.data?.error ?? m.notifications_clear_error();
      }
    };
  }

  function onCardDeleted(e: Event) {
    if (browser) window.location.reload();
  }
</script>

<svelte:head>
  <title>{m.notifications_title()} - Ferret Gallery</title>
</svelte:head>

<svelte:window on:deleted={onCardDeleted} />

<div class="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
  <div class="mb-6 flex items-center justify-between">
    <h1 class="text-3xl font-bold text-gray-900">{m.notifications_title()}</h1>
    <a
      href="/admin"
      class="text-sm font-medium text-gray-500 transition-colors hover:text-gray-700"
    >
      {m.nav_admin()}
    </a>
  </div>

  <!-- Filter tabs -->
  <div class="mb-6 flex items-center gap-4">
    <a
      href="/notifications"
      class="rounded-lg px-3 py-1.5 text-sm font-medium transition-colors {data.filter === 'all'
        ? 'bg-gray-900 text-white'
        : 'bg-gray-200 text-gray-700 hover:bg-gray-300'}"
    >
      {m.notifications_filter_all()}
    </a>
    <a
      href="/notifications?filter=unread"
      class="rounded-lg px-3 py-1.5 text-sm font-medium transition-colors {data.filter === 'unread'
        ? 'bg-gray-900 text-white'
        : 'bg-gray-200 text-gray-700 hover:bg-gray-300'}"
    >
      {m.notifications_filter_unread()}
      {#if data.unreadCount > 0}
        <span class="ml-1.5 inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-gray-900 px-1 text-[10px] font-semibold text-white">
          {data.unreadCount > 9 ? '9+' : data.unreadCount}
        </span>
      {/if}
    </a>

    <div class="flex-1"></div>

    <!-- Clear read notifications -->
    <form method="POST" action="?/clearRead" use:enhance={handleClearRead}>
      <button
        type="submit"
        class="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50"
      >
        {m.notifications_clear_read()}
      </button>
    </form>
  </div>

  {#if clearError}
    <div class="mb-4 rounded-lg border border-red-200 bg-red-50 p-3">
      <p class="text-sm text-red-700">{clearError}</p>
    </div>
  {/if}

  {#if data.notifications.length === 0}
    <div class="py-16 text-center">
      <p class="text-lg text-gray-400">{m.notifications_empty()}</p>
    </div>
  {:else}
    <!-- Today -->
    {#if todayItems.length > 0}
      <div class="mb-6">
        <h2 class="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-400">
          {m.notifications_today()}
        </h2>
        <div class="space-y-2">
          {#each todayItems as n (n.id)}
            <NotificationCard {n} />
          {/each}
        </div>
      </div>
    {/if}

    <!-- Yesterday -->
    {#if yesterdayItems.length > 0}
      <div class="mb-6">
        <h2 class="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-400">
          {m.notifications_yesterday()}
        </h2>
        <div class="space-y-2">
          {#each yesterdayItems as n (n.id)}
            <NotificationCard {n} />
          {/each}
        </div>
      </div>
    {/if}

    <!-- Earlier -->
    {#if earlierItems.length > 0}
      <div class="mb-6">
        <h2 class="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-400">
          {m.notifications_earlier()}
        </h2>
        <div class="space-y-2">
          {#each earlierItems as n (n.id)}
            <NotificationCard {n} />
          {/each}
        </div>
      </div>
    {/if}

    <!-- Pagination -->
    {#if totalPages > 1}
      <div class="flex items-center justify-center gap-2 pt-4">
        {#if data.page > 1}
          <a
            href="/notifications?filter={data.filter}&page={data.page - 1}"
            class="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50"
          >
            ← {m.notifications_prev()}
          </a>
        {/if}
        <span class="text-sm text-gray-400">{data.page} / {totalPages}</span>
        {#if data.page < totalPages}
          <a
            href="/notifications?filter={data.filter}&page={data.page + 1}"
            class="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50"
          >
            {m.notifications_next()} →
          </a>
        {/if}
      </div>
    {/if}
  {/if}
</div>
