<script lang="ts">
  import { supabase } from '$lib/supabase/client';
  import { favorites } from '$lib/stores/favorites';
  import { onMount, tick } from 'svelte';
  import { browser } from '$app/environment';
  import { page } from '$app/stores';
  import { preloadData, pushState, replaceState } from '$app/navigation';
  import * as m from '$lib/paraglide/messages';
  import ThumbnailCard from '$lib/components/ThumbnailCard.svelte';
  import MasonryGrid from '$lib/components/MasonryGrid.svelte';
  import ArtworkView from '$lib/components/ArtworkView.svelte';
  import { thumbnailUrl } from '$lib/utils/imageUrl';
  import type { ArtworkDetails } from '$lib/types/artwork';

  export let data;

  interface Illustration {
    id: string;
    title: string;
    image_url: string;
    thumbnail_url: string | null;
    preview_url: string | null;
    description: string;
    tags: string[];
    created_at: string;
  }

  type SortMode = 'newest' | 'top' | 'random';

  const QUICK_TAG_LIMIT = 12;
  const sortModes: SortMode[] = ['newest', 'top', 'random'];

  let images: Illustration[] = [];
  let searchQuery = '';
  let selectedTags: Set<string> = new Set();
  let sortMode: SortMode = 'newest';
  let shuffleOrder: Map<string, number> = new Map();

  let isLoading = true;
  let loadError = false;
  let ratingAggregates: Record<string, { average: number; count: number }> = {};

  let openPanel: 'tags' | 'sort' | null = null;
  let tagSearch = '';
  let innerWidth = 0;

  $: isLoggedIn = !!data?.user;

  onMount(async () => {
    if (isLoggedIn) {
      await favorites.init();
    }

    const { data: dbData, error } = await supabase
      .from('illustrations')
      .select('id, title, image_url, thumbnail_url, preview_url, description, tags, created_at')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Gallery load failed:', error);
      loadError = true;
    } else {
      images = dbData || [];
      loadRatingAggregates();
    }
    isLoading = false;
  });

  async function loadRatingAggregates() {
    if (images.length === 0) return;
    const ids = images.map((img) => img.id).join(',');
    try {
      const res = await fetch(`/api/ratings?ids=${ids}`);
      if (res.ok) {
        const body = await res.json();
        const aggregates = body?.aggregates ?? {};
        const result: Record<string, { average: number; count: number }> = {};
        for (const [id, agg] of Object.entries(aggregates)) {
          result[id] = { average: (agg as { average: number }).average, count: (agg as { count: number }).count };
        }
        ratingAggregates = result;
      }
    } catch {
      // non-critical — ratings just won't show
    }
  }

  // ---- Tags ---------------------------------------------------------------

  $: tagCounts = images.reduce((acc, img) => {
    for (const t of img.tags) acc.set(t, (acc.get(t) ?? 0) + 1);
    return acc;
  }, new Map<string, number>());

  // Tags on (nearly) every work carry no information: keep them out of the
  // quick filters and off the cards. They stay available under "All tags".
  $: ubiquitousTags = new Set(
    images.length >= 5
      ? [...tagCounts].filter(([, c]) => c >= images.length * 0.8).map(([t]) => t)
      : [],
  );

  $: tagsByFrequency = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([t]) => t);

  $: quickTags = (() => {
    const top = tagsByFrequency.filter((t) => !ubiquitousTags.has(t)).slice(0, QUICK_TAG_LIMIT);
    const extraSelected = [...selectedTags].filter((t) => !top.includes(t));
    return [...extraSelected, ...top];
  })();

  $: panelTags = tagsByFrequency.filter(
    (t) => tagSearch === '' || t.toLowerCase().includes(tagSearch.trim().toLowerCase()),
  );

  function toggleTag(tag: string) {
    if (selectedTags.has(tag)) selectedTags.delete(tag);
    else selectedTags.add(tag);
    selectedTags = selectedTags;
  }

  function clearTags() {
    selectedTags = new Set();
  }

  function clearFilters() {
    selectedTags = new Set();
    searchQuery = '';
  }

  // ---- Filter + sort ------------------------------------------------------

  $: query = searchQuery.trim().toLowerCase();
  $: filteredImages = images.filter((img) => {
    const matchesSearch =
      query === '' ||
      img.title.toLowerCase().includes(query) ||
      img.tags.some((tag) => tag.toLowerCase().includes(query));
    const matchesTag = selectedTags.size === 0 || [...selectedTags].every((t) => img.tags.includes(t));
    return matchesSearch && matchesTag;
  });

  $: sortedImages = (() => {
    const list = [...filteredImages];
    if (sortMode === 'top') {
      list.sort((a, b) => {
        const ra = ratingAggregates[a.id];
        const rb = ratingAggregates[b.id];
        return (rb?.average ?? 0) - (ra?.average ?? 0) || (rb?.count ?? 0) - (ra?.count ?? 0);
      });
    } else if (sortMode === 'random') {
      list.sort((a, b) => (shuffleOrder.get(a.id) ?? 0) - (shuffleOrder.get(b.id) ?? 0));
    }
    return list;
  })();

  function setSort(mode: SortMode) {
    if (mode === 'random') {
      shuffleOrder = new Map(images.map((img) => [img.id, Math.random()]));
    }
    sortMode = mode;
    openPanel = null;
  }

  $: sortLabels = {
    newest: m.gallery_sort_newest(),
    top: m.gallery_sort_top(),
    random: m.gallery_sort_random(),
  } as Record<SortMode, string>;

  $: hasFilters = query !== '' || selectedTags.size > 0;

  // ---- Masonry ------------------------------------------------------------

  // Skeleton mirrors MasonryGrid's breakpoints.
  $: columnCount = innerWidth >= 1280 ? 5 : innerWidth >= 1024 ? 4 : innerWidth >= 640 ? 3 : 2;

  const skeletonRatios = ['3 / 4', '4 / 5', '2 / 3', '3 / 4', '1 / 1', '3 / 4', '4 / 5', '2 / 3'];

  function cardTags(img: Illustration) {
    return img.tags.filter((t) => !ubiquitousTags.has(t));
  }

  // ---- Panels -------------------------------------------------------------

  function togglePanel(name: 'tags' | 'sort') {
    openPanel = openPanel === name ? null : name;
    if (openPanel === 'tags') tagSearch = '';
  }

  function handleWindowClick(e: MouseEvent) {
    const inside = e
      .composedPath()
      .some((el) => el instanceof HTMLElement && el.hasAttribute('data-panel-root'));
    if (openPanel && !inside) openPanel = null;
  }

  function handleWindowKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      if (openPanel) openPanel = null;
    }
  }

  async function toggleFavorite(id: string, e: Event) {
    e.stopPropagation();
    if (!isLoggedIn) return;
    await favorites.toggle(id);
  }

  function handleCardFavorite(e: CustomEvent) {
    toggleFavorite(e.detail.id, e.detail.event);
  }

  // ---- Lightbox -------------------------------------------------------------
  // Shallow routing: opening an artwork pushes /artwork/<id> onto the history
  // with page.state.artworkId, so the URL is shareable, a reload lands on the
  // full artwork page, and the browser back button closes the lightbox.

  let detailsCache: Record<string, ArtworkDetails> = {};
  const inflight = new Set<string>();
  let aspects: Record<string, number> = {};
  let closeResolver: (() => void) | null = null;

  const reduceMotion = browser && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canTransition = () =>
    browser && !reduceMotion && typeof document.startViewTransition === 'function';

  $: openId = $page.state.artworkId ?? null;
  $: current = openId ? (images.find((img) => img.id === openId) ?? null) : null;
  $: openIndex = openId ? sortedImages.findIndex((img) => img.id === openId) : -1;

  $: if (openId) {
    loadDetails(openId);
    prefetchNeighbour(openIndex - 1);
    prefetchNeighbour(openIndex + 1);
  }

  $: if (browser) document.documentElement.style.overflow = current ? 'hidden' : '';

  // Finish a pending close transition once the lightbox has unmounted.
  $: if (!openId && closeResolver) {
    const resolve = closeResolver;
    closeResolver = null;
    tick().then(resolve);
  }

  async function loadDetails(id: string) {
    if (detailsCache[id] || inflight.has(id)) return;
    inflight.add(id);
    try {
      const result = await preloadData(`/artwork/${id}`);
      if (result.type === 'loaded' && result.status === 200) {
        const d = result.data as Partial<ArtworkDetails>;
        detailsCache = {
          ...detailsCache,
          [id]: {
            favoriteCount: d.favoriteCount ?? 0,
            comments: d.comments ?? [],
            ratingAverage: d.ratingAverage ?? 0,
            ratingCount: d.ratingCount ?? 0,
            userRating: d.userRating ?? null,
          },
        };
      }
    } catch {
      // the panel keeps its loading state; the full page still works
    } finally {
      inflight.delete(id);
    }
  }

  function prefetchNeighbour(index: number) {
    const img = sortedImages[index];
    if (!img) return;
    new Image().src = thumbnailUrl(img);
    loadDetails(img.id);
  }

  function cardImage(id: string) {
    return document.querySelector<HTMLImageElement>(`[data-artwork-id="${id}"] img`);
  }

  function rememberAspect(id: string) {
    const img = cardImage(id);
    if (img?.naturalWidth) aspects = { ...aspects, [id]: img.naturalWidth / img.naturalHeight };
  }

  function inViewport(el: Element) {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < window.innerHeight && r.width > 0;
  }

  function openArtwork(image: Illustration) {
    loadDetails(image.id);
    rememberAspect(image.id);
    const href = `/artwork/${image.id}`;
    const cardImg = cardImage(image.id);

    if (!canTransition() || !cardImg) {
      pushState(href, { artworkId: image.id });
      return;
    }
    // The card image becomes the shared element; it hands its name over to
    // the lightbox image inside the transition callback.
    cardImg.style.viewTransitionName = 'artwork-hero';
    document.startViewTransition(async () => {
      cardImg.style.viewTransitionName = '';
      pushState(href, { artworkId: image.id });
      await tick();
    });
  }

  function step(delta: number) {
    const target = sortedImages[openIndex + delta];
    if (!target) return;
    rememberAspect(target.id);
    const go = () => replaceState(`/artwork/${target.id}`, { artworkId: target.id });
    if (!canTransition()) return go();
    document.startViewTransition(async () => {
      go();
      await tick();
    });
  }

  function closeArtwork() {
    const cardImg = openId ? cardImage(openId) : null;
    if (!canTransition() || !cardImg || !inViewport(cardImg)) {
      history.back();
      return;
    }
    const transition = document.startViewTransition(
      () =>
        new Promise<void>((resolve) => {
          const done = () => {
            cardImg.style.viewTransitionName = 'artwork-hero';
            resolve();
          };
          closeResolver = done;
          // Never leave the page frozen if popstate does not arrive.
          setTimeout(() => {
            if (closeResolver === done) {
              closeResolver = null;
              done();
            }
          }, 600);
          history.back();
        }),
    );
    transition.finished.finally(() => {
      cardImg.style.viewTransitionName = '';
    });
  }
