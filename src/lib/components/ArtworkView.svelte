<script lang="ts">
  import { resolve } from '$app/paths';
  /**
   * Immersive artwork view: a dark image stage plus an info / comments panel.
   * Used by the artwork page (mode="page") and the gallery lightbox
   * (mode="overlay"). Render it inside {#key artwork.id} so per-artwork state
   * resets when the artwork changes.
   */
  import { createEventDispatcher, onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { favorites } from '$lib/stores/favorites';
  import { getVisitorId, readVisitorRating } from '$lib/stores/visitorId';
  import StarRating from '$lib/components/StarRating.svelte';
  import { previewUrl, thumbnailUrl } from '$lib/utils/imageUrl';
  import { getLocale } from '$lib/paraglide/runtime';
  import * as m from '$lib/paraglide/messages';
  import type { Artwork, ArtworkComment, ArtworkDetails, Viewer } from '$lib/types/artwork';

  export let artwork: Artwork;
  /** null while still loading (lightbox opens before the server answers). */
  export let details: ArtworkDetails | null = null;
  export let detailsFailed = false;
  export let viewer: Viewer;
  export let mode: 'page' | 'overlay' = 'page';
  export let hasPrev = false;
  export let hasNext = false;
  /** e.g. "12 / 83" — shown in the stage. */
  export let position = '';
  /** Known aspect ratio (w / h), e.g. read from the grid thumbnail. */
  export let aspect: number | null = null;

  const dispatch = createEventDispatcher<{
    prev: void;
    next: void;
    close: void;
    retry: void;
    /** The visitor changed something; lets the gallery keep its cache current. */
    detailschange: { id: string; details: ArtworkDetails };
  }>();

  $: isLoggedIn = !!viewer.user;
  $: isFavorited = $favorites.includes(artwork.id);

  // ---- Image stage ----------------------------------------------------------

  const thumbSrc = thumbnailUrl(artwork);
  const previewSrc = previewUrl(artwork);
  let displaySrc = thumbSrc;
  let sharp = false;
  let imageFailed = false;

  let stageEl: HTMLDivElement;
  let stageW = 0;
  let stageH = 0;

  // Fit the image box to the stage ourselves (instead of a full-size
  // object-contain box) so the box matches the picture: needed for the
  // rounded corners and for the grid → lightbox view transition.
  $: fitted =
    aspect && stageW > 0 && stageH > 0
      ? (() => {
          const w = Math.min(stageW, stageH * aspect);
          return { w: Math.round(w), h: Math.round(w / aspect) };
        })()
      : null;

  function measureStage() {
    if (!stageEl) return;
    const r = stageEl.getBoundingClientRect();
    const wide = window.innerWidth >= 640;
    // Leave room for the top bar (close / counter) above the picture.
    stageW = Math.max(0, r.width - (wide ? 128 : 32));
    stageH = Math.max(0, r.height - (wide ? 128 : 112));
  }

  // thumb (cached from the grid) → 1200px preview → original if the resized
  // preview is missing (works uploaded before variants were generated).
  function upgrade(url: string, onDone: () => void, onFail: () => void) {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (!aspect && img.naturalWidth) aspect = img.naturalWidth / img.naturalHeight;
      img
        .decode()
        .catch(() => {})
        .then(() => {
          displaySrc = url;
          onDone();
        });
    };
    img.onerror = onFail;
    img.src = url;
  }

  function loadSharp() {
    const markSharp = () => (sharp = true);
    upgrade(previewSrc, markSharp, () => {
      if (artwork.image_url === previewSrc) {
        imageFailed = true;
        return;
      }
      upgrade(artwork.image_url, markSharp, () => {
        // Keep showing the thumbnail if it rendered; otherwise give up.
        if (thumbFailed) imageFailed = true;
      });
    });
  }

  let thumbFailed = false;
  function handleThumbLoad(e: Event) {
    const img = e.currentTarget as HTMLImageElement;
    if (!aspect && img.naturalWidth) aspect = img.naturalWidth / img.naturalHeight;
  }

  function handleHeroError() {
    if (displaySrc === thumbSrc) thumbFailed = true;
  }

  // Swipe
  let touchX = 0;
  let touchY = 0;
  function onTouchStart(e: TouchEvent) {
    touchX = e.touches[0].clientX;
    touchY = e.touches[0].clientY;
  }
  function onTouchEnd(e: TouchEvent) {
    const dx = e.changedTouches[0].clientX - touchX;
    const dy = e.changedTouches[0].clientY - touchY;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0 && hasNext) dispatch('next');
    if (dx > 0 && hasPrev) dispatch('prev');
  }

  function handleKeydown(e: KeyboardEvent) {
    const t = e.target as HTMLElement;
    if (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.isContentEditable) return;
    if (e.key === 'ArrowLeft' && hasPrev) dispatch('prev');
    else if (e.key === 'ArrowRight' && hasNext) dispatch('next');
    else if (e.key === 'Escape' && mode === 'overlay') dispatch('close');
  }

  onMount(() => {
    measureStage();
    const ro = new ResizeObserver(measureStage);
    ro.observe(stageEl);
    loadSharp();
    return () => ro.disconnect();
  });

  // ---- Details (favorites, rating, comments) -------------------------------

  let comments: ArtworkComment[] = [];
  let favCount = 0;
  let ratingAverage = 0;
  let ratingCount = 0;
  let userRating: number | null = null;
  let detailsReady = false;
  let visitorRating: number | null = null;
  const lookup = new AbortController();
  onMount(() => {
    if (!viewer.user) {
      readVisitorRating(artwork.id, lookup.signal).then((value) => {
        if (lookup.signal.aborted) return;
        visitorRating = value;
        if (detailsReady && userRating === null) userRating = value;
      });
    }
    return () => lookup.abort();
  });

  $: if (details && !detailsReady) {
    comments = details.comments ?? [];
    favCount = details.favoriteCount;
    ratingAverage = details.ratingAverage;
    ratingCount = details.ratingCount;
    userRating = details.userRating ?? visitorRating;
    detailsReady = true;
  }

  function notifyDetailsChange() {
    if (!detailsReady) return;
    dispatch('detailschange', {
      id: artwork.id,
      details: { favoriteCount: favCount, comments, ratingAverage, ratingCount, userRating },
    });
  }

  let favPop = false;
  async function toggleFavorite() {
    if (!isLoggedIn) {
      goto(resolve('/login'));
      return;
    }
    const wasFav = isFavorited;
    if (!wasFav) {
      favPop = true;
      setTimeout(() => (favPop = false), 400);
    }
    const saved = await favorites.toggle(artwork.id);
    if (!saved) return;
    favCount = Math.max(0, wasFav ? favCount - 1 : favCount + 1);
    notifyDetailsChange();
  }

  let isSubmittingRating = false;
  let ratingError = '';
  async function submitRating(rating: number) {
    if (isSubmittingRating) return;
    isSubmittingRating = true;
    ratingError = '';
    try {
      const payload: { illustrationId: string; rating: number; visitorId?: string } = {
        illustrationId: artwork.id,
        rating,
      };
      if (!isLoggedIn) payload.visitorId = getVisitorId();

      const res = await fetch('/api/ratings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.status === 429) {
        ratingError = m.rate_limited();
        return;
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        ratingError = body?.message || m.rating_error();
        return;
      }
      const body = await res.json();
      lookup.abort();
      userRating = body.rating;
      ratingAverage = body.aggregate.average;
      ratingCount = body.aggregate.count;
      notifyDetailsChange();
    } catch {
      ratingError = m.rating_error();
    } finally {
      isSubmittingRating = false;
    }
  }

  let shareCopied = false;
  async function shareLink() {
    const url = `${window.location.origin}/artwork/${artwork.id}`;
    if (navigator.share) {
      try {
        await navigator.share({ url, title: artwork.title });
      } catch {
        // user cancelled
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const input = document.createElement('input');
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
    shareCopied = true;
    setTimeout(() => (shareCopied = false), 2000);
  }

  // Comments
  let commentText = '';
  let isPosting = false;
  let postError = '';
  let editingId: string | null = null;
  let editText = '';
  let isEditing = false;
  let editError = '';

  function validate(text: string) {
    if (text.length === 0) return m.comments_empty_error();
    if (text.length > 2000) return m.comments_too_long();
    return '';
  }

  async function postComment() {
    if (isPosting) return;
    const trimmed = commentText.trim();
    postError = validate(trimmed);
    if (postError) return;
    isPosting = true;
    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ illustrationId: artwork.id, content: trimmed, asUser: isLoggedIn }),
      });
      if (res.status === 401) {
        postError = m.comments_session_expired();
        return;
      }
      if (res.status === 429) {
        postError = m.rate_limited();
        return;
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        postError = body?.message || m.comments_post_error();
        return;
      }
      const { comment } = await res.json();
      comments = [...comments, comment];
      notifyDetailsChange();
      commentText = '';
    } catch {
      postError = m.comments_post_error();
    } finally {
      isPosting = false;
    }
  }

  function startEdit(comment: ArtworkComment) {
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
    editError = validate(trimmed);
    if (editError) return;
    isEditing = true;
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
        c.id === commentId ? { ...c, content: comment.content, updated_at: comment.updated_at } : c
      );
      notifyDetailsChange();
      cancelEdit();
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
      notifyDetailsChange();
    } catch {
      alert(m.comments_delete_error());
    }
  }

  // Mirrors the database policies: only authors edit, admins delete anything
  // (including anonymous comments).
  function canEdit(comment: ArtworkComment) {
    return !!viewer.user && viewer.user.id === comment.user_id;
  }

  function canDelete(comment: ArtworkComment) {
    return canEdit(comment) || viewer.role === 'admin';
  }

  function initials(username: string) {
    if (!username || username === 'Anonymous') return 'An';
    return username.slice(0, 2).toUpperCase();
  }

  function formatRelative(ts: string) {
    const diffMs = Date.now() - new Date(ts).getTime();
    const min = Math.floor(diffMs / 60000);
    const hr = Math.floor(diffMs / 3600000);
    const day = Math.floor(diffMs / 86400000);
    if (min < 1) return m.comments_just_now();
    if (min < 60) return m.comments_minutes_ago({ count: min });
    if (hr < 24) return m.comments_hours_ago({ count: hr });
    if (day < 30) return m.comments_days_ago({ count: day });
    const d = new Date(ts);
    return m.comments_date_format({
      month: String(d.getMonth() + 1).padStart(2, '0'),
      day: String(d.getDate()).padStart(2, '0'),
      year: String(d.getFullYear()),
    });
  }

  $: uploadedOn = artwork.created_at
    ? new Date(artwork.created_at).toLocaleDateString(getLocale(), {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : '';

  const heartPath =
    'M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z';
</script>

<svelte:window on:keydown={handleKeydown} />

<div
  class="flex flex-col lg:grid lg:h-full lg:grid-cols-[minmax(0,1fr)_420px] {mode === 'page'
    ? 'overflow-hidden rounded-3xl border border-gray-200/70 bg-white shadow-soft'
    : 'min-h-full'}"
>
  <!-- ===== Stage ===== -->
  <div
    bind:this={stageEl}
    class="relative h-[68dvh] shrink-0 overflow-hidden lg:h-full {mode === 'page'
      ? 'bg-[#0c0c0d]'
      : ''}"
    on:touchstart|passive={onTouchStart}
    on:touchend={onTouchEnd}
    role="group"
    aria-roledescription="carousel"
    aria-label={artwork.title}
  >
    <!-- Ambient glow taken from the artwork itself -->
    <img
      src={thumbSrc}
      alt=""
      aria-hidden="true"
      class="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-30 blur-3xl saturate-150"
    />

    <div class="absolute inset-0 flex items-center justify-center">
      {#if imageFailed}
        <p class="text-sm text-[#fff]/70">{m.image_error()}</p>
      {:else}
        <img
          src={displaySrc}
          alt={artwork.title}
          on:load={handleThumbLoad}
          on:error={handleHeroError}
          class:invisible={thumbFailed && displaySrc === thumbSrc}
          class="artwork-hero relative rounded-xl object-contain shadow-[0_30px_80px_-20px_rgba(0,0,0,0.6)] transition-[filter] duration-500 {sharp
            ? ''
            : 'blur-[1.5px]'} {fitted
            ? ''
            : 'max-h-[calc(100%-3rem)] max-w-[calc(100%-3rem)] sm:max-h-[calc(100%-8rem)] sm:max-w-[calc(100%-8rem)]'}"
          style={fitted ? `width:${fitted.w}px;height:${fitted.h}px;` : ''}
        />
      {/if}
    </div>

    <!-- Top bar -->
    <div class="absolute inset-x-0 top-0 flex items-center justify-between p-3 sm:p-4">
      {#if mode === 'overlay'}
        <button
          type="button"
          class="glass-btn"
          on:click={() => dispatch('close')}
          aria-label={m.modal_close()}
        >
          <svg
            class="h-5 w-5"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            viewBox="0 0 24 24"
          >
            <path stroke-linecap="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      {:else}
        <a
          href={resolve('/gallery')}
          class="glass-btn w-auto gap-1.5 pl-2.5 pr-4 text-sm font-medium"
        >
          <svg
            class="h-4 w-4"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            viewBox="0 0 24 24"
          >
            <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          {m.artwork_back_to_gallery()}
        </a>
      {/if}
      {#if position}
        <span
          class="rounded-full bg-black/30 px-3 py-1 text-xs font-medium tabular-nums text-[#fff]/80 backdrop-blur-md"
        >
          {position}
        </span>
      {/if}
    </div>

    <!-- Prev / next -->
    {#if hasPrev}
      <button
        type="button"
        class="glass-btn absolute left-3 top-1/2 hidden -translate-y-1/2 sm:flex lg:left-5"
        on:click={() => dispatch('prev')}
        aria-label={m.artwork_previous()}
      >
        <svg class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
      </button>
    {/if}
    {#if hasNext}
      <button
        type="button"
        class="glass-btn absolute right-3 top-1/2 hidden -translate-y-1/2 sm:flex lg:right-5"
        on:click={() => dispatch('next')}
        aria-label={m.artwork_next()}
      >
        <svg class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      </button>
    {/if}
  </div>

  <!-- ===== Panel ===== -->
  <aside class="flex min-h-0 flex-col bg-white lg:border-l lg:border-gray-200/70">
    <div class="flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-6 sm:px-7 lg:pt-8">
      <!-- Title -->
      <h1 class="text-2xl font-semibold leading-tight tracking-tight text-gray-900 sm:text-[28px]">
        {artwork.title}
      </h1>
      <div class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-gray-500">
        {#if uploadedOn}<span>{m.artwork_uploaded_on({ date: uploadedOn })}</span>{/if}
        {#if detailsReady && ratingCount > 0}
          <span class="text-gray-300">·</span>
          <span class="inline-flex items-center gap-1">
            <svg class="h-3.5 w-3.5 fill-amber-400" viewBox="0 0 20 20">
              <path
                d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9z"
              />
            </svg>
            <span class="tabular-nums">{ratingAverage.toFixed(1)}</span>
            <span class="text-gray-400">({ratingCount})</span>
          </span>
        {/if}
      </div>

      {#if artwork.description}
        <p class="mt-4 whitespace-pre-wrap text-[15px] leading-relaxed text-gray-600">
          {artwork.description}
        </p>
      {/if}

      <!-- Actions -->
      <div class="mt-5 flex items-center gap-2">
        <button
          type="button"
          on:click={toggleFavorite}
          aria-pressed={isFavorited}
          title={isLoggedIn ? '' : m.gallery_login_to_favorite()}
          class="inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-all duration-200 active:scale-95 {isFavorited
            ? 'border-accent-200 bg-accent-50 text-accent-600 dark:border-accent-500/30 dark:bg-accent-500/10 dark:text-accent-400'
            : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:bg-gray-100'}"
        >
          <svg
            class="h-[18px] w-[18px] {favPop ? 'animate-heart-pop' : ''} {isFavorited
              ? 'fill-current'
              : ''}"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            viewBox="0 0 20 20"
          >
            <path stroke-linecap="round" stroke-linejoin="round" d={heartPath} />
          </svg>
          {isFavorited ? m.artwork_favorited() : m.artwork_favorite()}
          {#if detailsReady && favCount > 0}
            <span class="tabular-nums opacity-60">{favCount}</span>
          {/if}
        </button>

        <button
          type="button"
          on:click={shareLink}
          class="inline-flex h-10 items-center gap-2 rounded-full border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 transition-all duration-200 hover:border-gray-300 hover:bg-gray-100 active:scale-95"
        >
          {#if shareCopied}
            <svg
              class="h-[18px] w-[18px] text-accent-500"
              fill="none"
              stroke="currentColor"
              stroke-width="2.25"
              viewBox="0 0 24 24"
            >
              <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
            </svg>
            {m.artwork_share_copied()}
          {:else}
            <svg
              class="h-[18px] w-[18px]"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M12 15V3m0 0L8 7m4-4l4 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7"
              />
            </svg>
            {m.artwork_share()}
          {/if}
        </button>

        {#if mode === 'overlay'}
          <a
            href={resolve('/artwork/[id]', { id: artwork.id })}
            data-sveltekit-reload
            class="btn-icon ml-auto h-10 w-10"
            title={m.artwork_view_details()}
            aria-label={m.artwork_view_details()}
          >
            <svg
              class="h-[18px] w-[18px]"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M14 4h6v6M20 4l-8 8M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4"
              />
            </svg>
          </a>
        {/if}
      </div>

      <!-- Tags -->
      {#if artwork.tags.length > 0}
        <div class="mt-5 flex flex-wrap gap-1.5">
          {#each artwork.tags as tag, i (i)}
            <span class="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600"
              >#{tag}</span
            >
          {/each}
        </div>
      {/if}

      {#if detailsFailed}
        <div role="alert" class="mt-6">
          <p>{m.artwork_details_error()}</p>
          <button type="button" class="btn-secondary mt-3" on:click={() => dispatch('retry')}
            >{m.image_retry()}</button
          >
        </div>
      {:else}
        <!-- Rating -->
        <section
          id="rating"
          class="mt-6 scroll-mt-6 rounded-2xl bg-gray-50 p-4 ring-1 ring-inset ring-gray-200/60"
        >
          <div class="mb-2.5 flex items-center justify-between">
            <h2 class="text-sm font-medium text-gray-900">{m.rating_title()}</h2>
            {#if userRating}
              <span class="text-xs text-gray-500">{m.rating_your_rating()} · {userRating}/5</span>
            {/if}
          </div>
          {#if detailsReady}
            <StarRating
              interactive={true}
              {userRating}
              disabled={isSubmittingRating}
              on:select={(e) => submitRating(e.detail.rating)}
            />
            {#if isSubmittingRating}
              <p class="mt-2 text-xs text-gray-500">{m.rating_submitting()}</p>
            {/if}
            {#if ratingError}
              <p class="mt-2 text-xs text-red-500">{ratingError}</p>
            {/if}
          {:else}
            <div class="h-5 w-32 animate-pulse rounded-full bg-gray-200/70"></div>
          {/if}
        </section>

        <!-- Comments -->
        <section id="comments" class="mt-7 scroll-mt-6">
          <h2 class="mb-4 flex items-baseline gap-2 text-base font-semibold text-gray-900">
            {m.comments_title()}
            {#if detailsReady}<span class="text-sm font-normal tabular-nums text-gray-400"
                >{comments.length}</span
              >{/if}
          </h2>

          {#if !detailsReady}
            <div class="space-y-4">
              {#each Array(2) as _, i (i)}
                <div class="flex gap-3">
                  <div class="h-8 w-8 shrink-0 animate-pulse rounded-full bg-gray-200/70"></div>
                  <div class="flex-1 space-y-2 pt-1">
                    <div class="h-3 w-24 animate-pulse rounded-full bg-gray-200/70"></div>
                    <div class="h-3 w-full animate-pulse rounded-full bg-gray-200/70"></div>
                  </div>
                </div>
              {/each}
            </div>
          {:else if comments.length === 0}
            <p class="text-sm text-gray-400">{m.comments_none()}</p>
          {:else}
            <ul class="space-y-5">
              {#each comments as comment (comment.id)}
                <li class="flex gap-3">
                  <div
                    class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-100 text-[11px] font-semibold text-gray-600"
                  >
                    {initials(comment.author_username)}
                  </div>
                  <div class="min-w-0 flex-1">
                    <div class="flex items-baseline justify-between gap-2">
                      <span class="truncate text-sm font-medium text-gray-900"
                        >{comment.author_username}</span
                      >
                      <span class="shrink-0 text-xs text-gray-400">
                        {formatRelative(comment.updated_at)}
                        {#if comment.updated_at !== comment.created_at}
                          <span class="ml-1 text-gray-300">(edited)</span>
                        {/if}
                      </span>
                    </div>

                    {#if editingId === comment.id}
                      <textarea
                        bind:value={editText}
                        class="input-field mt-2 resize-none"
                        rows="3"
                        maxlength="2000"
                      ></textarea>
                      {#if editError}<p class="mt-1.5 text-xs text-red-500">{editError}</p>{/if}
                      <div class="mt-2 flex gap-2">
                        <button
                          type="button"
                          on:click={() => saveEdit(comment.id)}
                          disabled={isEditing}
                          class="btn-primary px-3.5 py-1.5 text-xs"
                        >
                          {isEditing ? m.comments_editing() : m.comments_save()}
                        </button>
                        <button
                          type="button"
                          on:click={cancelEdit}
                          class="btn-secondary px-3.5 py-1.5 text-xs"
                        >
                          {m.comments_cancel()}
                        </button>
                      </div>
                    {:else}
                      <p
                        class="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-700"
                      >
                        {comment.content}
                      </p>
                      {#if canDelete(comment)}
                        <div class="mt-1.5 flex gap-3">
                          {#if canEdit(comment)}
                            <button
                              type="button"
                              on:click={() => startEdit(comment)}
                              class="text-xs font-medium text-gray-400 hover:text-gray-700"
                            >
                              {m.comments_edit()}
                            </button>
                          {/if}
                          <button
                            type="button"
                            on:click={() => deleteComment(comment.id)}
                            class="text-xs font-medium text-gray-400 hover:text-red-600"
                          >
                            {m.comments_delete()}
                          </button>
                        </div>
                      {/if}
                    {/if}
                  </div>
                </li>
              {/each}
            </ul>
          {/if}
        </section>
      {/if}
    </div>

    <!-- Composer -->
    <div class="border-t border-gray-200/70 bg-white p-4 sm:px-7">
      <div
        class="rounded-2xl border border-gray-200 bg-white transition-colors focus-within:border-gray-400 focus-within:ring-4 focus-within:ring-accent-400/15"
      >
        <textarea
          bind:value={commentText}
          rows="2"
          maxlength="2000"
          placeholder={m.comments_placeholder()}
          disabled={!detailsReady}
          class="block w-full resize-none rounded-2xl bg-transparent px-4 pt-3 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
          on:keydown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) postComment();
          }}
        ></textarea>
        <div class="flex items-center justify-between px-3 pb-2.5">
          <span class="text-[11px] text-gray-400"
            >{commentText.length > 1800 ? `${commentText.length}/2000` : ''}</span
          >
          <button
            type="button"
            on:click={postComment}
            disabled={!detailsReady || isPosting || commentText.trim().length === 0}
            class="btn-primary px-4 py-1.5 text-xs"
          >
            {isPosting ? m.comments_posting() : m.comments_post()}
          </button>
        </div>
      </div>
      {#if postError}<p class="mt-2 text-xs text-red-500">{postError}</p>{/if}
    </div>
  </aside>
</div>
