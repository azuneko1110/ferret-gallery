<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { browser } from '$app/environment';
  import { goto } from '$app/navigation';
  import { favorites } from '$lib/stores/favorites';
  import { getVisitorId } from '$lib/stores/visitorId';
  import Tag from '$lib/components/Tag.svelte';
  import StarRating from '$lib/components/StarRating.svelte';
  import ProgressiveImage from '$lib/components/ProgressiveImage.svelte';
  import { previewUrl, thumbnailUrl } from '$lib/utils/imageUrl';
  import * as m from '$lib/paraglide/messages';

  export let data;

  interface Comment {
    id: string;
    user_id: string | null;
    content: string;
    created_at: string;
    updated_at: string;
    author_username: string;
  }

  let comments: Comment[] = data.comments ?? [];
  let commentText = '';
  let isPosting = false;
  let postError = '';
  let editingId: string | null = null;
  let editText = '';
  let isEditing = false;
  let editError = '';
  let shareCopied = false;

  $: isLoggedIn = !!data.user;
  $: isFavorited = $favorites.includes(data.artwork.id);
  $: favCount = data.favoriteCount;
  $: ratingAverage = data.ratingAverage;
  $: ratingCount = data.ratingCount;
  $: userRating = data.userRating;
  let isSubmittingRating = false;
  let ratingError = '';

  function getInitials(username: string): string {
    if (!username || username === 'Anonymous') return 'An';
    return username.slice(0, 2).toUpperCase();
  }

  function formatRelative(ts: string): string {
    const now = Date.now();
    const then = new Date(ts).getTime();
    const diffMs = now - then;
    const diffMin = Math.floor(diffMs / 60000);
    const diffHr = Math.floor(diffMs / 3600000);
    const diffDay = Math.floor(diffMs / 86400000);

    if (diffMin < 1) return m.comments_just_now();
    if (diffMin < 60) return m.comments_minutes_ago({ count: diffMin });
    if (diffHr < 24) return m.comments_hours_ago({ count: diffHr });
    if (diffDay < 30) return m.comments_days_ago({ count: diffDay });

    const d = new Date(ts);
    return m.comments_date_format({
      month: String(d.getMonth() + 1).padStart(2, '0'),
      day: String(d.getDate()).padStart(2, '0'),
      year: String(d.getFullYear()),
    });
  }

  function handleKeydown(e: KeyboardEvent) {
    const target = e.target as HTMLElement;
    if (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT') return;
    if (e.key === 'ArrowLeft' && data.prevId) {
      goto(`/artwork/${data.prevId}`);
    }
    if (e.key === 'ArrowRight' && data.nextId) {
      goto(`/artwork/${data.nextId}`);
    }
  }

  onMount(async () => {
    if (isLoggedIn) {
      await favorites.init();
    }
    window.addEventListener('keydown', handleKeydown);
  });

  onDestroy(() => {
    if (browser) {
      window.removeEventListener('keydown', handleKeydown);
    }
  });

  async function toggleFavorite(e: Event) {
    e.stopPropagation();
    if (!isLoggedIn) return;
    const wasFav = isFavorited;
    await favorites.toggle(data.artwork.id);
    favCount = wasFav ? favCount - 1 : favCount + 1;
  }

  async function submitRating(event: { rating: number }) {
    if (isSubmittingRating) return;
    isSubmittingRating = true;
    ratingError = '';

    try {
      const payload: { illustrationId: string; rating: number; visitorId?: string } = {
        illustrationId: data.artwork.id,
        rating: event.rating,
      };
      if (!isLoggedIn) {
        payload.visitorId = getVisitorId();
      }

      const res = await fetch('/api/ratings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        ratingError = body?.message || m.rating_error();
        return;
      }

      const body = await res.json();
      userRating = body.rating;
      ratingAverage = body.aggregate.average;
      ratingCount = body.aggregate.count;
    } catch {
      ratingError = m.rating_error();
    } finally {
      isSubmittingRating = false;
    }
  }

  async function shareLink() {
    const url = `${window.location.origin}/artwork/${data.artwork.id}`;
    if (navigator.share) {
      try {
        await navigator.share({ url, title: data.artwork.title });
      } catch {
        // user cancelled — no action needed
      }
    } else {
      try {
        await navigator.clipboard.writeText(url);
        shareCopied = true;
        setTimeout(() => (shareCopied = false), 2000);
      } catch {
        // fallback: select and copy
        const input = document.createElement('input');
        input.value = url;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
        shareCopied = true;
        setTimeout(() => (shareCopied = false), 2000);
      }
    }
  }

  async function postComment() {
    const trimmed = commentText.trim();
    if (trimmed.length === 0) {
      postError = m.comments_empty_error();
      return;
    }
    if (trimmed.length > 2000) {
      postError = m.comments_too_long();
      return;
    }

    isPosting = true;
    postError = '';

    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          illustrationId: data.artwork.id,
          content: trimmed,
        }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        postError = body?.message || m.comments_post_error();
        return;
      }

      const { comment } = await res.json();
      comments = [...comments, comment];
      commentText = '';
    } catch {
      postError = m.comments_post_error();
    } finally {
      isPosting = false;
    }
  }

  function startEdit(comment: Comment) {
    editingId = comment.id;
    editText = comment.content;
    editError = '';
  }

  function cancelEdit() {
    editingId = null;
    editText = '';
    editError = '';
  }

  async function saveEdit(commentId: string) {
    const trimmed = editText.trim();
    if (trimmed.length === 0) {
      editError = m.comments_empty_error();
      return;
    }
    if (trimmed.length > 2000) {
      editError = m.comments_too_long();
      return;
    }

    isEditing = true;
    editError = '';

    try {
      const res = await fetch('/api/comments', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ commentId, content: trimmed }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        editError = body?.message || m.comments_edit_error();
        return;
      }

      const { comment } = await res.json();
      comments = comments.map((c) =>
        c.id === commentId
          ? { ...c, content: comment.content, updated_at: comment.updated_at }
          : c,
      );
      editingId = null;
      editText = '';
    } catch {
      editError = m.comments_edit_error();
    } finally {
      isEditing = false;
    }
  }

  async function deleteComment(commentId: string) {
    if (!confirm(m.comments_delete_confirm())) return;

    try {
      const res = await fetch('/api/comments', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ commentId }),
      });

      if (!res.ok) {
        alert(m.comments_delete_error());
        return;
      }

      comments = comments.filter((c) => c.id !== commentId);
    } catch {
      alert(m.comments_delete_error());
    }
  }

  $: canEdit = (comment: Comment) =>
    isLoggedIn && comment.user_id !== null && (data.user?.id === comment.user_id || data.role === 'admin');