</script>

<svelte:window bind:innerWidth on:click={handleWindowClick} on:keydown={handleWindowKeydown} />

<svelte:head>
  <title>{m.gallery_title()} - Ferret Gallery</title>
</svelte:head>

<!-- Title area -->
<section class="mx-auto max-w-7xl px-4 pb-6 pt-10 sm:px-6 sm:pt-14 lg:px-8">
  <div class="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
    <div>
      <h1 class="text-4xl font-semibold tracking-tight text-gray-900 sm:text-5xl">{m.gallery_title()}</h1>
      <p class="mt-3 text-[15px] text-gray-500">
        {m.home_subtitle()}
        {#if !isLoading && images.length > 0}
          <span class="mx-1.5 text-gray-300">·</span>
          <span class="tabular-nums">{m.gallery_count({ count: images.length })}</span>
        {/if}
      </p>
    </div>

    <label class="relative block w-full sm:w-80">
      <span class="sr-only">{m.gallery_search_placeholder()}</span>
      <svg
        class="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-gray-400"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        viewBox="0 0 24 24"
      >
        <circle cx="11" cy="11" r="7" />
        <path stroke-linecap="round" d="M20 20l-3.5-3.5" />
      </svg>
      <input
        type="search"
        bind:value={searchQuery}
        placeholder={m.gallery_search_placeholder()}
        class="input-field rounded-full py-2.5 pl-10 pr-4"
      />
    </label>
  </div>
</section>

<!-- Sticky filter bar -->
{#if !loadError && (isLoading || images.length > 0)}
  <div class="sticky top-[68px] z-40 sm:top-[72px]">
    <!-- Background lives on its own layer: a backdrop-filter on the bar itself
         would trap the mobile tag sheet (position: fixed) inside it. -->
    <div class="absolute inset-0 -top-2 bg-gray-50/85 backdrop-blur-xl [mask-image:linear-gradient(to_bottom,black_75%,transparent)]"></div>

    <div class="relative mx-auto flex max-w-7xl items-center gap-2 px-4 py-3 sm:px-6 lg:px-8">
      <!-- Quick tags -->
      <div
        class="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)]"
      >
        <button
          type="button"
          on:click={clearTags}
          class="chip {selectedTags.size === 0 ? 'chip-active' : ''}"
          aria-pressed={selectedTags.size === 0}
        >
          {m.gallery_tag_all()}
        </button>
        {#if isLoading}
          {#each Array(7) as _, i (i)}
            <span class="h-8 shrink-0 animate-pulse rounded-full bg-gray-200/70" style="width: {48 + ((i * 23) % 40)}px"></span>
          {/each}
        {:else}
          {#each quickTags as tag (tag)}
            <button
              type="button"
              on:click={() => toggleTag(tag)}
              class="chip {selectedTags.has(tag) ? 'chip-active' : ''}"
              aria-pressed={selectedTags.has(tag)}
            >
              {tag}
            </button>
          {/each}
          <span class="w-6 shrink-0" aria-hidden="true"></span>
        {/if}
      </div>

      <!-- All tags -->
      <div class="relative shrink-0" data-panel-root>
        <button
          type="button"
          on:click={() => togglePanel('tags')}
          class="chip gap-1.5 border border-gray-200 bg-white {openPanel === 'tags' ? 'border-gray-300' : ''}"
          aria-haspopup="dialog"
          aria-expanded={openPanel === 'tags'}
          disabled={isLoading}
        >
          <svg class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
            <path stroke-linecap="round" d="M4 7h10M18 7h2M4 17h4M12 17h8" />
            <circle cx="16" cy="7" r="2" />
            <circle cx="10" cy="17" r="2" />
          </svg>
          <span class="hidden sm:inline">{m.gallery_all_tags()}</span>
          {#if selectedTags.size > 0}
            <span class="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent-500 px-1 text-[11px] font-semibold tabular-nums text-[#fff]">
              {selectedTags.size}
            </span>
          {/if}
        </button>

        {#if openPanel === 'tags'}
          <!-- Mobile backdrop -->
          <button
            type="button"
            class="fixed inset-0 z-[70] animate-fade-in bg-black/40 sm:hidden"
            aria-label={m.gallery_done()}
            on:click={() => (openPanel = null)}
          ></button>

          <div
            class="fixed inset-x-0 bottom-0 z-[71] flex max-h-[75vh] animate-sheet-up flex-col rounded-t-3xl border border-gray-200/80 bg-white shadow-float sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-full sm:mt-2 sm:max-h-[min(60vh,28rem)] sm:w-[26rem] sm:animate-pop-in sm:rounded-2xl"
            role="dialog"
            aria-label={m.gallery_all_tags()}
          >
            <div class="mx-auto mt-2.5 h-1 w-10 rounded-full bg-gray-200 sm:hidden"></div>
            <div class="flex items-center gap-2 border-b border-gray-100 p-3">
              <div class="relative flex-1">
                <svg
                  class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.75"
                  viewBox="0 0 24 24"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path stroke-linecap="round" d="M20 20l-3.5-3.5" />
                </svg>
                <!-- svelte-ignore a11y-autofocus -->
                <input
                  type="search"
                  bind:value={tagSearch}
                  placeholder={m.gallery_tag_search()}
                  class="input-field rounded-full py-2 pl-9"
                  autofocus={innerWidth >= 640}
                />
              </div>
              {#if selectedTags.size > 0}
                <button type="button" on:click={clearTags} class="shrink-0 px-2 text-sm text-gray-500 hover:text-gray-900">
                  {m.gallery_clear_filters()}
                </button>
              {/if}
            </div>

            <div class="flex-1 overflow-y-auto p-3">
              {#if panelTags.length === 0}
                <p class="py-8 text-center text-sm text-gray-400">{m.gallery_no_tags()}</p>
              {:else}
                <div class="flex flex-wrap gap-1.5">
                  {#each panelTags as tag (tag)}
                    <button
                      type="button"
                      on:click={() => toggleTag(tag)}
                      class="chip {selectedTags.has(tag) ? 'chip-active' : ''}"
                      aria-pressed={selectedTags.has(tag)}
                    >
                      {tag}
                      <span class="ml-1 text-[11px] tabular-nums opacity-50">{tagCounts.get(tag)}</span>
                    </button>
                  {/each}
                </div>
              {/if}
            </div>

            <div class="border-t border-gray-100 p-3 sm:hidden">
              <button type="button" class="btn-primary w-full py-2.5" on:click={() => (openPanel = null)}>
                {m.gallery_done()}
              </button>
            </div>
          </div>
        {/if}
      </div>

      <!-- Sort -->
      <div class="relative shrink-0" data-panel-root>
        <button
          type="button"
          on:click={() => togglePanel('sort')}
          class="chip gap-1 border border-gray-200 bg-white {openPanel === 'sort' ? 'border-gray-300' : ''}"
          aria-haspopup="menu"
          aria-expanded={openPanel === 'sort'}
          aria-label={m.gallery_sort()}
          disabled={isLoading}
        >
          <svg class="h-4 w-4 sm:hidden" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3" />
          </svg>
          <span class="hidden sm:inline">{sortLabels[sortMode]}</span>
          <svg class="hidden h-3.5 w-3.5 text-gray-400 sm:block" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 9l6 6 6-6" />
          </svg>
        </button>
        {#if openPanel === 'sort'}
          <div class="menu-panel" role="menu">
            {#each sortModes as mode (mode)}
              <button
                type="button"
                role="menuitemradio"
                aria-checked={sortMode === mode}
                class="menu-item justify-between"
                on:click={() => setSort(mode)}
              >
                {sortLabels[mode]}
                {#if sortMode === mode}
                  <svg class="h-4 w-4 text-accent-500" fill="none" stroke="currentColor" stroke-width="2.25" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                {/if}
              </button>
            {/each}
          </div>
        {/if}
      </div>
    </div>
  </div>
{/if}

<!-- Content -->
<section class="mx-auto max-w-7xl px-4 pb-16 pt-2 sm:px-6 lg:px-8">
  {#if hasFilters && !isLoading}
    <div class="mb-4 flex items-center gap-2 text-sm text-gray-500">
      <span class="tabular-nums">{m.gallery_results({ count: sortedImages.length })}</span>
      <span class="text-gray-300">·</span>
      <button type="button" on:click={clearFilters} class="font-medium text-gray-700 underline-offset-4 hover:text-gray-900 hover:underline">
        {m.gallery_clear_filters()}
      </button>
    </div>
  {/if}

  {#if isLoading}
    <div class="flex gap-3 sm:gap-4" aria-busy="true" aria-label={m.gallery_loading()}>
      {#each Array(columnCount) as _, c (c)}
        <div class="flex min-w-0 flex-1 flex-col gap-3 sm:gap-4">
          {#each Array(3) as _, r (r)}
            <div
              class="animate-pulse rounded-2xl bg-gray-200/70"
              style="aspect-ratio: {skeletonRatios[(c * 3 + r) % skeletonRatios.length]}; animation-delay: {(c + r) * 80}ms"
            ></div>
          {/each}
        </div>
      {/each}
    </div>
  {:else if loadError}
    <div class="flex flex-col items-center py-24 text-center">
      <div class="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-500">
        <svg class="h-6 w-6" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v5M12 16.5h.01M10.3 3.9L2.4 17.5A2 2 0 004.1 20.5h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" />
        </svg>
      </div>
      <p class="text-gray-700">{m.gallery_error()}</p>
      <button type="button" class="btn-secondary mt-5" on:click={() => location.reload()}>{m.image_retry()}</button>
    </div>
  {:else if sortedImages.length === 0}
    <div class="flex flex-col items-center py-24 text-center">
      <div class="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-gray-100 text-gray-400">
        <svg class="h-6 w-6" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
          {#if images.length === 0}
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path stroke-linecap="round" d="M3 16l5-5 4 4 3-3 6 6M15 9h.01" />
          {:else}
            <circle cx="11" cy="11" r="7" />
            <path stroke-linecap="round" d="M20 20l-3.5-3.5" />
          {/if}
        </svg>
      </div>
      {#if images.length === 0}
        <p class="text-gray-600">{m.gallery_empty()}</p>
        {#if isLoggedIn && data?.role === 'admin'}
          <a href="/upload" class="btn-primary mt-5 px-6">{m.gallery_upload_first()}</a>
        {/if}
      {:else}
        <p class="text-gray-600">{m.gallery_no_results()}</p>
        <button type="button" class="btn-secondary mt-5" on:click={clearFilters}>{m.gallery_clear_filters()}</button>
      {/if}
    </div>
  {:else}
    <MasonryGrid items={sortedImages} let:item={image} let:index>
      <ThumbnailCard
        illustration={image}
        priority={index < 8}
        {isLoggedIn}
        isFavorited={$favorites.includes(image.id)}
        tags={cardTags(image)}
        ratingAverage={ratingAggregates[image.id]?.average ?? 0}
        ratingCount={ratingAggregates[image.id]?.count ?? 0}
        on:favorite={handleCardFavorite}
        on:cardClick={() => openArtwork(image)}
      />
    </MasonryGrid>
  {/if}
</section>

{#if current}
  <div
    class="fixed inset-0 z-[80] animate-fade-in overflow-y-auto overscroll-contain bg-[#0a0a0b]/85 backdrop-blur-2xl lg:overflow-hidden"
    role="dialog"
    aria-modal="true"
    aria-label={current.title}
  >
    {#key current.id}
      <ArtworkView
        mode="overlay"
        artwork={current}
        details={detailsCache[current.id] ?? null}
        viewer={{ user: data?.user ?? null, role: data?.role ?? null }}
        hasPrev={openIndex > 0}
        hasNext={openIndex >= 0 && openIndex < sortedImages.length - 1}
        position={openIndex >= 0 ? `${openIndex + 1} / ${sortedImages.length}` : ''}
        aspect={aspects[current.id] ?? null}
        on:prev={() => step(-1)}
        on:next={() => step(1)}
        on:close={closeArtwork}
      />
    {/key}
  </div>
{/if}
