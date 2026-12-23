<script lang="ts">
  import * as m from '$lib/paraglide/messages';
  import { goto } from '$app/navigation';

  export let n: any;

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

  function clickNotification() {
    if (!n.is_read) {
      fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notificationId: n.id }),
      }).catch(() => {});
    }
    const anchor = n.type === 'comment' ? '#comments' : '#rating';
    goto(`/artwork/${n.illustration_id}${anchor}`);
  }

  async function deleteNotification(e: Event) {
    e.stopPropagation();
    try {
      const res = await fetch('/api/notifications', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notificationId: n.id }),
      });
      if (res.ok) {
        const evt = new CustomEvent('deleted', { detail: { id: n.id } });
        document.dispatchEvent(evt);
      }
    } catch {
      // non-critical
    }
  }
</script>

<div
  class="group flex items-start gap-3 rounded-xl border border-gray-200 bg-white p-4 transition-colors hover:border-gray-300 {n.is_read
    ? ''
    : 'border-gray-300 bg-gray-50'}"
>
  <!-- Thumbnail -->
  {#if n.artwork_image_url}
    <img
      src={n.artwork_image_url}
      alt={n.artwork_title}
      class="h-12 w-12 flex-shrink-0 rounded-lg object-cover"
    />
  {:else}
    <div class="h-12 w-12 flex-shrink-0 rounded-lg bg-gray-200"></div>
  {/if}

  <button
    on:click={clickNotification}
    class="min-w-0 flex-1 text-left"
  >
    <p class="text-sm text-gray-900">
      <span class="font-medium">{n.actor_name}</span>
      {#if n.type === 'comment'}
        {m.notifications_commented_on({ title: n.artwork_title })}
      {:else}
        {m.notifications_rated({ title: n.artwork_title })}
      {/if}
    </p>

    {#if n.type === 'comment' && n.comment_preview}
      <p class="mt-1 line-clamp-2 text-xs text-gray-500">"{n.comment_preview}"</p>
    {/if}

    {#if n.type === 'rating' && n.rating_value}
      <p class="mt-1 text-sm text-gray-500">
        {'★'.repeat(n.rating_value)}{'☆'.repeat(5 - n.rating_value)}
      </p>
    {/if}

    <p class="mt-1 text-xs text-gray-400">{formatRelative(n.created_at)}</p>
  </button>

  <div class="flex flex-shrink-0 items-center gap-2">
    {#if !n.is_read}
      <span class="h-2 w-2 rounded-full bg-gray-900"></span>
    {/if}
    <button
      on:click={deleteNotification}
      class="text-gray-300 opacity-0 transition-all hover:text-gray-900 group-hover:opacity-100"
      title={m.notifications_delete()}
    >
      <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
        />
      </svg>
    </button>
  </div>
</div>
