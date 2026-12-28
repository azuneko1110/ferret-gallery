<script lang="ts">
  import { resolve } from '$app/paths';
  import * as m from '$lib/paraglide/messages';
  import type { ActionResult } from '@sveltejs/kit';
  import { enhance } from '$app/forms';
  import { browser } from '$app/environment';
  import { onMount } from 'svelte';
  import NotificationCard from '$lib/components/NotificationCard.svelte';

  export let data;

  let clearError = '';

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
    (n) => !isToday(n.created_at) && !isYesterday(n.created_at)
  );

  function handleClearRead() {
    clearError = '';
    return async ({
      result,
    }: {
      result: ActionResult<Record<string, unknown>, { error?: string }>;
    }) => {
      if (result.type === 'success') {
        if (browser) window.location.reload();
      } else if (result.type === 'failure') {
        clearError = result.data?.error ?? m.notifications_clear_error();
      }
    };
  }

  function onCardDeleted() {
    if (browser) window.location.reload();
  }

  // NotificationCard dispatches a `deleted` CustomEvent on window.
  onMount(() => {
    window.addEventListener('deleted', onCardDeleted);
    return () => window.removeEventListener('deleted', onCardDeleted);
  });
</script>

<svelte:head>
  <title>{m.notifications_title()} - Ferret Gallery</title>
</svelte:head>

<section class="mx-auto max-w-2xl px-4 pb-16 pt-10 sm:px-6 sm:pt-14">
  <div class="mb-8 flex items-end justify-between gap-4">
    <div>
      <h1 class="text-4xl font-semibold tracking-tight text-gray-900 sm:text-5xl">
        {m.notifications_title()}
      </h1>
      {#if data.unreadCount > 0}
        <p class="mt-3 text-[15px] text-gray-500">
          <span class="mr-1.5 inline-block h-2 w-2 rounded-full bg-accent-500 align-middle"></span>
          {m.notifications_filter_unread()} · <span class="tabular-nums">{data.unreadCount}</span>
        </p>
      {/if}
    </div>
    <a href={resolve('/admin')} class="btn-secondary shrink-0">{m.nav_admin()}</a>
  </div>

  <div class="mb-6 flex items-center gap-2">
    <div class="flex items-center gap-0.5 rounded-full bg-gray-100 p-1">
      <a
        href={resolve('/notifications')}
        aria-current={data.filter === 'all' ? 'page' : undefined}
        class="rounded-full px-4 py-1.5 text-sm transition-all {data.filter === 'all'
          ? 'bg-white font-medium text-gray-900 shadow-soft'
          : 'text-gray-500 hover:text-gray-900'}"
      >
        {m.notifications_filter_all()}
      </a>
      <a
        href={resolve('/notifications?filter=unread')}
        aria-current={data.filter === 'unread' ? 'page' : undefined}
        class="inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm transition-all {data.filter ===
        'unread'
          ? 'bg-white font-medium text-gray-900 shadow-soft'
          : 'text-gray-500 hover:text-gray-900'}"
      >
        {m.notifications_filter_unread()}
        {#if data.unreadCount > 0}
          <span
            class="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent-500 px-1 text-[11px] font-semibold tabular-nums text-[#fff]"
          >
            {data.unreadCount > 9 ? '9+' : data.unreadCount}
          </span>
        {/if}
      </a>
    </div>

    <div class="flex-1"></div>

    <form method="POST" action="?/clearRead" use:enhance={handleClearRead}>
      <button type="submit" class="btn-secondary px-3.5 py-1.5 text-[13px]">
        {m.notifications_clear_read()}
      </button>
    </form>
  </div>

  {#if clearError}
    <div class="mb-4 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
      {clearError}
    </div>
  {/if}

  {#if data.notifications.length === 0}
    <div class="flex flex-col items-center py-20 text-center">
      <div
        class="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-gray-100 text-gray-400"
      >
        <svg
          class="h-6 w-6"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          viewBox="0 0 24 24"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 10-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
          />
        </svg>
      </div>
      <p class="text-gray-500">{m.notifications_empty()}</p>
    </div>
  {:else}
    {#each [{ label: m.notifications_today(), items: todayItems }, { label: m.notifications_yesterday(), items: yesterdayItems }, { label: m.notifications_earlier(), items: earlierItems }] as group (group.label)}
      {#if group.items.length > 0}
        <section class="mb-8">
          <h2 class="mb-2 px-1 text-xs font-medium uppercase tracking-wider text-gray-400">
            {group.label}
          </h2>
          <div class="space-y-1.5">
            {#each group.items as n (n.id)}
              <NotificationCard {n} />
            {/each}
          </div>
        </section>
      {/if}
    {/each}

    {#if totalPages > 1}
      <nav class="flex items-center justify-center gap-3 pt-2">
        {#if data.page > 1}
          <a
            href={resolve(`/notifications?filter=${data.filter}&page=${data.page - 1}`)}
            class="btn-secondary px-3.5 py-1.5 text-[13px]"
          >
            ← {m.notifications_prev()}
          </a>
        {/if}
        <span class="text-sm tabular-nums text-gray-400">{data.page} / {totalPages}</span>
        {#if data.page < totalPages}
          <a
            href={resolve(`/notifications?filter=${data.filter}&page=${data.page + 1}`)}
            class="btn-secondary px-3.5 py-1.5 text-[13px]"
          >
            {m.notifications_next()} →
          </a>
        {/if}
      </nav>
    {/if}
  {/if}
</section>
