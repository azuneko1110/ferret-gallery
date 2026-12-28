<script lang="ts">
  import { resolve } from '$app/paths';
  import type { ArtworkNotification } from '$lib/types/notification';
  import * as m from '$lib/paraglide/messages';
  import { goto } from '$app/navigation';

  export let n: ArtworkNotification;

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
    goto(resolve(`/artwork/${n.illustration_id}${anchor}`));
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
        // The notifications page listens on window (<svelte:window on:deleted>).
        window.dispatchEvent(new CustomEvent('deleted', { detail: { id: n.id } }));
      }
    } catch {
      // non-critical
    }
  }
</script>

<div
  class="group relative flex items-start gap-3.5 rounded-2xl p-3.5 transition-colors {n.is_read
    ? 'hover:bg-gray-100/70'
    : 'bg-white shadow-soft ring-1 ring-gray-200/70 hover:ring-gray-300'}"
>
  {#if n.artwork_image_url}
    <img
      src={n.artwork_image_url}
      alt={n.artwork_title}
      class="h-12 w-12 flex-shrink-0 rounded-xl object-cover"
    />
  {:else}
    <div class="h-12 w-12 flex-shrink-0 rounded-xl bg-gray-200"></div>
  {/if}

  <button
    on:click={clickNotification}
    class="min-w-0 flex-1 text-left after:absolute after:inset-0 after:rounded-2xl"
  >
    <p class="text-sm leading-snug text-gray-900">
      <span class="font-medium">{n.actor_name}</span>
      <span class="text-gray-600">
        {#if n.type === 'comment'}
          {m.notifications_commented_on({ title: n.artwork_title })}
        {:else}
          {m.notifications_rated({ title: n.artwork_title })}
        {/if}
      </span>
    </p>

    {#if n.type === 'comment' && n.comment_preview}
      <p class="mt-1 line-clamp-2 text-[13px] text-gray-500">"{n.comment_preview}"</p>
    {/if}

    {#if n.type === 'rating' && n.rating_value}
      <p class="mt-1 text-sm tracking-wider text-amber-400">
        {'★'.repeat(n.rating_value)}<span class="text-gray-300"
          >{'★'.repeat(5 - n.rating_value)}</span
        >
      </p>
    {/if}

    <p class="mt-1 text-xs text-gray-400">{formatRelative(n.created_at)}</p>
  </button>

  <div class="relative z-10 flex flex-shrink-0 items-center gap-1 self-center">
    {#if !n.is_read}
      <span class="mr-1 h-2 w-2 rounded-full bg-accent-500" aria-hidden="true"></span>
    {/if}
    <button
      on:click={deleteNotification}
      class="btn-icon h-8 w-8 text-gray-400 hover:text-red-600 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
      title={m.notifications_delete()}
      aria-label={m.notifications_delete()}
    >
      <svg
        class="h-4 w-4"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        viewBox="0 0 24 24"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 002 2h8a2 2 0 002-2l1-12M9 7V4h6v3"
        />
      </svg>
    </button>
  </div>
</div>
