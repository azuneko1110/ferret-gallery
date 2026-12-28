<script lang="ts" context="module">
  // Aspect ratios of images seen this visit. Cards reserve the right height when
  // the grid is shown again, so the browser can restore the scroll position.
  const knownAspects = new Map<string, number>();
</script>

<script lang="ts">
  import { resolve } from '$app/paths';
  import { createEventDispatcher, onMount } from 'svelte';
  import * as m from '$lib/paraglide/messages';
  import { thumbnailUrl } from '$lib/utils/imageUrl';

  interface Illustration {
    id: string;
    title: string;
    image_url: string;
    thumbnail_url?: string | null;
    tags: string[];
  }

  export let illustration: Illustration;
  export let isLoggedIn = false;
  export let isFavorited = false;
  export let ratingAverage = 0;
  export let ratingCount = 0;
  /** Tags to show on the card (callers drop tags that every work has). */
  export let tags: string[] = illustration.tags;
  /** Above-the-fold cards load immediately instead of lazily. */
  export let priority = false;

  const dispatch = createEventDispatcher<{
    favorite: { id: string; event: Event };
    cardClick: { illustration: Illustration };
  }>();

  // Stored 400px WebP; falls back to the original if it is missing or fails.
  let thumbSrc = thumbnailUrl(illustration);

  let loaded = false;
  let failed = false;
  let popping = false;

  let img: HTMLImageElement | undefined;

  function handleLoad() {
    if (img?.naturalWidth) knownAspects.set(illustration.id, img.naturalWidth / img.naturalHeight);
    loaded = true;
  }

  function handleError() {
    if (thumbSrc !== illustration.image_url) thumbSrc = illustration.image_url;
    else failed = true;
  }

  // Server-rendered images can finish before hydration, when nothing was
  // listening for their events yet. (Lazy ones may just not have started.)
  onMount(() => {
    if (!img?.complete) return;
    if (img.naturalWidth) handleLoad();
    else if (priority) handleError();
  });

  function handleClick(e: MouseEvent) {
    // Let modifier / middle clicks open the artwork page in a new tab.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    dispatch('cardClick', { illustration });
  }

  function handleFavorite(e: Event) {
    e.stopPropagation();
    if (!isLoggedIn) return;
    if (!isFavorited) {
      popping = true;
      setTimeout(() => (popping = false), 400);
    }
    dispatch('favorite', { id: illustration.id, event: e });
  }

  $: visibleTags = tags.slice(0, 2);
</script>

<article
  data-artwork-id={illustration.id}
  class="group relative transition-transform duration-300 ease-out hover:-translate-y-0.5"
>
  <a
    href={resolve('/artwork/[id]', { id: illustration.id })}
    on:click={handleClick}
    class="relative block overflow-hidden rounded-2xl bg-gray-100 ring-1 ring-inset ring-gray-900/5 transition-shadow duration-300 ease-out hover:shadow-float"
    style={loaded ? '' : `aspect-ratio: ${knownAspects.get(illustration.id) ?? '3 / 4'};`}
    aria-label={illustration.title}
  >
    {#if !loaded && !failed}
      <div class="absolute inset-0 animate-pulse bg-gray-200/70"></div>
    {/if}

    {#if failed}
      <div class="absolute inset-0 flex items-center justify-center text-gray-400">
        <svg
          class="h-8 w-8"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          viewBox="0 0 24 24"
        >
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path stroke-linecap="round" d="M3 16l5-5 4 4 3-3 6 6M15 9h.01" />
        </svg>
      </div>
    {:else}
      <img
        bind:this={img}
        src={thumbSrc}
        alt={illustration.title}
        loading={priority ? 'eager' : 'lazy'}
        fetchpriority={priority ? 'high' : 'auto'}
        decoding="async"
        on:load={handleLoad}
        on:error={handleError}
        class="block h-auto w-full scale-[1.015] transition-[opacity,transform] duration-500 ease-out group-hover:scale-[1.04] {loaded
          ? 'opacity-100'
          : 'opacity-0'}"
      />
    {/if}

    <!-- Hover caption (pointer devices). Touch devices get the caption below. -->
    <div
      class="pointer-events-none absolute inset-x-0 bottom-0 hidden translate-y-2 bg-gradient-to-t from-black/70 via-black/30 to-transparent px-3.5 pb-3 pt-12 opacity-0 transition-all duration-300 ease-out group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100 [@media(hover:hover)]:block"
    >
      <h3 class="truncate text-sm font-medium text-[#fff]">{illustration.title}</h3>
      <div class="mt-1 flex items-center gap-2 text-xs text-[#fff]/75">
        {#if ratingCount > 0}
          <span class="inline-flex items-center gap-0.5">
            <svg class="h-3 w-3 fill-current text-amber-300" viewBox="0 0 20 20">
              <path
                d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9z"
              />
            </svg>
            {ratingAverage.toFixed(1)}
          </span>
        {/if}
        {#each visibleTags as tag, i (i)}
          <span class="truncate">#{tag}</span>
        {/each}
      </div>
    </div>
  </a>

  <!-- Favorite -->
  {#if isLoggedIn}
    <button
      type="button"
      on:click={handleFavorite}
      class="absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full backdrop-blur-md transition-all duration-200 active:scale-90 {isFavorited
        ? 'bg-white/90 opacity-100'
        : 'bg-black/25 opacity-100 hover:bg-black/40 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100'}"
      aria-label="Toggle favorite"
      aria-pressed={isFavorited}
    >
      <svg
        class="h-[18px] w-[18px] {popping ? 'animate-heart-pop' : ''} {isFavorited
          ? 'fill-current text-accent-500'
          : 'text-[#fff]'}"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        viewBox="0 0 20 20"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z"
        />
      </svg>
    </button>
  {:else}
    <a
      href={resolve('/login')}
      class="absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-black/25 text-[#fff] backdrop-blur-md transition-all duration-200 hover:bg-black/40 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100"
      title={m.gallery_login_to_favorite()}
      aria-label={m.gallery_login_to_favorite()}
    >
      <svg
        class="h-[18px] w-[18px]"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        viewBox="0 0 20 20"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z"
        />
      </svg>
    </a>
  {/if}

  <!-- Caption for touch devices -->
  <div class="px-1 pt-2 [@media(hover:hover)]:hidden">
    <h3 class="truncate text-[13px] font-medium text-gray-900">{illustration.title}</h3>
  </div>
</article>