</script>

<svelte:head>
  <title>{data.artwork.title} - Ferret Gallery</title>
</svelte:head>

<div class="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
  <!-- Back link -->
  <a
    href="/gallery"
    class="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 transition-colors hover:text-gray-700"
  >
    <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
    </svg>
    {m.artwork_back_to_gallery()}
  </a>

  <!-- Desktop: two-column layout -->
  <div class="hidden gap-8 lg:grid lg:grid-cols-[1fr_380px]">
    <!-- LEFT: Artwork display -->
    <div class="relative">
      <div class="sticky top-20 overflow-hidden rounded-2xl border border-gray-200 bg-gray-50">
        <ProgressiveImage
          previewSrc={data.artwork.preview_url ?? previewUrl(data.artwork.image_url)}
          fullSrc={data.artwork.image_url}
          placeholderSrc={thumbnailUrl(data.artwork.image_url)}
          alt={data.artwork.title}
          loadingLabel={m.image_loading()}
          errorLabel={m.image_error()}
          retryLabel={m.image_retry()}
          className="max-h-[80vh]"
        />
      </div>

      <!-- Navigation arrows -->
      {#if data.prevId}
        <a
          href="/artwork/{data.prevId}"
          class="absolute left-2 top-1/2 z-10 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-gray-200 bg-white transition-colors duration-200 hover:bg-gray-100 active:scale-95"
          aria-label={m.artwork_previous()}
        >
          <svg class="h-6 w-6 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M15 19l-7-7 7-7" />
          </svg>
        </a>
      {/if}
      {#if data.nextId}
        <a
          href="/artwork/{data.nextId}"
          class="absolute right-2 top-1/2 z-10 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-gray-200 bg-white transition-colors duration-200 hover:bg-gray-100 active:scale-95"
          aria-label={m.artwork_next()}
        >
          <svg class="h-6 w-6 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
          </svg>
        </a>
      {/if}
    </div>

    <!-- RIGHT: Info + Comments (scrollable) -->
    <div class="max-h-[calc(100vh-6rem)] overflow-y-auto pr-1">
      <!-- Title + actions -->
      <div class="mb-6">
        <h1 class="mb-3 text-2xl font-bold text-gray-900">{data.artwork.title}</h1>

        <div class="flex items-center gap-3">
          <button
            on:click={toggleFavorite}
            class="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 hover:bg-gray-50 {isFavorited ? 'border-gray-900 text-gray-900 hover:bg-gray-50' : ''}"
          >
            {#if isFavorited}
              <svg class="h-5 w-5 fill-current text-accent-500" viewBox="0 0 20 20">
                <path d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" />
              </svg>
            {:else}
              <svg class="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 20 20">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" />
              </svg>
            {/if}
            {favCount}
          </button>

          <button
            on:click={shareLink}
            class="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 hover:bg-gray-50"
          >
            {#if shareCopied}
              <svg class="h-5 w-5 text-gray-900" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
              </svg>
              {m.artwork_share_copied()}
            {:else}
              <svg class="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.717 2.949a3 3 0 00-4.243 0L1.121 6.302A3 3 0 000 8.424V18a3 3 0 003 3h12a3 3 0 003-3V8.424a3 3 0 00-1.121-2.122l-3.353-3.353a3 3 0 00-4.243 0L8.717 2.949zM6 12a2 2 0 11-4 0 2 2 0 014 0zm1.5 6a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z" />
              </svg>
              {m.artwork_share()}
            {/if}
          </button>
        </div>
      </div>

      <!-- Rating section -->
      <div id="rating" class="mb-6 rounded-lg border border-gray-200 bg-white p-4">
        <div class="mb-2 flex items-center justify-between">
          <span class="text-sm font-semibold text-gray-900">{m.rating_title()}</span>
          {#if userRating}
            <span class="text-xs text-gray-500">{m.rating_your_rating()}: {userRating}/5</span>
          {/if}
        </div>
        <StarRating
          interactive={true}
          {userRating}
          disabled={isSubmittingRating}
          on:select={(e) => submitRating(e.detail)}
        />
        {#if ratingCount > 0}
          <div class="mt-2">
            <StarRating average={ratingAverage} count={ratingCount} />
          </div>
        {/if}
        {#if isSubmittingRating}
          <p class="mt-2 text-xs text-gray-500">{m.rating_submitting()}</p>
        {/if}
        {#if ratingError}
          <p class="mt-2 text-xs text-red-500">{ratingError}</p>
        {/if}
      </div>

      <!-- Tags -->
      <div class="mb-6 flex flex-wrap gap-2">
        {#each data.artwork.tags as tag}
          <Tag {tag} />
        {/each}
      </div>

      <!-- Comments section -->
      <div id="comments" class="border-t border-gray-200 pt-6">
        <h2 class="mb-4 text-lg font-semibold text-gray-900">
          {m.comments_title()} {comments.length}
        </h2>

        {#if comments.length === 0}
          <p class="mb-6 text-sm text-gray-400">{m.comments_none()}</p>
        {:else}
          <div class="mb-6 space-y-4">
            {#each comments as comment (comment.id)}
              <div class="rounded-lg border border-gray-100 bg-white p-3">
                {#if editingId === comment.id}
                  <textarea
                    bind:value={editText}
                    class="mb-2 w-full resize-none rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900/10"
                    rows="3"
                    maxlength="2000"
                  ></textarea>
                  {#if editError}
                    <p class="mb-2 text-xs text-red-500">{editError}</p>
                  {/if}
                  <div class="flex gap-2">
                    <button
                      on:click={() => saveEdit(comment.id)}
                      disabled={isEditing}
                      class="rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white transition-colors duration-200 hover:bg-gray-800 disabled:opacity-50"
                    >
                      {isEditing ? m.comments_editing() : m.comments_save()}
                    </button>
                    <button
                      on:click={cancelEdit}
                      class="rounded-lg bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-200"
                    >
                      {m.comments_cancel()}
                    </button>
                  </div>
                {:else}
                  <div class="flex items-start gap-3">
                    <div class="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-semibold text-gray-700">
                      {getInitials(comment.author_username)}
                    </div>
                    <div class="min-w-0 flex-1">
                      <div class="flex items-center justify-between gap-2">
                        <span class="truncate text-sm font-medium text-gray-900">
                          {comment.author_username}
                        </span>
                        <span class="flex-shrink-0 text-xs text-gray-400">
                          {formatRelative(comment.updated_at)}
                          {#if comment.updated_at !== comment.created_at}
                            <span class="ml-1 text-gray-300">(edited)</span>
                          {/if}
                        </span>
                      </div>
                      <p class="mt-1 whitespace-pre-wrap break-words text-sm text-gray-700">{comment.content}</p>
                      {#if canEdit(comment)}
                        <div class="mt-2 flex gap-3">
                          <button
                            on:click={() => startEdit(comment)}
                            class="text-xs font-medium text-gray-400 transition-colors hover:text-gray-600"
                          >
                            {m.comments_edit()}
                          </button>
                          <button
                            on:click={() => deleteComment(comment.id)}
                            class="text-xs font-medium text-gray-400 transition-colors hover:text-gray-900"
                          >
                            {m.comments_delete()}
                          </button>
                        </div>
                      {/if}
                    </div>
                  </div>
                {/if}
              </div>
            {/each}
          </div>
        {/if}

        <!-- Comment form -->
        <div>
          <textarea
            bind:value={commentText}
            class="mb-2 w-full resize-none rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900/10"
            rows="3"
            maxlength="2000"
            placeholder={m.comments_placeholder()}
          ></textarea>
          {#if postError}
            <p class="mb-2 text-xs text-red-500">{postError}</p>
          {/if}
          <div class="flex justify-end">
            <button
              on:click={postComment}
              disabled={isPosting || commentText.trim().length === 0}
              class="rounded-md bg-gray-900 px-5 py-2 text-sm font-medium text-white transition-colors duration-200 hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isPosting ? m.comments_posting() : m.comments_post()}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- Mobile: stacked layout -->
  <div class="lg:hidden">
    <!-- Artwork -->
    <div class="relative mb-6">
      <div class="overflow-hidden rounded-2xl border border-gray-200 bg-gray-50">
        <ProgressiveImage
          previewSrc={data.artwork.preview_url ?? previewUrl(data.artwork.image_url)}
          fullSrc={data.artwork.image_url}
          placeholderSrc={thumbnailUrl(data.artwork.image_url)}
          alt={data.artwork.title}
          loadingLabel={m.image_loading()}
          errorLabel={m.image_error()}
          retryLabel={m.image_retry()}
          className="max-h-[50vh]"
        />
      </div>

      {#if data.prevId}
        <a
          href="/artwork/{data.prevId}"
          class="absolute left-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-gray-200 bg-white transition-colors duration-200 hover:bg-gray-100 active:scale-95"
          aria-label={m.artwork_previous()}
        >
          <svg class="h-5 w-5 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M15 19l-7-7 7-7" />
          </svg>
        </a>
      {/if}
      {#if data.nextId}
        <a
          href="/artwork/{data.nextId}"
          class="absolute right-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-gray-200 bg-white transition-colors duration-200 hover:bg-gray-100 active:scale-95"
          aria-label={m.artwork_next()}
        >
          <svg class="h-5 w-5 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
          </svg>
        </a>
      {/if}
    </div>

    <!-- Title + actions -->
    <h1 class="mb-3 text-xl font-bold text-gray-900">{data.artwork.title}</h1>

    <div class="mb-4 flex items-center gap-3">
      <button
        on:click={toggleFavorite}
        class="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 {isFavorited ? 'border-gray-900 text-gray-900' : ''}"
      >
        {#if isFavorited}
          <svg class="h-5 w-5 fill-current text-accent-500" viewBox="0 0 20 20">
            <path d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" />
          </svg>
        {:else}
          <svg class="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 20 20">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" />
          </svg>
        {/if}
        {favCount}
      </button>

      <button
        on:click={shareLink}
        class="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
      >
        {#if shareCopied}
          <svg class="h-5 w-5 text-gray-900" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
          </svg>
          {m.artwork_share_copied()}
        {:else}
          <svg class="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.717 2.949a3 3 0 00-4.243 0L1.121 6.302A3 3 0 000 8.424V18a3 3 0 003 3h12a3 3 0 003-3V8.424a3 3 0 00-1.121-2.122l-3.353-3.353a3 3 0 00-4.243 0L8.717 2.949zM6 12a2 2 0 11-4 0 2 2 0 014 0zm1.5 6a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0z" />
          </svg>
          {m.artwork_share()}
        {/if}
      </button>
    </div>

    <!-- Rating section (mobile) -->
    <div id="rating" class="mb-4 rounded-lg border border-gray-200 bg-white p-4">
      <div class="mb-2 flex items-center justify-between">
        <span class="text-sm font-semibold text-gray-900">{m.rating_title()}</span>
        {#if userRating}
          <span class="text-xs text-gray-500">{m.rating_your_rating()}: {userRating}/5</span>
        {/if}
      </div>
      <StarRating
        interactive={true}
        {userRating}
        disabled={isSubmittingRating}
        on:select={(e) => submitRating(e.detail)}
      />
      {#if ratingCount > 0}
        <div class="mt-2">
          <StarRating average={ratingAverage} count={ratingCount} />
        </div>
      {/if}
      {#if isSubmittingRating}
        <p class="mt-2 text-xs text-gray-500">{m.rating_submitting()}</p>
      {/if}
      {#if ratingError}
        <p class="mt-2 text-xs text-red-500">{ratingError}</p>
      {/if}
    </div>

    <!-- Tags -->
    <div class="mb-4 flex flex-wrap gap-2">
      {#each data.artwork.tags as tag}
        <Tag {tag} />
      {/each}
    </div>

    <!-- Comments -->
    <div id="comments" class="border-t border-gray-200 pt-6">
      <h2 class="mb-4 text-lg font-semibold text-gray-900">
        {m.comments_title()} {comments.length}
      </h2>

      {#if comments.length === 0}
        <p class="mb-6 text-sm text-gray-400">{m.comments_none()}</p>
      {:else}
        <div class="mb-6 space-y-4">
          {#each comments as comment (comment.id)}
            <div class="rounded-lg border border-gray-100 bg-white p-3">
              {#if editingId === comment.id}
                <textarea
                  bind:value={editText}
                  class="mb-2 w-full resize-none rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900/10"
                  rows="3"
                  maxlength="2000"
                ></textarea>
                {#if editError}
                  <p class="mb-2 text-xs text-red-500">{editError}</p>
                {/if}
                <div class="flex gap-2">
                  <button
                    on:click={() => saveEdit(comment.id)}
                    disabled={isEditing}
                    class="rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white transition-colors duration-200 hover:bg-gray-800 disabled:opacity-50"
                  >
                    {isEditing ? m.comments_editing() : m.comments_save()}
                  </button>
                  <button
                    on:click={cancelEdit}
                    class="rounded-lg bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-200"
                  >
                    {m.comments_cancel()}
                  </button>
                </div>
              {:else}
                <div class="flex items-start gap-3">
                  <div class="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-semibold text-gray-700">
                    {getInitials(comment.author_username)}
                  </div>
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center justify-between gap-2">
                      <span class="truncate text-sm font-medium text-gray-900">
                        {comment.author_username}
                      </span>
                      <span class="flex-shrink-0 text-xs text-gray-400">
                        {formatRelative(comment.updated_at)}
                        {#if comment.updated_at !== comment.created_at}
                          <span class="ml-1 text-gray-300">(edited)</span>
                        {/if}
                      </span>
                    </div>
                    <p class="mt-1 whitespace-pre-wrap break-words text-sm text-gray-700">{comment.content}</p>
                    {#if canEdit(comment)}
                      <div class="mt-2 flex gap-3">
                        <button
                          on:click={() => startEdit(comment)}
                          class="text-xs font-medium text-gray-400 transition-colors hover:text-gray-600"
                        >
                          {m.comments_edit()}
                        </button>
                        <button
                          on:click={() => deleteComment(comment.id)}
                          class="text-xs font-medium text-gray-400 transition-colors hover:text-gray-900"
                        >
                          {m.comments_delete()}
                        </button>
                      </div>
                    {/if}
                  </div>
                </div>
              {/if}
            </div>
          {/each}
        </div>
      {/if}

      <div>
          <textarea
            bind:value={commentText}
            class="mb-2 w-full resize-none rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900/10"
            rows="3"
            maxlength="2000"
            placeholder={m.comments_placeholder()}
          ></textarea>
          {#if postError}
            <p class="mb-2 text-xs text-red-500">{postError}</p>
          {/if}
          <div class="flex justify-end">
            <button
              on:click={postComment}
              disabled={isPosting || commentText.trim().length === 0}
              class="rounded-md bg-gray-900 px-5 py-2 text-sm font-medium text-white transition-colors duration-200 hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isPosting ? m.comments_posting() : m.comments_post()}
            </button>
          </div>
        </div>
    </div>
  </div>
</div>
